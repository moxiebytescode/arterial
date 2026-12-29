// A disposable signing pin and a mocked GitHub transport around the real publisher,
// signature checks, staged assets and native handoff. No release leaves this machine.
const fs = require("node:fs"), assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process"), {pathToFileURL} = require("node:url");
const {createHash,generateKeyPairSync} = require("node:crypto"), {gzipSync} = require("node:zlib");
const {join,resolve} = require("node:path"), {tmpdir} = require("node:os");
const {drive,pause} = require("./chrome.js");
const [page,original,fixed,expected,output] = process.argv.slice(2);
const dir = fs.mkdtempSync(join(tmpdir(),"connections-"));
const path = name => join(dir,name);
const pin = pair => pair.publicKey.export({format:"der",type:"spki"}).toString("base64");
const sha = bytes => createHash("sha256").update(bytes);

async function run() {
  const pair = generateKeyPairSync("ed25519");
  fs.writeFileSync(path("test.pem"),pair.privateKey.export({format:"pem",type:"pkcs8"}),{mode:0o600});
  const html = fs.readFileSync(page,"utf8");
  const old = html.split('<script type="module">')[1].split("</script>")[0];
  let script = old.replace(/^const releaseSite = .*;$/m,
    `const releaseSite = {url:"github",key:"${pin(generateKeyPairSync("ed25519"))}",desktopKey:"${pin(pair)}"};`);
  if (!script.includes("async function checkDesktopUpdate(")) script += fs.readFileSync(join(__dirname,"desktop_release.js"),"utf8");
  // Observe the normal automatic update. Never invoke the installer from the test.
  script += `
const installFixture = checkDesktopUpdate;
checkDesktopUpdate = async (...args) => {
  const live = wasm, profile = front, workspace = tab, canvas = nativeUi.canvas;
  const result = await installFixture(...args);
  globalThis.observed = {status:result.status,changed:wasm !== live,kept:wasm.memory === live.memory && profile === front && workspace === tab && canvas === nativeUi.canvas};
  return result;
};`;
  const template = html.replace(old,() => script).replace(/'sha256-[^']+'/, "'sha256-" + sha(script).digest("base64") + "'");
  function pack(name,binary) {
    const data = gzipSync(fs.readFileSync(binary)).toString("base64");
    fs.writeFileSync(path(name),template.replace(/id="binary">[^<]+/,() => 'id="binary">' + data));
  }
  pack("before.html",original);
  pack("after.html",fixed);
  execFileSync(resolve("web/release-desktop"),[path("after.html"),path("test.pem"),"2",path("release")]);
  const files = ["desktop.txt","desktop.wasm","desktop.assets"].map(name => fs.readFileSync(path("release/" + name)));
  const assets = files.map((file,i) => ({
    name:["desktop.txt","desktop.wasm","desktop.assets"][i],id:i+1,state:"uploaded",
    size:file.length,digest:"sha256:"+sha(file).digest("hex")
  }));
  await drive("signed Connections",async b => {
    await b.call("Page.addScriptToEvaluateOnNewDocument",{source:`
      globalThis.requests = [];
      const delivered = new Promise(resolve => globalThis.deliver = resolve);
      globalThis.fetch = async url => {
        const prefix = "https://api.github.com/repos/moxiebytescode/arterial/releases/";
        if (!url.startsWith(prefix)) throw Error("offline");
        const name = url.slice(prefix.length);
        requests.push(name);
        await delivered;
        if (name === "latest") return Response.json(${JSON.stringify({id:9,draft:false,prerelease:false,assets})});
        const file = globalThis.fixtures?.[name];
        return file ? new Response(Uint8Array.fromBase64(file)) : new Response(null,{status:404});
      };`});
    await b.call("Page.navigate",{url:pathToFileURL(path("before.html")).href});
    await b.fill("Community name","Lab");
    await b.fill("Your display name","Ada");
    await b.press(/^Standard/,"button,input");
    await b.fill("Choose a password","synthetic look pass");
    await b.press("Create community");
    await b.place("Your profile");
    await b.press("Apps");
    await b.press(/^Blood source/,"textarea,input");
    await b.call("Input.insertText",{text:"// retained draft "});
    await pause(400);
    const draft = () => b.ask('[...document.querySelectorAll("#surface textarea,#surface input")].find(e => e.ariaLabel?.startsWith("Blood source"))?.value');
    const before = await draft();
    assert(before?.includes("retained draft"));
    await b.press("Connections");
    const labels = () => b.ask('[...document.querySelectorAll("#surface button")].map(e => e.ariaLabel)');
    const snap = async name => {
      if (output) {
        fs.mkdirSync(output,{recursive:true});
        fs.writeFileSync(join(output,name+".png"),Buffer.from((await b.call("Page.captureScreenshot",{format:"png"})).data,"base64"));
      }
    };
    await pause(300);
    const initial = await labels();
    assert(initial.includes("Pair trusted devices"));
    if (expected === "updated") assert(!initial.includes("Close"));
    await snap("before");
    await b.ask("globalThis.fixtures = {}; true");
    for (const [i,file] of files.entries()) await b.ask(`fixtures["assets/${i+1}"]="${file.toString("base64")}"; true`);
    await b.ask("deliver()");
    for (let i = 0; i < 100 && !await b.ask("!!globalThis.observed"); i++) await pause(150);
    const result = await b.ask("globalThis.observed");
    assert.deepEqual(await b.ask("requests"),["latest","assets/1","assets/2","assets/3"]);
    await pause(500);
    const after = await labels();
    assert(after.includes("Pair trusted devices"));
    await snap("after");
    if (output && expected === "updated") {
      // The update banner is drawn above the modal outside its accessible subtree.
      for (const type of ["mousePressed","mouseReleased"]) await b.call("Input.dispatchMouseEvent",{type,x:726,y:89,button:"left",clickCount:1});
      await pause(300);
      await snap("header");
    }
    assert.deepEqual(result,{status:expected,changed:expected === "updated",kept:true});
    if (expected === "updated") {
      const x = await b.place("Close");
      assert(x.x > 600 && x.y < 130 && x.width === x.height,JSON.stringify(x));
      await b.press("Close");
    } else {
      await b.key("Escape",27);
    }
    await b.place("Your profile");
    assert.equal(await draft(),before);
    assert.deepEqual(b.errors,[]);
    assert(!(await labels()).includes("Pair trusted devices"));
    await snap("closed");
    console.log("signed Connections:",result.status,"with workspace and draft retained");
  },{size:"1200,900",dense:1});
}
run().catch(error => {console.error(error);process.exitCode=1;}).finally(() => fs.rmSync(dir,{recursive:true,force:true}));
