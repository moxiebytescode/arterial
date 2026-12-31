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
  // Simulate the previous ABI by removing only the diagnostic export.
  const circuits = next.tor && WebAssembly.Module.exports(await WebAssembly.compile(await nativeEmbeddedBytes("tor")))
    .some(({name}) => name === "tor_circuits");
  if (circuits) {
    const bytes = await nativeEmbeddedBytes("tor"), sections = nativeSections(bytes);
    const data = sections.get(7), cursor = {at:0}, count = nativeUint(data,cursor);
    const kept = [...nativeLength(count-1)];
    for (let i = 0; i < count; i++) {
      const start = cursor.at, size = nativeUint(data,cursor);
      const name = text.decode(data.subarray(cursor.at,cursor.at+size));
      cursor.at += size+1;
      nativeUint(data,cursor);
      if (name !== "tor_circuits") kept.push(...data.subarray(start,cursor.at));
    }
    sections.set(7,Uint8Array.from(kept));
    const parts = [bytes.subarray(0,8)];
    for (const [id,body] of sections) parts.push(Uint8Array.of(id,...nativeLength(body.length)),body);
    const gzip = new Blob(parts).stream().pipeThrough(new CompressionStream("gzip"));
    $("tor").textContent = new Uint8Array(await new Response(gzip).arrayBuffer()).toBase64();
  }
  const adapter = {version:1,features:circuits ? ["circuits"] : []};
  const pack = {version:2,script,style:"body { color: red }",evaluator:next.evaluator,tor:next.tor ?? "",pq:next.pq,network:$("network")?.textContent ?? "",adapter};
  const stage = changes => stageDesktopAssets(utf8.encode(JSON.stringify({...pack,...changes})));
  const color = () => getComputedStyle(document.body).color;
  const before = color();
  const originals = new Map();
  for (const name in next) originals.set(name,await embeddedModule(name));
  const known = pq("pq_public",new Uint8Array(32),1952)[0].toHex();
  for (const bad of [{script:"changed"},{network:"changed"},{version:3},{adapter:undefined},{version:1},{adapter:{version:2,features:[]}},{style:""},{style:"invalid"},{pq:next.evaluator},{pq:wrongType},
                     {evaluator:"broken"},{tor:next.pq},{unknown:1}]) {
    check((await stage(bad)).status === "restart-required","incompatible package");
  }
  const legacy = await stage({version:1,adapter:undefined});
  check(legacy.status === (circuits ? "restart-required" : "ready"),"v1 requires exact exports");
  legacy.rollback?.();
  if (circuits) {
    check((await stage({adapter:{version:1,features:[]}})).status === "restart-required","undeclared diagnostic");
    check((await stage({tor:$("tor").textContent})).status === "restart-required","missing diagnostic");
  }
  function run(at = 1) {
    return new Promise(resolve => {
      done = (tab,id,outcome,answer) => resolve(outcome === 0 && new DataView(answer.buffer).getBigUint64(8,true) === 7n);
      env.host_guest_run(at,1,3n,4n,0,0);
    });
  }
  check(await run() && await run(2),"original evaluators");
  const worker = guests.get(1).worker;
  // A real Tor first flight on each carrier. Simulate directory readiness
  // at the host boundary without contacting a volunteer or any relay.
  let closed = 0, snapshots = 0, flight, event, active, firstLink;
  let peer, delivery;
  const instantiate = WebAssembly.instantiate;
  WebAssembly.instantiate = async (module,imports) => {
    if (imports.env?.host_event) {
      const report = imports.env.host_event;
      event = imports.env.host_event = (kind,...args) => {
        if (kind === 9) snapshots++;
        return report(kind,...args);
      };
      active = module;
    }
    return instantiate(module,imports);
  };
  function carrier(link) {
    firstLink ??= link;
    queueMicrotask(link.opened);
    return {send:bytes => flight.resolve(bytes.length),close:() => closed++};
  }
  async function ready(module) {
    check(await Promise.race([flight.promise,new Promise(resolve => setTimeout(resolve,5000,0))]),"Tor startup");
    check(module === active,"active Tor generation");
    event(0,0n,0,0);
    await Promise.resolve();
    check(torLine.up,"ready route");
  }
  if (next.tor) {
    flight = Promise.withResolvers();
    torLine = newTorLine(carrier);
    peer = torPeers(1,() => {},() => {},() => {});
    await ready(originals.get("tor"));
    delivery = peer.send(false,{id:"queued",rev:"1",bytes:Uint8Array.of(42)});
  }
  const first = await stage();
  check(first.status === "ready" && provider === old && color() === before,"stage");
  check(first.activate() && provider !== old && desktopAdapter.features.join() === adapter.features.join(),"activate");
  check(positioned(),"host positioning lost during activation");
  check(color() === "rgb(255, 0, 0)","desktop stylesheet");
  first.rollback();
  check(!desktopAdapter.features.length && provider === old && positioned() && color() === before && !first.activate(),"rollback");
  for (const [name,module] of originals) check(await embeddedModule(name) === module,"restore "+name);
  const second = await stage(), stale = await stage();
  check(!closed,"rollback must preserve the active route");
  flight = Promise.withResolvers();
  const running = run();
  check(guests.get(1).worker === worker && second.activate() && !stale.activate(),"commit while busy");
  stale.rollback();
  first.rollback();
  second.finalize();
  second.finalize();
  second.rollback();
  check(!guests.has(2),"retire idle worker immediately");
  check(await running && !guests.has(1),"old job completed before retirement");
  check(provider !== old && pq("pq_public",new Uint8Array(32),1952)[0].toHex() === known,"fresh provider");
  for (const name in next) {
    const module = await embeddedModule(name);
    check(WebAssembly.Module.customSections(module,"x").length === 1,"replace "+name);
  }
  check(await run() && guests.get(1).worker !== worker,"new evaluator worker");
  if (next.tor) {
    check(closed === 1,"retire old carrier once");
    await ready(await embeddedModule("tor"));
    firstLink.lost();
    if (circuits) {
      check(Array.isArray(torLine.client.circuits()) && snapshots === 1,"active diagnostic reply");
      check((await stage({tor:$("tor").textContent,adapter:{version:1,features:[]}})).status === "restart-required","removed diagnostic");
    }
    check(routes.join() === "true,false,true","reconnect on the same route");
    // Deliver the acknowledgement to the original membership after reconnect.
    peerOrders.push({kind:8,at:1,name:utf8.encode("queued")});
    torLine.heard(0);
    check(await Promise.race([delivery,Promise.resolve(false)]),"pending delivery survived");
  }
  const current = provider, idle = guests.get(1).worker;
  const same = await stage({style:"body { color: green }"});
  check(same.activate(),"style upgrade");
  same.finalize();
  check(provider === current && await run() && guests.get(1).worker === idle,"unchanged runtimes");
  if (next.tor) {
    check(closed === 1 && torLine.up,"unchanged Tor");
    peer.close();
    check(closed === 2,"new carrier ended on request");
  }
  endGuests();
}
const script = [
  'const env = {}, $ = id => document.getElementById(id), utf8 = new TextEncoder();',
  'let done; const homes = new Map([[1,{tab:1}],[2,{tab:2}]]), view = () => utf8.encode("fn app(state: u64, event: u64) -> u64 { state + event }");',
  `const stopped = false, vault = null, text = new TextDecoder(), random = n => crypto.getRandomValues(new Uint8Array(n));
   const everySecond = () => () => {};
   const routes = [], peerOrders = [];
   let order;
   const decoded = () => order;
   function call(name,...args) {
     if (name === "app_dialer_open") return 1;
     if (name === "app_dialer") { order = ["dial 1","start 1","up 1","drop 1","drop 1"][args[1]]; return args[1] === 3 ? 0 : -1; }
     if (name === "app_peers" && args[2] === 8) routes.push(!!args[3]);
     if (name.startsWith("app_peers")) return 1;
     return done(...args);
   }`,
  // The generation bridge installs host callbacks as soon as it loads.
  read("web/native/js/bridge.js").split("// Live generations")[1]?.replace(/^.*\n/,""),
  ...["native/js/ciphers_stand","native/js/integration","native/js/assets","static/embedded","static/guest","static/crypto","static/tor","static/peers"].map(name => read("web/"+name+".js")),
  exercise.toString(),
  'window.checkAssets = () => exercise(JSON.parse($("assets").textContent));'
].join("\n");
const digest = createHash("sha256").update(script).digest("base64");
const dir = mkdtempSync(require("node:os").tmpdir()+"/arterial-assets-");
drive("desktop assets",async browser => {
  const data = JSON.stringify({next:candidate,wrongType:gzipSync(wrong).toString("base64")});
  writeFileSync(dir+"/test.html",`<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-${digest}' 'wasm-unsafe-eval'; worker-src blob:"><style>body {color: blue}</style><body><div id="access"><button>Settings</button></div>${tags.join("")}<script type="application/json" id="desktopAdapter">{"version":1,"features":[]}</script><script type="application/json" id="assets">${data}</script><script type="module">${script}</script>`);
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
