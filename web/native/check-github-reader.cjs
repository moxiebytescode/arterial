// Real adapter with a controlled Wasm boundary and clock. A GitHub event
// carries either one verified answer or a failure, never raw stream bytes.
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const source = readFileSync("web/static/tor.js","utf8");
const utf8 = new TextEncoder(), text = new TextDecoder();
const api = "https://api.github.com/repos/sustanza/arterial/releases/";
const raw = "https://raw.githubusercontent.com/sustanza/arterial/refs/tags/arterial-assets-";
const pages = "https://sustanza.github.io/arterial/updates/";
const site = {url:"github",desktopKey:"desktop"};
let timeout, closed = 0, next = 0n, request;
const reader = Function("$","releaseSite","utf8","random","setTimeout","clearTimeout",
  "const stopped = false;\n"+source+"\nreturn torReleaseReader;")(
  () => null,site,utf8,n => new Uint8Array(n),f => { timeout = f; },() => { timeout = null; }
)((name,id,most,seed) => {
  if (name === "tor_github") {
    request = [text.decode(id),most];
    assert.equal(seed.length,32);
    return ++next;
  }
  assert.equal(name,"tor_close");
  assert.equal(id,next);
  closed++;
});
async function test() {
  for (const url of [api+"../latest",api+"assets/0",api+"assets/1?x",api+"latest\n",
       raw+"1/private.txt",raw+"2/desktop.assets/..",api.replace("github.com","github.com.evil")+"latest"])
    await assert.rejects(reader.read(url,2),{name:"DataError"});
  await assert.rejects(reader.read(api+"latest",1048577),{name:"DataError"});
  await assert.rejects(reader.read(raw+"1/desktop.txt",2049),{name:"DataError"});
  await assert.rejects(reader.read(api+"latest",2,AbortSignal.abort()),{name:"AbortError"});
  await assert.rejects(reader.read(pages+"desktop.txt",2),{name:"DataError"});
  site.url = pages;
  for (const url of [api+"latest",raw+"1/desktop.wasm",pages+"scenes.txt",pages+"desktop.txt?token",
       pages+"desktop.txt/..",pages+"../desktop.wasm",pages.replace("io/","io.evil/")+"desktop.assets"])
    await assert.rejects(reader.read(url,2),{name:"DataError"});
  await assert.rejects(reader.read(pages+"desktop.txt",2049),{name:"DataError"});
  site.url = "other";
  await assert.rejects(reader.read(api+"latest",2),{name:"DataError"});
  site.url = "github";
  assert.equal(next,0n);
  for (const cut of ["extra","failed","timeout","abort","lost","invalid","redirect","missing","valid"]) {
    const controller = new AbortController();
    const url = cut === "redirect" ? api+"assets/3" : cut === "valid" ? raw+"9/desktop.assets" : api+"latest";
    const result = reader.read(url,2,controller.signal);
    assert.deepEqual(request,[url,2]);
    await assert.rejects(reader.read(url,2));
    assert(!reader.receive(6,next,new Uint8Array()));
    assert(!reader.receive(2,next+1n,new Uint8Array()));
    assert(reader.receive(200,next-1n,new Uint8Array()));
    const status = {failed:10,invalid:11,redirect:302,missing:404}[cut] ?? 200;
    const bytes = utf8.encode(cut === "extra" ? "abc" : status === 200 ? "ab" : "");
    if (cut === "timeout") timeout();
    if (cut === "abort") controller.abort();
    if (cut === "lost") reader.cancel();
    assert(reader.receive(status,next,bytes));
    if (["valid","missing","redirect"].includes(cut)) assert.deepEqual(await result,{status,bytes});
    else await assert.rejects(result,{name:["extra","invalid"].includes(cut) ? "DataError" :
      ["lost","abort"].includes(cut) ? "AbortError" : "NetworkError"},cut);
    assert.equal(timeout,null);
    assert.equal(BigInt(closed),next);
  }
  site.url = pages;
  for (const name of ["desktop.txt","desktop.assets","desktop.wasm"]) {
    const result = reader.read(pages+name,2);
    assert.deepEqual(request,[pages+name,2]);
    assert(reader.receive(200,next,utf8.encode("ok")));
    assert.deepEqual(await result,{status:200,bytes:utf8.encode("ok")});
  }
  console.log("GitHub release isolation and cancellation passed");
}
test().catch(error => { console.error(error); process.exitCode = 1; });

// Exercise the real line and pairing callbacks without opening a connection.
// The lock owner stays active until after the queued check has returned.
async function scheduling() {
  const read = path => readFileSync(path,"utf8");
  const env = {}, events = [];
  let pause, ready, queued, exclusive = false;
  const locks = {request(_key,options) {
    assert(exclusive);
    queued = options.signal;
    return new Promise((_,reject) => queued?.addEventListener("abort",() => reject(queued.reason)));
  }};
  const client = (_network,_carrier,changed,_heard,paused) => {
    ready = changed;
    pause = paused;
    return {invite:() => 1n,endInvite() {},readRelease() { events.push("read"); }};
  };
  const page = Function("$","asBytes","text","call","env","navigator","releaseSite","client","act",`
    const front = {tor:true}, stopped = false, vault = {}, utf8 = new TextEncoder();
    ${source}
    ${read("web/static/device.js")}
    ${read("web/native/js/ciphers_stand.js")}
    ${read("web/static/updates.js")}
    ${read("web/native/js/desktop_release.js")}
    torClient = client;
    torLine = newTorLine(null);
    return {
      check:() => checkDesktopUpdate(null,"automatic"),
      pair:control => pairTransport({control,active:() => true,note() {}},true,null,null,null,true)
    };
  `)(() => ({}),() => utf8.encode("test"),text,() => 1,env,{locks},{url:"github",desktopKey:"desktop"},client,name => events.push(name));
  ready(true);
  for (const block of ["carrier","invite","both"]) {
    for (const cancel of [false,true]) {
      events.length = 0;
      const pairing = new AbortController();
      if (block !== "carrier") await page.pair(pairing);
      if (block !== "invite") pause(true);
      assert.equal((await page.check()).status,"connecting");
      if (cancel) env.host_desktop_fetch(8);
      if (block !== "invite") pause(false);
      if (block === "both") { await Promise.resolve(); assert.deepEqual(events,[]); }
      pairing.abort();
      await Promise.resolve();
      assert.deepEqual(events,cancel ? [] : ["update-connected"],block);
      pause(false);
      await Promise.resolve();
      assert.equal(events.length,cancel ? 0 : 1);
    }
  }
  // Readiness can change again before the queued callback gets its turn.
  pause(true);
  await page.check();
  pause(false);
  pause(true);
  await Promise.resolve();
  assert.deepEqual(events,[]);
  pause(false);
  pause(false);
  await Promise.resolve();
  assert.deepEqual(events,["update-connected"]);
  events.length = 0;
  for (const cancel of ["disconnect","opt out","pause","pairing"]) {
    exclusive = true;
    const check = page.check();
    assert(queued && !queued.aborted,"queued request needs an abort signal");
    const pairing = new AbortController();
    if (cancel === "pairing") await page.pair(pairing);
    else if (cancel === "disconnect") ready(false);
    else if (cancel === "pause") pause(true);
    else env.host_desktop_fetch(8);
    assert(queued.aborted,cancel);
    assert.equal((await check).status,"cancelled");
    assert(exclusive);
    exclusive = false;
    pairing.abort();
    ready(true);
  }
  assert.deepEqual(events,[]);
  console.log("GitHub desktop availability and lock cancellation passed");
}
scheduling().catch(error => { console.error(error); process.exitCode = 1; });

// Check the packaged provider too. A refused URL cannot even borrow a
// client handle. The only network import remains the entry relay.
if (process.argv[2]) {
  const binary = readFileSync(process.argv[2]);
  const roots = JSON.parse(/GITHUB_ROOTS: str = (".*")/.exec(readFileSync("tor/github_roots.blood","utf8"))[1]);
  assert(roots.includes("BEGIN CERTIFICATE") && binary.includes(roots),"missing TLS trust anchors");
  const module0 = new WebAssembly.Module(binary);
  const unexpected = () => assert.fail("unexpected host effect");
  const env = {host_event:unexpected,host_relay:unexpected,host_stamp:unexpected,host_save_stamp:unexpected};
  const wasm = new WebAssembly.Instance(module0,{env}).exports;
  wasm.__wasm_call_ctors?.();
  const p = wasm.blood_alloc(512,16);
  for (const url of [pages+"../desktop.assets",pages+"index.html",api+"assets/-1",raw+"1/../desktop.txt"]) {
    const bytes = utf8.encode(url);
    new Uint8Array(wasm.memory.buffer,p,bytes.length).set(bytes);
    assert.equal(wasm.tor_github(0n,p,bytes.length,2,p+256,32,1n),0n);
  }
  wasm.blood_free(p,512);
  console.log("Packaged Tor provider rejects out-of-scope URLs without host effects");
}
