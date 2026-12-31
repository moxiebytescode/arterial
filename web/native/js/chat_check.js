// Runs chat.js against a page that stands in for Blood, once as it is and once for each broken copy. See ./check.
const source = id => new TextDecoder().decode(Uint8Array.fromBase64(document.getElementById(id).textContent.replace(/\s/g,"")));
const chat = source("chat");
const files = source("files");
const end = files.indexOf("async function readFile");

// What chat.js finds in the page. `call` answers as web/wasm/exports.blood does, and seals by adding one to each byte.
const page = `
  const $ = id => document.getElementById(id), utf8 = new TextEncoder(), text = new TextDecoder();
  const outputs = [], decoded = i => text.decode(outputs[i] ?? new Uint8Array()), empty = new Uint8Array();
  const nativeOrders = {}, vault = {id:"vault"}, calls = [];
  let tab = 1n, stopped = false, whole = true, begun = 0;
  function call(name,at,...rest) {
    calls.push([name,at,...rest]);
    if (name === "app_begin_file") {
      begun++;
      outputs[32] = utf8.encode("place" + begun);
      outputs[33] = utf8.encode("4");
      outputs[35] = utf8.encode("Preparing · 0%");
      return BigInt(begun);
    }
    if (name === "app_slice") outputs[34] = rest[0].map(b => b + 1);
    if (name === "app_finish_file") return whole;
    return true;
  }
  // web/static/storage.js, with a memory that forgets.
  const disk = new Map(), soon = () => new Promise(done => setTimeout(done));
  async function recordPart(place,i,bytes) { await soon(); if (bytes) disk.set(place + "/" + i,bytes); return disk.get(place + "/" + i); }
  async function eraseParts(place) { await soon(); for (const key of [...disk.keys()]) if (key.startsWith(place + "/")) disk.delete(key); }
  let stageFile = () => { throw Error("the page's own"); };
`;

async function run(copy) {
  const frame = document.createElement("iframe");
  document.body.append(frame);
  const w = frame.contentWindow;
  w.document.body.innerHTML = '<p id="prepared"></p><p id="preparing"></p><p id="file-notice"></p>';
  const script = w.document.createElement("script");
  script.textContent = page + files.slice(0,end) + copy
    + "\nwindow.t = {calls,recordPart,order:(o,a) => nativeOrders.chat(o,a),stage:(...a) => stageFile(...a),zoneSeconds,set:v => { if ('tab' in v) tab = v.tab; if ('whole' in v) whole = v.whole; }};";
  w.document.body.append(script);
  const t = w.t;
  const said = [];
  const say = (what,got) => said.push(what + ": " + JSON.stringify(got));
  // An errand as the loop gives it. After the last answer, or with its community, it is over.
  const errand = () => {
    const heard = [];
    const answer = news => { if (!answer.done) { heard.push(news); answer.done = true; } };
    answer.more = news => { if (!answer.done) heard.push(news); };
    answer.over = () => !!answer.done;
    answer.heard = heard;
    return answer;
  };
  const order = async o => { const a = errand(); await t.order(o,a); return a.heard; };
  const file = (name,...bytes) => new w.File([new Uint8Array(bytes)],name);
  const send = (id,words="w",all=true) => ({SendFile:{peer:"p",words,file:id,all}});

  const one = errand(), two = errand();
  t.order("Listen",one);
  say("staged",t.stage("p","a.txt",file("a.txt",1,2,3,4,5)));
  say("picked",one.heard);

  // While the file is read, another community comes on screen.
  const going = order(send(1));
  t.set({tab:2n});
  t.order("Listen",two);
  say("saved",await going);
  say("for",t.calls.filter(c => c[0] === "app_begin_file").map(c => [String(c[1]),new TextDecoder().decode(c[2]),String(c[3]),c[4],new TextDecoder().decode(c[5]),new TextDecoder().decode(c[6])]));
  say("stored",[[...await t.recordPart("place1",0)],[...await t.recordPart("place1",1)]]);
  say("elsewhere",[t.stage("q","b.txt",file("b.txt",9)),one.heard.length,two.heard]);

  // Blood refuses it. The parts go, and the file stays for another try.
  t.set({whole:false});
  say("refused",await order(send(2)));
  say("discarded",await t.recordPart("place2",0) ?? null);
  t.set({whole:true});
  say("again",await order(send(2)));
  say("forgotten",await order({Forget:{0:2}}));
  say("gone",await order(send(2)));

  // The bytes go with their community, and nobody hears of a new file there.
  t.set({tab:1n});
  one.done = true;
  say("closed",t.stage("p","c.txt",file("c.txt",7)));
  say("closed file",await order(send(1)));
  t.set({tab:2n});
  say("still open",[t.stage("q","d.txt",file("d.txt",7)),two.heard.length]);

  // Both changes of 2026, a second before and at the change, and a time that is no time.
  say("zone",[1772953199000,1772953200000,1793512799000,1793512800000,2**60].map(t.zoneSeconds));
  frame.remove();
  return said.join("\n");
}

const expected = `staged: true
picked: [{"Picked":{"peer":"p","file":{"id":1,"name":"a.txt","size":5}}}]
saved: [{"FileSaved":{"file":1,"ok":true}}]
for: [["1","a.txt","5",true,"chat","w"]]
stored: [[2,3,4,5],[6]]
elsewhere: [true,1,[{"Picked":{"peer":"q","file":{"id":2,"name":"b.txt","size":1}}}]]
refused: [{"FileSaved":{"file":2,"ok":false}}]
discarded: null
again: [{"FileSaved":{"file":2,"ok":true}}]
forgotten: ["Forgotten"]
gone: [{"FileSaved":{"file":2,"ok":false}}]
closed: false
closed file: [{"FileSaved":{"file":1,"ok":false}}]
still open: [true,2]
zone: [-18000,-14400,-14400,-18000,0]`;

const broken = [
  ["says saved when it was refused","ok = !!found && !!await writeFile","ok = !!found; await writeFile"],
  ["keeps forgotten bytes","kept.delete(order.Forget[0]);",""],
  ["keeps the bytes of a closed community","if (ear.over()) kept.delete(id);",";"],
  ["tells a closed community","if (ear.over()) ears.delete(at);",";"],
  ["mixes up communities","const ear = ears.get(tab);","const ear = ears.values().next().value;"],
  ["loses the choice to ask everyone","words,all);","words);"],
  ["has one offset for all times","new Date(Number(ms))","new Date(1793512800000)"],
];

// ./check reads the console. The names of the runs show where one of them stopped.
const say = words => console.log("chat.js: " + words);
try {
  if (end < 0) throw Error("files.js has no readFile any more");
  say("as it is");
  const got = await run(chat);
  if (got !== expected) throw Error("expected\n" + expected + "\n\ngot\n" + got);
  for (const [what,from,to] of broken) {
    say(what);
    if (!chat.includes(from)) throw Error("nothing to break");
    // A copy that cannot run at all would prove nothing, so its error ends the check.
    if (await run(chat.replace(from,to)) === expected) throw Error("not caught");
  }
  say("PASS, and " + broken.length + " broken copies caught");
} catch (error) { say("FAIL " + error.message); }
say("ended");
