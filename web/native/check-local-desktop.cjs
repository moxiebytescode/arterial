// Run against check-preview's synthetic Tor network. Inject only ephemeral pins,
// a clock, observations and a network tripwire into the disposable preview.
const {readFileSync,writeFileSync,mkdtempSync,rmSync} = require("node:fs");
const {execFileSync} = require("node:child_process");
const {createHash,generateKeyPairSync} = require("node:crypto");
const {join} = require("node:path");
const {pathToFileURL} = require("node:url");
const assert = require("node:assert/strict");
const {drive,pause} = require("./js/chrome.js");
const dir = mkdtempSync(join(require("node:os").tmpdir(),"local-update-"));
const file = name => join(dir,name);
const read = path => readFileSync(path,"utf8");
const hash = source => createHash("sha256").update(source).digest("base64");

async function check() {
  const html = read(process.argv[2]);
  const original = html.split('<script type="module">')[1].split("</script>")[0];
  assert(original.includes("const releaseSite = null;"));
  const pair = generateKeyPairSync("ed25519");
  const pin = key => key.export({type:"spki",format:"der"}).toString("base64");
  writeFileSync(file("key"),pair.privateKey.export({type:"pkcs8",format:"pem"}),{mode:0o600});
  const script = original.replace("const releaseSite = null;",
    'const releaseSite = {url:"github",key:"' + pin(generateKeyPairSync("ed25519").publicKey) +
    '",desktopKey:"' + pin(pair.publicKey) + '"};') + read("web/native/js/desktop_release.js") + `
    globalThis.requests = [];
    globalThis.fetch = async url => { if (url !== "http://127.0.0.1:9002/client") requests.push(String(url)); throw Error("unexpected fetch"); };
    globalThis.results = [];
    // Exercise real writer roots, including a native copy with no HTML explorer.
    const busy = nativeWriterBusy;
    globalThis.writerChecks = 0;
    nativeWriterBusy = () => {
      const waiting = busy();
      if (waiting) writerChecks++;
      return waiting;
    };
    let testWriterHandle;
    globalThis.writer = open => {
      if (open) {
        testWriterHandle = call("app_begin_file",tab,utf8.encode("waiting.txt"),1n,false,utf8.encode("import"),utf8.encode("my"));
        if (!testWriterHandle) throw Error("writer refused");
      } else call("app_drop_file",testWriterHandle);
      if (busy() !== open) throw Error("wrong writer state");
      writerChecks = 0;
    };
    globalThis.copyWithoutExplorer = async () => {
      const file = new File(["copy"],"copy.txt");
      if (!await writeFile(tab,file,null,"import","my")) throw Error("copy refused");
      if (busy()) throw Error("leaked writer after copy");
      await writeFile(tab,file,{get isConnected() { throw Error("lost view"); }},"import","my");
      if (busy()) throw Error("leaked writer after failure");
    };
    const checkLocal = checkDesktopUpdate;
    checkDesktopUpdate = async (...args) => {
      const result = await checkLocal(...args);
      results.push([args[0] === null,args[1],result.status,result.release]);
      return result;
    };
    const show = HTMLInputElement.prototype.showPicker;
    HTMLInputElement.prototype.showPicker = function() { globalThis.picker = this; show.call(this); };
    const actual = Date.now;
    let elapsed = 0;
    Date.now = () => actual() + elapsed;
    globalThis.advance = () => { elapsed += 21610000; };
    // A controlled onion endpoint. Keep a good copy outside the cache,
    // then damage the cache so a silent local fallback cannot pass.
    globalThis.mirrorReads = [];
    const lockKey = "arterial.desktop.1." + releaseSite.desktopKey;
    globalThis.holdDesktop = () => new Promise(acquired => {
      navigator.locks.request(lockKey,() => new Promise(release => {
        globalThis.releaseDesktop = release;
        acquired(true);
      }));
    });
    globalThis.desktopLocks = async () => {
      const {held,pending} = await navigator.locks.query();
      return [held,pending].map(list => list.filter(lock => lock.name === lockKey).length);
    };
    // A second same-origin tab has its own Wasm image and update state.
    // Stand in for its open community and stop the onion body indefinitely.
    globalThis.stallMirror = envelope => {
      front = {tor:true,onion:() => "",auth:{}};
      releaseSite.onion = "a".repeat(56) + ".onion";
      torLine = {up:true,changed:new Set(),client:{circuits:() => [],
        readRelease:async (_address,name,_most,signal) => {
          mirrorReads.push(name);
          if (name === "desktop.txt") return Uint8Array.fromBase64(envelope);
          return new Promise((_,reject) => signal.addEventListener("abort",() => reject(signal.reason)));
        }
      }};
      globalThis.cancelStall = () => env.host_desktop_fetch(8);
      checkDesktopUpdate(null,"automatic");
    };
    globalThis.mirror = async envelope => {
      const files = await desktopCache("arterial.desktop.1." + releaseSite.desktopKey);
      files["desktop.txt"] = Uint8Array.fromBase64(envelope);
      await damage();
      releaseSite.onion = "a".repeat(56) + ".onion";
      torLine.up = false;
      torLine.client.readRelease = async (address,name) => {
        mirrorReads.push(name);
        if (address !== releaseSite.onion) throw Error("wrong onion");
        return files[name];
      };
      globalThis.connectMirror = () => {
        torLine.up = true;
        torLine.paused = false;
        for (const changed of torLine.changed) changed(true);
      };
    };
    globalThis.damage = async () => {
      const key = "arterial.desktop.1." + releaseSite.desktopKey;
      const files = await desktopCache(key);
      files["desktop.assets"][0] ^= 1;
      await desktopCache(key,files);
    };
  `;
  writeFileSync(file("page.html"),html.replace(original,() => script).replace(hash(original),hash(script)));
  for (const version of ["2","3","4"]) execFileSync("web/release-desktop",[file("page.html"),file("key"),version,file(version)]);
  await drive("local desktop",async b => {
    await b.call("Page.setInterceptFileChooserDialog",{enabled:true});
    await b.call("Page.navigate",{url:pathToFileURL(file("page.html")).href});
    await b.fill("Community name","Lab");
    await b.fill("Your display name","Ada");
    await b.press(/^Tor/,"button,input");
    await b.fill("Choose a password","synthetic look pass");
    await b.press("Create community");
    await b.press(/^Continue/);
    await b.place("Your profile");
    let count = 0;
    async function result(intent,status,running) {
      for (let i = 0; i < 120 && await b.ask("results.length") <= count; i++) await pause(100);
      assert.deepEqual(await b.ask("results[" + count++ + "]"),[true,intent,status,running]);
      assert.deepEqual(await b.ask("requests"),[]);
      await pause(300);
    }
    async function pick(version) {
      await b.ask("globalThis.picker = null");
      await b.press("Import desktop files");
      assert(await b.ask("picker?.multiple"));
      const {result:{objectId}} = await b.call("Runtime.evaluate",{expression:"picker"});
      await b.call("DOM.setFileInputFiles",{objectId,files:["desktop.txt","desktop.assets","desktop.wasm"].map(name => file(version + "/" + name))});
    }
    await result("automatic","empty",1);
    await b.ask("copyWithoutExplorer()");
    await b.press("Your profile");
    await b.press("Settings");
    await b.call("Input.dispatchMouseEvent",{type:"mouseWheel",x:600,y:550,deltaX:0,deltaY:1000});
    await pause(400);
    await b.press("Update automatically: on");
    await pick(2);
    await result("import","available",1);
    await b.press("Dismiss update notices");
    await b.ask("damage()");
    await b.press("Check for updates");
    await result("discover","failed",1);
    await pick(2);
    await result("import","available",1);
    async function deferred() {
      for (let i = 0; i < 120 && await b.ask("writerChecks") < 2; i++) await pause(100);
      assert(await b.ask("writerChecks >= 2"));
      assert.equal(await b.ask("results.length"),count);
      assert.deepEqual(await b.ask("requests"),[]);
    }
    await b.ask("writer(true)");
    await b.press("Update desktop");
    await deferred();
    await b.ask("writer(false)");
    await result("manual","updated",2);
    await pick(3);
    await result("import","available",2);
    await b.press("Update automatically: off");
    await b.ask("writer(true); advance()");
    await deferred();
    await b.press("Update automatically: on");
    await result("automatic","cancelled",2);
    await b.ask("writer(false)");
    await b.press("Update automatically: off");
    await b.ask("advance()");
    await result("automatic","updated",3);
    await pick(2);
    await result("import","failed",3);
    const signed = readFileSync(file("4/desktop.txt")).toString("base64");
    await b.ask('mirror("' + signed + '")');
    await b.ask("advance()");
    await result("automatic","connecting",3);
    assert.deepEqual(await b.ask("mirrorReads"),[]);
    const other = await b.newTab();
    await b.call("Page.navigate",{url:pathToFileURL(file("page.html")).href});
    await b.place(/./);
    await b.ask('stallMirror("' + signed + '")');
    for (let i = 0; i < 100 && await b.ask("mirrorReads.length") < 2; i++) await pause(100);
    assert.deepEqual(await b.ask("mirrorReads"),["desktop.txt","desktop.wasm"]);
    assert.deepEqual(await b.ask("desktopLocks()"),[0,0]);
    await b.firstTab();
    await b.ask("connectMirror()");
    await result("automatic","updated",4);
    assert.deepEqual(await b.ask("mirrorReads"),["desktop.txt","desktop.wasm","desktop.assets"]);
    await other();
    assert.deepEqual(await b.ask("results"),[]);
    await b.ask("cancelStall()");
    await pause(300);
    assert.equal(await b.ask("results[0][2]"),"cancelled");
    await b.firstTab();
    // The second caller must finish before the first releases the lock.
    await b.ask("holdDesktop()");
    await b.ask("advance()");
    for (let i = 0; i < 100 && !(await b.ask("desktopLocks()"))[1]; i++) await pause(100);
    assert.deepEqual(await b.ask("desktopLocks()"),[1,1]);
    await b.press("Update automatically: on");
    await result("automatic","cancelled",4);
    assert.deepEqual(await b.ask("desktopLocks()"),[1,0]);
    await b.ask("releaseDesktop()");
    assert.deepEqual(await b.ask("mirrorReads"),["desktop.txt","desktop.wasm","desktop.assets"]);
    assert.deepEqual(b.errors,[]);
  },{size:"1200,1600",dense:1,ms:120000});
  console.log("Tor desktop import, revalidation, manual and automatic activation passed without fetch");
}
check().finally(() => rmSync(dir,{recursive:true,force:true})).catch(error => { console.error(error); process.exitCode = 1; });
