// What passkey.js does with a browser of stand-ins: what it asks, what it reports, and that no secret stays. The real
// browser has example/check.
//   node --test pkg/passkey/passkey_test.js      PASSKEY names a copy of passkey.js
const assert = require("node:assert/strict"), {test} = require("node:test"), fs = require("node:fs"), vm = require("node:vm"), path = require("node:path");
const source = fs.readFileSync(process.env.PASSKEY || path.join(__dirname,"passkey.js"),"utf8");
const rest = () => new Promise(done => setTimeout(done,5));
const utf8 = new TextEncoder(), plain = value => JSON.parse(JSON.stringify(value,(_,x) => ArrayBuffer.isView(x) ? [...x] : x));

// `ordered(number, what)` stands for the Blood code, and runs when an event comes.
function page({change = {},ordered = () => {}} = {}) {
  const asked = [], heard = [], timers = [], adopted = [], forgotten = [], memory = new WebAssembly.Memory({initial:3});
  const wait = what => options => new Promise((ok,no) => asked.push({what,...options,ok,no}));
  const g = vm.createContext({
    TextEncoder,TextDecoder,DOMException,Uint8Array,AbortController,JSON,isSecureContext:true,location:{protocol:"https:",hostname:"garden.example"},
    crypto:{getRandomValues(part) { if (part.length > 65536) throw new DOMException("","QuotaExceededError"); return part.fill(3); }},setTimeout:(run,ms) => timers.push({run,ms}),
    navigator:{credentials:{create:wait("create"),get:wait("get")}},PublicKeyCredential:{getClientCapabilities:async () => ({"extension:prf":true})},...change
  });
  const crypt = {adopt:async secret => { adopted.push([...secret]); await null; secret.fill(0); return 44n; },forget:key => forgotten.push(key)};
  let inside = false;
  const made = vm.runInContext(source.replace(/^if \(typeof module.*$/m,"") + ";passkey",g)(() => memory,(number,what,bytes) => {
    assert(!inside,"an event came during an order");
    heard.push([Number(number),what,what === 2 ? [...bytes] : Buffer.from(bytes).toString()]);
    ordered(number,what,order);
  },crypt);
  function order(what, about = 0n, wish = null) {
    const bytes = wish ? utf8.encode(JSON.stringify(wish)) : new Uint8Array();
    new Uint8Array(memory.buffer).set(bytes,8);
    inside = true;
    try { return made.imports.host_passkey_order(what,about,8,bytes.length); } finally { inside = false; }
  }
  return {asked,heard,timers,adopted,forgotten,memory,made,order};
}
const WISH = {app:"Notes",user:[3],name:"Ada",challenge:[7],timeout:60000,salt:[4],keys:[[5,6]]};
const key = ({secret = new Uint8Array(32).fill(9).buffer,flags = 5,prf = {enabled:true},rk = true} = {}) => {
  const data = new Uint8Array(37).fill(0);
  data[32] = flags;
  const result = {prf:{...prf,...(secret ? {results:{first:secret}} : {})},...(rk === null ? {} : {credProps:{rk}})};
  return {rawId:Uint8Array.of(1,2).buffer,response:{getAuthenticatorData:() => data.buffer,authenticatorData:data.buffer},getClientExtensionResults:() => result};
};

test("a new key is asked for during the order, with everything that keeps a profile safe", async () => {
  const p = page(), n = p.order(2,0n,WISH);
  assert.equal(p.asked.length,1);
  const {what,publicKey} = p.asked[0];
  assert.equal(what,"create");
  assert.deepEqual(plain(publicKey),{rp:{name:"Notes"},user:{id:[3],name:"Ada",displayName:"Ada"},challenge:[7],timeout:60000,attestation:"none",
    pubKeyCredParams:[{type:"public-key",alg:-7},{type:"public-key",alg:-257}],
    authenticatorSelection:{residentKey:"required",requireResidentKey:true,userVerification:"required"},
    excludeCredentials:[{type:"public-key",id:[5,6]}],extensions:{prf:{eval:{first:[4]}},credProps:true}});
  p.asked[0].ok(key());
  await rest();
  assert.deepEqual(p.heard,[[Number(n),2,[5,1,1,32,1,2]]]);
});

test("a key is asked for by its ID or by none", async () => {
  const p = page();
  p.order(3,0n,WISH);
  p.order(3,0n,{...WISH,keys:[]});
  assert.deepEqual(plain(p.asked.map(({what,publicKey}) => [what,publicKey])),[
    ["get",{challenge:[7],timeout:60000,userVerification:"required",allowCredentials:[{type:"public-key",id:[5,6]}],extensions:{prf:{eval:{first:[4]}}}}],
    ["get",{challenge:[7],timeout:60000,userVerification:"required",allowCredentials:[],extensions:{prf:{eval:{first:[4]}}}}]]);
  p.asked[0].ok(key({prf:{},rk:null,flags:1}));
  p.asked[1].ok(key({secret:null,rk:false}));
  await rest();
  assert.deepEqual(p.heard.map(line => line.slice(1)),[[2,[1,0,2,32,1,2]],[2,[5,1,0,0,1,2]]]);
});

test("a secret becomes a key if Blood says so, and is cleared in every case", async () => {
  const good = new Uint8Array(32).fill(9), left = new Uint8Array(32).fill(9), view = new Uint8Array(40).fill(9);
  const p = page({ordered:(number,what,order) => { if (what === 2 && number === 1n) order(6,number); }});
  for (const secret of [good.buffer,left.buffer,view.subarray(4,36)]) {
    p.order(3,0n,WISH);
    p.asked.at(-1).ok(key({secret}));
    await rest();
  }
  assert.deepEqual(p.adopted,[Array(32).fill(9)]);
  assert.deepEqual(p.heard.filter(line => line[1] === 3).map(line => line[2]),["44"]);
  assert(![good,left,view.subarray(4,36)].some(bytes => bytes.some(x => x)),"a secret stays");
  assert(!JSON.stringify(p.heard).includes("9,9"),"a secret was told");
  // It is used up, and nobody can ask for it later.
  p.order(6,1n);
  await rest();
  assert.equal(p.heard.at(-1)[1],5);
  p.order(7,44n);
  assert.deepEqual(p.forgotten,[44n]);
});

test("a request is taken back by its number, and an error has the name that the browser gave it", async () => {
  const p = page(), first = p.order(2,0n,WISH), second = p.order(3,0n,WISH);
  assert.equal(p.order(5,first),0n);
  p.order(5,999n);
  assert.deepEqual(p.asked.map(({signal}) => signal.aborted),[true,false]);
  p.asked[1].no(new DOMException("","NotAllowedError"));
  await rest();
  assert.deepEqual(p.heard,[[Number(second),5,"NotAllowedError"]]);
  const q = page({change:{navigator:{credentials:{get() { throw new DOMException("","SecurityError"); }}}}});
  q.order(3,0n,WISH);
  assert.deepEqual(q.heard,[]);
  await rest();
  assert.deepEqual(q.heard,[[1,5,"SecurityError"]]);
});

test("a clock, random bytes and numbers that never come again", async () => {
  const p = page(), n = p.order(4,10000n), m = p.order(4,5n);
  assert(m > n && n > 0n);
  assert.deepEqual(p.timers.map(t => t.ms),[10000,5]);
  assert.deepEqual(p.heard,[]);
  p.timers[0].run();
  await rest();
  assert.deepEqual(p.heard,[[Number(n),4,""]]);
  p.made.imports.host_passkey_random(100,3);
  assert.deepEqual([...new Uint8Array(p.memory.buffer,99,5)],[0,3,3,3,0]);
  // More than the browser gives at once.
  p.made.imports.host_passkey_random(1,150000);
  const drawn = new Uint8Array(p.memory.buffer,0,150002);
  assert(drawn[0] === 0 && drawn[150001] === 0 && drawn.subarray(1,150001).every(x => x === 3));
});

test("the page says what it is, also where there are no passkeys", async () => {
  for (const [change,said] of [[{},"true\ntrue\ntrue\nhttps:\ngarden.example"],[{PublicKeyCredential:{}},"true\ntrue\n\nhttps:\ngarden.example"],
    [{PublicKeyCredential:{getClientCapabilities:async () => ({"extension:prf":false})}},"true\ntrue\nfalse\nhttps:\ngarden.example"],
    [{PublicKeyCredential:undefined,isSecureContext:false},"false\nfalse\n\nhttps:\ngarden.example"],[{navigator:{}},"true\nfalse\n\nhttps:\ngarden.example"]]) {
    const p = page({change});
    p.order(1);
    await rest();
    assert.deepEqual(p.heard,[[1,1,said]]);
  }
});
