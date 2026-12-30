// A Chrome for the checks of the native page, with nothing installed. `drive` starts one, gives `work` what a person can
// do with the page, and ends it however the work went.
const {spawn} = require("node:child_process"), fs = require("node:fs"), {tmpdir} = require("node:os"), {join} = require("node:path");
const pause = ms => new Promise(done => setTimeout(done,ms));
const found = () => {
  const name = process.env.CHROME ? fs.realpathSync(process.env.CHROME) : ["/opt/google/chrome/chrome","/usr/bin/chromium"].find(fs.existsSync);
  if (!name) throw Error("set CHROME to a Chrome binary");
  return name;
};

async function drive(name, work, {size = "1200,800", dense = 2, flags = ["--disable-gpu"], env = {}, ms = 80000} = {}) {
  const dir = fs.mkdtempSync(join(tmpdir(),"chrome-"));
  const child = spawn(found(),["--headless=new","--no-sandbox","--no-first-run","--remote-debugging-pipe","--window-size=" + size,"--force-device-scale-factor=" + dense,"--user-data-dir=" + dir,...flags,"about:blank"],
    {stdio:["ignore","ignore","ignore","pipe","pipe"],env:{...process.env,...env},detached:true});
  const gone = new Promise(done => child.on("exit",done));
  let id = 0, rest = "", session;
  const asked = new Map(), errors = [];
  child.stdio[4].setEncoding("utf8").on("data",data => {
    const all = (rest + data).split("\0");
    rest = all.pop();
    for (const m of all.map(text => JSON.parse(text))) {
      if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      asked.get(m.id)?.(m);
    }
  });
  const call = (method, params = {}) => new Promise((done,fail) => {
    const n = ++id;
    asked.set(n,m => { asked.delete(n); if (m.error) fail(Error(method + ": " + m.error.message)); else done(m.result); });
    child.stdio[3].write(JSON.stringify({id:n,method,params,...session && {sessionId:session}}) + "\0");
  });
  const ask = async expression => {
    const r = await call("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true});
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  // Waits for the control with this name, since a page is ready a little before its controls are. If several have it, this
  // takes the one on top.
  async function place(label, tags = "button", wait = 30000) {
    const same = label instanceof RegExp ? `${label}.test(e.ariaLabel ?? "")` : `e.ariaLabel === ${JSON.stringify(label)}`;
    const find = `(() => { const e = [...document.querySelectorAll(${JSON.stringify(tags.split(",").map(tag => "#surface " + tag).join())})].findLast(e => ${same}); if (!e) return null; const {x,y,width,height} = e.getBoundingClientRect(); return {x,y,width,height}; })()`;
    for (const end = Date.now() + wait; ; await pause(100)) {
      const at = await ask(find);
      if (at) return at;
      if (Date.now() > end) throw Error("never saw " + label);
    }
  }
  async function press(label, tags, wait) {
    const {x,y,width,height} = await place(label,tags,wait);
    for (const type of ["mousePressed","mouseReleased"]) await call("Input.dispatchMouseEvent",{type,x:x + width / 2,y:y + height / 2,button:"left",clickCount:1});
    await pause(200);
  }
  async function fill(label, words) { await press(label,"input"); await call("Input.insertText",{text:words}); }
  async function key(name, code) { for (const type of ["keyDown","keyUp"]) await call("Input.dispatchKeyEvent",{type,key:name,code:name,windowsVirtualKeyCode:code}); await pause(200); }
  // Each session owns a page. Bring it to the foreground for real keyboard
  // input and canvas animation even when the other member is still online.
  async function newTab() {
    session = undefined;
    const {targetId} = await call("Target.createTarget",{url:"about:blank"});
    session = (await call("Target.attachToTarget",{targetId,flatten:true})).sessionId;
    for (const area of ["Page","Runtime"]) await call(area + ".enable");
    const tab = session;
    return async () => { session = tab; await call("Page.bringToFront"); };
  }
  let clock;
  try {
    const firstTab = await newTab();
    return await Promise.race([work({call,ask,place,press,fill,key,pause,errors,newTab,firstTab}),new Promise((_done,fail) => { clock = setTimeout(() => fail(Error("took too long")),ms); }),gone.then(() => { throw Error("Chrome ended"); })]);
  } catch (error) { throw Error(name + ": " + error.message); }
  finally {
    clearTimeout(clock);
    try { process.kill(-child.pid,"SIGKILL"); } catch {}
    await gone;
    fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100});
  }
}
module.exports = {drive,found,pause};
