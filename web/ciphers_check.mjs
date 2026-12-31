// The page's encryption as it ships, in Node: web/static/ciphers.js and host.js with the Wasm module of the page. The
// code from before the `webcrypto` package stands below, and each has to read what the other wrote.
//   node web/ciphers_check.mjs [APP.wasm]      Run web/native/bundle first.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
Uint8Array.fromBase64 ??= text => new Uint8Array(Buffer.from(text,"base64"));
Uint8Array.prototype.toBase64 ??= function() { return Buffer.from(this).toString("base64"); };
Uint8Array.prototype.toHex ??= function() { return Buffer.from(this).toString("hex"); };
const read = name => readFileSync(new URL(name,import.meta.url),"utf8"), host = read("host/host.js"), device = read("static/device.js");
const module = new WebAssembly.Module(readFileSync(process.argv[2] ?? new URL("../build/native/app.wasm",import.meta.url)));
const from = (source, first, last) => {
  const at = source.indexOf(first), end = source.indexOf(last,at);
  assert(at >= 0 && end > at,first);
  return source.slice(at,end);
};
const parts = [
  from(host,"function lend(","\n// A browser can end a script"),from(host,"async function storageKey(","const entriesNow"),
  from(host,"async function openExport(","\n// Capture both"),from(device,"async function requestKey(","async function digits("),
  read("static/updates.js").match(/async function signedText\([^]*?\n}/)[0],
  from(read("static/introduction.js"),"async function signalBox(","\n// Brings two pages"),
];
// `wires` is the introducer between two pages.
async function page(change = source => source) {
  const names = ["storageKey","importProfileKey","wrapKey","wrapContext","profileKey","readSnapshot","sealSnapshot","openExport","requestKey","unwrapKey","sealFor","signedText","signalBox","crypt","ciphers","withKey","forgetKey","startCiphers"];
  const made = Function(`
    const utf8 = new TextEncoder(), text = new TextDecoder(), empty = new Uint8Array(), env = {}, EARLIER = "export-keys", saved = new Map();
    const stopped = false, front = null, torLine = null, wires = {}, introduction = () => ({by:"test"});
    const rendezvous = {test:async (derive,side,_signal,hear) => {
      wires.bits = (await derive("onion host")).toHex();
      wires["hear" + side] = hear;
      return data => { wires.last = data; };
    }};
    ${change(read("../pkg/webcrypto/webcrypto.js").replace(/^if \(typeof module.*$/m,""))}
    ${read("static/ciphers.js")}
    ${parts.join("\n")}
    return {${names.join()},saved,wires,env,wasm:() => cipherWasm};`)();
  await made.startCiphers(module);
  return made;
}

// The code from before, word for word but for `utf8`, `text` and `random`.
const old = (() => {
  const utf8 = new TextEncoder(), text = new TextDecoder(), random = n => crypto.getRandomValues(new Uint8Array(n));
  async function storageKey(password, salt) {
    const material = await crypto.subtle.importKey("raw", utf8.encode(password), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name:"PBKDF2", hash:"SHA-256", salt, iterations:600000 },
      material, { name:"AES-GCM", length:256 }, false, ["encrypt", "decrypt"]);
  }
  const deriveFrom = (material, salt, use, extractable = false) =>
    crypto.subtle.deriveKey({name:"HKDF",hash:"SHA-256",salt,info:utf8.encode(use)},material,
      {name:"AES-GCM",length:256},extractable,["encrypt","decrypt"]);
  const importProfileKey = raw => crypto.subtle.importKey("raw",raw,"AES-GCM",false,["encrypt","decrypt"]);
  const wrapContext = (id, key) => utf8.encode("Arterial key wrap v1/"+id+"/"+key.toBase64());
  async function profileKey({id,record,used,material}) {
    if (!record.keys)
      return new Uint8Array(await crypto.subtle.exportKey("raw",await deriveFrom(material,record.salt,"Arterial passkey snapshot v1/"+id,true)));
    const wrap = record.keys.find(key => key.id.toBase64() === used.toBase64());
    const key = await deriveFrom(material,wrap.salt,"Arterial key wrap v1/"+id);
    return new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:wrap.iv,additionalData:wrapContext(id,used)},key,wrap.data));
  }
  async function readSnapshot(id, snapshot, key) {
    const plain = await crypto.subtle.decrypt({ name:"AES-GCM", iv:snapshot.iv, additionalData:utf8.encode(id) }, key, snapshot.data);
    return JSON.parse(text.decode(plain));
  }
  async function sealSnapshot(id, key, plain) {
    const iv = random(12);
    return {iv,data:await crypto.subtle.encrypt({ name:"AES-GCM", iv, additionalData:utf8.encode(id) }, key, plain)};
  }
  async function wrap(open, id, material, raw) {
    const salt = random(16), iv = random(12);
    const wrapper = await deriveFrom(material,salt,"Arterial key wrap v1/"+open.id);
    const data = await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:wrapContext(open.id,id)},wrapper,raw);
    return {id,salt,iv,data};
  }
  const exportContext = utf8.encode("arterial attachment v1");
  const sealExport = async (key,iv,body) => crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:exportContext},key,body);
  const openExport = (key,bytes) => crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(0,12),additionalData:exportContext},key,bytes.slice(12));
  async function box(secret, scope) {
    const material = await crypto.subtle.importKey("raw",secret,"HKDF",false,["deriveBits"]);
    const derive = async name => new Uint8Array(await crypto.subtle.deriveBits({
      name:"HKDF",hash:"SHA-256",salt:utf8.encode(scope),info:utf8.encode(name)
    },material,256));
    const key = await crypto.subtle.importKey("raw",await derive("messages"),"AES-GCM",false,["encrypt","decrypt"]);
    return {derive,key,topic:"arterial/v1/" + (await derive("address")).toHex() + "/"};
  }
  return {utf8,text,random,storageKey,importProfileKey,profileKey,readSnapshot,sealSnapshot,wrap,sealExport,openExport,box,
    material:raw => crypto.subtle.importKey("raw",raw,"HKDF",false,["deriveKey"])};
})();
const {utf8,random} = old, plain = utf8.encode('[["a","YQ=="]]'), entries = [["a","YQ=="]], join = (a, b) => Uint8Array.of(...a,...new Uint8Array(b));
const refuses = (work, name) => assert.rejects(work,error => error.name === name);

async function profiles(p) {
  const id = "peer-v3/x", salt = random(16), [mine,theirs] = await Promise.all([p,old].map(x => x.storageKey("pass word",salt)));
  assert.equal(typeof mine,"bigint");
  assert.deepEqual(await p.readSnapshot(id,await old.sealSnapshot(id,theirs,plain),mine),entries);
  const saved = await p.sealSnapshot(id,mine,plain);
  assert.deepEqual(await old.readSnapshot(id,saved,theirs),entries);
  assert.equal(saved.iv.length,12);
  assert.notDeepEqual(saved.iv,(await p.sealSnapshot(id,mine,plain)).iv);
  await refuses(p.readSnapshot("peer-v3/y",saved,mine),"OperationError");
  await refuses(p.readSnapshot(id,saved,await p.storageKey("another",salt)),"OperationError");
  await refuses(p.crypt("export",{key:mine}),"DataError");
  // An export, also one that an earlier key of the profile made.
  const iv = random(12), raw = random(32), earlier = await old.importProfileKey(raw.slice());
  assert.deepEqual(await p.openExport({key:mine},join(iv,await old.sealExport(theirs,iv,plain))),plain);
  p.saved.set("export-keys",Uint8Array.of(...random(32),...raw));
  assert.deepEqual(await p.openExport({key:mine},join(iv,await old.sealExport(earlier,iv,plain))),plain);
  const made = await p.crypt("seal attachment",{key:mine,data:plain});
  assert.deepEqual(new Uint8Array(await old.openExport(theirs,join(made.iv,made.data))),plain);
}
async function passkeys(p) {
  const id = "peer-pk1/x", used = random(20), secret = random(32), theirs = await old.material(secret.slice()), mine = await p.ciphers.adopt(secret);
  assert(secret.every(x => !x),"the secret stays");
  const single = {id,used,record:{salt:random(16)}};
  assert.deepEqual(await p.profileKey({...single,material:mine}),await old.profileKey({...single,material:theirs}));
  const raw = random(32), wrapped = await old.wrap({id},used,theirs,raw), several = {id,used,record:{keys:[wrapped]}};
  assert.deepEqual(await p.profileKey({...several,material:mine}),raw);
  const salt = random(16), seal = await p.withKey(p.wrapKey(id,mine,salt),key => p.crypt("seal wrap",{key,data:raw,about:p.wrapContext(id,used)}));
  several.record.keys = [{id:used,salt,...seal}];
  assert.deepEqual(await old.profileKey({...several,material:theirs}),raw);
  several.record.keys[0].data = random(48);
  await refuses(p.profileKey({...several,material:mine}),"OperationError");
}
async function introductions(p) {
  const secret = random(32), end = new AbortController(), heard = [], theirs = await old.box(secret,"pair/x");
  const send = await p.signalBox(secret,"pair/x",1,end.signal,value => heard.push(value),() => {});
  assert.equal(p.wires.bits,(await theirs.derive("onion host")).toHex());
  const seal = async (value, side, iv = random(12)) => join(iv,await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:utf8.encode(theirs.topic + side)},theirs.key,utf8.encode(JSON.stringify(value))));
  p.wires.hear1(await seal("hello",2));
  // Its own side comes back, and one that was changed.
  p.wires.hear1(await seal("echo",1));
  const bad = await seal("bad",2);
  bad[20] ^= 1;
  p.wires.hear1(bad);
  p.wires.hear1(await seal("again",2));
  for (let i=0;i<200 && heard.length<2;i++) await new Promise(done => setTimeout(done,5));
  assert.deepEqual(heard,["hello","again"]);
  await send({a:1});
  const {last} = p.wires, open = await crypto.subtle.decrypt({name:"AES-GCM",iv:last.slice(0,12),additionalData:utf8.encode(theirs.topic + 1)},theirs.key,last.slice(12));
  assert.deepEqual(JSON.parse(old.text.decode(open)),{a:1});
  end.abort();
  await refuses(p.signalBox(secret,"pair/x",1,end.signal,() => {},() => {}),"Error");
}
async function devices(p) {
  const rsa = {name:"RSA-OAEP",hash:"SHA-256"}, label = utf8.encode("label"), raw = random(32), pair = n => crypto.subtle.generateKey({...rsa,modulusLength:n,publicExponent:new Uint8Array([1,0,1])},false,["decrypt","encrypt"]);
  const [[secret,shown],theirs,short] = await Promise.all([p.requestKey(),pair(3072),pair(2048)]);
  const pub = await crypto.subtle.importKey("spki",shown,rsa,true,["encrypt"]);
  assert.equal(pub.algorithm.modulusLength,3072);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({...rsa,label},pub,raw));
  assert.deepEqual(await p.unwrapKey(secret,sealed,"label"),raw);
  await refuses(p.unwrapKey(secret,sealed),"OperationError");
  const spki = async ({publicKey}) => new Uint8Array(await crypto.subtle.exportKey("spki",publicKey));
  assert.deepEqual(new Uint8Array(await crypto.subtle.decrypt({...rsa,label},theirs.privateKey,await p.sealFor(await spki(theirs),raw,"label"))),raw);
  await refuses(p.sealFor(await spki(short),raw,"label"),"DataError");
}
async function updates(p) {
  const pair = await crypto.subtle.generateKey("Ed25519",true,["sign","verify"]), body = utf8.encode("release 1\n");
  const key = new Uint8Array(await crypto.subtle.exportKey("spki",pair.publicKey)).toBase64();
  const list = utf8.encode("signature " + new Uint8Array(await crypto.subtle.sign("Ed25519",pair.privateKey,body)).toBase64() + "\nrelease 1\n");
  assert.deepEqual(await p.signedText(list,key),body);
  list[list.length - 2] ^= 1;
  assert.equal(await p.signedText(list,key),null);
}
async function edges(p) {
  assert.deepEqual(await p.crypt("lacks"),[]);
  await refuses(p.crypt("nonsense"),"Error");
  assert.throws(() => p.env.host_crypto_order(),/Not here/);
  const verify = crypto.subtle.importKey;
  crypto.subtle.importKey = (format,raw,name,...rest) => name === "PBKDF2" ? Promise.reject(new DOMException("","NotSupportedError")) : verify.call(crypto.subtle,format,raw,name,...rest);
  try {
    assert.deepEqual(await p.crypt("lacks"),["PBKDF2"]);
    await refuses(p.storageKey("x",random(16)),"NotSupportedError");
  } finally { delete crypto.subtle.importKey; }
  // Nothing that was secret came into the memory of the module.
  const words = "a password that is easy to find", salt = random(16);
  await p.sealSnapshot("id",await p.storageKey(words,salt),utf8.encode(words));
  assert(!Buffer.from(p.wasm().memory.buffer).includes(words),"a password is in the module");
  assert(Buffer.from(p.wasm().memory.buffer).includes("password key"),"this would find it");
}

const p = await page();
const parties = {profiles,passkeys,introductions,devices,updates,edges};
await Promise.all([profiles,passkeys,introductions,devices,updates].map(check => check(p)));
await edges(p);
const faults = {
  "another number of rounds": ["iterations:n","iterations:n + 1",profiles],
  "no label": ["additionalData:about},key,data),\n    3:","additionalData:new Uint8Array()},key,data),\n    3:",introductions],
  "RSA without its label": ["{name:\"RSA-OAEP\",label:about},key,data),\n    13","rsa,key,data),\n    13",devices],
  "every signature is right": ["Uint8Array.of(result)","Uint8Array.of(1)",updates],
  "a secret that is not cleared": ["finally { secret.fill(0); }","finally { }",passkeys],
};
await Promise.all(Object.entries(faults).map(async ([what,[old,next,check]]) => {
  const broken = await page(source => { assert.equal(source.split(old).length,2,what); return source.replace(old,next); });
  const caught = await check(broken).then(() => false,() => true);
  assert(caught,"NOT CAUGHT: " + what);
}));
console.log("ciphers: " + Object.keys(parties).join(", ") + " pass, and " + Object.keys(faults).length + " faults are caught");
