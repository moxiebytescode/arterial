// Production stream reader, with controlled time, Tor events and one accepted
// header. The Blood tests cover the grammar and check-tor-generation --onion
// exercises both Wasm modules on the private network.
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const source = readFileSync("web/static/tor.js","utf8");
const onion = "a".repeat(56)+".onion";
const head = "HTTP/1.0 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\n";
const utf8 = new TextEncoder(), text = new TextDecoder();
const parse = (name,bytes) => name === "app_native_onion_size" && text.decode(bytes) === head ? 2 : 0;
let timeout, closed = 0, next = 0n, request;
const reader = Function("$","releaseSite","utf8","call","setTimeout","clearTimeout",
  "const stopped = false;\n"+source+"\nreturn torReleaseReader;")(
  () => null,{onion},utf8,parse,f => { timeout = f; },() => { timeout = null; }
)((name,id,data) => {
  if (name === "tor_connect") {
    assert.equal(text.decode(id),onion);
    assert.equal(data,80);
    return ++next;
  }
  if (name === "tor_close") { closed++; return; }
  assert.equal(name,"tor_send");
  request = text.decode(data);
  return true;
});
const send = (kind,data = "") => assert(reader.receive(kind,next,utf8.encode(data)));
async function test() {
  for (const args of [[onion,"../desktop.txt",2],["host","desktop.txt",2],[onion,"desktop.txt",2049],[onion,"desktop.wasm",0]])
    await assert.rejects(reader.read(...args));
  assert.equal(next,0n);
  for (const cut of ["short","extra","failed","timeout","abort","lost","redirect","long","valid"]) {
    const controller = new AbortController();
    const bytes = reader.read(onion,"desktop.txt",2,controller.signal);
    assert(!reader.receive(6,next,new Uint8Array()));
    assert(!reader.receive(2,next+1n,new Uint8Array()));
    send(1);
    assert.equal(request,"GET /desktop.txt HTTP/1.0\r\nHost: "+onion+"\r\nConnection: close\r\n\r\n");
    send(7);
    if (cut === "redirect") send(2,head.replace("200 OK","302 Found"));
    else if (cut === "long") send(2,"x".repeat(128));
    else {
      for (const c of head.slice(0,-1)) send(2,c);
      send(2,"\na");
      if (cut !== "short") send(2,"b");
      if (cut === "extra") send(2,"c");
      if (cut === "failed") send(4);
      if (cut === "timeout") timeout();
      if (cut === "abort") controller.abort();
      if (cut === "lost") reader.cancel();
    }
    send(3);
    send(7);
    if (cut === "valid") assert.deepEqual(await bytes,utf8.encode("ab"));
    else await assert.rejects(bytes,{name:["extra","redirect","long"].includes(cut) ? "DataError" :
      ["lost","abort"].includes(cut) ? "AbortError" : "NetworkError"},cut);
    assert.equal(timeout,null);
    assert.equal(BigInt(closed),next);
  }
  console.log("Onion release stream isolation and cancellation passed");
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
    ${read("web/static/updates.js")}
    ${read("web/native/js/desktop_release.js")}
    torClient = client;
    torLine = newTorLine(null);
    return {
      check:() => checkDesktopUpdate(null,"automatic"),
      pair:control => pairTransport({control,active:() => true,note() {}},true,null,null,null,true)
    };
  `)(() => ({}),() => utf8.encode("test"),text,() => 1,env,{locks},{onion,desktopKey:"desktop"},client,name => events.push(name));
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
  console.log("Onion desktop availability and lock cancellation passed");
}
scheduling().catch(error => { console.error(error); process.exitCode = 1; });
