// The browser's part of the dialogs with a page of stand-ins. Real: WebCrypto, the QR encoder and the QR reader.
const assert = require("node:assert"), {test} = require("node:test"), fs = require("node:fs"), vm = require("node:vm"), path = require("node:path");
const file = process.env.DIALOGS || path.join(__dirname,"dialogs.js");
if (!Uint8Array.fromBase64) {
  Uint8Array.fromBase64 = text => new Uint8Array(Buffer.from(text,"base64"));
  Uint8Array.prototype.toBase64 = function() { return Buffer.from(this).toString("base64"); };
}
Uint8Array.prototype.toHex ??= function() { return Buffer.from(this).toString("hex"); };
const {dialogOrders,directLinks} = require(path.resolve(file));
const rest = () => new Promise(done => setTimeout(done,5));
async function heard(m, what) {
  for (let i=0;i<400 && !m.heard.some(x => x.what === what);i++) await rest();
  assert.ok(m.heard.some(x => x.what === what),what+" never came");
}
function errand() {
  const heard = [];
  let done = false;
  const answer = news => { if (!done) heard.push(news); done = true; };
  answer.more = news => { if (done) heard.late = true; else heard.push(news); };
  answer.over = () => done;
  return {heard,answer,drop() { done = true; }};
}
const spki = async bits => {
  const pair = await crypto.subtle.generateKey({name:"RSA-OAEP",hash:"SHA-256",modulusLength:bits,publicExponent:new Uint8Array([1,0,1])},true,["encrypt","decrypt"]);
  return [pair.privateKey,new Uint8Array(await crypto.subtle.exportKey("spki",pair.publicKey)).toBase64()];
};

test("a clipboard and a key prompt are asked for before the press is over", async () => {
  const asked = [], act = dialogOrders({copy(text) { asked.push(text); return Promise.reject(Error()); }, addKey() { asked.push("key"); return Promise.resolve(2); }});
  const a = errand(), b = errand();
  act({act:"copy",run:3,tag:"friend",text:"link"},a.answer);
  act({act:"key-add",run:4},b.answer);
  assert.deepEqual(asked,["link","key"]);
  await rest();
  assert.deepEqual(a.heard,[{what:"copied",tag:"friend",run:3}]);
  assert.deepEqual(b.heard,[{what:"keys",slot:2,run:4}]);
});

test("a request for a key says how far it is, is taken back at once, and its number tells it from the next", async () => {
  const asked = [], act = dialogOrders({addKey: (signal,tell) => new Promise((ok,no) => asked.push({signal,tell,ok,no}))});
  const a = errand(), b = errand(), c = errand();
  act({act:"key-add",run:4},a.answer);
  asked[0].tell("Slow");
  asked[0].tell("Again");
  act({act:"key-leave",run:4},b.answer);
  assert.ok(asked[0].signal.aborted);
  assert.deepEqual(b.heard,[{what:"said",run:4}]);
  act({act:"key-add",run:5},c.answer);
  assert.ok(!asked[1].signal.aborted);
  asked[1].tell("Saving");
  asked[1].ok(2);
  asked[0].ok(2);
  await rest();
  assert.deepEqual(a.heard,[{what:"key-slow",run:4},{what:"key-again",run:4},{what:"keys",slot:2,run:4}]);
  assert.deepEqual(c.heard,[{what:"key-saving",run:5},{what:"keys",slot:2,run:5}]);
});

test("a refusal reaches the person in words, and an order that nobody knows does nothing", async () => {
  const act = dialogOrders({addMember: () => { throw Error("That name is taken."); }});
  const a = errand(), b = errand();
  act({act:"member",run:1,name:"Cleo"},a.answer);
  act({act:"constructor",run:1},b.answer);
  await rest();
  assert.deepEqual(a.heard,[{what:"refused",text:"That name is taken.",run:1}]);
  assert.deepEqual(b.heard,[{what:"said",run:1}]);
});

test("an error that quotes a pasted invite is not shown", async () => {
  const code = "privatecode", act = dialogOrders({preview: text => JSON.parse(text), add: async (_tag, text) => JSON.parse(text)});
  const a = errand(), b = errand();
  act({act:"add-look",run:1,text:code},a.answer);
  act({act:"add",run:1,text:code,tag:"accept",name:""},b.answer);
  await rest();
  assert.deepEqual([a.heard[0].what,b.heard[0].what],["add-unseen","refused"]);
  for (const {heard} of [a,b]) assert.equal(heard[0].text,"That did not work. Try again.");
});

test("a wrapped key opens with the private key and its label alone, and a short key ends the meeting", async () => {
  let session;
  // As `sealFor` with the package, whose own tests have the size and the label.
  const act = dialogOrders({transport(...all) { session = all; },async sealFor(spki,data,label) {
    const key = await crypto.subtle.importKey("spki",spki,{name:"RSA-OAEP",hash:"SHA-256"},false,["encrypt"]);
    if (key.algorithm.modulusLength !== 3072) throw Error();
    return new Uint8Array(await crypto.subtle.encrypt({name:"RSA-OAEP",label:new TextEncoder().encode(label)},key,data));
  }});
  const [secret,pub] = await spki(3072), [,short] = await spki(2048);
  const raw = crypto.getRandomValues(new Uint8Array(32)), m = errand();
  act({act:"meet",run:7,name:"friend",tag:"tor",slot:900000,text:[raw,raw,raw].map(x => x.toBase64()).join(".")},m.answer);
  await rest();
  assert.equal(session[1],true);
  assert.deepEqual(session[4],raw);
  const written = [];
  session[5](chunk => written.push(chunk));
  act({act:"meet-say",run:7,text:"x".repeat(20000)},errand().answer);
  assert.deepEqual(written.map(x => x.length),[16384,3616]);
  act({act:"meet-wrap",run:7,text:pub,name:"label",tag:raw.toBase64()},errand().answer);
  await heard(m,"meet-wrapped");
  const sealed = Uint8Array.fromBase64(m.heard.at(-1).text), label = new TextEncoder().encode("label");
  const opened = await crypto.subtle.decrypt({name:"RSA-OAEP",label},secret,sealed).catch(() => null);
  assert.ok(opened,"the label is not the one that was asked for");
  assert.deepEqual(new Uint8Array(opened),raw);
  await assert.rejects(crypto.subtle.decrypt({name:"RSA-OAEP"},secret,sealed));
  act({act:"meet-wrap",run:7,text:short,name:"",tag:raw.toBase64()},errand().answer);
  await heard(m,"meet-lost");
  assert.equal(session[0].active(),false);
  assert.ok(m.heard.every(x => x.run === 7));
});

test("an address waits for what Blood sealed, and never leaves plain", async () => {
  let session;
  const act = dialogOrders({transport(...all) { session = all[0]; }}), m = errand();
  act({act:"meet",run:2,name:"phone",tag:"standard",slot:300000,text:"..AAAA"},m.answer);
  await rest();
  const good = session.cover.seal("offer","v=0"), bad = session.cover.open("answer","junk");
  const [first,second] = m.heard;
  assert.deepEqual([first.what,first.tag,second.what],["meet-cover","offer","meet-uncover"]);
  act({act:"meet-covered",run:2,slot:second.slot,on:false,text:""},errand().answer);
  act({act:"meet-covered",run:2,slot:first.slot,on:true,text:"sealed"},errand().answer);
  assert.equal(await good,"sealed");
  await assert.rejects(bad);
  const late = session.cover.seal("offer","v=0");
  act({act:"meet-stop",run:2},errand().answer);
  assert.equal(session.active(),false);
  await assert.rejects(late);
});

test("the words are said to be on screen before the agreement, and only a reason in words is passed on", async () => {
  for (const [why,text] of [["No direct way.","No direct way."],[Error("secret"),""],[undefined,""]]) {
    let session;
    const said = [], act = dialogOrders({transport(own) {
      session = own;
      own.shown = () => said.push("shown");
      own.direct = () => { said.push("agreed"); return new Promise(() => {}); };
    }}), m = errand();
    act({act:"meet",run:3,name:"friend",tag:"standard",slot:900000,text:"..AAAA"},m.answer);
    await rest();
    act({act:"meet-shown",run:3},errand().answer);
    act({act:"meet-direct",run:3},errand().answer);
    assert.deepEqual(said,["shown","agreed"]);
    session.fail(why);
    assert.deepEqual(m.heard.at(-2),{what:"meet-lost",text,run:3});
    assert.equal(session.active(),false);
  }
});

test("a live link says when its Tor connection goes and comes back, until it ends", async () => {
  let tell;
  const act = dialogOrders({box: async (_secret,_scope,_side,_signal,_hear,_failed,{reach}) => { tell = reach; reach(true); return async () => {}; }}), a = errand();
  act({act:"live",run:5,text:"code"},a.answer);
  await rest();
  tell(false);
  tell(true);
  assert.deepEqual(a.heard.filter(x => x.what === "live-reach").map(x => x.on),[true,false,true]);
  const count = a.heard.length;
  act({act:"live-stop",run:5},errand().answer);
  tell(false);
  assert.equal(a.heard.length,count+1);
  assert.ok(!a.heard.late);
});

test("moving QR codes stop when they are told to, or when nobody listens", async t => {
  t.mock.timers.enable({apis:["setInterval"]});
  const act = dialogOrders({}), a = errand(), b = errand();
  act({act:"play",run:1,on:true},a.answer);
  t.mock.timers.tick(1000);
  assert.equal(a.heard.length,2);
  act({act:"play",run:1,on:false},errand().answer);
  t.mock.timers.tick(1000);
  assert.equal(a.heard.length,2);
  act({act:"play",run:2,on:true},b.answer);
  b.drop();
  t.mock.timers.tick(5000);
  assert.equal(b.heard.length,0);
  assert.ok(!b.heard.late);
});

test("a QR code that Blood draws from these modules is read back by the scanner", {skip:!process.env.QR}, () => {
  const scope = vm.createContext({});
  scope.self = scope;
  for (const name of process.env.QR.split(":")) vm.runInContext(fs.readFileSync(name,"utf8"),scope);
  const act = dialogOrders({qr(text) {
    const code = scope.qrcode(0,"M");
    code.addData(text,"Byte");
    code.make();
    const size = code.getModuleCount();
    return {size,dark(x,y) { assert.ok(x < size && y < size,"no such module"); return code.isDark(y,x); }};
  }});
  for (const text of ["art-pair-1.s."+"A".repeat(43)+"=","https://garden.example/#friend=t"+"b".repeat(128),"art1:"+"0f".repeat(32)+":512:511:"+"q".repeat(400)]) {
    const a = errand();
    act({act:"matrix",run:1,slot:0,text},a.answer);
    const size = Number(a.heard[0].name), dark = a.heard[0].text, scale = 3;
    assert.equal(dark.length,size*size);
    const read = quiet => {
      const side = (size+2*quiet)*scale, pixels = new Uint8ClampedArray(side*side*4).fill(255);
      for (let y=0;y<size;y++) for (let x=0;x<size;x++) if (dark[y*size+x] === "1")
        for (let i=0;i<scale;i++) for (let j=0;j<scale;j++) pixels.fill(0,(((y+quiet)*scale+i)*side+(x+quiet)*scale+j)*4,(((y+quiet)*scale+i)*side+(x+quiet)*scale+j)*4+3);
      return scope.jsQR(pixels,side,side,{inversionAttempts:"dontInvert"})?.data;
    };
    assert.equal(read(4),text);
  }
});

// What web/static/direct.js promises: seven connections at once, and nothing is heard after `close` or `end`.
function direct() {
  const lines = new Map(), did = [];
  let last = 0;
  return {
    did, made:[],
    connect(stun, offer, hear) {
      if (lines.size === 7) throw Error();
      const line = ++last, link = {stun,offer,accept: sdp => did.push(["accept",line,sdp]),close: () => lines.delete(line),
        tell: (name, news = {}, bytes) => lines.get(line)?.[name]?.({line,...news},bytes)};
      lines.set(line,hear);
      this.made.push(link);
      return link;
    },
    send: packet => did.push(["send",packet]), answer: (...all) => did.push(["answer",...all]), relay: mode => did.push(["relay",mode]),
    end() { did.push(["end"]); lines.clear(); },
  };
}
function device(over = {}) {
  let kept = over.kept ?? null;
  const got = [], met = [], page = {
    workspace:"w", stun: () => "stun:x", direct:direct(), receive: (packet, answer) => got.push({...packet,answer}),
    introduction: slot => ({key:new Uint8Array(32),identity:new Uint8Array(32).fill(slot),first:true,wait:1000}),
    introduce(key, label, first, control, io) { const m = {io,known:io.known,control,lost:[],agree() {}, connected() { m.over = true; }}; met.push(m); return m; },
    remembered: () => kept, remember(bytes) { kept = bytes; }, forget() { kept = null; }, ...over,
  };
  return {links:directLinks(page),direct:page.direct,got,met,kept: () => kept};
}
function connect(d, order = {}) {
  const e = errand();
  d.links.order({act:"link-reach",run:1,slot:2,...order},e.answer);
  const m = d.met.at(-1), link = m?.io.make("",{Lost: news => m.lost.push(news.why)});
  link?.tell("Open",{open:1});
  return {e,m,link};
}
const what = e => e.heard.map(news => news.what);

test("a direct connection reports itself, and after its end nothing more is said or taken", () => {
  const d = device(), {e,m,link} = connect(d);
  assert.deepEqual(what(e),["link-active","link-open"]);
  assert.ok(m.over && m.control.signal.aborted);
  link.tell("Packet",{hop:1,id:"i",reply:false,rev:"7"},Uint8Array.of(1,2));
  const {answer,...packet} = d.got[0];
  assert.deepEqual(packet,{id:"i",reply:false,rev:7,hop:1,bytes:Uint8Array.of(1,2)});
  answer("reply");
  assert.deepEqual(d.direct.did.at(-1),["answer",1,1,"reply"]);
  d.links.send("packet");
  assert.deepEqual(d.direct.did.at(-1),["send","packet"]);
  link.tell("Forwarded",{total:3});
  assert.deepEqual(e.heard.at(-1),{what:"link-forwarded",slot:3});
  const count = e.heard.length;
  d.links.order({act:"link-end",run:1,on:false},errand().answer);
  link.tell("Packet",{hop:0,id:"i",reply:false,rev:"7"},Uint8Array.of(1));
  link.tell("Lost",{open:0,was:true,why:"left"});
  assert.equal(d.got.length,1);
  assert.equal(e.heard.length,count);
});

test("a member who goes is no longer shown as connected", () => {
  const d = device(), {e,m,link} = connect(d);
  link.tell("Lost",{open:0,was:true,why:"left"});
  assert.deepEqual(e.heard.slice(2),[{what:"link-open",slot:0},{what:"link-active",slot:2}]);
  assert.deepEqual(m.lost,[]);
  d.links.order({act:"link-remember",run:1,slot:2},errand().answer);
  assert.equal(d.kept(),null);
});

test("two members have nothing to compare, and one may start over as often as it likes", () => {
  const d = device(), e = errand();
  d.links.order({act:"link-reach",run:1,slot:2},e.answer);
  const {io,known,lost} = d.met[0], hear = {Lost: news => lost.push(news.why)};
  assert.equal(known,true);
  for (let i=0;i<9;i++) {
    const link = io.make("",hear);
    if (i < 8) link.close();
    else link.tell("Lost",{open:0,was:false,why:"failed"});
  }
  assert.deepEqual(lost,["failed"]);
  io.fail();
  assert.deepEqual(what(e),["link-failed"]);
  d.direct.made.at(-1).tell("Open",{open:1});
  assert.deepEqual(what(e),["link-failed"]);
});

test("codes that people carry go both ways", () => {
  const ada = device(), ben = device(), a = errand(), b = errand();
  ada.links.order({act:"link-offer",run:1,slot:2},a.answer);
  const call = ada.direct.made[0];
  assert.deepEqual([call.stun,call.offer],["stun:x",""]);
  call.tell("Described",{sdp:"o typ srflx o"});
  const code = a.heard[0].text;
  assert.deepEqual([what(a),JSON.parse(code)],[["link-mine"],{workspace:"w",description:{type:"offer",sdp:"o typ srflx o"}}]);
  ben.links.order({act:"link-apply",run:1,slot:1,text:code},b.answer);
  const answer = ben.direct.made[0];
  assert.deepEqual([answer.stun,answer.offer],["","o typ srflx o"]);
  answer.tell("Described",{sdp:"a"});
  assert.deepEqual(what(b),["link-applied","link-mine"]);
  // The browser refuses the first answer, and the offer still stands.
  const apply = () => ada.links.order({act:"link-apply",run:1,slot:2,text:b.heard[1].text},errand().answer);
  apply();
  assert.deepEqual(ada.direct.did.at(-1),["accept",1,"a"]);
  call.tell("Rejected");
  assert.match(a.heard.at(-1).text,/^Cannot pair/);
  apply();
  assert.deepEqual(ada.direct.did.at(-1),["accept",1,"a"]);
  call.tell("Accepted");
  assert.equal(what(a).at(-1),"link-applied");
  // It counts once.
  const refusals = () => a.heard.filter(news => /^Cannot pair/.test(news.text)).length, before = refusals();
  apply();
  assert.equal(refusals(),before+1);
  call.tell("Lost",{open:0,was:false,why:"failed"});
  assert.match(a.heard.at(-1).text,/^Direct connection failed/);
});

test("without a public address the person hears it, and only where one is needed", () => {
  for (const [slot,words] of [[2,1],[1,0]]) {
    const d = device(), e = errand();
    d.links.order({act:"link-offer",run:1,slot},e.answer);
    d.direct.made[0].tell("Described",{sdp:"typ host"});
    assert.equal(e.heard.filter(news => /^No public address/.test(news.text)).length,words);
  }
});

test("a pasted code that fails after Disconnect says nothing, not to the next attempt either", () => {
  const d = device(), a = errand(), b = errand(), text = JSON.stringify({workspace:"w",description:{type:"offer",sdp:"x"}});
  const refuse = i => d.direct.made[i].tell("Lost",{open:0,was:false,why:"refused"});
  d.links.order({act:"link-apply",run:1,slot:1,text},a.answer);
  d.links.order({act:"link-end",run:1},errand().answer);
  d.links.order({act:"link-remember",run:2,slot:1},b.answer);
  refuse(0);
  assert.deepEqual([a.heard,b.heard],[[],[]]);
  const c = errand();
  d.links.order({act:"link-apply",run:3,slot:1,text},c.answer);
  refuse(1);
  assert.match(c.heard[0]?.text ?? "nothing",/^Cannot pair/);
  for (const bad of ["x","{}",text.replace('"w"','"v"'),text.replace("offer","rollback"),text.replace('"x"','""'),text.replace("offer","answer")]) {
    const e = errand();
    d.links.order({act:"link-apply",run:"bad" + bad,slot:1,text:bad},e.answer);
    assert.match(e.heard[0]?.text ?? "nothing",/^Cannot pair/);
    assert.equal(d.direct.made.length,2);
  }
});

test("a remembered member whose key changed is forgotten and not called", () => {
  const same = device({kept:Uint8Array.of(2,...new Uint8Array(32).fill(2))}), other = device({kept:Uint8Array.of(2,...new Uint8Array(32).fill(9))});
  const e = errand();
  same.links.order({act:"link-reach",run:1,slot:2,on:true},errand().answer);
  other.links.order({act:"link-reach",run:1,slot:2,on:true},e.answer);
  assert.equal(same.met.length,1);
  assert.equal(other.met.length,0);
  assert.equal(other.kept(),null);
  assert.deepEqual(e.heard,[{what:"link-remembered",slot:0},{what:"link-failed",slot:2}]);
});

test("only a lock keeps the member to reconnect to", () => {
  for (const [on,kept] of [[true,true],[false,false]]) {
    const d = device();
    connect(d);
    d.links.order({act:"link-remember",run:1,slot:2},errand().answer);
    d.links.order({act:"link-end",run:1,on},errand().answer);
    assert.equal(!!d.kept(),kept);
  }
});
