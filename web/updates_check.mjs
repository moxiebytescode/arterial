// Run under Node or in a module script in a browser, with only fetch and the open profile standing in.
const source = typeof document === "undefined"
  ? (await import("node:fs")).readFileSync(new URL("static/updates.js",import.meta.url),"utf8") +
    (await import("node:fs")).readFileSync(new URL("native/js/ciphers_stand.js",import.meta.url),"utf8")
  : document.getElementById("source").textContent;
if (typeof document === "undefined") {
  globalThis.crypto ??= (await import("node:crypto")).webcrypto;
  Uint8Array.fromBase64 ??= s => new Uint8Array(Buffer.from(s,"base64"));
}
const api = "https://api.github.com/repos/sustanza/arterial/releases/";
const raw = "https://raw.githubusercontent.com/sustanza/arterial/refs/tags/arterial-assets-17/";
const good = {id:17,draft:false,prerelease:false,assets:[{name:"scenes.txt",id:71,size:3,state:"uploaded",url:"https://invalid.example/x"}]};
const assert = (ok,why) => { if (!ok) throw Error(why); };
async function refused(work) {
  try { await work(); } catch { return; }
  throw Error("accepted forbidden request");
}
async function run(code) {
  let now = 1000, calls = [], answer, front = {tor:false};
  const fetch = async (url,options) => {
    calls.push(url);
    assert(options.credentials === "omit" && options.referrerPolicy === "no-referrer" && options.signal,"request privacy");
    assert(options.redirect === (url.includes("/assets/") ? "manual" : "error"),"redirect");
    if (url.includes("/assets/")) assert(options.headers.Accept === "application/octet-stream","Accept");
    return answer(url);
  };
  const open = new Function("env","releaseSite","front","fetch","Date","text",code+"\nreturn openRelease;")(
    {},{url:"github"},front,fetch,{now:()=>now},new TextDecoder());
  answer = () => Response.json(good);
  front.tor = true;
  await refused(open);
  assert(!calls.length,"Tor contacted GitHub");
  front.tor = false;
  const read = await open();
  assert(calls.join() === api+"latest","latest");
  await refused(open);
  for (const name of ["../scenes.txt","desktop.txt","https://bad.example","scenes.txt?x"]) await refused(()=>read(name,3));
  await refused(()=>read("scenes.txt",2));
  assert(calls.length === 1,"unexpected request");
  answer = url => url === api+"assets/71" ? {type:"opaqueredirect"} : new Response("abc");
  assert((await read("scenes.txt",3)).join() === "97,98,99","mirror bytes");
  assert(calls.slice(1).join() === [api+"assets/71",raw+"scenes.txt"].join(),"asset identity");
  front.tor = true;
  await refused(()=>read("scenes.txt",3));
  assert(calls.length === 3,"late Tor request");
  front.tor = false;
  answer = () => new Response("abc");
  assert((await read("scenes.txt",3)).length === 3,"direct");
  for (const body of ["ab","abcd"]) {
    answer = () => new Response(body);
    await refused(()=>read("scenes.txt",3));
  }
  now += 60000;
  answer = () => Response.json({...good,assets:[{...good.assets[0],digest:"sha256:"+"0".repeat(64)}]});
  const wrong = await open();
  answer = () => new Response("abc");
  await refused(()=>wrong("scenes.txt",3));
  for (const change of [{draft:true},{prerelease:true},{id:-1},{assets:[...good.assets,...good.assets]},
      {assets:[{...good.assets[0],id:"../x"}]}]) {
    now += 60000;
    answer = () => Response.json({...good,...change});
    await refused(async()=> (await open())("scenes.txt",3));
  }
  now += 60000;
  answer = () => new Response("",{status:429,headers:{"Retry-After":"180"}});
  await refused(open);
  const count = calls.length;
  now += 120000;
  await refused(open);
  assert(count === calls.length,"ignored backoff");
  now += 61000;
  answer = () => Response.json(good);
  await open();
}
await run(source);
try { await run(source.replace('front?.tor !== false','false')); throw Error("missed broken Tor guard"); }
catch (error) { if (error.message !== "accepted forbidden request") throw error; }
console.log("updates transport passed");

// Standard scheduled and manual checks enter through host_view_fetch. Blood controls when,
// and whether an offer should be applied. Exercise the host with actual Ed25519 envelopes.
async function signedChecks() {
  const utf8 = new TextEncoder(), text = new TextDecoder(), front = {tor:false}, env = {};
  const pair = await crypto.subtle.generateKey("Ed25519",true,["sign","verify"]);
  const encode = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
  const key = encode(await crypto.subtle.exportKey("spki",pair.publicKey));
  const body = "arterial scene releases 1\nrevision 1\nfloor 1\n";
  const signature = encode(await crypto.subtle.sign("Ed25519",pair.privateKey,utf8.encode(body)));
  const envelope = utf8.encode("signature "+signature+"\n"+body);
  let now = 0, reply, requests = [], scene = envelope;
  const fetch = async url => {
    requests.push(url);
    if (url === api+"latest") return Response.json({...good,assets:[
      {...good.assets[0],size:envelope.length},{...good.assets[0],name:"desktop.txt",id:72}
    ]});
    if (url === api+"assets/71") return new Response(scene);
    if (url === api+"assets/72") return new Response("abc");
    throw Error("unrecognized URL");
  };
  let received;
  const check = async (read,intent) => {
    received = intent;
    if (read === null) return {status:"empty",release:1};
    assert(text.decode(await read("desktop.txt",2048)) === "abc","desktop reader");
    return {status:intent === "discover" ? "available" : "updated",release:2};
  };
  const site = {url:"github",key,desktopKey:"separate"};
  const call = (...args) => { reply(args); return args[3] === 2; };
  new Function("env","releaseSite","front","fetch","Date","text","utf8","tab","string","call","checkDesktopUpdate","crash","vault","torLine",source)(
    env,site,front,fetch,{now:()=>now},text,utf8,1n,()=>"scenes.txt",call,check,e=>{ throw e; },{},{});
  const wait = start => new Promise(resolve=>{ reply = resolve; start(); });
  const list = () => env.host_view_fetch(1n,0,10,16384n);
  front.tor = true;
  list();
  await new Promise(resolve=>setTimeout(resolve,0));
  assert(!requests.length,"scheduled Tor check");
  front.tor = false;
  for (const [code,intent] of ["discover","manual","automatic"].entries()) {
    now += 21600000;
    requests = [];
    const heard = await wait(list);
    assert(heard[0] === "app_update_heard" && heard[3] === 2 && text.decode(heard[4]) === body,"authenticated list");
    const desktop = await wait(()=>env.host_desktop_fetch(code));
    assert(desktop[0] === "app_desktop_heard" && text.decode(desktop[2]) === (intent === "discover" ? "available" : "updated") && received === intent,"consent");
    assert(requests.join() === ["latest","assets/71","assets/72"].map(path=>api+path).join(),"one release");
  }
  // A pinned Standard reader exists. Neither a Tor check nor a profile
  // change between the Wasm import and its microtask may use that reader.
  requests = [];
  front.tor = true;
  for (const [i,intent] of ["discover","manual","automatic","import"].entries()) {
    const local = await wait(()=>env.host_desktop_fetch(4+i));
    assert(text.decode(local[2]) === "empty" && received === intent,"local intent");
  }
  const queued = wait(()=>env.host_desktop_fetch(6));
  front.tor = false;
  assert(text.decode((await queued)[2]) === "failed","local route changed");
  const remote = wait(()=>env.host_desktop_fetch(2));
  front.tor = true;
  assert(text.decode((await remote)[2]) === "failed","Standard route changed");
  assert(!requests.length,"a stale reader fetched over the network");
  front.tor = false;
  now += 60000;
  scene = envelope.slice();
  scene[scene.length-1] ^= 1;
  assert((await wait(list))[3] === 1,"tampered list");
  assert(text.decode((await wait(()=>env.host_desktop_fetch(0)))[2]) === "available","independent desktop check");
}
await signedChecks();

// Without Ed25519 no signature can be checked, so nothing is asked for that would then be thrown away.
async function unsigned(code) {
  const utf8 = new TextEncoder(), text = new TextDecoder(), env = {}, requests = [], heard = [];
  const fetch = async url => { requests.push(url); throw Error("offline"); };
  new Function("env","releaseSite","front","fetch","Date","text","utf8","tab","string","call","checkDesktopUpdate","crash","vault","torLine","console",code)(
    env,{url:"github",key:"",desktopKey:"separate"},{tor:false},fetch,{now:()=>1e9},text,utf8,1n,()=>"scenes.txt",(...args)=>{ heard.push(args); },
    ()=>{ throw Error("a check without a signature"); },e=>{ throw e; },{},{},{warn() {}});
  env.host_view_fetch(1n,0,10,16384n);
  env.host_desktop_fetch(1);
  await new Promise(done=>setTimeout(done,20));
  const list = heard.find(([name]) => name === "app_update_heard"), desktop = heard.find(([name]) => name === "app_desktop_heard");
  return !requests.length && list[3] === 1 && text.decode(desktop[2]) === "invalid";
}
const swap = (code,from,to) => { assert(code.split(from).length === 2,"nothing to break: "+from); return code.replace(from,() => to); };
const lacks = swap(source,"const lacking = async () => false;",'const lacking = async (...names) => names.includes("Ed25519");');
assert(await unsigned(lacks),"a request without Ed25519");
assert(!await unsigned(swap(lacks,'if (listed && await lacking("Ed25519").catch(() => true))',"if (false)")),"missed a list without Ed25519");
assert(!await unsigned(swap(lacks,"if (lacks) result","if (false) result")),"missed a desktop check without Ed25519");
console.log("signed update checks passed");
