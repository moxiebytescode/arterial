// Run with the native Chrome harness. The fixture never connects, even with a Tor bundle.
const {drive} = require("./js/chrome.js");
const {readFileSync,writeFileSync,mkdtempSync,rmSync} = require("node:fs");
const {createHash} = require("node:crypto");
const {gunzipSync,gzipSync} = require("node:zlib");
const {pathToFileURL} = require("node:url");
const read = path => readFileSync(path,"utf8");
const html = read(process.argv[2] || "build/native.html");
const tags = html.match(/<script type="application\/octet-stream" id="(pq|tor|network|evaluator)">[^<]+<\/script>/g);
const candidate = {};
for (const tag of tags) {
  const [,id,data] = tag.match(/id="(\w+)">([^<]+)/);
  if (id === "network") continue;
  const raw = gunzipSync(Buffer.from(data,"base64"));
  // A distinct build, identifiable even if the engine caches compiled modules.
  candidate[id] = gzipSync(Buffer.concat([raw,Buffer.from([0,2,1,120])])).toString("base64");
}
// Keep every export name and change only which valid function it names.
const wrong = gunzipSync(Buffer.from(candidate.pq,"base64"));
const alloc = wrong.indexOf("blood_alloc") + "blood_alloc".length + 1;
const free = wrong.indexOf("blood_free") + "blood_free".length + 1;
if (wrong[alloc] >= 128 || wrong[free] >= 128) throw Error("fixture requires short function indices");
[wrong[alloc],wrong[free]] = [wrong[free],wrong[alloc]];
if (!WebAssembly.validate(wrong)) throw Error("invalid fixture");
async function exercise({next,wrongType}) {
  function check(ok,what) { if (!ok) throw Error(what); }
  // ui.web prepends its own positioning rules before the desktop stylesheet.
  const host = document.createElement("style");
  host.id = "blood-ui-host-style";
  host.textContent = "#access button { position: absolute }";
  document.head.prepend(host);
  const positioned = () => getComputedStyle(document.querySelector("#access button")).position === "absolute";
  check(positioned(),"host fixture");
  await loadProvider();
  const old = provider;
  const script = new Uint8Array(await crypto.subtle.digest("SHA-256",utf8.encode(document.querySelector('script[type="module"]').textContent))).toHex();
  const pack = {version:1,script,style:"body { color: red }",evaluator:next.evaluator,tor:next.tor ?? "",pq:next.pq,network:$("network")?.textContent ?? ""};
  const stage = changes => stageDesktopAssets(utf8.encode(JSON.stringify({...pack,...changes})));
  const color = () => getComputedStyle(document.body).color;
  const before = color();
  const originals = new Map();
  for (const name in next) originals.set(name,await embeddedModule(name));
  const known = pq("pq_public",new Uint8Array(32),1952)[0].toHex();
  for (const bad of [{script:"changed"},{network:"changed"},{version:2},{style:""},{style:"invalid"},{pq:next.evaluator},{pq:wrongType},
                     {evaluator:"broken"},{tor:next.pq},{unknown:1}]) {
    check((await stage(bad)).status === "restart-required","incompatible package");
  }
  function run() {
    return new Promise(resolve => {
      done = (tab,id,outcome,answer) => resolve(outcome === 0 && new DataView(answer.buffer).getBigUint64(8,true) === 7n);
      env.host_guest_run(1,1,3n,4n,0,0);
    });
  }
  check(await run(),"original evaluator");
  const worker = guests.get(1).worker;
  const first = await stage();
  check(first.status === "ready" && provider === old && color() === before,"stage");
  check(first.activate() && provider !== old,"activate");
  check(positioned(),"host positioning lost during activation");
  check(color() === "rgb(255, 0, 0)","desktop stylesheet");
  first.rollback();
  check(provider === old && positioned() && color() === before && !first.activate(),"rollback");
  for (const [name,module] of originals) check(await embeddedModule(name) === module,"restore "+name);
  const second = await stage(), stale = await stage();
  // The real Tor client writes its first flight to an in-memory carrier.
  let closed = 0, client;
  async function connect() {
    const started = Promise.withResolvers();
    let link;
    const carrier = callbacks => {
      link = callbacks;
      return {send:bytes => started.resolve(bytes.length),close:() => closed++};
    };
    client = torClient(torNetwork,carrier,() => {},() => {},() => {});
    link.opened();
    check(await Promise.race([started.promise,new Promise(resolve => setTimeout(resolve,5000,0))]),"Tor startup");
  }
  if (next.tor) await connect();
  const running = run();
  check(guests.get(1).worker === worker && second.activate() && !stale.activate(),"commit while busy");
  stale.rollback();
  first.rollback();
  check(await running && guests.get(1).worker === worker,"old job completed");
  check(provider !== old && pq("pq_public",new Uint8Array(32),1952)[0].toHex() === known,"fresh provider");
  for (const name in next) {
    const module = await embeddedModule(name);
    check(WebAssembly.Module.customSections(module,"x").length === 1,"replace "+name);
  }
  check(await run() && guests.get(1).worker !== worker,"new evaluator worker");
  endGuests();
  if (next.tor) {
    check(!closed,"existing carrier survived");
    client.end();
    check(closed === 1,"old carrier ended on request");
    await connect();
    client.end();
    check(closed === 2,"new carrier ended on request");
  }
}
const script = [
  read("web/native/js/bridge.js").split("// Live generations")[1]?.replace(/^.*\n/,""),
  'const env = {}, $ = id => document.getElementById(id), utf8 = new TextEncoder();',
  'let done; const homes = new Map([[1,{tab:1}]]), view = () => utf8.encode("fn app(state: u64, event: u64) -> u64 { state + event }");',
  `const stopped = false, vault = null, text = new TextDecoder(), random = n => crypto.getRandomValues(new Uint8Array(n));
   const everySecond = () => () => {};
   let order;
   const decoded = () => order;
   function call(name,...args) {
     if (name === "app_dialer_open") return 1;
     if (name === "app_dialer") { order = ["dial 1","start 1","up 1","drop 1","drop 1"][args[1]]; return -1; }
     return done(...args);
   }`,
  ...["native/js/assets","static/embedded","static/guest","static/crypto","static/tor"].map(name => read("web/"+name+".js")),
  exercise.toString(),
  'window.checkAssets = () => exercise(JSON.parse($("assets").textContent));'
].join("\n");
const digest = createHash("sha256").update(script).digest("base64");
const dir = mkdtempSync(require("node:os").tmpdir()+"/arterial-assets-");
drive("desktop assets",async browser => {
  const data = JSON.stringify({next:candidate,wrongType:gzipSync(wrong).toString("base64")});
  writeFileSync(dir+"/test.html",`<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-${digest}' 'wasm-unsafe-eval'; worker-src blob:"><style>body {color: blue}</style><body><div id="access"><button>Settings</button></div>${tags.join("")}<script type="application/json" id="assets">${data}</script><script type="module">${script}</script>`);
  await browser.call("Page.navigate",{url:pathToFileURL(dir+"/test.html").href});
  while (!await browser.ask("typeof window.checkAssets === 'function'")) {
    if (browser.errors.length) throw Error(browser.errors.join("\n"));
    await browser.pause(50);
  }
  await browser.ask("window.checkAssets()");
  if (browser.errors.length) throw Error(browser.errors.join("\n"));
  console.log("Desktop asset cutover passed",candidate.tor ? "with Tor" : "offline");
}).finally(() => rmSync(dir,{recursive:true,force:true})).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
