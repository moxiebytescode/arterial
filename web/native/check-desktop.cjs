// Real publisher, Ed25519 verifier, Wasm decisions and coordinator. The two activation
// participants stand in so we can force a failure between their synchronous commits.
const {readFileSync,writeFileSync,mkdtempSync,rmSync} = require("node:fs");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const {execFileSync} = require("node:child_process");
const {gzipSync} = require("node:zlib");
const {createHash,generateKeyPairSync,sign} = require("node:crypto");
const assert = require("node:assert/strict");
const at = require("./js/releases.cjs");
const dir = mkdtempSync(join(tmpdir(),"desktop-"));
const file = name => join(dir,name);
const read = path => readFileSync(path,"utf8");
Uint8Array.fromBase64 ??= s => new Uint8Array(Buffer.from(s,"base64"));

async function check() {
  const bytes = readFileSync("build/native/app.wasm");
  const mod = new WebAssembly.Module(bytes);
  const env = Object.fromEntries(WebAssembly.Module.imports(mod).map(({name}) => [name,() => { throw Error(name); }]));
  const wasm = new WebAssembly.Instance(mod,{env}).exports;
  wasm.__wasm_call_ctors();
  const {publicKey,privateKey} = generateKeyPairSync("ed25519");
  const scene = generateKeyPairSync("ed25519");
  const spki = key => key.export({type:"spki",format:"der"}).toString("base64");
  const site = {desktopKey:spki(publicKey),key:spki(scene.publicKey)};
  writeFileSync(file("key"),privateKey.export({type:"pkcs8",format:"pem"}),{mode:0o600});
  const blob = (id,data) => '<script type="application/octet-stream" id="' + id + '">' + data + '</script>';
  writeFileSync(file("page"),'<style>body{}</style>' + blob("binary",gzipSync(bytes).toString("base64")) +
    blob("pq","AA==") + blob("evaluator","AQ==") +
    '<script type="application/json" id="desktopAdapter">{"version":1,"features":["circuits"]}</script>' +
    '<script type="module">const releaseSite = {desktopKey:"' + site.desktopKey + '"};\nconst drawsScenes = true;</script>');
  const body = execFileSync("web/release-desktop",[file("page"),file("key"),String(at(2)),file("public")]).toString();
  const publicFiles = new Map(["desktop.txt","desktop.wasm","desktop.assets"].map(name => [name,readFileSync(file("public/" + name))]));
  assert.deepEqual(publicFiles.get("desktop.wasm"),bytes);
  const pack = JSON.parse(publicFiles.get("desktop.assets"));
  assert.equal(pack.version,2);
  assert.deepEqual(pack.adapter,{version:1,features:["circuits"]});
  execFileSync("git",["init","-q"],{cwd:dir});
  const git = (...args) => execFileSync("git",args,{cwd:dir,maxBuffer:64 << 20});
  git("config","user.name","Test");
  git("config","user.email","test@example.invalid");
  execFileSync(join(__dirname,"../release-mirror"),["17","public"],{cwd:dir});
  for (const [name,data] of publicFiles) assert.deepEqual(git("show","arterial-assets-17:" + name),data);

  const source = read("web/native/js/ciphers_stand.js") + read("web/static/updates.js") + "\n" + read("web/native/js/desktop_release.js");
  const lend = /function lend\([^]*?\n}/.exec(read("web/host/host.js"))[0];
  const history = new Map(), home = {tor:false}, active = new Set();
  const storage = {getItem:k => history.get(k),setItem:(k,v) => history.set(k,v)};
  let reject = false, stageCount = 0, writer = false, held = false, waits = 0, late = false;
  let contended = false;
  const locks = {async request(key,options,fn) {
    assert(!held);
    if (options.ifAvailable && contended) {
      assert(options.ifAvailable);
      if (contended !== "always") contended = false;
      return fn(null);
    }
    held = true;
    try { return await (fn ?? options)({name:key}); } finally { held = false; }
  }};
  let onWait = () => {};
  const delay = fn => {
    assert(!held,"writer wait starves other tabs");
    waits++;
    onWait();
    fn();
  };
  const stage = name => async () => {
    stageCount++;
    if (late && name === "core") writer = true;
    let finalized = false, reversed = false;
    return {
      status:"ready",
      activate() {
        active.add(name);
        // The native generation can discard the old memory at the first microtask.
        if (name === "core") queueMicrotask(() => { finalized = true; });
        if (reject === "throw" && name === "assets") throw Error("late asset rejection");
        return !(reject && name === "assets");
      },
      rollback() {
        if (reversed) active.add("duplicate rollback");
        reversed = true;
        if (!finalized) active.delete(name);
      }
    };
  };
  let line = {up:false,changed:new Set()}, reconnects = 0;
  const page = () => Function("torLine","act","env","releaseSite","front","navigator","localStorage","wasm","stageNativeGeneration","stageDesktopAssets","nativeWriterBusy","setTimeout","performance",`
    const text = new TextDecoder(), utf8 = new TextEncoder(), stopped = false, vault = {};
    ${lend}
    const call = (name,...args) => lend(wasm,name,args);
    ${source}
    localDesktopReader = async () => null; // empty offline cache
    return Object.assign(checkDesktopUpdate,{cancel:() => env.host_desktop_fetch(8)});
  `)(line,name => { assert.equal(name,"update-connected"); reconnects++; },{},site,home,{locks},storage,wasm,stage("core"),stage("assets"),() => writer,delay,{now:() => waits*1000});
  let run = page(), reads = [];
  const ask = async (status,changes = {},intent = "automatic",target = at(2)) => {
    reads = [];
    const result = await run(async (name,most) => {
      reads.push(name);
      const data = changes[name] ?? publicFiles.get(name);
      if (data.length > most) throw Error("oversize");
      return new Uint8Array(data);
    },intent);
    assert.equal(result.status,status);
    if (status === "available") assert.deepEqual([result.release,result.target],[at(1),target]);
    if (status === "failed" && reads.length < 2) assert.equal(result.target,0);
  };
  const signed = (text,key = privateKey) => ({"desktop.txt":Buffer.from("signature " + sign(null,Buffer.from(text),key).toString("base64") + "\n" + text)});
  home.tor = true;
  await ask("failed");
  assert.deepEqual(reads,[]);
  home.tor = false;
  await ask("failed",signed(body,scene.privateKey));
  await ask("failed",signed(body.replace("desktop release","scene releases")));
  await ask("failed",{"desktop.txt":Buffer.from(publicFiles.get("desktop.txt").toString().replace("release " + at(2),"release " + at(3)))});
  assert.equal(history.size,0);
  await ask("available",{},"discover");
  assert.deepEqual(reads,["desktop.txt"]);
  // A mutable folder can serve a different, valid release between check and press.
  const newer = signed(body.replace("release " + at(2),"release " + at(3)));
  await ask("available",newer,"manual",at(3));
  assert.deepEqual(reads,["desktop.txt"]);
  assert.equal(stageCount,0);
  await ask("updated",newer,"manual");
  assert.deepEqual(reads,["desktop.txt","desktop.wasm","desktop.assets"]);
  history.clear();
  active.clear();
  stageCount = 0;
  run = page();
  await ask("available",{},"discover");
  // A scheduled check after opting back in has its own authorization.
  await ask("updated",newer,"automatic");
  assert.deepEqual(reads,["desktop.txt","desktop.wasm","desktop.assets"]);
  history.clear();
  active.clear();
  stageCount = 0;
  run = page();
  await ask("available",{},"manual");
  assert.deepEqual(reads,["desktop.txt"]);
  await ask("failed",signed(body.replace("interface 1","interface 2")));
  for (const name of ["desktop.wasm","desktop.assets"]) {
    const corrupt = Buffer.from(publicFiles.get(name));
    corrupt[0] ^= 1;
    await ask("failed",{[name]:corrupt});
  }
  pack.adapter.features = [];
  await ask("failed",{"desktop.assets":Buffer.from(JSON.stringify(pack))});
  assert.equal(stageCount,0);
  reject = true;
  await ask("restart-required");
  assert.equal(active.size,0);
  reject = "throw";
  await ask("failed");
  assert.equal(active.size,0);
  reject = false;
  await ask("updated");
  assert.deepEqual(active,new Set(["core","assets"]));
  await ask("current");
  await ask("restart-required",signed(body.replace("release " + at(2),"release " + at(3)).replace("interface 1","interface 2")));
  run = page();
  await ask("failed");
  assert.deepEqual(reads,["desktop.txt"]);
  history.clear();
  active.clear();
  run = page();
  contended = "always";
  await ask("contended");
  contended = false;
  waits = 0;
  writer = true;
  await ask("busy");
  assert(waits > 0 && waits <= 120);
  assert.equal(active.size,0);
  onWait = () => run.cancel();
  await ask("cancelled");
  assert.equal(active.size,0);
  onWait = () => { home.tor = true; };
  await ask("cancelled");
  home.tor = false;
  await ask("available",{},"discover");
  onWait = () => { history.set([...history.keys()][0],body.replace("release " + at(2),"release " + at(3))); writer = false; };
  await ask("cancelled",{},"manual");
  assert.equal(active.size,0);
  history.clear();
  await ask("available",{},"discover");
  late = true;
  contended = true;
  const before = waits;
  onWait = () => { writer = false; };
  await ask("updated",{},"manual");
  assert.equal(waits,before + 2);
  assert.deepEqual(reads,["desktop.txt","desktop.wasm","desktop.assets"]);
  assert.deepEqual(active,new Set(["core","assets"]));
  // Two tabs share a floor. Suspend a release at every download boundary.
  // The second tab must finish before the stalled transfer can continue.
  late = false;
  for (const stopAt of publicFiles.keys()) {
    history.clear();
    const slow = page(), fast = page();
    let resume, started;
    const stalled = new Promise(resolve => { started = resolve; });
    const gate = new Promise(resolve => { resume = resolve; });
    const first = slow(async name => {
      if (name === stopAt) { started(); await gate; }
      return new Uint8Array(publicFiles.get(name));
    },"automatic");
    await stalled;
    assert(!held,"shared lock held while reading " + stopAt);
    const other = await fast(async name => new Uint8Array(newer[name] ?? publicFiles.get(name)),"automatic");
    assert.equal(other.status,"updated");
    resume();
    assert.equal((await first).status,stopAt === "desktop.txt" ? "failed" : "cancelled");
    assert.equal([...history.values()][0],body.replace("release " + at(2),"release " + at(3)));
  }
  // GitHub requests must only use the active Tor client. A disconnect invalidates even the same line object.
  history.clear();
  active.clear();
  late = false;
  home.tor = true;
  site.url = "github";
  const api = "https://api.github.com/repos/sustanza/arterial/releases/";
  const raw = "https://raw.githubusercontent.com/sustanza/arterial/refs/tags/arterial-assets-17/";
  const assets = [...publicFiles].map(([name,data],i) => ({name,id:i+1,state:"uploaded",size:data.length,url:"https://invalid.example/"}));
  const latest = {id:17,draft:false,prerelease:false,assets};
  let listings = 0, redirect = false, status = 200, fallback = [];
  const calls = [];
  let interrupt, parts = {}, disconnect = false, optOut = false, aborted = false;
  const ready = up => { line.up = up; for (const changed of line.changed) changed(up); };
  line.client = {async readRelease(url,most,signal) {
    assert(!signal.aborted);
    if (url === api+"latest") {
      assert.equal(most,1 << 20);
      listings++;
      return {status:200,bytes:Buffer.from(JSON.stringify(latest))};
    }
    const file = assets.find(f => url === api+"assets/"+f.id || url === raw+f.name);
    assert(file && file.size === most);
    const {name} = file;
    if (url === raw+name) fallback.push(name);
    else if (redirect) {
      if (optOut) run.cancel();
      return {status:302,bytes:new Uint8Array()};
    }
    calls.push(name);
    if (interrupt?.(name)) throw new DOMException("stream ended","NetworkError");
    if (disconnect) { ready(false); ready(true); }
    if (optOut) { run.cancel(); aborted = signal.aborted; }
    return {status,bytes:new Uint8Array(parts[name] ?? publicFiles.get(name))};
  }};
  run = page();
  const github = async (intent,status,names) => {
    calls.length = 0;
    assert.equal((await run(null,intent)).status,status);
    assert.deepEqual(calls,names);
  };
  await github("automatic","connecting",[]);
  run.cancel();
  ready(true);
  await Promise.resolve();
  assert.equal(reconnects,0);
  ready(false);
  await github("automatic","connecting",[]);
  ready(true);
  ready(true);
  await Promise.resolve();
  assert.equal(reconnects,1);
  const list = ["desktop.txt"], all = [...list,"desktop.wasm","desktop.assets"];
  optOut = true;
  await github("automatic","cancelled",list);
  assert(aborted);
  optOut = false;
  parts = signed(body,scene.privateKey);
  await github("automatic","invalid",list);
  parts = {};
  await github("discover","available",list);
  ready(false); ready(true);
  await github("manual","cancelled",[]);
  disconnect = true;
  await github("automatic","cancelled",list);
  disconnect = false;
  await github("discover","available",list);
  parts = newer;
  await github("manual","available",list);
  parts["desktop.assets"] = Buffer.from("different generation");
  await github("manual","invalid",all);
  assert.equal(active.size,0);
  delete parts["desktop.assets"];
  await github("discover","available",list);
  const pinned = listings;
  await github("manual","updated",all);
  assert.equal(listings,pinned);
  redirect = true;
  run = page();
  await github("automatic","updated",all);
  assert.deepEqual(fallback,all);
  run = page();
  optOut = true;
  await github("automatic","cancelled",[]);
  optOut = false;
  assert.deepEqual(fallback,all);
  status = 302;
  await github("automatic","interrupted",list);
  assert.deepEqual(fallback,[...all,...list]);
  fallback = [];
  redirect = false;
  status = 404;
  await github("automatic","interrupted",list);
  assert.deepEqual(fallback,[]);
  status = 200;
  latest.draft = true;
  await github("automatic","invalid",[]);
  latest.draft = false;
  history.clear();
  run = page();
  await github("automatic","updated",all);
  assert.equal(line.changed.size,0);
  for (const part of all) {
    run = page();
    const twice = all.slice();
    twice.splice(all.indexOf(part),0,part);
    interrupt = name => name === part && calls.filter(n => n === part).length === 1;
    await github("automatic","updated",twice);
    run = page();
    interrupt = name => name === part;
    await github("automatic","interrupted",twice.slice(0,all.indexOf(part)+2));
  }
  interrupt = name => name !== "desktop.txt";
  await github("automatic","interrupted",[...list,"desktop.wasm","desktop.wasm"]);
  onWait = () => run.cancel();
  await github("automatic","cancelled",[...list,"desktop.wasm"]);
  onWait = () => history.set([...history.keys()][0],body.replace("release " + at(2),"release " + at(4)));
  await github("automatic","cancelled",[...list,"desktop.wasm"]);
  history.clear();
  onWait = () => {};
  interrupt = null;
  reject = "throw";
  await github("automatic","activation",all);
  reject = false;
  const pages = "https://sustanza.github.io/arterial/updates/";
  site.url = pages;
  line.client = {async readRelease(url,most,signal) {
    calls.push(url);
    assert(!signal.aborted);
    const name = all.find(name => url === pages+name);
    assert(name && most === (name === "desktop.txt" ? 2048 : 64 << 20));
    return {status,bytes:new Uint8Array(publicFiles.get(name))};
  }};
  history.clear();
  run = page();
  const urls = all.map(name => pages+name);
  await github("discover","available",urls.slice(0,1));
  await github("manual","updated",urls);
  run = page();
  for (status of [302,404]) await github("automatic","interrupted",urls.slice(0,1));
  status = 200;
  await github("automatic","updated",urls);
  run = page();
  for (site.url of [pages+"extra/",pages.replace(".io/",".io.evil/"),pages.replace("https","http")])
    await github("automatic","empty",[]);
  delete site.url;
  home.tor = false;
  if (process.argv[2]) await automatic(process.argv[2],site);
  console.log("desktop release checks passed");
}
// In a disposable copy of the network-free native page, exercise the automatic check
// through the real scheduler. Only GitHub stands in. There is deliberately no scene list.
async function automatic(path,site) {
  const {drive,pause} = require("./js/chrome.js");
  const html = read(path);
  const original = html.split('<script type="module">')[1].split("</script>")[0];
  assert(original.includes("const releaseSite = null;"));
  const script = original.replace("const releaseSite = null;",
    'const releaseSite = {url:"github",key:"' + site.key + '",desktopKey:"' + site.desktopKey + '"};') +
    read("web/native/js/desktop_release.js") + `
    const testNames = ["desktop.txt","desktop.wasm","desktop.assets"];
    const testFiles = testNames.map(name => Uint8Array.fromBase64(document.getElementById(name).textContent));
    globalThis.testRelease = () => desktopRunning;
    // Simulate an open Tor panel on this network-free page. The signed adapter
    // determines whether the host even asks for the current diagnostic.
    globalThis.testCircuits = () => {
      const original = call;
      try {
        call = name => {
          if (name !== "app_native_wants_circuits") throw Error("unexpected call");
          return true;
        };
        return nativeCircuits({tab:nativeUi.tab,tor:true},{up:true,client:{circuits:() => ["hop"]}});
      } finally { call = original; }
    };
    globalThis.testRequests = [];
    const now = Date.now;
    let next = 2, offline = false, elapsed = 0;
    Date.now = () => now() + elapsed;
    globalThis.testReconnect = connected => {
      elapsed += 61000;
      offline = !connected;
    };
    globalThis.testSixHoursLater = release => {
      next = release;
      elapsed += 21610000;
      testFiles[0] = Uint8Array.fromBase64(document.getElementById("offer" + release).textContent);
    };
    globalThis.fetch = async url => {
      testRequests.push(url);
      if (offline) throw new TypeError("Failed to fetch");
      const start = next * 10;
      if (url === releasesAPI + "latest") return Response.json({id:start,draft:false,prerelease:false,
        assets:testNames.map((name,i) => ({id:start+i,name,state:"uploaded",size:testFiles[i].length}))});
      const index = testNames.findIndex((_,i) => url === releasesAPI + "assets/" + (start+i));
      if (index < 0) throw Error("Unexpected request");
      return new Response(testFiles[index]);
    };
  `;
  const hash = source => createHash("sha256").update(source).digest("base64");
  const copy = html.replace(original,() => script).replace(hash(original),hash(script));
  const page = file("auto.html");
  writeFileSync(page,copy);
  execFileSync("web/release-desktop",[page,file("key"),String(at(2)),file("auto")]);
  // Reuse the same compatible image under independently signed release numbers.
  for (const version of [3,4,5]) execFileSync("web/release-desktop",[page,file("key"),String(at(version)),file("offer"+version)]);
  const tags = ["desktop.txt","desktop.wasm","desktop.assets","offer3","offer4","offer5"].map(name => {
    const data = readFileSync(file(name.startsWith("offer") ? name + "/desktop.txt" : "auto/" + name));
    return '<script type="application/octet-stream" id="' + name + '">' + data.toString("base64") + '</script>';
  }).join("");
  // The running page predates the diagnostic. Only inert data differs from
  // the signed page. Both have the same pinned module and CSP.
  const before = copy.replace(/(id="desktopAdapter">)[^<]+/,'$1{"version":1,"features":[]}');
  assert.notEqual(before,copy);
  writeFileSync(page,before.replace('<script type="module">',() => tags + '<script type="module">'));
  await drive("scheduled and manual signed desktop installs",async b => {
    async function installed(release) {
      for (let i = 0; i < 200 && await b.ask("testRelease()") !== release; i++) await pause(100);
      assert.equal(await b.ask("testRelease()"),release);
    }
    // ui.web inserts a positioning stylesheet before the application's. Replacing it
    // leaves the buttons in the document, but far outside the visible viewport.
    async function press(name) {
      const {x,y,width,height} = await b.place(name);
      assert(await b.ask(`innerWidth > ${x+width/2} && innerHeight > ${y+height/2}`) && x >= 0 && y >= 0,
        name + " outside the viewport after activation");
      await b.press(name);
    }
    await b.call("Page.navigate",{url:require("node:url").pathToFileURL(page).href});
    await b.fill("Community name","Lab");
    assert.deepEqual(await b.ask("testCircuits()"),[]);
    await b.fill("Your display name","Ada");
    await b.fill("Choose a password","synthetic look pass");
    await b.press("Create community");
    await b.place("Your profile");
    await installed(at(2));
    assert.deepEqual(await b.ask("testCircuits()"),["hop"]);
    async function readNotice(label) {
      await press("Dismiss update notices");
      await press(/^Notifications, 1 new/);
      await press(label);
      await b.place("Check for updates");
    }
    await readNotice(RegExp(`^New: Desktop release ${at(2)} installed`));
    await b.place("Update automatically: on");
    async function scrollToUpdates() {
      await b.call("Input.dispatchMouseEvent",{type:"mouseWheel",x:600,y:550,deltaX:0,deltaY:-1000});
      await pause(400);
    }
    await scrollToUpdates();
    await press("Update automatically: on");
    await b.place("Update automatically: off");
    await b.ask("testSixHoursLater(3)");
    await pause(1500);
    assert.equal(await b.ask("testRequests.length"),4);
    await press("Check for updates");
    await b.place("Update desktop");
    assert.equal(await b.ask("testRequests.length"),6);
    assert.equal(await b.ask("testRelease()"),at(2));
    await readNotice(RegExp(`^New: Desktop release ${at(3)} available`));
    // An offline discovery drops the reader. Neither Settings nor the drawer may
    // invite installation until a fresh check authenticates an offer again.
    await b.ask("testReconnect(false)");
    await press("Check for updates");
    assert.equal(await b.ask("testRequests.length"),7);
    const buttons = '[...document.querySelectorAll("#surface button")].map(e => e.ariaLabel)';
    assert(!(await b.ask(buttons)).includes("Update desktop"));
    await press("Notifications");
    await b.place("Close notifications");
    assert(!(await b.ask(buttons)).some(label => label?.includes(`Desktop release ${at(3)} available`)), "stale desktop offer");
    await press("Close notifications");
    await b.ask("testReconnect(true)");
    await press("Check for updates");
    await readNotice(RegExp(`^New: Desktop release ${at(3)} available`));
    assert.equal(await b.ask("testRelease()"),at(2));
    await press("Update desktop");
    await installed(at(3));
    await readNotice(RegExp(`^New: Desktop release ${at(3)} installed`));
    assert.equal(await b.ask("testRequests.length"),12);
    // Leave release 4 pending. A scheduled check after opting back in must install 5.
    await b.ask("testSixHoursLater(4)");
    await press("Check for updates");
    await readNotice(RegExp(`^New: Desktop release ${at(4)} available`));
    assert.equal(await b.ask("testRelease()"),at(3));
    await scrollToUpdates();
    await press("Update automatically: off");
    await b.place("Update automatically: on");
    await b.ask("testSixHoursLater(5)");
    await installed(at(5));
    await readNotice(RegExp(`^New: Desktop release ${at(5)} installed`));
    assert.deepEqual(b.errors,[]);
  },{size:"1200,1400",dense:1});
}
check().finally(() => rmSync(dir,{recursive:true,force:true})).catch(error => { console.error(error); process.exitCode = 1; });
