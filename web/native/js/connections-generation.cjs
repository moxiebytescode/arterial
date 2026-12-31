// A disposable signing pin and a mocked GitHub transport around the real publisher,
// signature checks, staged assets and native handoff. No release leaves this machine.
const fs = require("node:fs"), assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process"), {pathToFileURL} = require("node:url");
const {createHash,generateKeyPairSync} = require("node:crypto"), {gzipSync} = require("node:zlib");
const {join,resolve} = require("node:path"), {tmpdir} = require("node:os");
const {drive,pause} = require("./chrome.js");
const [page,original,fixed,expected,output] = process.argv.slice(2);
const accepted = expected === "updated" || expected === "dropped";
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
  // A signature mismatch must stop before trial calls. A refresh-only
  // fault must pass the gate trial and trap on the migrated desktop.
  const refresh = expected === "refresh" || expected === "same-refresh";
  if (expected === "numeric" || refresh) script += `
const stageFixture = stageNativeGeneration, drawFixture = nativeSmoke;
globalThis.trials = [];
stageNativeGeneration = async bytes => {
  const staged = await stageFixture(bytes);
  trials.push(staged.status);
  return staged;
};
nativeSmoke = (...args) => {
  try { drawFixture(...args); trials.push("drawn"); }
  catch (error) { trials.push("trapped"); throw error; }
};`;
  // Check the actual link decision and all standard sections. Only the
  // function bodies (section 10) may differ on the shared-memory path.
  if (expected === "same-refresh") script += `
const linkFixture = nativeReplacement;
nativeReplacement = async (before,after) => {
  const linked = await linkFixture(before,after);
  const old = nativeSections(before);
  globalThis.changedSections = [...nativeSections(after)]
    .filter(([id,bytes]) => !nativeSame(bytes,old.get(id))).map(([id]) => id);
  return linked;
};`;
  // A late participant refuses only after the new core has been selected.
  if (expected === "rollback") script += `
const prepareAssets = stageDesktopAssets;
stageDesktopAssets = async bytes => {
  const live = wasm;
  const assets = await prepareAssets(bytes);
  return {...assets, activate() {
    globalThis.abandoned = wasm.memory;
    globalThis.lateRefusal = wasm !== live && assets.activate();
    return false;
  }};
};`;
  // Count peer connections. After `cut` the pages of one browser no longer hear each other on their local channel, so
  // only a direct connection carries anything.
  script += `
globalThis.peersMade = 0;
const PeerFixture = RTCPeerConnection, AirFixture = BroadcastChannel;
globalThis.RTCPeerConnection = class extends PeerFixture { constructor(...all) { super(...all); peersMade++; } };
globalThis.BroadcastChannel = class extends AirFixture { postMessage(data) { if (!globalThis.cut) super.postMessage(data); } };`;
  // Observe the normal automatic update. Never invoke the installer from the test.
  script += `
const installFixture = checkDesktopUpdate;
checkDesktopUpdate = async (...args) => {
  const live = wasm, profile = front, workspace = tab, canvas = nativeUi.canvas;
  const result = await installFixture(...args);
  ${expected === "dropped" ? "endDirect();" : ""}
  // Let any queued retirement run before checking which runtime survived.
  await Promise.resolve();
  globalThis.observed = {
    status:result.status, changed:wasm !== live, newMemory:wasm.memory !== live.memory,
    adapter:desktopAdapter.features, late:!!globalThis.lateRefusal,
    restored:profile === front && workspace === tab && canvas === nativeUi.canvas,
    wiped:result.status === "updated" ? !new Uint8Array(live.memory.buffer).some(Boolean) :
      globalThis.lateRefusal ? !new Uint8Array(globalThis.abandoned.buffer).some(Boolean) : null
  };
  return result;
};`;
  const template = html.replace(old,() => script).replace(/'sha256-[^']+'/, "'sha256-" + sha(script).digest("base64") + "'");
  function pack(name,binary) {
    const data = gzipSync(fs.readFileSync(binary)).toString("base64");
    const body = name === "before.html" ? template.replace(/(id="desktopAdapter">)[^<]+/,'$1{"version":1,"features":[]}') : template;
    fs.writeFileSync(path(name),body.replace(/id="binary">[^<]+/,() => 'id="binary">' + data));
  }
  pack("before.html",original);
  pack("after.html",fixed);
  execFileSync(resolve("web/release-desktop"),[path("after.html"),path("test.pem"),String(require("./releases.cjs")(2)),path("release")]);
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
        const prefix = "https://api.github.com/repos/sustanza/arterial/releases/";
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
    const opened = await b.ask("performance.timeOrigin");
    await b.press("Apps");
    await b.press(/^Blood source/,"textarea,input");
    await b.call("Input.insertText",{text:"// retained draft "});
    await pause(400);
    const draft = () => b.ask('[...document.querySelectorAll("#surface textarea,#surface input")].find(e => e.ariaLabel?.startsWith("Blood source"))?.value');
    const before = await draft();
    assert(before?.includes("retained draft"));
    const visible = () => b.ask('[...document.querySelectorAll("#surface *")].map(e => e.ariaLabel || (!e.children.length ? e.textContent : "")).filter(Boolean)');
    async function see(words) {
      for (let i = 0; i < 100; i++) {
        if ((await visible()).some(line => line.includes(words))) return;
        await pause(100);
      }
      throw Error("Missing " + words);
    }
    const composer = "Message to # general";
    async function compose(words) {
      await b.press(composer,"textarea,input");
      await b.call("Input.insertText",{text:words});
      await pause(300);
    }
    await b.press("Chat");
    // The two members share a browser profile and communicate on the local
    // channel. The invite is the real one generated by the page.
    await b.ask('document.querySelector("#inviteSomeone").click(); document.querySelector("#guest").value="Bo"; document.querySelector("#makeInvite").click(); 0');
    for (let i = 0; i < 100 && !await b.ask('document.querySelector("#guestKey").value.length > 50'); i++) await pause(100);
    const invite = await b.ask('document.querySelector("#guestKey").value');
    assert(invite.length > 50);
    await b.ask('document.querySelector("#closeInvite").click();0');
    const peer = await b.newTab();
    await b.call("Page.addScriptToEvaluateOnNewDocument",{source:'globalThis.fetch = async () => {throw Error("offline")}'});
    await b.call("Page.navigate",{url:pathToFileURL(path("before.html")).href});
    await b.press("Join");
    await b.press(/^Private invite/,"textarea,input");
    await b.call("Input.insertText",{text:invite});
    await b.fill("Choose a password","synthetic friend pass");
    await b.press("Join community");
    await b.place("Your profile");
    await b.press("Chat");
    await b.firstTab();
    await compose("before update");
    await b.press("Send");
    await peer();
    await see("before update");
    // The two pair directly with codes, so an open connection goes through the update.
    const field = name => b.ask(`[...document.querySelectorAll("#surface textarea,#surface input")].find(e => e.ariaLabel === "${name}")?.value ?? ""`);
    async function until(what, holds) {
      for (let i = 0; i < 100; i++) { if (await holds()) return; await pause(100); }
      throw Error("Missing " + what);
    }
    const tall = height => b.call(height ? "Emulation.setDeviceMetricsOverride" : "Emulation.clearDeviceMetricsOverride",height ? {width:1200,height,deviceScaleFactor:1,mobile:false} : {});
    const own = "Your code. Send it privately.";
    async function code(paste) {
      if (paste) {
        await b.press("Their offer or answer","textarea,input");
        await b.call("Input.insertText",{text:paste});
        await b.press("Apply code");
      } else await b.press("Create offer");
    }
    const pairing = async () => {
      await tall(2400);
      await pause(300);
      await b.press("Connections");
      await b.press("Pair trusted devices");
      await b.press("Allow direct connections for this session","button,input,[role=switch]");
    };
    const written = async () => { await until("a code",async () => (await field(own)).length > 50); return field(own); };
    await b.firstTab();
    await pairing();
    await code();
    const offer = await written();
    await peer();
    await pairing();
    await code(offer);
    const answer = await written();
    await b.firstTab();
    await code(answer);
    for (const tab of [peer,b.firstTab]) {
      await tab();
      await b.place("Use helper");
      assert.equal(await b.ask("peersMade"),1);
      await b.key("Escape",27);
      await tall(0);
      await pause(300);
    }
    await compose("saved chat draft");
    const originalPosition = await b.place("Chat window");
    await b.press("Chat window");
    await b.key("ArrowLeft",37);
    const position = await b.place("Chat window");
    assert(position.x < originalPosition.x,"the window must move before the update");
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
    assert(!initial.includes("Connection summary"));
    await snap("before");
    await b.ask("globalThis.fixtures = {}; true");
    for (const [i,file] of files.entries()) await b.ask(`fixtures["assets/${i+1}"]="${file.toString("base64")}"; true`);
    await b.ask("deliver()");
    for (let i = 0; i < 100 && !await b.ask("!!globalThis.observed"); i++) await pause(150);
    const result = await b.ask("globalThis.observed");
    assert.deepEqual(await b.ask("requests"),["latest","assets/1","assets/2","assets/3"]);
    if (expected === "same-refresh") assert.deepEqual(await b.ask("globalThis.changedSections"),[10]);
    assert.equal(result.status,accepted ? "updated" : "restart-required");
    await pause(500);
    const after = await labels();
    assert(after.includes("Pair trusted devices"));
    await snap("after");
    if (expected === "numeric") assert.deepEqual(await b.ask("trials"),["restart-required"]);
    if (refresh) assert.deepEqual(await b.ask("trials"),["drawn","ready","trapped"]);
    assert.equal(result.changed,accepted);
    assert.equal(result.newMemory,accepted);
    assert.equal(result.late,expected === "rollback");
    assert.deepEqual(result.adapter,accepted ? ["circuits"] : []);
    if (accepted || result.late) assert.equal(result.wiped,true,"discarded memory still in use");
    if (!accepted) assert(result.restored);
    assert.equal(after.includes("Connection summary"),accepted);
    if (accepted) {
      await b.press("Connection summary");
      await see("Open links: 1 · Members: 2");
      await snap("summary");
    }
    await b.key("Escape",27);
    await b.place("Your profile");
    assert.equal(await b.ask("performance.timeOrigin"),opened);
    assert.deepEqual(await b.place("Chat window"),position);
    await b.place("Close Apps");
    // The old Desktop had no summary_version. It is initialized by the
    // candidate while the migrated window position and drafts survive.
    await b.place(accepted ? "Connections, summary v2" : "Connections");
    assert.equal(await draft(),before);
    await see("before update");
    await snap("closed");
    for (const tab of [peer,b.firstTab]) { await tab(); await b.ask("globalThis.cut = true"); }
    await b.press("Send");
    await peer();
    if (expected === "dropped") {
      await pause(4000);
      assert(!(await visible()).some(line => line.includes("saved chat draft")),"a message arrived without a connection");
      return console.log("signed Connections: caught an update that drops the direct connection");
    }
    await see("saved chat draft");
    await compose("reply after update");
    await b.press("Send");
    await b.firstTab();
    await see("reply after update");
    // The very same connection carried both, with no new offer.
    for (const tab of [peer,b.firstTab]) { await tab(); assert.equal(await b.ask("peersMade"),1); }
    assert.deepEqual(b.errors,[]);
    await snap("reply");
    console.log("signed Connections:",expected,"with windows, both drafts, the direct connection and two-way chat retained");
  },{size:"1200,900",dense:1,ms:120000});
}
run().catch(error => {console.error(error);process.exitCode=1;}).finally(() => fs.rmSync(dir,{recursive:true,force:true}));
