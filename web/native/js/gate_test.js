// gate.js with a page of stand-ins. What Blood answers here is what gate_host_tests.blood says that it answers.
const assert = require("node:assert"), {test} = require("node:test"), fs = require("node:fs"), vm = require("node:vm"), path = require("node:path");
const source = fs.readFileSync(process.env.GATE || path.join(__dirname,"gate.js"),"utf8");
const direct = fs.readFileSync(process.env.DIRECT || path.join(__dirname,"../../static/direct.js"),"utf8");
const script = new vm.Script(source + "\n" + direct.match(/function pairLine\([^]*?\n}/)[0]);
Uint8Array.fromBase64 ??= text => new Uint8Array(Buffer.from(text,"base64"));
Uint8Array.prototype.toBase64 ??= function() { return Buffer.from(this).toString("base64"); };
Uint8Array.prototype.toHex ??= function() { return Buffer.from(this).toString("hex"); };
const rest = (ms = 40) => new Promise(done => setTimeout(done,ms));
const plain = value => JSON.parse(JSON.stringify(value));

// `blood(what,data)` gives the orders of app_guest. `log` has what the page did.
function page({blood = () => [],kind = "arterial-friend",tor = false,covers = true,...over} = {}) {
  const log = [], on = {}, fields = {23:"7\n",24:JSON.stringify({}),31:"refused"}, encoder = new TextEncoder();
  const g = {log,on,nativeOrders:{},crypto,utf8:encoder,text:new TextDecoder(),torNetwork:"",Uint8Array,performance,console,setTimeout,AbortController,
    outputs:{24:new Uint8Array(tor ? 96 : 32)},empty:new Uint8Array(),stopped:false,random:n => new Uint8Array(n),
    location:{hash:"",href:"http://localhost/"},history:{replaceState() {}},matchMedia:() => ({matches:false}),addEventListener:(name,f) => { on[name] = f; },
    introduction:() => ({by:"onion",stun:[],approve:"You see each other.",places:[]}),handle:BigInt,refusal:() => Error("refused"),durable:Promise.resolve(),
    stop() {},vault:{used:null},saved:new Map(),profileNames:async () => [],decoded:n => fields[n],
    call(name,...args) {
      log.push(name);
      if (name === "app_gate_open") return 1n;
      if (name === "app_guest_open") { fields[15] = kind; fields[30] = JSON.stringify(blood("open","")); }
      if (name === "app_guest") {
        const data = new TextDecoder().decode(args[3]);
        log.push("told " + args[1] + (data ? " " + data : ""));
        fields[30] = JSON.stringify(blood(args[1],data));
      }
      if (name === "app_guest_cover") { fields[30] = "sealed"; return covers; }
      return name === "app_tor" ? 0 : name !== "app_gate_answer";
    },
    everySecond(f) { g.beat = f; return () => log.push("clock stopped"); },
    introduce(_keys,_label,_offers,control,parts) { g.parts = parts; g.control = control; return {agree:() => log.push("agree"),shown:() => log.push("shown"),say() {},connected() {}}; },
    directConnections:() => ({connect(_stun,_offer,hear) { g.link = hear; return {said:[],say(words) { this.said.push(words); }}; },end() { g.ended = true; }}),
    newTorLine:() => ({changed:new Set(),up:true,client:{pair:() => 3n,close:line => log.push(`line ${line} closed`),end:() => log.push("tor ended"),finishPair:() => true,send:() => true}}),
    forgetKey:key => log.push("forgot " + key),lacking:async () => false,LACKS:"It lacks something.",closeStore:() => log.push("closed"),unwrapKey:async () => new Uint8Array(32),withKey:async (key,use) => use(await key),sha256:async () => new Uint8Array(32),snowflake() {},discardTor() {},takeTor() {},holdTor:() => log.push("held"),requestKey:() => new Promise(() => {}),
    openDatabase:async () => {},supportsPasskeys:async () => true,savedKeys:async () => new Uint8Array(1),rememberKey() {},
    askKey:async () => { log.push("askKey"); return {id:new Uint8Array(1),material:"key"}; },openStore:async () => { log.push("openStore"); },
    nativeOpen:({ats}) => log.push("open " + ats),nativePlace:(_slot,element) => log.push("place " + !!element),nativePasted:text => log.push("pasted " + text),
    navigator:{locks:{request:(_name,_how,f) => f({})},clipboard:{writeText:async () => { throw Error(); }},mediaDevices:{}},
    document:{createElement:() => ({play:async () => {},getContext:() => ({})})},...over};
  g.self = g;
  script.runInNewContext(g);
  g.guest = () => log.filter(x => !x.startsWith("app_"));
  return g;
}
function errand() {
  const said = [];
  const answer = news => { said.push(news); answer.done = true; };
  answer.more = news => said.push(news);
  answer.over = () => !!answer.left || !!answer.done;
  return Object.assign(answer,{said});
}
const LINK = {Meet:{link:"#friend=s",name:"Ada"}}, COMPARE = [{Tell:{0:{Compare:{0:["a","b","c"]}}}},"Shown"];
// As GuestTalk does it: the words come with the first text, and 14 is the person's own yes.
const guest = (what,data) => what === "open" ? ["Introduce"] : what === 7 ? COMPARE : what === 14 ? ["Agree"] : what === 13 ? ["End"]
  : what === 12 ? [{Tell:{0:{Parted:{title:"x",words:data}}}},"End"] : [];

test("only the person's press agrees, after the words were shown", () => {
  const g = page({blood:guest}), a = errand(), b = errand();
  g.nativeOrders.gate(LINK,a);
  g.parts.met();
  g.parts.note("Waiting for the other person…");
  assert.ok(!g.log.includes("shown") && !g.log.includes("agree"));
  g.parts.heard("challenge");
  assert.deepEqual(plain(a.said),[{Compare:{0:["a","b","c"]}}]);
  assert.ok(g.log.includes("shown") && !g.log.includes("agree"));
  g.beat();
  g.parts.note("Waiting for the other person…");
  assert.ok(!g.log.includes("agree") && a.said.length === 1);
  g.nativeOrders.gate("Agree",b);
  assert.deepEqual(g.log.filter(x => x === "shown" || x === "agree"),["shown","agree"]);
  assert.deepEqual(b.said,[undefined]);
  for (const words of ["Connecting directly…","Connecting directly…"]) g.parts.note(words);
  assert.deepEqual(plain(a.said.slice(1)),[{Meeting:{note:"Connecting directly…",title:"",time:""}}]);
});

test("texts go over the direct connection once it is open, and its end is the end of the meeting", () => {
  for (const [news,parted] of [[{why:"left",was:true},true],[{why:"failed",was:false},false],[{why:"failed",was:true},true]]) {
    const g = page({blood:guest}), a = errand(), told = [];
    g.nativeOrders.gate(LINK,a);
    g.parts.make("offer",{Described: ({sdp}) => told.push(sdp),Lost: ({why}) => told.push(why)});
    g.link.Described({sdp:"mine"});
    g.link.Open();
    g.link.Text({text:"challenge"});
    assert.deepEqual(plain(a.said),[{Compare:{0:["a","b","c"]}}]);
    // A way that is not there is for web/introduction.blood to tell, as long as nothing was open.
    g.link.Lost(news);
    assert.deepEqual(told,["mine",news.why]);
    assert.equal(!!a.said[1]?.Parted,parted);
    assert.equal(!!g.ended,parted);
  }
});

test("words that nobody sees any more are not shown", () => {
  const g = page({blood:guest}), a = errand();
  g.nativeOrders.gate(LINK,a);
  a.left = true;
  g.parts.heard("challenge");
  assert.ok(!g.log.includes("shown") && !a.said.length);
  // The gate went on to something else, so the next second ends it.
  g.beat();
  assert.ok(g.control.signal.aborted);
});

test("Forget, leaving the page and another link close everything that was open", () => {
  for (const leave of [g => g.nativeOrders.gate("Forget",errand()),g => g.on.pagehide(),g => g.nativeOrders.gate(LINK,errand())]) {
    const g = page({blood:guest});
    g.nativeOrders.gate(LINK,errand());
    const {signal} = g.control;
    leave(g);
    assert.ok(signal.aborted && g.ended && g.log.includes("clock stopped"));
  }
  const g = page({tor:true,blood:what => what === "open" ? ["StartTor"] : what === 13 ? ["End"] : []});
  g.nativeOrders.gate(LINK,errand());
  g.nativeOrders.gate("Forget",errand());
  assert.ok(g.log.includes("tor ended"));
});

test("the reason reaches the person, and an error of the browser does not", () => {
  const g = page({blood:guest}), a = errand();
  g.nativeOrders.gate(LINK,a);
  g.parts.fail("Try another network.");
  assert.equal(a.said[0].Parted.words,"Try another network.");
  const h = page({blood:guest}), b = errand();
  h.nativeOrders.gate(LINK,b);
  h.parts.fail(Error("private"));
  assert.equal(b.said[0].Parted.words,"");
});

test("no description of the connection passes without Blood's seal", async () => {
  const g = page({blood:guest,covers:false});
  g.nativeOrders.gate(LINK,errand());
  const seal = g.parts.cover();
  await assert.rejects(seal.seal("answer","v=0"));
  await assert.rejects(seal.open("offer","v=0"));
  const h = page({blood:guest});
  h.nativeOrders.gate(LINK,errand());
  assert.equal(await h.parts.cover().seal("answer","v=0"),"sealed");
});

test("whoever leaves over Tor hangs up first, so the other side does not wait", () => {
  for (const [dialed,wanted] of [[true,["line 3 closed","tor ended"]],[false,["tor ended"]]]) {
    const g = page({tor:true,blood:what => what === "open" ? ["StartTor",...dialed ? ["Dial"] : []] : what === 13 ? ["End"] : []});
    g.nativeOrders.gate(LINK,errand());
    g.nativeOrders.gate("Forget",errand());
    assert.deepEqual(plain(g.log.filter(x => /closed|ended/.test(x))),wanted);
  }
});

test("the Tor client that brought an invite stays for its community", () => {
  const g = page({tor:true,blood:what => what === "open" ? ["StartTor","Dial"] : what === 2 ? [{Keep:{0:"code"}},{Tell:{0:{Received:{0:"code"}}}}] : what === 13 ? ["End"] : []});
  const made = g.newTorLine;
  let line;
  g.newTorLine = () => line = made();
  const a = errand();
  g.nativeOrders.gate(LINK,a);
  line.heard(2,3n,new Uint8Array());
  assert.ok(g.log.includes("held") && a.done);
  g.nativeOrders.gate("Forget",errand());
  assert.ok(!g.log.includes("tor ended"));
});

const enter = entry => ({Enter:{0:{action:"create",key:"No",fresh:true,password:"x",id:"",community:"Lab",name:"Ada",ticket:"",onion:false,dial:false,...entry}}});
test("a key prompt starts inside the press", async () => {
  const g = page();
  g.nativeOrders.gate(enter({key:"Make"}),errand());
  assert.deepEqual(g.log,["app_gate_open","app_gate_answer","askKey"]);
  await rest();
  assert.ok(g.log.includes("open 7"));
});
test("whoever left gets no profile, and one that is open elsewhere is refused", async () => {
  const g = page(), a = errand();
  g.nativeOrders.gate(enter({key:"Use",fresh:false}),a);
  a.left = true;
  await rest();
  assert.ok(!g.log.includes("openStore"));
  // The page can also stop while it waits for the lock.
  const late = errand(), k = page({navigator:{locks:{request:(_name,_how,f) => { late.left = true; return f({}); }}}});
  k.nativeOrders.gate(enter({key:"Use",fresh:false}),late);
  await rest();
  assert.ok(!k.log.includes("openStore"));
  const h = page({navigator:{locks:{request:(_name,_how,f) => f(null)}}}), b = errand();
  h.nativeOrders.gate(enter({}),b);
  await rest();
  assert.match(b.said.at(-1).Failed[0],/another tab/);
});
// Every request stays open until the test answers it.
function asking() {
  const asked = [];
  const g = page({askKey:(make,_backup,_exclude,{signal,tell}) => new Promise((ok,no) => asked.push({make,signal,tell,ok:() => ok({id:new Uint8Array(1),material:"key"}),no}))});
  return Object.assign(g,{asked});
}
test("a request for a passkey says how far it is, and is taken back in the press", () => {
  const g = asking(), a = errand(), b = errand();
  g.nativeOrders.gate("GiveUp",errand());
  g.nativeOrders.gate(enter({key:"Make"}),a);
  assert.ok(g.asked[0].make);
  g.asked[0].tell("Again");
  g.asked[0].tell("Slow");
  assert.deepEqual(plain(a.said),[{Key:{0:"Again"}},{Key:{0:"Slow"}}]);
  g.nativeOrders.gate("GiveUp",b);
  assert.ok(g.asked[0].signal.aborted);
  assert.deepEqual(b.said,[undefined]);
});
test("a yes or no to somebody who left opens no store and takes no lock, also beside the next attempt", async () => {
  for (const late of ["ok","no"]) {
    const g = asking(), a = errand(), b = errand(), locks = [];
    g.navigator.locks.request = (name,_how,f) => { locks.push(name); return f({}); };
    g.nativeOrders.gate(enter({key:"Make"}),a);
    a.left = true;
    g.nativeOrders.gate("GiveUp",errand());
    g.nativeOrders.gate(enter({key:"Make"}),b);
    assert.ok(!g.asked[1].signal.aborted);
    const before = g.log.length;
    g.asked[0][late](Error("No."));
    await rest();
    assert.deepEqual([plain(g.log.slice(before)),locks,b.said],[late === "ok" ? ["forgot key"] : [],[],[]]);
    g.asked[1].ok();
    await rest();
    assert.equal(g.log.filter(x => x === "openStore").length,1);
  }
});
test("a key that opens no profile is forgotten, and one that a profile has is left to it", async () => {
  const forgets = async (over,left) => {
    const g = page(over), a = errand();
    g.nativeOrders.gate(enter({key:"Use",fresh:false}),a);
    a.left = left;
    await rest();
    return plain(g.log.filter(x => x === "forgot key" || x === "closed"));
  };
  assert.deepEqual(await forgets({}),[]);
  assert.deepEqual(await forgets({},true),["forgot key"]);
  assert.deepEqual(await forgets({navigator:{locks:{request:(_name,_how,f) => f(null)}}}),["forgot key"]);
  assert.deepEqual(await forgets({navigator:{}}),["forgot key"]);
  assert.deepEqual(await forgets({openDatabase:async () => { throw Error(); }}),["forgot key"]);
  // `openStore` has it from its call on, and forgets it itself when it fails.
  assert.deepEqual(await forgets({openStore:async () => { throw Error(); }}),["closed"]);
  assert.deepEqual(await forgets({nativeOpen() { throw Error(); }}),["closed"]);
});
test("nobody meets anybody in a browser that lacks what it takes", async () => {
  for (const missing of ["RSA-OAEP","HKDF","AES-GCM",""]) {
    const g = page({blood:guest,lacking:async (...names) => names.includes(missing)}), a = errand();
    g.nativeOrders.gate("Start",errand());
    await rest();
    g.nativeOrders.gate(LINK,a);
    assert.equal(!!g.parts,!missing);
    assert.equal(a.said[0]?.Parted?.words,missing ? "It lacks something." : undefined);
  }
});
test("somebody who leaves while the page looks for the profile takes no lock from the next attempt", async () => {
  let ready;
  const locks = [], g = page({openDatabase:() => new Promise(done => { ready = done; }),navigator:{locks:{request:async name => { locks.push(name); }}}}), a = errand();
  g.nativeOrders.gate(enter({key:"Make"}),a);
  await rest();
  a.left = true;
  ready();
  await rest();
  assert.deepEqual(locks,[]);
});
test("a camera that is allowed too late goes off again", async () => {
  let allow, off = 0;
  const g = page({navigator:{mediaDevices:{getUserMedia:() => new Promise(done => { allow = done; })}}}), a = errand();
  g.nativeOrders.gate("Scan",a);
  a.left = true;
  allow({getTracks:() => [{stop:() => off++}]});
  await rest();
  assert.equal(off,1);
  assert.ok(!g.log.includes("place true"));
});
test("the clipboard's answer names its copy, and an order of the loop ends here", async () => {
  const g = page(), a = errand(), b = errand();
  g.nativeOrders.gate({Copy:{text:"x",id:4}},a);
  g.nativeOrders.gate({Help:{0:"Privacy"}},b);
  await rest();
  assert.deepEqual(plain(a.said),[{Copied:{id:4,done:false}}]);
  assert.deepEqual(b.said,[undefined]);
});
// A page that was opened at `hash`. `stopped` is what it says when it ends.
function opened(hash,over = {}) {
  const wiped = [], ends = [], location = {hash,href:"http://localhost/" + hash};
  const g = page({location,history:{replaceState:(_state,_title,url) => { wiped.push(url); location.hash = ""; }},
    stop:(_title,words) => { ends.push(words); g.stopped = true; },...over});
  return Object.assign(g,{wiped,ends});
}
const REOPEN = /open the original invite link again/;
const SECRET = "arterial-rooms-1%2Eabc";

test("an invite leaves the address before the gate asks, and the gate gets it once", async () => {
  const g = opened("#join=" + SECRET), a = errand(), b = errand();
  assert.deepEqual(g.wiped,["http://localhost/"]);
  g.nativeOrders.gate("Start",a);
  await rest();
  assert.equal(a.said[1].Pasted[0],"#join=" + SECRET);
  assert.ok(a.said.at(-1).Ready[0].joining && a.said.at(-1).Ready[0].approve_note === "You see each other.");
  g.nativeOrders.gate("Start",b);
  await rest();
  assert.ok(!b.said.some(x => x.Pasted) && !b.said.at(-1).Ready[0].joining);
  g.location.hash = "#friend=x";
  g.on.hashchange();
  assert.ok(g.log.includes("pasted #friend=x"));
  assert.equal(g.wiped.length,2);
});
test("a link that comes before the gate asks takes the place of the first", async () => {
  const g = opened("#join=" + SECRET), a = errand();
  g.location.hash = "#live=later";
  g.on.hashchange();
  assert.ok(!g.log.some(x => x.startsWith("pasted")));
  g.nativeOrders.gate("Start",a);
  await rest();
  assert.deepEqual(plain(a.said.filter(x => x.Pasted)),[{Pasted:{0:"#live=later"}}]);
});
// The steps of guest_address_tests.blood in every order, four deep, each checked against what that model says.
test("whatever stops the page says so if an invite is lost, and only then", async () => {
  const steps = ["ask","save","drop","open","join"];
  const walk = async (first,path) => {
    const from = path.indexOf("ask"), early = from < 0 ? path : path.slice(0,from);
    if (early.includes("save") || early.includes("drop") || path.lastIndexOf("ask") !== from) return;
    const logged = [], note = (...words) => logged.push(words.join());
    const g = opened(first,{console:{error:note,warn:note,log:note},indexedDB:null});
    let owed = first.length > 5, given = 0, n = 0;
    for (const step of path) {
      if (step === "ask") {
        const a = errand();
        g.nativeOrders.gate("Start",a);
        await rest(0);
        await new Promise(setImmediate);
        given += a.said.filter(x => x.Pasted).length;
      } else if (step === "save") {
        g.nativeOrders.gate(enter({}),errand());
        await rest(0);
        await new Promise(setImmediate);
        owed = false;
      } else if (step === "drop") { g.nativeOrders.gate("Forget",errand()); owed = false; }
      else {
        g.location.hash = step === "open" ? "#join=" + SECRET + n++ : "#join";
        g.location.href = "http://localhost/" + g.location.hash;
        // Blood drops an invite that is there before it reads the next.
        g.on.hashchange();
        if (step === "open") owed = true;
      }
      assert.equal(g.location.hash,"",first + " " + path);
    }
    g.stop("Something went wrong","Reload.");
    assert.equal(g.ends.length,1);
    assert.equal(REOPEN.test(g.ends[0]),owed,first + " " + path + ": " + g.ends[0]);
    assert.ok(![...g.ends,...logged,...g.wiped].some(words => words.includes(SECRET)),"the invite is written down");
    const pasted = g.log.filter(x => x.startsWith("pasted"));
    assert.equal(new Set(pasted).size,pasted.length);
    assert.ok(given <= 1);
    return true;
  };
  let paths = [[]], all = [];
  for (let depth = 0; depth < 4; depth++) { all.push(...paths); paths = paths.flatMap(path => steps.map(step => [...path,step])); }
  all.push(...paths);
  const done = await Promise.all(["","#join","#join=" + SECRET].flatMap(first => all.map(path => walk(first,path))));
  assert.ok(done.filter(Boolean).length > 500);
});
test("a new link that ends the one before is still owed", () => {
  const g = opened("#join=" + SECRET,{nativePasted:() => g.nativeOrders.gate("Forget",errand())});
  g.nativeOrders.gate("Start",errand());
  return rest().then(() => {
    g.location.hash = "#friend=x";
    g.on.hashchange();
    g.stop("x","Reload.");
    assert.match(g.ends[0],REOPEN);
  });
});

test("pagehide stops a scan before timers resume and rejects a late camera grant", async () => {
  for (const late of [false,true]) {
    let allow, off = 0;
    const g = page(), a = errand();
    g.navigator.mediaDevices.getUserMedia = () => new Promise(done => { allow = () => done({getTracks:() => [{stop:() => off++}]}); });
    const scan = g.nativeOrders.gate("Scan",a);
    if (!late) {
      allow();
      await rest();
      assert.ok(g.log.includes("place true"));
    }
    g.on.pagehide();
    const stoppedAtHide = off;
    if (late) allow();
    await rest();
    a.left = true;
    await scan;
    assert.equal(stoppedAtHide,late ? 0 : 1);
    assert.equal(off,1);
    assert.equal(g.log.includes("place true"),!late);
    assert.equal(a.said.at(-1).Scanning.on,false);
  }
});

test("embedded startup can read its bytes without blob I/O and still rejects damaged modules", async () => {
  const gzip = require("node:zlib").gzipSync;
  const module = gzip(Buffer.from("0061736d01000000","hex"));
  const payloads = {valid:module, gzip:module.subarray(0,8), wasm:gzip(Buffer.from("invalid"))};
  const reads = [];
  const g = vm.createContext({
    Uint8Array, WebAssembly, Response, DecompressionStream,
    Blob:class { stream() { throw new Error("NotReadableError"); } },
    $(id) { reads.push(id); return {textContent:payloads[id].toString("base64")}; }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../../static/embedded.js"),"utf8"),g);
  const first = await g.embeddedModule("valid");
  assert.ok(first instanceof WebAssembly.Module);
  assert.equal(await g.embeddedModule("valid"),first);
  await assert.rejects(g.embeddedModule("gzip"));
  await assert.rejects(g.embeddedModule("wasm"),WebAssembly.CompileError);
  assert.deepEqual(reads,["valid","gzip","wasm"]);
});
