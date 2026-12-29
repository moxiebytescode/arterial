// Run only inside check-tor-generation's disposable private network. The
// fixture pins the same instrumented script on both sides of the update.
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {createHash} = require("node:crypto");
const {readFileSync,writeFileSync} = require("node:fs");
const {join} = require("node:path");
const {pathToFileURL} = require("node:url");
const {gzipSync} = require("node:zlib");
const {drive,pause} = require("./chrome.js");
const file = name => join(process.argv[2],name);
const html = readFileSync(file("after.html"),"utf8");
const original = html.split('<script type="module">')[1].split("</script>")[0];
const script = original + `
window.routeReady = () => !!front?.tor && !!torLine?.up;
window.applyLocal = async files => {
  const data = Object.fromEntries(Object.entries(files).map(([k,v]) => [k,Uint8Array.fromBase64(v)]));
  await desktopCache("arterial.desktop.1."+releaseSite.desktopKey,data);
  const line = torLine, prior = modules.get("tor"), profile = front;
  const desk = nativeUi.canvas, memory = wasm.memory, events = [];
  const handles = Array.from(nativeRoots.entries,([id,{kind}]) => [id,kind]);
  line.changed.add(up => events.push(up));
  window.inspectRoute = () => ({
    fresh:memory !== wasm.memory, changed:prior !== modules.get("tor"),
    same:line === torLine && profile === front && desk === nativeUi.canvas,
    kinds:handles.map(([,kind]) => kind),
    retained:handles.every(([id,kind]) => nativeRoots.entries.get(id)?.kind === kind),
    up:line.up, events, circuits:line.client.circuits().length
  });
  return checkDesktopUpdate(null,"automatic");
};`;
const hash = createHash("sha256").update(script).digest("base64");
const page = html.replace(original,() => script).replace(/'sha256-[^']+'/, "'sha256-"+hash+"'");
function withModule(id,name) {
  const bytes = readFileSync(file("trial/"+name+".wasm"));
  return page.replace(new RegExp('id="'+id+'">[^<]+'),() => 'id="'+id+'">'+gzipSync(bytes).toString("base64"));
}
writeFileSync(file("before.html"),withModule("tor","old").replace(/(id="desktopAdapter">)[^<]+/,'$1{"version":1,"features":[]}'));
writeFileSync(file("signed.html"),withModule("binary","summary"));
execFileSync("web/release-desktop",[file("signed.html"),file("signing.pem"),"2",file("release")]);
const files = Object.fromEntries(["desktop.txt","desktop.wasm","desktop.assets"].map(name =>
  [name,readFileSync(file("release/"+name)).toString("base64")]));

const options = {size:"1440,1300",dense:1,ms:480000,
  flags:["--disable-gpu","--disable-background-networking","--disable-component-update"]};
async function open(b) {
  await b.call("Network.enable");
  await b.call("Network.setBlockedURLs",{urls:["https://*","wss://*"]});
  await b.call("Page.navigate",{url:pathToFileURL(file("before.html")).href});
}
async function wait(b,expr,what) {
  for (const until = Date.now()+120000; Date.now()<until; await pause(400)) {
    if (b.errors.length) throw Error(b.errors.join());
    if (await b.ask(expr)) return;
  }
  throw Error("Timed out waiting for "+what);
}
async function compose(b,msg) {
  await b.press(/^Message to/,"textarea,input");
  await b.call("Input.insertText",{text:msg});
  await pause(400);
}
async function received(b,msg) {
  const labels = '[...document.querySelectorAll("#surface *")].map(e => e.ariaLabel || (!e.children.length ? e.textContent : "")).filter(Boolean)';
  await wait(b,labels+'.some(x => x.includes('+JSON.stringify(msg)+'))',msg);
}
async function exchange(sender,receiver,msg) {
  await compose(sender,msg);
  await sender.press("Send");
  await received(receiver,msg);
}

async function test(ada,bo) {
  await open(ada);
  await ada.fill("Community name","Local");
  await ada.fill("Your display name","Ada");
  await ada.press(/^Tor/,"button,input");
  await ada.fill("Choose a password","synthetic local pass");
  await ada.press("Create community");
  await ada.press("Continue while connecting");
  await ada.place("Your profile");
  await ada.press("Chat");
  await wait(ada,"routeReady()","Ada on Tor");
  await ada.ask('document.querySelector("#inviteSomeone").click(); document.querySelector("#guest").value="Bo"; document.querySelector("#makeInvite").click(); 0');
  await wait(ada,'document.querySelector("#guestKey").value.length>50',"invite");
  const invite = await ada.ask('document.querySelector("#guestKey").value');
  await ada.ask('document.querySelector("#closeInvite").click();0');
  await open(bo);
  await bo.press("Join");
  await bo.press(/^Private invite/,"textarea,input");
  await bo.call("Input.insertText",{text:invite});
  await bo.fill("Choose a password","synthetic second pass");
  await bo.press("Join community");
  await wait(bo,"routeReady()","Bo on Tor");
  await bo.place("Your profile");
  await bo.press("Chat");
  await exchange(ada,bo,"before rotation");

  await compose(ada,"send while reconnecting");
  const result = await ada.ask("applyLocal("+JSON.stringify(files)+")");
  assert.equal(result.status,"updated");
  assert(await ada.ask(`[...document.querySelectorAll("#surface textarea,#surface input")].some(e => e.value === "send while reconnecting")`));
  assert.deepEqual(await ada.ask("inspectRoute().events"),[false]);
  await ada.press("Send");
  assert.equal(await ada.ask("routeReady()"),false,"send must precede reconnection");
  await received(bo,"send while reconnecting");
  const route = await ada.ask("inspectRoute()");
  assert.deepEqual(route.events,[false,true]);
  assert(route.up && route.circuits > 0 && route.fresh && route.changed && route.same && route.retained);
  for (const kind of [3,5,7,10,11]) assert(route.kinds.includes(kind),"missing root "+kind);
  await exchange(ada,bo,"after rotation Ada");
  await exchange(bo,ada,"after rotation Bo");
  assert.deepEqual(ada.errors,[]);
  assert.deepEqual(bo.errors,[]);
  console.log("Signed private Tor rotation passed",route);
}

drive("Ada",ada => drive("Bo",bo => test(ada,bo),options),options)
  .catch(error => { console.error(error); process.exitCode = 1; });
