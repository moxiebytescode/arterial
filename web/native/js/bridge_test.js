// What bridge.js says of a Tor line that is not up, for the panel in the bar.
//   node --test web/native/js/bridge_test.js
const {test} = require("node:test"), assert = require("node:assert"), {readFileSync} = require("node:fs"), {join} = require("node:path");
const source = /function nativeAttempt[^]*?\n}/.exec(readFileSync(join(__dirname,"bridge.js"),"utf8"))[0];
const nothing = {stage:"",retry:false};
// A line that was never there, one without a client yet, one that tries, one that gave up, and one that is up.
const LINES = [[null,nothing],[false,nothing],[{up:false},nothing],[{up:false,client:{stage:"Looking"}},{stage:"Looking",retry:false}],
  [{up:false,client:{stage:"Gave up",canRetry:true}},{stage:"Gave up",retry:true}],[{up:true,client:{stage:"Looking",canRetry:true}},nothing]];
const holds = text => { const say = eval("(" + text + ")"); for (const [line,words] of LINES) assert.deepStrictEqual(say(line),words); };

test("an attempt is told while there is one, and a retry only while it can start",() => holds(source));
for (const [what,old,now] of [["a line that is up",'!!line && !line.up','!!line'],["a retry that cannot start",'!!line.client?.canRetry','true'],["no stage",'line.client?.stage || ""','""']])
  test("caught: " + what,() => { assert.equal(source.split(old).length,2); assert.throws(() => holds(source.replace(old,now)),assert.AssertionError); });

// A canvas that fails. `story` says what happens to each start: "early" is a loss before the first
// picture, "late" one after it, "both" one that the start and its page hear of, "trap" an error of Blood.
const text = readFileSync(join(__dirname,"bridge.js"),"utf8");
const canvas = /function nativeMayRetry[^]*?(?=\n\/\/ Elements of the page)/.exec(text)[0] + "\n" + /async function startNative[^]*?\n}/.exec(text)[0];
async function look(source, story, load = async () => {}) {
  const used = [], ends = [], settle = async () => { for (let i = 0; i < 40; i++) await null; };
  const trap = new WebAssembly.RuntimeError("trap");
  const native_host = {async start({fail}) {
    const what = story[used.length] ?? "fine";
    used.push("draw");
    if (used.length > 9) throw trap;
    await null;
    if (what === "early") throw Error("lost");
    if (what === "trap") throw trap;
    if (what === "both") fail(Error("lost"));
    const frames = {dead:what === "both"};
    if (what === "late") later.push(() => fail(Error("lost")));
    return frames;
  }};
  const later = [], ui = {lost:0,shown:null,get frames() { return this.shown; },set frames(it) { if (it?.dead) ends.push("dead"); this.shown = it; }}, crash = error => ends.push(error.message);
  const start = Function("nativeUi","native_host","crash","document","console","NATIVE_FONTS","nativeExports","nativePainted","nativeAnnounce","nativeSaid","let stopped = false;\n" + source + "\nreturn startNative;")
    (ui,native_host,crash,{fonts:{load}},{warn() {}},["f"],() => ({}),() => {},() => {},[]);
  start().catch(crash);
  await settle();
  while (later.length) { later.shift()(); await settle(); }
  return used.join(" ") + (ui.frames ? " shows" : "") + (ends.length ? " ends" : "");
}
// Three faults only cost the picture. The fourth ends the page, and so does any trap.
const STORIES = [[[],"draw shows"],[["late"],"draw draw shows"],[["early"],"draw draw shows"],[["both"],"draw draw shows"],
  [["late","late"],"draw draw draw shows"],[["early","early"],"draw draw draw shows"],[["both","both"],"draw draw draw shows"],[["early","late"],"draw draw draw shows"],
  [["late","late","late"],"draw draw draw draw shows"],[["early","early","early","early"],"draw draw draw draw ends"],[["late","late","late","late"],"draw draw draw draw ends"],[["trap"],"draw ends"]];
const told = async source => { for (const [story,end] of STORIES) assert.strictEqual(await look(source,story),end,story.join()); };

test("a fault of the canvas costs the picture and not the page",() => told(canvas));
for (const [what,old,now] of [["no second try","++nativeUi.lost > 3","++nativeUi.lost > 0"],
  ["a loss at the start ends it","if (stopped || !nativeMayRetry(error)) throw error;","throw error;"],["no end","++nativeUi.lost > 3","++nativeUi.lost > 99"],
  ["a trap that starts again","error instanceof WebAssembly.RuntimeError || ",""],["two canvases after one loss","    if (nativeUi.lost !== lost) return;\n    nativeUi.frames","    nativeUi.frames"]])
  test("caught: " + what,async () => { assert.equal(canvas.split(old).length,2); await assert.rejects(told(canvas.replace(old,now)),assert.AssertionError); });

// Orders of Files, against the errands of web/native/errands.blood in short: one is open until its last answer.
const orders = /const nativeQueue[^]*?(?=\nconst nativeDialogs)/.exec(text)[0];
async function preview(source, picture) {
  const open = new Set([7n]), heard = [];
  const nativeCall = (name,_canvas,ticket,...rest) => {
    const last = name === "answer" ? rest[0] === 1 : !rest[1];
    if (!open.has(ticket)) return;
    if (last) open.delete(ticket);
    heard.push(name === "answer" ? "end" : rest[1] ? "bytes" : "none");
  };
  const nativeOrders = {files: async (_order,answer) => { answer.preview(new Uint8Array(3)); await null; if (!picture) answer.preview(null); }};
  const {queue,run} = Function("nativeCall","call","nativeUi","nativeOrders","homes","utf8","crash","wakeNative","nativeSecond","let stopped = false;\n" + source + "\nreturn {queue:nativeQueue,run:runNativeOrders};")
    (nativeCall,(_name,_canvas,ticket) => open.has(ticket),{canvas:1n},nativeOrders,new Map(),new TextEncoder(),error => { throw error; },() => {},() => {});
  queue.push([7n,2,'{"name":"preview","key":"k"}']);
  run();
  for (let i = 0; i < 10; i++) await null;
  return heard.join(" ") + (open.size ? " open" : "");
}
const previews = async source => {
  assert.strictEqual(await preview(source,true),"bytes end");
  assert.strictEqual(await preview(source,false),"bytes none");
};
test("a preview hears that its bytes are no picture, and ends either way",() => previews(orders));
for (const [what,old,now] of [["an errand that never ends","if (!answer.over()) answer(); }","}"],["no word that it is no picture","Number(!!bytes)","1"]])
  test("caught: " + what,async () => { assert.equal(orders.split(old).length,2); await assert.rejects(previews(orders.replace(old,now)),assert.AssertionError); });

const refused = async () => { throw Error("no fonts here"); };
test("a browser that refuses the fonts still draws",async () => assert.strictEqual(await look(canvas,[],refused),"draw shows"));
test("caught: a refused font that ends the page",async () => {
  assert.equal(canvas.split(".catch(console.warn)").length,2);
  assert.notStrictEqual(await look(canvas.replace(".catch(console.warn)",""),[],refused),"draw shows");
});

test("the open Tor panel reads current hops and drops them on loss, pause or community switch",() => {
  let open = false, reads = 0;
  const source = readFileSync(join(__dirname,"integration.js"),"utf8");
  const doc = {getElementById:() => ({textContent:'{"version":1,"features":[]}'})};
  const {read,install} = Function("nativeUi","call","document",source +
    "\nreturn {read:nativeCircuits,install: value => desktopAdapter = parseDesktopAdapter(value)};")
    ({tab:1n},() => open,doc);
  const home = {tab:1n,tor:true}, line = {up:true,client:{circuits:() => [++reads]}};
  assert.deepEqual(read(home,line),[]);
  open = true;
  assert.deepEqual(read(home,line),[]);
  for (const bad of [{version:2,features:[]},{version:1,features:["circuits","circuits"]},
                     {version:1,features:["script"]},{version:1,features:"circuits"},
                     {version:1,features:["circuits"],code:"throw Error()"}]) {
    assert.throws(() => install(bad),/Unsupported desktop adapter/);
    assert.deepEqual(read(home,line),[]);
  }
  install(JSON.parse(readFileSync(join(__dirname,"../integration.json"),"utf8")));
  assert.deepEqual(read(home,line),[1]);
  assert.deepEqual(read(home,line),[2]);
  assert.deepEqual(read(home,{...line,paused:true}),[]);
  assert.deepEqual(read(home,{...line,up:false}),[]);
  assert.deepEqual(read({...home,tab:2n},line),[]);
  assert.deepEqual(read({...home,tor:false},line),[]);
  assert.deepEqual(read(null,line),[]);
  assert.equal(reads,2);
});
