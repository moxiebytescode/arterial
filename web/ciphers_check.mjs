// The page's encryption as it ships, in Node: web/static/ciphers.js and host.js with the Wasm module of the page. The
// code from before the `webcrypto` package stands below, and each has to read what the other wrote.
//   node web/ciphers_check.mjs [APP.wasm]      Run web/native/bundle first.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
Uint8Array.fromBase64 ??= text => new Uint8Array(Buffer.from(text,"base64"));
Uint8Array.prototype.toBase64 ??= function() { return Buffer.from(this).toString("base64"); };
Uint8Array.prototype.toHex ??= function() { return Buffer.from(this).toString("hex"); };
const read = name => readFileSync(new URL(name,import.meta.url),"utf8"), host = read("host/host.js"), device = read("static/device.js");
const module = new WebAssembly.Module(readFileSync(process.argv[2] ?? new URL("../build/native/app.wasm",import.meta.url)));
const from = (source, first, last) => {
  const at = source.indexOf(first), end = source.indexOf(last,at);
  assert(at >= 0 && end > at,first);
  return source.slice(at,end);
};
const parts = [
  from(host,"function lend(","\n// A browser can end a script"),from(host,"async function storageKey(","\nfunction commit()"),
  from(host,"async function openExport(","\n// Capture both"),from(device,"async function pairTransport(","\nfunction drawPairQR("),
  read("static/friend.js").match(/async function friendChannel\([^]*?\n}/)[0],
  read("static/updates.js").match(/async function signedText\([^]*?\n}/)[0],
  from(read("static/introduction.js"),"async function signalBox(","\n// Brings two pages"),
];
// `wires` is the introducer between two pages.
async function page(change = source => source) {
  const names = ["storageKey","importProfileKey","wrapKey","wrapContext","profileKey","readSnapshot","sealSnapshot","openExport","requestKey","unwrapKey","sealFor","signedText","signalBox","crypt","ciphers","withKey","forgetKey","startCiphers","openStore","closeStore","changeKeys","save","pairTransport","pairChannel","friendChannel"];
  const made = Function(`
    const utf8 = new TextEncoder(), text = new TextDecoder(), empty = new Uint8Array(), env = {}, saved = new Map(), disk = new Map(), taken = [], randoms = [], shelf = {};
    // Blood and the browser's storage, as far as a profile needs them. shelf.write takes the place of the next transaction.
    const random = n => { const made = crypto.getRandomValues(new Uint8Array(n)); randoms.push(made); return made; };
    const navigator = {locks:{}}, stop = () => { shelf.stopped = true; }, cutShort = () => false, openDatabase = async () => {}, refusal = () => Error("refused");
    const call = (name,creating,found,verified) => name !== "app_may_open" || (creating ? !found : !!(found && verified));
    // What the screens of a pairing need. Blood takes everything there.
    const elements = {}, $ = id => elements[id] ??= {focus() {}}, decoded = () => '{"onion":false}', torNetwork = "", linkLimit = 1024 * 1024, keys = {};
    const clearDevice = () => {}, inspectInvite = () => {};
    let phonePair, deviceTicket;
    async function transaction(id, record) {
      if (record === undefined) return disk.get(id);
      const write = shelf.write;
      shelf.write = null;
      const value = await record;
      await write?.();
      disk.set(id,value);
    }
    let vault, durable = Promise.resolve();
    const directPair = (_session,_secret,_desktop,open,receive) => { shelf.paired = {open,receive}; };
    const stopped = false, front = null, torLine = null, wires = {}, introduction = () => ({by:"test"});
    const rendezvous = {test:async (derive,side,_signal,hear) => {
      wires.bits = (await derive("onion host")).toHex();
      wires["hear" + side] = hear;
      return data => { wires.last = data; };
    }};
    ${change(read("../pkg/webcrypto/webcrypto.js").replace(/^if \(typeof module.*$/m,""),"package").replace("const held = new Map()","const held = shelf.held = new Map()")}
    ${change(read("static/ciphers.js"),"ciphers")}
    { const take = ciphers.take; ciphers.take = number => { const bytes = take(number); taken.push(bytes); return bytes; }; }
    ${change(parts.join("\n"),"page")}
    return {${names.join()},saved,wires,env,disk,taken,randoms,shelf,vault:() => vault,settled:() => durable,wasm:() => cipherWasm,
      // The module breaks on the next answer. Promise of when it came.
      breaks:() => new Promise(done => { cipherWasm = {...cipherWasm,app_cipher_heard() { done(); throw Error("trapped"); }}; })};`)();
  await made.startCiphers(module);
  return Object.assign(made,{again:() => page(change)});
}

// The code from before, word for word but for `utf8`, `text` and `random`.
const old = (() => {
  const utf8 = new TextEncoder(), text = new TextDecoder(), random = n => crypto.getRandomValues(new Uint8Array(n));
  async function storageKey(password, salt) {
    const material = await crypto.subtle.importKey("raw", utf8.encode(password), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name:"PBKDF2", hash:"SHA-256", salt, iterations:600000 },
      material, { name:"AES-GCM", length:256 }, false, ["encrypt", "decrypt"]);
  }
  const deriveFrom = (material, salt, use, extractable = false) =>
    crypto.subtle.deriveKey({name:"HKDF",hash:"SHA-256",salt,info:utf8.encode(use)},material,
      {name:"AES-GCM",length:256},extractable,["encrypt","decrypt"]);
  const importProfileKey = raw => crypto.subtle.importKey("raw",raw,"AES-GCM",false,["encrypt","decrypt"]);
  const wrapContext = (id, key) => utf8.encode("Arterial key wrap v1/"+id+"/"+key.toBase64());
  async function profileKey({id,record,used,material}) {
    if (!record.keys)
      return new Uint8Array(await crypto.subtle.exportKey("raw",await deriveFrom(material,record.salt,"Arterial passkey snapshot v1/"+id,true)));
    const wrap = record.keys.find(key => key.id.toBase64() === used.toBase64());
    const key = await deriveFrom(material,wrap.salt,"Arterial key wrap v1/"+id);
    return new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:wrap.iv,additionalData:wrapContext(id,used)},key,wrap.data));
  }
  async function readSnapshot(id, snapshot, key) {
    const plain = await crypto.subtle.decrypt({ name:"AES-GCM", iv:snapshot.iv, additionalData:utf8.encode(id) }, key, snapshot.data);
    return JSON.parse(text.decode(plain));
  }
  async function sealSnapshot(id, key, plain) {
    const iv = random(12);
    return {iv,data:await crypto.subtle.encrypt({ name:"AES-GCM", iv, additionalData:utf8.encode(id) }, key, plain)};
  }
  async function wrap(open, id, material, raw) {
    const salt = random(16), iv = random(12);
    const wrapper = await deriveFrom(material,salt,"Arterial key wrap v1/"+open.id);
    const data = await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:wrapContext(open.id,id)},wrapper,raw);
    return {id,salt,iv,data};
  }
  const exportContext = utf8.encode("arterial attachment v1");
  const sealExport = async (key,iv,body) => crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:exportContext},key,body);
  const openExport = (key,bytes) => crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(0,12),additionalData:exportContext},key,bytes.slice(12));
  async function box(secret, scope) {
    const material = await crypto.subtle.importKey("raw",secret,"HKDF",false,["deriveBits"]);
    const derive = async name => new Uint8Array(await crypto.subtle.deriveBits({
      name:"HKDF",hash:"SHA-256",salt:utf8.encode(scope),info:utf8.encode(name)
    },material,256));
    const key = await crypto.subtle.importKey("raw",await derive("messages"),"AES-GCM",false,["encrypt","decrypt"]);
    return {derive,key,topic:"arterial/v1/" + (await derive("address")).toHex() + "/"};
  }
  return {utf8,text,random,storageKey,importProfileKey,profileKey,readSnapshot,sealSnapshot,wrap,sealExport,openExport,box,
    material:raw => crypto.subtle.importKey("raw",raw,"HKDF",false,["deriveKey"])};
})();
const {utf8,random} = old, plain = utf8.encode('[["a","YQ=="]]'), entries = [["a","YQ=="]], join = (a, b) => Uint8Array.of(...a,...new Uint8Array(b));
// Turns a refusal to open something into the finding that it is. Any other error is none.
const opens = (work, why) => work.catch(error => { if (error.name === "OperationError" || error.name === "DataError") assert.fail(why + " does not open: " + error.name); throw error; });
const refuses = (work, name) => assert.rejects(work,error => error.name === name);

async function profiles(p) {
  const id = "peer-v3/x", salt = random(16), [mine,theirs] = await Promise.all([p,old].map(x => x.storageKey("pass word",salt)));
  assert.equal(typeof mine,"bigint");
  assert.deepEqual(await opens(p.readSnapshot(id,await old.sealSnapshot(id,theirs,plain),mine),"an earlier profile"),entries);
  const saved = await p.sealSnapshot(id,mine,plain);
  assert.deepEqual(await old.readSnapshot(id,saved,theirs),entries);
  assert.equal(saved.iv.length,12);
  assert.notDeepEqual(saved.iv,(await p.sealSnapshot(id,mine,plain)).iv);
  await refuses(p.readSnapshot("peer-v3/y",saved,mine),"OperationError");
  await refuses(p.readSnapshot(id,saved,await p.storageKey("another",salt)),"OperationError");
  await refuses(p.crypt("export",{key:mine}),"DataError");
  // An export, also one that an earlier key of the profile made.
  const iv = random(12), raw = random(32), earlier = await old.importProfileKey(raw.slice());
  assert.deepEqual(await p.openExport({key:mine},join(iv,await old.sealExport(theirs,iv,plain))),plain);
  p.saved.set("export-keys",Uint8Array.of(...random(32),...raw));
  assert.deepEqual(await p.openExport({key:mine},join(iv,await old.sealExport(earlier,iv,plain))),plain);
  const made = await p.crypt("seal attachment",{key:mine,data:plain});
  assert.deepEqual(new Uint8Array(await old.openExport(theirs,join(made.iv,made.data))),plain);
}
async function passkeys(p) {
  const id = "peer-pk1/x", used = random(20), secret = random(32), theirs = await old.material(secret.slice()), mine = await p.ciphers.adopt(secret);
  assert(secret.every(x => !x),"the secret stays");
  const single = {id,used,record:{salt:random(16)}};
  assert.deepEqual(await p.profileKey({...single,material:mine}),await old.profileKey({...single,material:theirs}));
  const raw = random(32), wrapped = await old.wrap({id},used,theirs,raw), several = {id,used,record:{keys:[wrapped]}};
  assert.deepEqual(await p.profileKey({...several,material:mine}),raw);
  const salt = random(16), seal = await p.withKey(p.wrapKey(id,mine,salt),key => p.crypt("seal wrap",{key,data:raw,about:p.wrapContext(id,used)}));
  several.record.keys = [{id:used,salt,...seal}];
  assert.deepEqual(await old.profileKey({...several,material:theirs}),raw);
  several.record.keys[0].data = random(48);
  await refuses(p.profileKey({...several,material:mine}),"OperationError");
}
// Which keys stay with the page, and what is left of the raw ones. Every run has a page to itself.
const patched = async (name, change, work) => {
  const real = crypto.subtle[name];
  crypto.subtle[name] = (...all) => change(all) ?? real.apply(crypto.subtle,all);
  try { return await work(); } finally { delete crypto.subtle[name]; }
};
const lacksOne = (name, work) => patched("importKey",([,,what]) => (what.name ?? what) === name ? Promise.reject(new DOMException("","NotSupportedError")) : undefined,work);
const quiet = async work => { const {warn} = console; console.warn = () => {}; try { return await work(); } finally { console.warn = warn; } };
async function keepers(p) {
  const id = "peer-pk1/x", used = random(20), secret = random(32), other = random(20), backup = random(32);
  const live = () => [...p.shelf.held.keys()].sort(), key = async (id = used, from = secret) => ({id,material:await p.ciphers.adopt(from.slice())});
  // An AES key as bytes, or a new one that the page drew.
  const raw = () => [...p.taken,...p.randoms].filter(bytes => bytes.length === 32);
  // Every list of earlier keys that was put into the profile.
  const lists = [], put = p.saved.set;
  p.saved.set = (name, value) => { if (name === "export-keys") lists.push(value); return put.call(p.saved,name,value); };
  const cleared = why => { assert(raw().length,why); assert(raw().every(bytes => bytes.every(x => !x)),"raw bytes of a key stay after " + why); p.taken.length = p.randoms.length = 0; };
  const none = why => assert.deepEqual(live(),[],"a key stays after " + why);
  const close = async () => { p.closeStore(); p.closeStore(); await p.settled(); await new Promise(done => setTimeout(done)); };
  const importFails = nth => { let n = 0; return ([,,what]) => (what.name ?? what) === "AES-GCM" && ++n === nth ? Promise.reject(new DOMException("","OperationError")) : undefined; };

  await lacksOne("HKDF",async () => refuses(p.openStore(id,{id:used,material:1n},true),"NotSupportedError"));
  // Which ones it lacks is asked first, and that takes an AES key too.
  await patched("importKey",importFails(2),async () => refuses(p.openStore(id,await key(),true),"DataError"));
  cleared("a new profile that failed");
  none("a new profile that failed");
  await p.openStore(id,await key(),true);
  cleared("a new profile");
  p.saved.set("a",plain);
  p.save();
  // The save is still on its way and needs the key.
  p.closeStore();
  await opens(p.settled(),"the profile of a save on its way");
  assert(p.disk.has(id),"a save lost its key");
  await close();
  none("a profile that was closed");

  await refuses(p.openStore(id,await key(used,random(32)),false),"Error");
  p.taken.length = 0;
  none("another passkey");
  await assert.rejects(p.openStore("peer-v3/x",await key(),false),/Choose the unlock method/);
  none("the wrong kind of key");
  p.disk.set("peer-v3/y",{salt:random(16),...await p.sealSnapshot("peer-v3/y",1n,plain).catch(() => ({iv:random(12),data:random(32)}))});
  await refuses(p.openStore("peer-v3/y","wrong",false),"Error");
  none("a wrong password");

  await p.openStore(id,await key(),false);
  cleared("an unlock");
  const open = p.vault(), before = live(), first = p.disk.get(id), extra = await key(other,backup);
  assert.equal(before.length,2);
  const held = [{id:used,material:open.material},extra], ids = held.map(({id}) => id.toBase64());
  const fails = async (why, work) => {
    await quiet(() => assert.rejects(work(),/nothing changed/));
    cleared(why);
    assert.deepEqual(live(),[...before,extra.material].sort(),"a key stays or went after " + why);
    assert(lists.length || !why.endsWith("not saved"),"no list of earlier keys");
    for (const list of lists.splice(0)) assert(list.every(x => !x),"the old key stays beside the profile after " + why);
    assert.equal(p.disk.get(id),first);
    assert.equal(p.saved.has("export-keys") && p.saved.get("export-keys").length,0);
  };
  await fails("a change that was not saved",() => { p.shelf.write = async () => { throw Error("full"); }; return p.changeKeys(open,ids,held); });
  await fails("a seal that failed",() => patched("encrypt",() => Promise.reject(new DOMException("","OperationError")),() => p.changeKeys(open,ids,held)));
  await fails("a new key that failed",() => patched("importKey",importFails(1),() => p.changeKeys(open,ids,held)));
  const old = open.key;
  await p.changeKeys(open,ids,held);
  cleared("a change");
  assert(!live().includes(old) && live().includes(open.key) && live().includes(open.material),"the wrong key went");
  p.forgetKey(extra.material);
  // The key in use still saves, changes keys and opens, and so does the backup.
  p.save();
  await p.settled();
  await p.changeKeys(open,ids.slice(0,1),held.slice(0,1));
  p.save();
  await p.settled();
  await close();
  none("the last change");
  await p.openStore(id,await key(),false);
  await close();
  none("the end");
}
const turn = () => new Promise(done => setTimeout(done));
const until = async (done, why) => { for (let i=0; i<400 && !done(); i++) await new Promise(next => setTimeout(next,5)); assert(done(),why); };
// `save` as the page has it, for three saves that were ordered at once. web/storage_tests.blood has the model: a save that
// does not follow a saved one is not written, and the page stops.
async function saves(first) {
  for (let ways=0; ways<8; ways++) {
    const p = await first.again(), id = "peer-v3/x", good = n => !(ways >> n & 1);
    await p.openStore(id,"pass word",true);
    for (const n of [0,1,2]) {
      p.saved.set("a",Uint8Array.of(n));
      p.shelf.write = async () => { if (!good(n)) throw Error("full"); };
      p.save();
    }
    const ended = await p.settled().then(() => true,() => false);
    await turn();
    const whole = [0,1,2].findIndex(n => !good(n)), last = whole < 0 ? 2 : whole - 1, record = p.disk.get(id);
    const found = record ? (await p.readSnapshot(id,record,p.vault().key))[0][1] : null;
    assert.equal(found,last < 0 ? null : Buffer.of(last).toString("base64"),"the last save on the disk");
    assert.deepEqual([ended,!!p.shelf.stopped],[ways === 0,ways !== 0],"what the page believes");
  }
}
// A module that breaks on an answer ends the save that waits for it, and the page stops.
async function trapped(first) {
  const p = await first.again();
  await p.openStore("peer-v3/x","pass word",true);
  const broke = p.breaks();
  let ended = "waiting";
  p.save();
  p.settled().then(() => { ended = "saved"; },() => { ended = "failed"; });
  await broke;
  await turn();
  assert.deepEqual([ended,!!p.shelf.stopped,p.disk.size],["failed",true,0],"a save whose answer broke the module");
}
// The private key of a phone and of a guest opens everything that is sealed for it, and is gone after the pairing.
async function pairings(p) {
  const rsa = {name:"RSA-OAEP",hash:"SHA-256"}, b64 = bytes => new Uint8Array(bytes).toBase64(), live = () => p.shelf.held.size;
  const begin = async how => {
    const control = new AbortController(), said = [], failed = [], compared = [];
    const session = {control,active:() => !control.signal.aborted,note() {},shown() {},direct() {},fail:why => failed.push(why)};
    const work = how === "device" ? p.pairChannel(session,null,false,null,null,random(32))
      : p.friendChannel(session,"#friend=s",null,null,random(32),"Ada",() => compared.push(1),() => {},() => {});
    return {control,said,failed,compared,session,work};
  };
  const wrap = async (pub, raw, label) => b64(await crypto.subtle.encrypt({...rsa,...label && {label:utf8.encode(label)}},await crypto.subtle.importKey("spki",Uint8Array.fromBase64(pub),rsa,false,["encrypt"]),raw));

  for (const how of ["device","friend"]) {
    const before = live(), g = await begin(how);
    await g.work;
    p.shelf.paired.open(line => g.said.push(line));
    const hears = line => p.shelf.paired.receive(line + "\n");
    if (how === "device") {
      const pub = g.said[0].trim(), raw = random(32), iv = random(12);
      hears(await wrap(pub,random(32)));
      await opens(g.session.cover,"the cover");
      const aes = await crypto.subtle.importKey("raw",raw,"AES-GCM",false,["encrypt"]);
      hears([await wrap(pub,raw),b64(iv),b64(await crypto.subtle.encrypt({name:"AES-GCM",iv},aes,random(40)))].join("."));
      await until(() => g.said.length > 1 || g.failed.length,"nothing came of the profile");
      assert.deepEqual([g.said[1],g.failed],["received\n",[]],"the profile arrives");
    } else {
      const [name,pub] = JSON.parse(g.said[0]);
      hears(JSON.stringify(await wrap(pub,random(32),JSON.stringify(["friend-v1","#friend=s",name,pub]))));
      await until(() => g.compared.length || g.failed.length,"nothing came of the words");
      assert.deepEqual([g.compared,g.failed],[[1],[]],"the words are compared");
    }
    g.control.abort();
    assert.equal(live(),before,"a private key after the pairing: " + how);

    const late = await begin(how);
    await patched("generateKey",() => { late.control.abort(); },() => late.work);
    assert.equal(live(),before,"a private key that came after Cancel: " + how);

    const half = await begin(how);
    await patched("exportKey",() => Promise.reject(new DOMException("","OperationError")),() => assert.rejects(half.work));
    half.control.abort();
    assert.equal(live(),before,"a private key without its public one: " + how);
  }
}
async function introductionFails(p) {
  const before = p.shelf.held.size, end = new AbortController();
  await patched("deriveKey",() => Promise.reject(new DOMException("","OperationError")),
    () => refuses(p.signalBox(random(32),"pair/x",1,end.signal,() => {},() => {}),"DataError"));
  end.abort();
  assert.equal(p.shelf.held.size,before,"the secret of an introduction that failed");
}
// Somebody who starts to pair reads at once that this browser cannot, and nobody is asked for anything.
async function lacking(p) {
  for (const name of ["RSA-OAEP","HKDF"]) {
    const said = [], session = {control:new AbortController(),active:() => true,note() {},fail:why => said.push(why)};
    p.shelf.paired = false;
    await lacksOne(name,() => p.pairTransport(session,false,null,null,random(32),true,() => {},() => {},async () => {}));
    assert.deepEqual([!!p.shelf.paired,said.length],[false,1],name);
    assert.match(said[0],/^This browser lacks a required/);
    await p.pairTransport(session,false,null,null,random(32),true,() => {},() => {},async () => {});
    assert.deepEqual([!!p.shelf.paired,said.length],[true,1],name);
  }
}
async function introductions(p) {
  const secret = random(32), end = new AbortController(), heard = [], theirs = await old.box(secret,"pair/x");
  const send = await p.signalBox(secret,"pair/x",1,end.signal,value => heard.push(value),() => {});
  assert.equal(p.wires.bits,(await theirs.derive("onion host")).toHex());
  const seal = async (value, side, iv = random(12)) => join(iv,await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:utf8.encode(theirs.topic + side)},theirs.key,utf8.encode(JSON.stringify(value))));
  p.wires.hear1(await seal("hello",2));
  // Its own side comes back, and one that was changed.
  p.wires.hear1(await seal("echo",1));
  const bad = await seal("bad",2);
  bad[20] ^= 1;
  p.wires.hear1(bad);
  p.wires.hear1(await seal("again",2));
  for (let i=0;i<200 && heard.length<2;i++) await new Promise(done => setTimeout(done,5));
  assert.deepEqual(heard,["hello","again"]);
  await send({a:1});
  const {last} = p.wires, open = await opens(crypto.subtle.decrypt({name:"AES-GCM",iv:last.slice(0,12),additionalData:utf8.encode(theirs.topic + 1)},theirs.key,last.slice(12)),"what an introduction says");
  assert.deepEqual(JSON.parse(old.text.decode(open)),{a:1});
  end.abort();
  await refuses(p.signalBox(secret,"pair/x",1,end.signal,() => {},() => {}),"Error");
}
async function devices(p) {
  const rsa = {name:"RSA-OAEP",hash:"SHA-256"}, label = utf8.encode("label"), raw = random(32), pair = n => crypto.subtle.generateKey({...rsa,modulusLength:n,publicExponent:new Uint8Array([1,0,1])},false,["decrypt","encrypt"]);
  const [[secret,shown],theirs,short] = await Promise.all([p.requestKey(),pair(3072),pair(2048)]);
  const pub = await crypto.subtle.importKey("spki",shown,rsa,true,["encrypt"]);
  assert.equal(pub.algorithm.modulusLength,3072);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({...rsa,label},pub,raw));
  assert.deepEqual(await p.unwrapKey(secret,sealed,"label"),raw);
  await refuses(p.unwrapKey(secret,sealed),"OperationError");
  const spki = async ({publicKey}) => new Uint8Array(await crypto.subtle.exportKey("spki",publicKey));
  assert.deepEqual(new Uint8Array(await opens(crypto.subtle.decrypt({...rsa,label},theirs.privateKey,await p.sealFor(await spki(theirs),raw,"label")),"what was sealed for a device")),raw);
  await refuses(p.sealFor(await spki(short),raw,"label"),"DataError");
}
async function updates(p) {
  const pair = await crypto.subtle.generateKey("Ed25519",true,["sign","verify"]), body = utf8.encode("release 1\n");
  const key = new Uint8Array(await crypto.subtle.exportKey("spki",pair.publicKey)).toBase64();
  const list = utf8.encode("signature " + new Uint8Array(await crypto.subtle.sign("Ed25519",pair.privateKey,body)).toBase64() + "\nrelease 1\n");
  assert.deepEqual(await p.signedText(list,key),body);
  list[list.length - 2] ^= 1;
  assert.equal(await p.signedText(list,key),null,"a release that was changed");
}
async function edges(p) {
  assert.deepEqual(await p.crypt("lacks"),[]);
  await refuses(p.crypt("nonsense"),"Error");
  assert.throws(() => p.env.host_crypto_order(),/Not here/);
  const verify = crypto.subtle.importKey;
  crypto.subtle.importKey = (format,raw,name,...rest) => name === "PBKDF2" ? Promise.reject(new DOMException("","NotSupportedError")) : verify.call(crypto.subtle,format,raw,name,...rest);
  try {
    assert.deepEqual(await p.crypt("lacks"),["PBKDF2"]);
    await refuses(p.storageKey("x",random(16)),"NotSupportedError");
  } finally { delete crypto.subtle.importKey; }
  // Nothing that was secret came into the memory of the module.
  const words = "a password that is easy to find", salt = random(16);
  await p.sealSnapshot("id",await p.storageKey(words,salt),utf8.encode(words));
  assert(!Buffer.from(p.wasm().memory.buffer).includes(words),"a password is in the module");
  assert(Buffer.from(p.wasm().memory.buffer).includes("password key"),"this would find it");
}

const p = await page();
await keepers(await page());
await lacking(p);
const parties = {profiles,passkeys,introductions,devices,updates,edges,keepers,lacking,saves,trapped,pairings,introductionFails};
await Promise.all([profiles,passkeys,introductions,devices,updates].map(check => check(p)));
// These change what the browser does for everybody, so each runs alone.
for (const check of [edges,saves,trapped,pairings,introductionFails]) await check(p);
// What the check has to say, and what to replace by what. One after the other, because some of them change the browser.
const faults = {
  "another number of rounds": ["an earlier profile does not open","iterations:n","iterations:n + 1",profiles],
  "no label": ["what an introduction says does not open","additionalData:about},key,data),\n    3:","additionalData:new Uint8Array()},key,data),\n    3:",introductions],
  "RSA without its label": ["what was sealed for a device does not open","{name:\"RSA-OAEP\",label:about},key,data),\n    13","rsa,key,data),\n    13",devices],
  "every signature is right": ["a release that was changed","Uint8Array.of(result)","Uint8Array.of(1)",updates],
  "a secret that is not cleared": ["the secret stays","finally { secret.fill(0); }","finally { }",passkeys],
  "raw bytes after a failed unlock": ["raw bytes of a key stay after a new profile that failed","finally { raw.fill(0); }\n    } else","finally { }\n    } else",keepers,"page"],
  "raw bytes after a failed change": ["raw bytes of a key stay after a seal that failed","} finally { raw.fill(0); }\n    try {","raw.fill(0); } finally { }\n    try {",keepers,"page"],
  "the old key beside the profile": ["the old key stays beside the profile","    kept.fill(0,earlier.length);\n","",keepers,"page"],
  "a new key that was not saved stays": ["a key stays or went after a change that was not saved","      forgetKey(key);\n      throw error;","      throw error;",keepers,"page"],
  "keys of a profile that did not open stay": ["a key stays after a new profile that failed","    forgetStore(open);\n    throw error;","    throw error;",keepers,"page"],
  "a key goes before its save": ["the profile of a save on its way does not open","durable.catch(() => {}).then(() => forgetStore(open))","forgetStore(open)",keepers,"page"],
  "the key in use goes with the old one": ["the wrong key went","    forgetKey(open.key);\n    open.key = key;","    forgetStore(open);\n    open.key = key;",keepers,"page"],
  "pairing starts without what it needs": ["RSA-OAEP","if (await lacking(\"RSA-OAEP\",\"HKDF\",\"AES-GCM\"))","if (await lacking(\"AES-GCM\"))",lacking,"page"],
  "a save goes on after one that failed": ["the last save on the disk","before.then(async () => ({","before.catch(() => {}).then(async () => ({",saves,"page"],
  "a save that nobody hears of again": ["a save whose answer broke the module","    asked.get(ticket)?.fail(error);\n","",trapped,"ciphers"],
  "the private key of a pairing stays": ["a private key after the pairing: device","  else signal.addEventListener(\"abort\",end,{once:true});\n","",pairings,"page"],
  "a private key that comes after Cancel stays": ["a private key that came after Cancel","  if (signal.aborted) end();\n  else ","  ",pairings,"page"],
  "a private key without its public one stays": ["a private key without its public one","    forgetKey(secret);\n","",pairings,"page"],
  "a private key goes while it is needed": ["the cover does not open","  if (signal.aborted) end();","  end();\n  if (0);",pairings,"page"],
  "a guest whose private key stays": ["a private key after the pairing: friend","await pairingRequest(session.control.signal)","await requestKey()",pairings,"page"],
  "the secret of a failed introduction stays": ["the secret of an introduction that failed","    forgetKey(material);\n    throw error;","    throw error;",introductionFails,"page"],
};
for (const [what,[says,old,next,check,where = "package"]] of Object.entries(faults)) {
  const broken = await page((source, which) => { if (which !== where) return source; assert.equal(source.split(old).length,2,what); return source.replace(old,next); });
  const caught = await check(broken).then(() => null,error => error);
  assert(caught,"NOT CAUGHT: " + what);
  if (caught.code !== "ERR_ASSERTION" || !caught.message.startsWith(says)) throw Error("caught for another reason: " + what,{cause:caught});
}
console.log("ciphers: " + Object.keys(parties).join(", ") + " pass, and " + Object.keys(faults).length + " faults are caught");
