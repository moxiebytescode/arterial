// Freeze the source of the positional codecs before building a distributable
// page. Include all packed types (even empty collections and inactive enum
// cases), not just the values a particular migration happens to exercise.
const {createHash} = require("node:crypto");
const {readFileSync,readdirSync} = require("node:fs");
const {join} = require("node:path");
const root = join(__dirname,"../..");
const read = file => readFileSync(join(root,file),"utf8");
const version = /^priv const HANDOFF_VERSION:\s*u32\s*=\s*(\d+)$/m.exec(read("web/native/wasm/generation.blood"))[1];
const frozen = {
  1: "97723b74348edc75abfea0a89965f2ab0bdd01fb95b828bd6c6755eeed667a4f",
  2: "0680558c01051e496c88eb24056ee2eb6879ca3f07c91e7cf11ade407b8c832a",
  3: "baaf43222eddcb1caca614c3cca1eef2230534f83b0c551c3b111460f76eff77"
};

// Blood declarations can contain nested initializers. Ignore comments and
// formatting, but preserve field names, order, types, literals and enum tags.
function body(source, start) {
  let depth = 0;
  for (const token of source.slice(start).matchAll(/"(?:\\.|[^"\\])*"|[{}]/g)) {
    if (token[0] === "{") depth++;
    if (token[0] === "}" && --depth === 0) return source.slice(start,start + token.index + 1);
  }
  throw Error("Unterminated declaration at " + source.slice(start,start + 60));
}

const schema = [ /toolchain:\s*"([^"]+)"/.exec(read("workspace.blood"))[1] ];
for (const folder of ["core","mailbox","pkg","view","web"]) {
  for (const file of readdirSync(join(root,folder),{recursive:true})) {
    if (!file.endsWith(".blood") || file.endsWith("_tests.blood")) continue;
    const source = read(join(folder,file)).replace(/^\s*\/\/.*$/gm,"");
    if (!source.includes("bind.Pack") && !file.endsWith("generation.blood")) continue;
    const namespace = /^namespace ([\w.]+)/m.exec(source)[1];
    const record = text => schema.push(namespace + " " + text.replace(/\s+/g," "));
    for (const m of source.matchAll(/@derive\([^)]*\bbind\.Pack\b[^)]*\)\s*/g)) {
      record(body(source,m.index + m[0].length));
    }
    for (const m of source.matchAll(/^impl bind\.Pack for (\w+)/gm)) {
      const codec = body(source,m.index);
      record(codec);
      const type = new RegExp("\\b(?:struct|enum) " + m[1] + "\\b").exec(source);
      const declaration = body(source,type.index);
      if (m[1] !== "Desktop") record(declaration);
      else {
        // Only the projected desktop fields cross the wire.
        for (const [,name] of codec.matchAll(/bind\.Pack\.pack\(x\.(\w+),/g)) {
          record(new RegExp("\\b" + name + ":\\s*\\w+").exec(declaration)[0]);
        }
      }
    }
    // Effect clauses also have braces, before the actual function body.
    const functions = source.replace(/\b(?:needs|fails)\s*\{[^}]*\}/g,"");
    for (const m of functions.matchAll(/^pub fn (?:save_workspace|load_workspace|save_native|load_native|save_root|load_root|pack|unpack)\b/gm)) {
      record(body(functions,m.index));
    }
  }
}
const digest = createHash("sha256").update(JSON.stringify(schema.sort())).digest("hex");
if (digest !== frozen[version]) {
  throw Error("handoff schema changed at version " + version + " (" + digest +
    "). Review the wire format and register a new HANDOFF_VERSION for incompatible changes.");
}

// Bind the checked inputs to the exact compiler output. This guards against
// stale or substituted build products in a trusted checkout. Authenticity
// comes from the subsequent desktop signature.
const section = "arterial.handoff";
function stamp(image) {
  const payload = Buffer.concat([
    Buffer.from([section.length]), Buffer.from(section),
    Buffer.from(digest,"hex"),
    createHash("sha256").update(image).digest()
  ]);
  // Both Wasm lengths fit in one unsigned LEB128 byte.
  return Buffer.concat([Buffer.from([0,payload.length]),payload]);
}

module.exports = function verifyImage(binary) {
  const size = stamp(Buffer.alloc(0)).length;
  if (WebAssembly.Module.customSections(new WebAssembly.Module(binary),section).length !== 1 ||
      !binary.subarray(-size).equals(stamp(binary.subarray(0,-size)))) {
    throw Error("Desktop Wasm does not match the checked handoff schema. Rebuild with web/bundle.");
  }
};

if (require.main === module && process.argv.length > 2) {
  const [blood,out] = process.argv.slice(2);
  const {execFileSync} = require("node:child_process");
  const {writeFileSync,renameSync,rmSync} = require("node:fs");
  const temp = out + "." + process.pid + ".wasm";
  try {
    execFileSync(blood,["build","arterial.native.wasm","--target","wasm32-unknown-unknown","--emit","cdylib","-o",temp],
      {cwd:root,stdio:"inherit"});
    const image = readFileSync(temp);
    const binary = Buffer.concat([image,stamp(image)]);
    module.exports(binary);
    writeFileSync(temp,binary);
    renameSync(temp,out);
  } finally {
    rmSync(temp,{force:true});
  }
}
