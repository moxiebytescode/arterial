// What the page does with a passkey as it ships, in Node: web/static/passkey.js, both packages and the Wasm module of the
// page, with a browser of stand-ins whose prompts end when the check says so. Then copies with one fault each that this
// has to catch.
//   node web/passkeys_check.mjs [APP.wasm]      Run web/native/bundle first.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const read = name => readFileSync(new URL(name,import.meta.url),"utf8");
const module = new WebAssembly.Module(readFileSync(process.argv[2] ?? new URL("../build/native/app.wasm",import.meta.url)));
const lend = read("host/host.js").match(/function lend\([^]*?\n}/)[0];
const source = [read("../pkg/webcrypto/webcrypto.js"),read("../pkg/passkey/passkey.js"),lend,read("static/ciphers.js"),read("static/passkey.js")].join("\n").replace(/^if \(typeof module.*$/gm,"");
const rest = () => new Promise(done => setTimeout(done,5));

// `obeys`: the browser ends a request that is taken back. No standard makes it do so at once.
async function page(change, obeys = false) {
  const asked = [], timers = [];
  const wait = what => ({signal,publicKey}) => new Promise((ok,no) => {
    asked.push({what,signal,publicKey,ok,no});
    if (obeys) signal.addEventListener("abort",() => no(new DOMException("","AbortError")));
  });
  const g = vm.createContext({
    TextEncoder,TextDecoder,DOMException,Uint8Array,ArrayBuffer,AbortController,WebAssembly,crypto,isSecureContext:true,
    location:{origin:"https://garden.example",protocol:"https:",hostname:"garden.example"},
    navigator:{credentials:{create:wait("create"),get:wait("get")}},PublicKeyCredential:{},setTimeout:(run,ms) => timers.push({run,ms})
  });
  vm.runInContext(`const utf8 = new TextEncoder(), text = new TextDecoder(), empty = new Uint8Array(), env = {};\n${change(source)}
    Object.assign(globalThis,{askKey,supportsPasskeys,startCiphers,crypt});`,g);
  await g.startCiphers(module);
  return Object.assign(g,{asked,timers,pass() { for (const {run} of timers.splice(0)) run(); }});
}
const secret = () => new Uint8Array(32).fill(9).buffer;
const key = (id, made = secret(), {enabled = true,flags = 5} = {}) => {
  const data = new Uint8Array(37);
  data[32] = flags;
  const said = {prf:{enabled,...(made ? {results:{first:made}} : {})},credProps:{rk:true}};
  return {id:String(id),rawId:new Uint8Array(4).fill(id).buffer,response:{getAuthenticatorData:() => data.buffer,authenticatorData:data.buffer},getClientExtensionResults:() => said};
};
const waiting = () => { const steps = [], control = new AbortController(); return {steps,control,more:{signal:control.signal,tell:step => steps.push(step)}}; };

const checks = {
  async "both requests can be taken back, the first begins during the call, and only the second is announced"(make) {
    const g = await make(), {steps,more} = waiting();
    const done = g.askKey(true,false,[Uint8Array.of(1,2)],more);
    assert.deepEqual(g.asked.map(a => a.what),["create"]);
    const {publicKey} = g.asked[0];
    assert.equal(new TextDecoder().decode(publicKey.extensions.prf.eval.first),"Arterial local encryption v1/https://garden.example");
    assert.equal(publicKey.excludeCredentials.map(({id}) => id.join()).join(";"),"1,2");
    assert.match(publicKey.user.name,/^Arterial [0-9a-f]{8}$/);
    const made = secret();
    g.asked[0].ok(key(1,null));
    await rest();
    assert.deepEqual(g.asked.map(a => a.what),["create","get"]);
    assert.deepEqual([...g.asked[1].publicKey.allowCredentials[0].id],[1,1,1,1]);
    assert.deepEqual(steps,["Again"]);
    g.asked[1].ok(key(1,made));
    const {id,material} = await done;
    assert.deepEqual([[...id],steps],[[1,1,1,1],["Again"]]);
    assert(new Uint8Array(made).every(x => !x),"the secret stays");
    await g.crypt("wrap key",{key:material,salt:Uint8Array.of(1),about:Uint8Array.of(2)});
  },
  async "one request is enough when the new key gives its secret, and a saved key is only asked for"(make) {
    for (const create of [true,false]) {
      const g = await make(), {steps,more} = waiting(), done = g.askKey(create,false,[],more);
      g.asked[0].ok(key(1));
      await done;
      assert.deepEqual([g.asked.map(a => a.what),steps],[[create ? "create" : "get"],[]]);
    }
  },
  async "ten seconds count from each request, and end nothing"(make) {
    const g = await make(), {steps,more} = waiting();
    g.askKey(true,false,[],more);
    assert.deepEqual(g.timers.map(t => t.ms),[10000]);
    g.pass();
    await rest();
    assert.deepEqual([steps,g.asked[0].signal.aborted],[["Slow"],false]);
    g.asked[0].ok(key(1,null));
    await rest();
    assert.deepEqual(g.timers.map(t => t.ms),[10000]);
    g.pass();
    await rest();
    assert.deepEqual(steps,["Slow","Again","Slow"]);
  },
  async "whoever left hears nothing more and is not asked a second time"(make) {
    for (const obeys of [false,true]) {
      const g = await make(obeys), {steps,control,more} = waiting(), done = g.askKey(true,false,[],more);
      const ended = assert.rejects(done,{message:/^No key was used/});
      control.abort();
      assert.equal(g.asked[0].signal.aborted,true);
      // The browser may never end it.
      await Promise.race([ended,rest().then(() => { throw Error("still waiting"); })]);
      g.asked[0].ok(key(1,null));
      g.pass();
      await rest();
      assert.deepEqual([g.asked.length,steps],[1,[]]);
      // Unlock keys looks for the known keys first.
      const barred = assert.rejects(g.askKey(true,true,[],more));
      assert.equal(g.asked.length,1,"whoever left is asked again");
      await barred;
      // The next try is not in its way.
      const again = g.askKey(false);
      g.asked[1].ok(key(2));
      assert.deepEqual([...(await again).id],[2,2,2,2]);
    }
  },
  async "a refusal, a key without encryption and one that did not check the person are said, also on a page that hears no steps"(make) {
    for (const more of [[],[false,[],waiting().more]]) {
      const g = await make(), no = async (answer,message) => {
        const done = g.askKey(true,...more);
        answer(g.asked.at(-1));
        await assert.rejects(done,{message});
      };
      await no(a => a.no(new DOMException("","NotAllowedError")),/^No key was used/);
      await no(a => a.no(new DOMException("","InvalidStateError")),/already opens a profile/);
      await no(a => a.ok(key(1,null,{enabled:false})),/hmac-secret.*choose a password/);
      await no(a => a.ok(key(1,secret(),{flags:1})),/hmac-secret/);
      assert.equal(g.asked.length,4);
    }
    const g = await make(), done = g.askKey(true);
    g.asked[0].ok(key(1,null));
    await rest();
    g.asked[1].ok(key(2));
    await assert.rejects(done,{message:"Use the key you just added."});
  },
  async "the gate learns whether to offer it"(make) {
    const g = await make();
    // Both hear it at once.
    const heard = [], first = g.supportsPasskeys();
    for (const look of [first,g.supportsPasskeys()]) look.then(able => heard.push(able));
    await first;
    await rest();
    assert.deepEqual(heard,[true,true],"who heard whether it can");
    g.PublicKeyCredential.getClientCapabilities = async () => ({"extension:prf":false});
    assert.equal(await g.supportsPasskeys(),false);
    // A key would be made and could then open nothing.
    for (const missing of ["HKDF","AES-GCM"]) {
      const lacks = await make();
      lacks.crypto = {getRandomValues:bytes => crypto.getRandomValues(bytes),subtle:new Proxy(crypto.subtle,{get:(subtle,name) => (...args) =>
        args.some(arg => (arg?.name ?? arg) === missing) ? Promise.reject(new DOMException("","NotSupportedError")) : subtle[name](...args)})};
      assert.equal(await lacks.supportsPasskeys(),false,missing);
    }
  },
};
const failing = async change => {
  const failed = [];
  await Promise.all(Object.entries(checks).map(async ([name,check]) => { try { await Promise.race([check(obeys => page(change,obeys)),new Promise((_,no) => setTimeout(no,5000,Error("no answer came")))]); } catch (error) { failed.push([name,error]); } }));
  return failed;
};
for (const [name,error] of await failing(text => text)) { console.error(name,error); process.exitCode = 1; }
// What is wrong, the check that has to notice, and what to replace by what.
const faults = [
  ["the browser is asked after the press","both requests",["=> new Promise((done,fail) => {\n  signal","=> new Promise(async (done,fail) => {\n  signal"],["  askKeys(\"ask\",","  await null;\n  askKeys(\"ask\","]],
  ["nobody can leave","whoever left",["if (askKeys(\"leave\",at)) keyTold();",""]],
  ["whoever left is asked at all","whoever left",["  signal?.throwIfAborted();\n",""]],
  ["a second request that nobody hears of","both requests",["return tell?.(news);","return;"]],
  ["the known keys are forgotten","both requests",["exclude.map(id => [...id])","[]"]],
  ["another address","both requests",["utf8.encode(location.origin)","utf8.encode(location.hostname)"]],
  ["a second look that nobody answers","the gate learns",["keysAble ??= ",""]],
  ["a key that can open nothing is offered","the gate learns",["able && !await lacking(\"HKDF\",\"AES-GCM\")","able"]],
  ["the reason is lost","a refusal",["fail(Error(Refused.words))","fail(Error())"]],
];
await Promise.all(faults.map(async ([what,where,...swaps]) => {
  const found = await failing(text => swaps.reduce((text,[from,to]) => { if (text.split(from).length !== 2) { console.error("nothing to break: " + from); process.exit(1); } return text.replace(from,() => to); },text));
  const [,error] = found.find(([name]) => name.startsWith(where)) ?? [];
  // A wait that ran out, or a check that broke, shows nothing.
  if (error?.code !== "ERR_ASSERTION") { console.error((error ? "caught for another reason: " : "NOT CAUGHT: ") + what,error ?? ""); process.exitCode = 1; }
}));
if (!process.exitCode) console.log(`passkeys: ${Object.keys(checks).length} checks pass, and ${faults.length} faults are caught`);
