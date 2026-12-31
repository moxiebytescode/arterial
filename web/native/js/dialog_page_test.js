// js/dialog_page.js between js/dialogs.js and a page of stand-ins. `core` answers for Blood.
const assert = require("node:assert"), {test} = require("node:test"), fs = require("node:fs"), vm = require("node:vm"), path = require("node:path");
if (!Uint8Array.fromBase64) {
  Uint8Array.fromBase64 = text => new Uint8Array(Buffer.from(text,"base64"));
  Uint8Array.prototype.toBase64 = function() { return Buffer.from(this).toString("base64"); };
}
const source = [path.join(__dirname,"dialogs.js"),process.env.DIALOG_PAGE || path.join(__dirname,"dialog_page.js")].map(file => fs.readFileSync(file,"utf8")).join("\n");
const utf8 = new TextEncoder(), text = new TextDecoder(), rest = () => new Promise(done => setTimeout(done,2));

function page(core = {}, more = {}) {
  const log = [], outputs = [], saved = new Map();
  const put = (field, value) => { outputs[field] = typeof value === "string" ? utf8.encode(value) : value; };
  const words = {by:"onion",wait_ms:900000,stun:["stun:a","stun:b"],friend:"F",device:"D",phone:"P",approve:"A",delivered:"G",
    places:[["internetNote","I"],["hostAutoNote","H"],["liveNote","L"],["automaticNote","U"],["rememberNote","R"],["retrieveNote","X"]].map(([id,text]) => ({id,text}))};
  const answers = {app_title: () => put(15,"Garden"), app_add_note: (tor, offered) => put(15,"note"+tor+offered), ...core};
  const scope = vm.createContext({
    console, Uint8Array, performance, AbortController, setTimeout, clearTimeout, setInterval, clearInterval, JSON,
    log, outputs, saved, put, utf8, text, stopped:false, isSecureContext:true, torNetwork:"net", vault:undefined, durable:Promise.resolve(),
    location:{protocol:"https:",origin:"https://garden.example",pathname:"/a"}, navigator:{},
    guestCode:/^arterial-(rooms-1|pair-2|tor-1|admins-1)\./,
    call(name, ...args) { log.push(name); return answers[name]?.(...args); },
    decoded: i => text.decode(outputs[i]), refusal: () => Error(text.decode(outputs[31])), asBytes: value => Uint8Array.fromBase64(value),
    persist: () => log.push("persist"), crash: error => log.push("crash " + error.message), introduction: () => words,
    titleOf() { scope.call("app_title"); return scope.decoded(15); },
    connect(at) { log.push("connect"); return {at,start: () => log.push("start")}; }, showHome: home => log.push("show " + home.at),
    introduce(...all) { log.push(["introduce",...all]); return {agree() {}}; }, pairTransport: (...all) => log.push(["pair",...all]), signalBox: () => {}, sealFor: () => {},
    directConnections: (...all) => { log.push(["direct",...all]); return {send() {}, relay() {}, end() {}}; },
    savedKeys: async () => utf8.encode(JSON.stringify([{slot:"p",keys:["AQ=="]},{slot:"q",keys:null}])), rememberedKeys: () => ["Ag=="],
    rememberKey: (id, on) => log.push("remember " + id.toBase64() + " " + on),
    changeKeys: async (open, ids, held) => { log.push(["change",ids,held.map(key => key.id.toBase64())]); },
    forgetKey: key => log.push("forgot " + key),
    askKey: async (create, backup, exclude, _wait) => { log.push(["ask",create,backup,exclude.map(id => id.toBase64())]); return {id:Uint8Array.of(9),material:"new"}; },
    ...more
  });
  // In the page this is one script, so the panel's own `devices` can be replaced there.
  vm.runInContext("function devices() {}\n" + source,scope);
  return scope;
}
const auth = (more = {}) => ({place:"c1/",names:["Ada","Ben"],slot:1,invites:[2],manages:true,space:true,owner:true,linked:false,linkable:true,rooms:true,...more});
const home = (more = {}) => ({at:7n,tor:false,auth:auth(),...more});
const plain = value => JSON.parse(JSON.stringify(value));
const errand = () => {
  const heard = [], answer = news => heard.push(news);
  answer.more = answer;
  answer.over = () => false;
  return {heard,answer};
};

test("the place holds every fact and changes nothing", () => {
  const p = page();
  p.saved.set("c1/public",utf8.encode("listing"));
  p.saved.set("c1/host",utf8.encode("ticket"));
  const place = p.nativeDialogPlace(home());
  assert.deepEqual(plain(place),{title:"Garden",names:["Ada","Ben"],slot:1,invites:[2],manages:true,space:true,owner:true,linked:false,linkable:true,rooms:true,
    onion:false,hosted:true,page:"https://garden.example/a",listing:"listing",ticket:"ticket",keys:0,add_note:"note01",
    introducing:{by:"onion",friend:"F",device:"D",approve:"A",delivered:"G",live:"L",host:"H",internet:"I",automatic:"U",remember:"R"}});
  assert.equal(JSON.stringify(p.nativeDialogPlace(home())),JSON.stringify(place));
  assert.deepEqual([...new Set(p.log)],["app_add_note","app_title"]);
  assert.equal(p.saved.size,2);
});

test("the place has the fields that Blood reads, and no others", () => {
  const blood = fs.readFileSync(path.join(__dirname,"../dialogs.blood"),"utf8");
  const fields = name => [...blood.split("pub struct "+name+" {")[1].split("\n}")[0].matchAll(/^    pub (\w+):/gm)].map(found => found[1]).sort();
  const place = page().nativeDialogPlace(home());
  assert.deepEqual(Object.keys(place).sort(),fields("DialogPlace"));
  assert.deepEqual(Object.keys(place.introducing).sort(),fields("Introducing"));
});

test("only the creator has a listing and a ticket, and a Tor community gives no ticket", () => {
  const p = page();
  for (const name of ["public","host"]) p.saved.set("c1/"+name,utf8.encode(name));
  const read = one => { const {listing,ticket} = p.nativeDialogPlace(one); return [listing,ticket]; };
  assert.deepEqual(read(home({auth:auth({owner:false})})),["",""]);
  assert.deepEqual(read(home({tor:true})),["public",""]);
});

test("a page from a file or over plain HTTP carries no invite", () => {
  for (const [protocol,safe,hosted] of [["https:",true,true],["http:",true,true],["http:",false,false],["file:",true,false]]) {
    const p = page({},{location:{protocol,origin:"x",pathname:"/"},isSecureContext:safe});
    assert.equal(p.nativeDialogPlace(home()).hosted,hosted);
  }
});

test("keys are counted, and a password counts as none", () => {
  const used = Uint8Array.of(1);
  for (const [vault,keys] of [[undefined,0],[{record:{}},0],[{used,record:{}},1],[{used,record:{keys:[{},{}]}},2]])
    assert.equal(page({},{vault}).nativeDialogPlace(home()).keys,keys);
});

test("an invite comes with its level, and a refused one not at all", () => {
  const asked = [];
  const p = page({app_invitation: (_at, slot) => slot === 2 && (p.put(0,"arterial-rooms-1.abc"),true), app_invite_links: (...all) => { asked.push(all.slice(0,3)); return 2; }});
  const native = p.nativeDialogPage(home());
  assert.deepEqual(plain(native.invitation(2)),{code:"arterial-rooms-1.abc",level:2});
  assert.equal(native.invitation(3),null);
  p.nativeDialogPage(home({tor:true})).invitation(2);
  assert.deepEqual(asked,[[1,0,1],[1,1,1]]);
});

test("the profile for another device leaves no copy behind", () => {
  const p = page({app_device_ticket: () => (p.put(24,Uint8Array.of(1,2,3)),true)});
  assert.deepEqual([...p.nativeDialogPage(home()).ticket()],[1,2,3]);
  assert.deepEqual([...p.outputs[24]],[0,0,0]);
  assert.equal(page({app_device_ticket: () => false}).nativeDialogPage(home()).ticket(),null);
});

test("an added community opens only once it is saved", async () => {
  let done;
  const p = page({app_add: () => 9n},{durable:new Promise(resolve => { done = resolve; })});
  const added = p.nativeDialogPage(home()).add("create","Garden","Ada");
  await rest();
  assert.deepEqual([...p.log],["app_add"]);
  done();
  await added;
  assert.deepEqual([...p.log],["app_add","connect","start","show 9"]);
});

test("a refused community says why, and one that cannot open stops the page", async () => {
  const no = page({app_add: () => (no.put(31,"You are in it already."),0n)});
  await assert.rejects(no.nativeDialogPage(home()).add("accept","x",""),{message:"You are in it already."});
  assert.deepEqual([...no.log],["app_add"]);
  const bad = page({app_add: () => 9n},{connect() { throw Error("no mailbox"); }});
  await assert.rejects(bad.nativeDialogPage(home()).add("accept","x",""));
  assert.equal(bad.log.at(-1),"crash no mailbox");
});

test("a preview throws the words of Blood", () => {
  const p = page({app_preview_added: code => code.length > 1 ? (p.put(24,JSON.stringify({community:"Garden",name:"Cleo"})),true) : (p.put(31,"Not an invite."),false)});
  const native = p.nativeDialogPage(home());
  assert.equal(native.preview("code").name,"Cleo");
  assert.throws(() => native.preview("x"),{message:"Not an invite."});
});

test("a new member's number is the last one", async () => {
  assert.equal(await page().nativeDialogPage(home({addMember: async () => ({names:["Ada","Ben","Cleo"]})})).addMember("Cleo"),3);
});

test("a second key excludes every known one, and removing it keeps the one in use", async () => {
  const used = Uint8Array.of(5), other = Uint8Array.of(6);
  const asked = [];
  const p = page({app_change_keys: (_saved, _slot, open, id, add) => { asked.push([id[0],add]); p.put(24,JSON.stringify(add ? [open.toBase64(),id.toBase64()] : [open.toBase64()])); return true; }},
    {vault:{id:"peer-pk1/a",used,material:"m",record:{keys:[{id:other},{id:used}]}}});
  const native = p.nativeDialogPage(home());
  const steps = [];
  assert.equal(await native.addKey(new AbortController().signal,step => steps.push(step)),2);
  assert.deepEqual(steps,["Saving"]);
  assert.deepEqual(plain(p.log.filter(Array.isArray)),[["ask",true,true,["Ag==","AQ==","BQ=="]],["change",["BQ==","CQ=="],["BQ==","CQ=="]]]);
  // The profile holds the key that opened it, and nobody holds the new one.
  assert.deepEqual(p.log.filter(line => /^forgot/.test(line)),["forgot new"]);
  assert.ok(p.log.indexOf("forgot new") > p.log.findIndex(line => line[0] === "change"));
  assert.equal(await native.removeKey(),1);
  assert.equal(p.log.filter(line => /^forgot/.test(line)).length,1);
  assert.deepEqual(asked,[[9,1],[6,0]]);
  assert.deepEqual(p.log.filter(line => /^remember/.test(line)),["remember CQ== true","remember Bg== false"]);
});

test("a key that Blood refuses changes nothing, and without a second key there is nothing to remove", async () => {
  const used = Uint8Array.of(5);
  const p = page({app_change_keys: () => (p.put(31,"Full."),false)},{vault:{id:"peer-pk1/a",used,material:"m",record:{}}});
  await assert.rejects(p.nativeDialogPage(home()).addKey(new AbortController().signal,() => {}),{message:"Full."});
  assert.deepEqual(p.log.filter(line => /^forgot/.test(line)),["forgot new"]);
  await assert.rejects(p.nativeDialogPage(home()).removeKey(),{message:"There is no other key to remove."});
  assert.ok(!p.log.some(line => line[0] === "change" || /^remember/.test(line)));
});

test("whoever left adds no key, and a request hears of it", async () => {
  const wait = new AbortController(), used = Uint8Array.of(5);
  let given, answer;
  const p = page({},{vault:{id:"peer-pk1/a",used,material:"m",record:{}},askKey: (_create,_backup,_exclude,more) => { given = more; return new Promise(done => { answer = done; }); }});
  const adding = p.nativeDialogPage(home()).addKey(wait.signal,() => {});
  await rest();
  assert.equal(given?.signal,wait.signal);
  wait.abort();
  answer({id:Uint8Array.of(9),material:"new"});
  await assert.rejects(adding);
  assert.deepEqual(p.log.filter(line => /^forgot/.test(line)),["forgot new"]);
  assert.ok(!p.log.some(line => line === "app_change_keys" || line[0] === "change" || /^remember/.test(line)));
});

test("listings stay with their community", () => {
  const p = page(), native = p.nativeDialogPage(home());
  p.saved.set("c2/listing/aa",utf8.encode("other"));
  native.saveListing("bb","mine");
  assert.deepEqual([...native.listings()],["mine"]);
  native.forgetListing("aa");
  native.forgetListing("bb");
  assert.deepEqual([...p.saved.keys()],["c2/listing/aa"]);
  assert.equal(p.log.filter(line => line === "persist").length,2);
});

test("without a clipboard the answer is a refusal, and with one it is asked during the press", async () => {
  const e = errand();
  const p = page();
  assert.doesNotThrow(() => p.dialogOrders(p.nativeDialogPage(home()))({act:"copy",run:1,tag:"code",text:"x"},e.answer));
  await rest();
  assert.deepEqual(plain(e.heard),[{what:"copied",tag:"code",run:1}]);
  const got = [], q = page({},{navigator:{clipboard:{writeText: async words => { got.push(words); }}}});
  q.nativeDialogPage(home()).copy("x");
  assert.deepEqual(got,["x"]);
});

test("a meeting is the member's side", () => {
  const p = page();
  p.nativeDialogPage(home()).transport("s",true,"a","b","c","open","receive");
  assert.deepEqual([...p.log[0]],["pair","s",true,"a","b","c",true,"open","receive"]);
});

test("a Tor community has no direct connections", () => {
  const p = page();
  p.devices("w",() => {},true,7n);
  assert.ok(p.nativeDialogPage(home({tor:true})).links === null);
  assert.ok(p.nativeDialogPage(home()).links);
  assert.deepEqual([...p.log[0]],["direct","w",true]);
});

test("a member is reached with the key of the two, and a refused one is not", () => {
  const p = page({app_introduction: (at, slot, ...ticks) => { assert.deepEqual([at,...ticks],[7n,1,1]); if (slot !== 2) return 0; p.put(30,Uint8Array.of(1)); p.put(31,Uint8Array.of(2)); return 2; }});
  p.devices("w",() => {},true,7n);
  const act = p.dialogOrders(p.nativeDialogPage(home())), e = errand();
  assert.doesNotThrow(() => act({act:"link-reach",run:4,slot:3},e.answer));
  assert.deepEqual(plain(e.heard),[{what:"link-failed",slot:3,run:4}]);
  act({act:"link-reach",run:4,slot:2},e.answer);
  const [,key,label,first,,{known,left}] = p.log.findLast(Array.isArray);
  assert.deepEqual([[...key],label,first,known],[[1],"w",false,true]);
  assert.ok(left() > 899000 && left() <= 900000);
});

test("a call from the gate waits for the dialogs and comes once", () => {
  const p = page(), e = errand();
  const link = p.devices("w",() => {},true,7n);
  link.dial(1);
  const act = p.dialogOrders(p.nativeDialogPage(home()));
  act({act:"link-watch",run:2},e.answer);
  assert.deepEqual(plain(e.heard),[{what:"link-dial",slot:1,run:2}]);
  link.show(true);
  link.refresh();
  assert.equal(e.heard.length,1);
  const again = errand();
  act({act:"link-watch",run:3},again.answer);
  assert.equal(again.heard.length,0);
  link.dial(1);
  assert.equal(again.heard.length,1);
});

test("a remembered member is read, and a damaged entry is not", () => {
  const record = "standard-reconnect/v1/w";
  for (const [size,slots] of [[33,[2]],[32,[]]]) {
    const p = page(), e = errand();
    p.saved.set(record,new Uint8Array(size).fill(2));
    p.devices("w",() => {},true,7n);
    const act = p.dialogOrders(p.nativeDialogPage(home()));
    act({act:"link-watch",run:2},e.answer);
    assert.deepEqual(e.heard.map(news => news.slot),slots);
    act({act:"link-end",run:3,on:true},errand().answer);
    assert.ok(p.saved.has(record));
    act({act:"link-end",run:3},errand().answer);
    assert.ok(!p.saved.has(record));
    assert.equal(p.log.filter(line => line === "persist").length,1);
  }
});

test("pagehide ends an invite and stops the scanner even after lock or a fatal error removed the controls", () => {
  const invites = fs.readFileSync(path.join(__dirname,"../../static/invites.js"),"utf8");
  for (const removed of [false,true]) {
    const controls = {}, hidden = [], ended = [];
    let gone = false;
    const scope = vm.createContext({
      $: id => gone ? null : controls[id] ??= {children:[]},
      document:{querySelectorAll: () => []},
      addEventListener(name,fn) { if (name === "pagehide") hidden.push(fn); },
      discardTor() {}, cancelPhone() {}, clearTimeout() {}, clearInterval: id => { if (id) ended.push(id); },
      ended
    });
    vm.runInContext(invites,scope);
    vm.runInContext(`
      liveTransfer = {abort() { ended.push("transfer"); }};
      animation = {timer:"frames"};
      camera = {stream:{getTracks: () => [{stop() { ended.push("camera"); }}]}};
      $("shortValue").value = "private";
    `,scope);
    gone = removed;
    for (let i=0;i<2;i++) for (const hide of hidden) hide();
    assert.deepEqual(ended.sort(),["camera","frames","transfer"]);
    if (!removed) assert.equal(controls.shortValue.value,"");
  }
});
