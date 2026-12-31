// web/static/passkey.js with a browser of stand-ins, whose prompts end when the test says so.
const assert = require("node:assert"), {test} = require("node:test"), fs = require("node:fs"), vm = require("node:vm"), path = require("node:path");
const source = fs.readFileSync(process.env.PASSKEY || path.join(__dirname,"../../static/passkey.js"),"utf8");
const rest = () => new Promise(done => setTimeout(done,2));
const plain = value => JSON.parse(JSON.stringify(value));
Uint8Array.prototype.toHex ??= function() { return Buffer.from(this).toString("hex"); };

// `obeys`: the browser ends a request that is taken back. No standard makes it do so at once.
function page(obeys = false) {
  const asked = [], timers = new Map(), problems = [];
  let n = 0;
  const wait = what => ({signal,publicKey}) => new Promise((ok,no) => {
    asked.push({what,signal,publicKey,ok,no});
    if (obeys) signal?.addEventListener("abort",() => no(new DOMException("","AbortError")));
  });
  const g = vm.createContext({
    utf8:new TextEncoder(),location:{origin:"https://garden.example"},random:size => new Uint8Array(size),ciphers:{adopt:async () => 1n},DOMException,Uint8Array,
    navigator:{credentials:{create:wait("create"),get:wait("get")}},
    setTimeout(run,ms,...args) { timers.set(++n,{ms,run:() => run(...args)}); return n; },clearTimeout: id => timers.delete(id),
    call(name,...args) { if (name === "app_key_problem") problems.push(new TextDecoder().decode(args[0])); return name === "app_passkey_ready"; },
    refusal:() => Error("refused")
  });
  vm.runInContext(source,g);
  return Object.assign(g,{asked,timers,problems,pass() { for (const [id,{run}] of [...timers]) { timers.delete(id); run(); } }});
}
const key = (id, secret = true, enabled = true) => ({id,rawId:new Uint8Array(4).fill(1).buffer,
  response:{getAuthenticatorData:() => new Uint8Array(37),authenticatorData:new Uint8Array(37)},
  getClientExtensionResults:() => ({prf:{enabled,...(secret ? {results:{first:new Uint8Array(32).buffer}} : {})},credProps:{rk:true}})});

test("both requests begin with the signal, the first of them during the call, and only the second is announced", async () => {
  const g = page(), steps = [], {signal} = new AbortController();
  const done = g.askKey(true,false,[],{signal,tell:step => steps.push(step)});
  assert.deepEqual(g.asked.map(a => a.what),["create"]);
  g.asked[0].ok(key("a",false));
  await rest();
  assert.deepEqual(g.asked.map(a => [a.what,a.signal === signal]),[["create",true],["get",true]]);
  assert.deepEqual(steps,["Again"]);
  g.asked[1].ok(key("a"));
  assert.equal((await done).id.length,4);
  assert.deepEqual([steps,g.timers.size],[["Again"],0]);
});

test("one request is enough when the new key gives its secret, and a saved key is only asked for", async () => {
  for (const make of [true,false]) {
    const g = page(), steps = [], done = g.askKey(make,false,[],{signal:new AbortController().signal,tell:step => steps.push(step)});
    g.asked[0].ok(key("a"));
    await done;
    assert.deepEqual([g.asked.map(a => a.what),steps],[[make ? "create" : "get"],[]]);
  }
});

test("ten seconds count from each request, and end nothing", async () => {
  const g = page(), steps = [];
  g.askKey(true,false,[],{signal:new AbortController().signal,tell:step => steps.push(step)});
  assert.deepEqual([...g.timers.values()].map(t => t.ms),[10000]);
  g.pass();
  assert.deepEqual([steps,g.timers.size,g.asked[0].signal.aborted],[["Slow"],0,false]);
  g.asked[0].ok(key("a",false));
  await rest();
  assert.deepEqual([...g.timers.values()].map(t => t.ms),[10000]);
  g.pass();
  assert.deepEqual(steps,["Slow","Again","Slow"]);
});

test("whoever left hears nothing more and is not asked a second time",{timeout:3000},async () => {
  const g = page(), steps = [], wait = new AbortController();
  const done = g.askKey(true,false,[],{signal:wait.signal,tell:step => steps.push(step)});
  wait.abort();
  assert.equal(g.timers.size,0);
  g.asked[0].ok(key("a",false));
  await assert.rejects(done);
  assert.deepEqual([g.asked.length,steps,g.timers.size],[1,[],0]);
  // Unlock keys looks for the known keys first.
  await assert.rejects(g.askKey(true,true,[],{signal:wait.signal,tell:step => steps.push(step)}));
  assert.equal(g.asked.length,1);
  const h = page(true), two = new AbortController(), ended = h.askKey(false,false,[],{signal:two.signal});
  two.abort();
  await assert.rejects(ended,{message:"refused"});
  assert.deepEqual(h.problems,["AbortError"]);
});

test("a refusal and a key without encryption are said as before, also on a page that hears no steps", async () => {
  for (const more of [[],[false,[],{signal:new AbortController().signal,tell() {}}]]) {
    const g = page(), no = g.askKey(true,...more);
    g.asked[0].no(new DOMException("","NotAllowedError"));
    await assert.rejects(no,{message:"refused"});
    const old = g.askKey(true,...more);
    g.asked[1].ok(key("a",false,false));
    await assert.rejects(old,{message:"refused"});
    assert.deepEqual([plain(g.problems),g.asked.length,g.timers.size],[["NotAllowedError",""],2,0]);
  }
  const g = page(), done = g.askKey(true);
  g.asked[0].ok(key("a",false));
  await rest();
  g.asked[1].ok(key("a"));
  await done;
});
