// The thin browser side of web/wasm/exports.blood. It moves bytes between the Wasm core, IndexedDB and
// the DOM, and decides nothing about the workspace.

const PANES = ["windows", "status", "nav", "people", "thread", "composer", "notice", "announce",
  "app-Directory", "app-Files", "app-Pulse", "app-Settings", "account", "asking", "bell", "alerts",
  "title-Chat", "title-Directory", "title-Files", "title-Pulse", "title-Settings", "title-Apps", "app-Apps", "app-stage", "communities"];
const TICK_MS = 1000;

const $ = (id) => document.getElementById(id);
const utf8 = new TextEncoder();
const text = new TextDecoder();

let wasm;
let stopped = false;

// The communities of the open profile, under the number that Blood gave each. All stay connected. `front` is
// the one on screen, and `tab` its workspace. web/static/portal.js opens and switches them.
const homes = new Map();
let front;
let tab = 0n;

/** Shows why the page cannot go on, and lets nothing else run. */
function stop(title, words) {
  if (stopped) return;
  stopped = true;
  clearBanners();
  endGuests();
  const box = document.createElement("div");
  box.id = "stopped";
  box.setAttribute("role", "alert");
  box.dataset.testid = "stopped";
  box.append(Object.assign(document.createElement("h1"), { textContent: title }));
  box.append(Object.assign(document.createElement("p"), { textContent: words }));
  document.body.replaceChildren(box);
}

function crash(error) {
  console.error(error);
  stop("Something went wrong", "The page stopped so it would not lose or repeat messages. Reload to continue from what is saved.");
}

// Memory. A view is only valid until the next allocation, so every import makes its own.

const view = (ptr, len) => new Uint8Array(wasm.memory.buffer, ptr >>> 0, len);
const string = (ptr, len) => text.decode(view(ptr, len));

/** Calls an export of a Blood module, lending it each byte array as a pointer and a length. */
function lend(exports, name, args) {
  const lent = [];
  const flat = args.flatMap((arg) => {
    if (!(arg instanceof Uint8Array)) return [arg];
    if (arg.length === 0) return [0, 0];
    const ptr = exports.blood_alloc(arg.length, 16) >>> 0;
    if (ptr === 0) throw new Error("out of memory");
    lent.push([ptr, arg.length]);
    new Uint8Array(exports.memory.buffer, ptr, arg.length).set(arg);
    return [ptr, arg.length];
  });
  const result = exports[name](...flat);
  for (const [ptr, len] of lent) exports.blood_free(ptr, len);
  return result;
}

// A browser can end a script in the middle, without even running `finally`. Firefox does that when it shuts down the
// process of a page that was left. `inside` then stays up, and Blood holds a workspace that was never put back, so
// nothing may enter it again. Blood cannot say so itself, because the call that would is the one that ended.
let inside = false;
let refused = false;

/** Whether a call has not come back. Then `what` is lost, so the page has to stop. One that is going away never gets
 * to that task. */
function cutShort(what) {
  if (!inside) return false;
  if (!refused) setTimeout(() => crash(Error("In the middle of a call into Blood: " + what)));
  refused = true;
  return true;
}

/** Calls the core, then saves and sends what it asked for. */
function call(name, ...args) {
  if (stopped || cutShort(name)) return false;
  inside = true;
  try {
    const result = lend(wasm, name, args);
    commit();
    inside = false;
    return result;
  } catch (error) {
    crash(error);
    return false;
  }
}

// Storage. IndexedDB is read once into `saved`. The writes of one Wasm call are one transaction,
// and requests wait for every transaction before them.

const saved = new Map();
let db;
let writes = [];
let sends = [];
let durable = Promise.resolve();

// Only nonces, salts, credential IDs and authenticated ciphertext cross the storage boundary.
// One snapshot binds the item index, pending jobs, keys and layout together.
// `vault` is the open profile: its record's name `id`, its `key`, and the `record` without the snapshot.
// If a passkey or security key opened it, `used` is that credential's ID and `material` its secret.
let vault;
const random = n => crypto.getRandomValues(new Uint8Array(n));
const field = id => $(id).value.trim();
const refusal = () => Error(decoded(31));
function transaction(id, snapshot, creating = false) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("vaults", snapshot ? "readwrite" : "readonly", { durability: "strict" });
    const kv = tx.objectStore("vaults");
    const req = snapshot ? (creating ? kv.add(snapshot, id) : kv.put(snapshot, id)) : kv.get(id);
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error);
  });
}

async function openDatabase() {
  if (db) return;
  db = await new Promise((resolve, reject) => {
    const req = indexedDB.open("arterial-v2", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("vaults");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
}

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

// The bytes of a key profile's key. With one key ever, they come from that key. Otherwise the record holds
// them once for each key, wrapped. The caller clears them.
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
const entriesNow = () => utf8.encode(JSON.stringify([...saved].map(([k,v]) => [k,v.toBase64()])));

// `password` is what the person typed, or {id, material} of a passkey or security key.
async function openStore(id, password, creating) {
  if (!crypto.subtle || !navigator.locks) throw Error("Use a local file, localhost or HTTPS.");
  const passkey = typeof password !== "string";
  if (passkey !== id.startsWith("peer-pk1/")) throw Error("Choose the unlock method used to create this profile.");
  await openDatabase();
  const snapshot = await transaction(id);
  const found = Number(snapshot !== undefined);
  const mayOpen = verified => call("app_may_open",Number(creating),found,Number(verified),Number(passkey));
  if ((creating || !found) && !mayOpen(false)) throw refusal();
  const record = !found ? {salt:random(16)} : snapshot.keys ? {keys:snapshot.keys} : {salt:snapshot.salt};
  const open = {id,record,fresh:creating};
  if (passkey) Object.assign(open,{used:password.id,material:password.material});
  let entries;
  try {
    if (passkey) {
      const raw = await profileKey(open);
      open.key = await importProfileKey(raw);
      raw.fill(0);
    } else open.key = await storageKey(password, record.salt);
    if (found) entries = await readSnapshot(id, snapshot, open.key);
  } catch (error) { if (!found || error.name === "NotSupportedError") throw error; }
  if (found && !mayOpen(!!entries)) throw refusal();
  for (const [k,v] of entries ?? []) saved.set(k, Uint8Array.fromBase64(v));
  vault = open;
}

/** Saves what the page changed by itself. `saved` may hold half of what a call wrote if that never came back. */
function persist() {
  if (!cutShort("a save")) save();
}

function save() {
  const plain = entriesNow();
  const open = vault;
  const creating = open.fresh;
  open.fresh = false;
  durable = durable.then(async () => transaction(open.id,{...open.record,...await sealSnapshot(open.id,open.key,plain)},creating));
  durable.catch(() => stop("Could not save profile", "The session stopped. Check available storage before reopening."));
}

// "Save encrypted" uses the profile key. Earlier ones stay inside the profile, 32 bytes each, so that
// earlier exports still open.
const EARLIER = "export-keys";

// Gives the profile a new random key, wrapped for each of `ids`, in one write. Until that write commits the
// old record stands, and after it a removed key opens nothing. `held` has {id, material} for each of `ids`.
async function changeKeys(open, ids, held) {
  const old = await profileKey(open);
  const earlier = saved.get(EARLIER) ?? new Uint8Array();
  const kept = new Uint8Array(earlier.length + 32);
  kept.set(earlier);
  kept.set(old,earlier.length);
  old.fill(0);
  // Set before the write is queued, so that every later snapshot has it too.
  saved.set(EARLIER,kept);
  const before = durable;
  const work = before.then(async () => {
    const raw = random(32);
    const keys = await Promise.all(ids.map(async name => {
      const {id,material} = held.find(key => key.id.toBase64() === name);
      const salt = random(16), iv = random(12);
      const wrapper = await deriveFrom(material,salt,"Arterial key wrap v1/"+open.id);
      const data = await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:wrapContext(open.id,id)},wrapper,raw);
      return {id,salt,iv,data};
    }));
    const key = await importProfileKey(raw);
    raw.fill(0);
    if (cutShort("a change of keys")) throw Error("The page stopped.");
    await transaction(open.id,{keys,...await sealSnapshot(open.id,key,entriesNow())});
    open.key = key;
    open.record = {keys};
  });
  // Nothing was written if this fails, so the session goes on with the old key.
  durable = before.then(() => work.catch(() => {}));
  try { await work; }
  catch (error) {
    console.warn(error);
    saved.set(EARLIER,earlier);
    throw Error("Could not save the change, so nothing changed. Check this device’s free space and try again.");
  }
}

function commit() {
  if (writes.length) {
    writes = [];
    // The call is not over for the page yet, but Blood has written everything.
    save();
  }
  for (const send of sends) durable.then(send, () => {});
  sends = [];
}

// Requests. Each ends in exactly one app_reply or app_lost. Blood names the community of every frame, and only
// that community's own link carries it.

const clock = $("clock");
function showTime() {
  const now = new Date();
  clock.dateTime = now.toISOString();
  clock.textContent = now.toLocaleTimeString([], {hour:"numeric",minute:"2-digit"});
}
showTime();
setInterval(showTime, 15000);
// Some mobile keyboards shrink only the visual viewport. Leave pinch zoom alone.
const mobileView = matchMedia("(max-width: 720px), (pointer: coarse) and (max-height: 500px)");
function fitPhone() {
  const view = window.visualViewport, root = document.documentElement;
  if (!mobileView.matches) {
    root.removeAttribute("data-short");
    root.style.removeProperty("--visible-height");
    root.style.removeProperty("--visible-top");
    return;
  }
  if (!view || Math.abs(view.scale - 1) > .01) return;
  root.style.setProperty("--visible-height",view.height+"px");
  root.style.setProperty("--visible-top",Math.max(0,view.offsetTop)+"px");
  root.toggleAttribute("data-short",view.height < 520);
}
window.visualViewport?.addEventListener("resize",fitPhone);
window.visualViewport?.addEventListener("scroll",fitPhone);
mobileView.addEventListener("change",fitPhone);
fitPhone();

// Windows. web/windows.blood decides which are on screen, where, and what a hand or a key does to them. The page
// measures, and passes on what happens to a title bar (`data-edge=move`) or an edge.
const yard = $("yard");
function measure() {
  if (tab) call("app_measure",tab,BigInt(yard.clientWidth),BigInt(yard.clientHeight),Number(mobileView.matches));
}
new ResizeObserver(measure).observe(yard);
mobileView.addEventListener("change",measure);
const appOf = el => el?.closest?.("[data-window]")?.dataset.window;
const frontApp = () => $("titlebar")?.dataset.app;
function boundsOf(app) {
  // Not its box on screen, which is smaller while the window opens. #desktop lies exactly over #yard.
  const at = document.querySelector("[data-window=" + app + "]");
  return [at.offsetLeft,at.offsetTop,at.offsetWidth,at.offsetHeight].map(BigInt);
}
const whole = (...values) => values.map(n => BigInt(Math.round(n)));
function choose(app) { if (tab && app && app !== frontApp()) act("window","front " + app); }
let holding = null, pressed;
$("desktop").addEventListener("pointerdown", event => {
  const edge = event.target.closest("button, [data-edge]")?.dataset.edge, app = appOf(event.target);
  pressed = edge;
  if (event.button || !edge || !app || holding) return;
  choose(app);
  // Its parts are painted again while it moves. The header they are in stays.
  const header = $("title-" + app);
  if (!call("app_grab",tab,utf8.encode(app),utf8.encode(edge),...whole(event.clientX,event.clientY),...boundsOf(app))) return;
  holding = {tab,id:event.pointerId};
  header.setPointerCapture(event.pointerId);
});
// The title and the edges can lie in selected text. The browser would drag that, and take the pointer from the window.
$("desktop").addEventListener("dragstart", event => { if (holding) event.preventDefault(); });
document.addEventListener("pointermove", event => {
  if (event.pointerId === holding?.id) call("app_drag",holding.tab,...whole(event.clientX,event.clientY));
});
function letGo(keep) {
  if (!holding) return;
  const {tab:at} = holding;
  holding = null;
  call("app_drop",at,Number(keep));
}
for (const [name,keep] of [["pointerup",true],["pointercancel",false],["lostpointercapture",true]])
  document.addEventListener(name, event => { if (event.pointerId === holding?.id) letGo(keep); });
$("desktop").addEventListener("dblclick", event => {
  // The header held the pointer, so it is the target whichever part was pressed. A maximized one has no edge to hold.
  const app = appOf(event.target.closest("[data-window] > header"));
  if (app && (pressed ?? "move") === "move" && !event.target.closest("button")) act("window","resize " + app);
});
// A held arrow key moves a window many times. Its place is saved once, when the key is up or may not be heard any
// more. A page that is being left tries as well, but the browser may not let it finish.
let nudged = 0n;
function settle() {
  if (!nudged) return;
  const at = nudged;
  nudged = 0n;
  call("app_settle",at);
}
document.addEventListener("keyup", event => { if (event.key.startsWith("Arrow")) settle(); });
document.addEventListener("focusout", () => queueMicrotask(settle));
document.addEventListener("visibilitychange", settle);
for (const name of ["blur","pagehide"]) window.addEventListener(name,settle);
// A press anywhere in a window brings it forward before the press does anything. Buttons of a title bar act on their
// own window and leave the order alone. The keyboard brings a window forward by going into it.
$("desktop").addEventListener("click", event => {
  if (!event.target.closest(".title button")) choose(appOf(event.target));
}, true);
$("desktop").addEventListener("focusin", event => {
  if (!event.target.matches(":focus-visible")) return;
  // Blood may be painting. It cannot be called again before it is done.
  queueMicrotask(() => { if (!holding && document.activeElement === event.target) choose(appOf(event.target)); });
});

// Painting. Every room and person has an ID of its own, so the drafts of two communities cannot meet.

const drafts = new Map();

// Attachments that could not be saved, with their captions, until their conversation is on screen again. Nothing here
// outlives the unlocked page. Blood says when one returns and when it is dropped.
let failed = [];
let settling = false;
function restoreFailed(focus = false) {
  failed = failed.filter(({at,peer,file,words,ask}) => {
    const composerEmpty = !!$("text") && !$("text").value && !$("file").files.length;
    const back = call("app_restore_file",at,utf8.encode(peer),ask,composerEmpty);
    if (back < 2) return back === 0;
    $("text").value = words;
    stageFile(peer,file.name,file,back === 3);
    if (focus) $("text").focus();
    return false;
  });
}
// Blood paints while it runs, and cannot be called again before it is done.
function settleFailed() {
  if (!failed.length || settling) return;
  settling = true;
  queueMicrotask(() => { settling = false; restoreFailed(); });
}

// Focuses the first of `places` that can take it. Each is an element or a selector.
function land(...places) {
  for (const place of places) {
    const el = place && typeof place === "string" ? document.querySelector(place) : place;
    if (!el) continue;
    el.focus({preventScroll:true});
    if (document.activeElement === el) return;
  }
}

// A selector for the control that takes the place of `el` when its pane is painted again.
function spotOf(el) {
  if (el?.id) return "#" + CSS.escape(el.id);
  const {act:action, arg} = el?.dataset ?? {};
  return action ? "[data-act=" + CSS.escape(action) + "]" + (arg === undefined ? "" : "[data-arg=" + JSON.stringify(arg) + "]") : "";
}

// Without this, a dialog gives the focus back to a control that was painted over or hidden meanwhile, and the
// keyboard starts again at the top of the page. In the capture phase, before anything acts on the press.
let opener = "";
document.addEventListener("click", event => {
  const pressed = event.target.closest("button, summary");
  if (!pressed || pressed.closest("dialog")) return;
  opener = spotOf(pressed);
  if (!pressed.closest("#me .menu")) return;
  closeMenu();
  land("#me > summary");
  opener = "#me > summary";
}, true);
document.addEventListener("close", () => {
  const now = document.activeElement;
  // A control inside the closed dialog may keep the focus until the next frame.
  if (now === document.body || !now.checkVisibility()) land(opener,"#titlebar","#home");
}, true);

function paint(pane, html) {
  settleFailed();
  const el = $(PANES[pane]);
  const active = el.contains(document.activeElement) ? document.activeElement : null;
  const focused = active && spotOf(active);
  // Keep the control under the pointer and let an in-flight beat finish
  // when several replies arrive together or the chart rolls over.
  if (el.id === "app-Pulse" && el.firstElementChild?.matches(".pulse")) {
    const fragment = document.createElement("template");
    fragment.innerHTML = html;
    const next = fragment.content.querySelector(".pulse");
    const current = el.firstElementChild;
    if (next && current.dataset.motion === next.dataset.motion) {
      for (const selector of ["header div", ".incoming b", ".outgoing b", ".history"]) {
        current.querySelector(selector).replaceWith(next.querySelector(selector));
      }
      const art = current.querySelector(".anatomy");
      if (current.dataset.replies !== next.dataset.replies && !art.getAnimations({subtree:true}).length) {
        next.querySelector(".anatomy").classList.add("beat");
        art.replaceWith(next.querySelector(".anatomy"));
      }
      current.dataset.replies = next.dataset.replies;
      return;
    }
  }
  const previousPreview = el.querySelector("#file-preview");
  const previousDetails = el.querySelector(".inspector details");
  const listTop = el.querySelector(".file-items")?.scrollTop;
  const directory = el.querySelector(".explorer")?.dataset.dir;
  const editing = el.querySelector("#file-value");
  const editMode = el.querySelector(".file-editor")?.dataset.mode;
  const chosen = spotOf(el.querySelector("[data-selected=true] .entry"));
  const row = active && el.id === "alerts" ? [...el.querySelectorAll("li")].indexOf(active.closest("li")) : -1;
  const caret = focused === "#file-search" ? document.activeElement.selectionStart : null;
  keepDrafts(el);
  const thread = el.id === "thread";
  const peer = thread && el.querySelector("ol")?.dataset.peer;
  const atEnd = thread && nearEnd(el);

  const menuOpen = $("me")?.open;
  const opened = !el.firstElementChild;
  el.innerHTML = html;
  if (el.id === "account" && $("me")) $("me").open = !!menuOpen;
  // Firefox keeps the scroll position of a closed window. Apps opens at the editor.
  if (el.id === "app-stage" && opened) el.parentElement.scrollTop = 0;
  // An app that starts over shows its beginning. A stage that scrolls by itself is at its top once it is empty and
  // measured. In a narrow window it scrolls along with the editor above it.
  if (el.id === "app-stage" && !el.querySelector("[data-ui]") && el.querySelector("[data-state=running], [data-state=error]")) {
    el.parentElement.scrollTop += el.getBoundingClientRect().top - el.parentElement.getBoundingClientRect().top;
  }

  for (const time of el.querySelectorAll("time")) stamp(time);
  const draft = el.querySelector("form") && drafts.get(el.querySelector("form").dataset.peer);
  if (draft) $("text").value = draft;
  for (const box of el.querySelectorAll("[data-draft]")) box.value = drafts.get("poll/" + box.dataset.draft) ?? box.value;
  if (el.id === "app-Files") {
    if (previousPreview && previousPreview.dataset.key === $("file-preview")?.dataset.key) {
      $("file-preview").replaceWith(previousPreview);
      $("file-info").closest("details").replaceWith(previousDetails);
    }
    if (listTop && directory === el.querySelector(".explorer")?.dataset.dir && el.querySelector(".file-items")) {
      el.querySelector(".file-items").scrollTop = listTop;
    }
    if (editing && $("file-value") && editMode === el.querySelector(".file-editor")?.dataset.mode) $("file-value").value = editing.value;
  }
  if (el.id === "windows" || el.id === "app-Files") wireExplorer();
  // What had the focus may be gone: a file was accepted, or its details closed.
  if (active) land(active,focused,row < 0 ? "" : [...el.querySelectorAll(".drop")].slice(0,row+1).at(-1),el.id === "alerts" ? "#alertsTitle" : "",editMode ? "[data-act=files-edit][data-arg=" + editMode + "]" : "",chosen,
    el.id === "account" ? "#me > summary" : "",el.id === "app-Files" ? ".crumbs button:last-child" : "",el.id === "app-stage" ? "#app-status" : "",el.id === "thread" ? el : "","#titlebar");
  if (caret !== null) $("file-search")?.setSelectionRange(caret, caret);
  if (thread && (atEnd || peer !== el.querySelector("ol")?.dataset.peer)) toNewest();
}

function keepDrafts(el) {
  const form = el.querySelector("form");
  if (form) drafts.set(form.dataset.peer, $("text").value);
  for (const box of el.querySelectorAll("[data-draft]")) drafts.set("poll/" + box.dataset.draft, box.value);
}

// A phone’s keyboard shortens the conversation. The newest message stays in view if it was there.
// A scroll that comes with a new height is the browser’s, not the person’s.
let atNewest = true, threadHeight = 0, threadWidth = 0;
const nearEnd = el => el.scrollHeight - el.scrollTop - el.clientHeight < 80;
function toNewest() {
  atNewest = true;
  $("thread").scrollTop = $("thread").scrollHeight;
}
$("thread").addEventListener("scroll", ({target:el}) => {
  if (el.clientHeight === threadHeight && el.clientWidth === threadWidth) atNewest = nearEnd(el);
});
new ResizeObserver(([{target:el}]) => {
  threadHeight = el.clientHeight;
  threadWidth = el.clientWidth;
  if (mobileView.matches && threadHeight && nearEnd(el)) atNewest = true;
  if (atNewest) el.scrollTop = el.scrollHeight;
}).observe($("thread"));

// The drawer is a native popover: Escape and a press outside close it. What it shows, and where a row leads, is Blood's.
$("alerts").addEventListener("beforetoggle", event => {
  // It gives the focus back to what has it now.
  if (event.newState === "open") land("#openAlerts");
});
$("alerts").addEventListener("toggle", event => {
  if (event.newState === "open") { $("alerts").scrollTop = 0; land("#alertsTitle"); }
  else if (document.activeElement === document.body) land("#openAlerts");
});
// Nothing may cover the place that a row or a notification leads to.
function closePanels() {
  closeMenu();
  $("links").open = false;
  $("torPanel").hidePopover();
}
// Puts open dialogs away as their own Hide or Escape does. False if one has to stay: it is saving, or a pairing would end.
function clearDialogs() {
  for (const open of document.querySelectorAll("dialog[open]")) {
    const hide = open.querySelector("#hideDevice, #friendHide");
    if (hide?.checkVisibility()) hide.click();
    else if (!hide && open.dispatchEvent(new Event("cancel",{cancelable:true}))) open.close();
    if (open.open) return false;
  }
  return true;
}
function reach(spot) {
  $("alerts").hidePopover();
  closePanels();
  land(spot,"#thread","#titlebar");
  // A message row leads to the newest one, also in a conversation left open further up.
  if (spot === "#text") toNewest();
  if (!spot.startsWith("#item-") || !document.querySelector(spot)) return;
  document.querySelector(spot).scrollIntoView({block:"center"});
  atNewest = nearEnd($("thread"));
}

// Browser notifications, one for each community. Blood decides when, and what they say. They exist only in this tab.
const banners = new Map();
let openNativeBanner;
let pageRefused = false;
const canNotify = () => !pageRefused && isSecureContext && !!globalThis.Notification;
function presence(tab) {
  if (tab) call("app_presence",tab,Number(document.hidden || !document.hasFocus()),utf8.encode(canNotify() ? Notification.permission : "unsupported"));
}
const presences = () => { for (const home of homes.values()) if (!stopped) presence(home.tab); };
for (const [target,names] of [[document,["visibilitychange"]],[window,["focus","blur"]]])
  for (const name of names) target.addEventListener(name,presences);
function banner(at, id, words) {
  const old = banners.get(at);
  banners.delete(at);
  old?.close();
  if (!id || stopped) return;
  let shown;
  try { shown = new Notification("Arterial",{body:words}); }
  catch {
    // Chrome on Android has the name, and refuses a page without a service worker.
    pageRefused = true;
    return queueMicrotask(presences);
  }
  banners.set(at,shown);
  const current = () => !stopped && banners.get(at) === shown;
  shown.onclose = () => { if (current()) { banners.delete(at); call("app_banner_shut",homes.get(at).tab); } };
  shown.onclick = event => {
    event.preventDefault();
    if (!current()) return;
    const home = homes.get(at);
    if (openNativeBanner) return openNativeBanner(home,id);
    // Otherwise the bell still has the row.
    if (!clearDialogs()) return window.focus();
    showHome(home);
    // While the page is still away, so that the row is there to open.
    const spot = $("open-" + id)?.dataset.spot;
    act("alert-open",id);
    window.focus();
    presence(home.tab);
    if (spot) reach(spot);
    else { closePanels(); $("alerts").showPopover(); }
  };
}
function clearBanners() {
  for (const shown of banners.values()) shown.close();
  banners.clear();
}
addEventListener("pagehide",clearBanners);
// The browser may ask only when the member presses the button.
async function allowNotifications(at) {
  if (canNotify() && Notification.permission === "default") await Notification.requestPermission();
  if (stopped) return;
  presences();
  call("app_act",at,utf8.encode("outside-on"),utf8.encode(""));
}

// Puts a community on screen. Every pane is emptied first, because `paint` carries things over from what it
// replaces.
function showHome(home) {
  if (home === front || stopped) return;
  for (const pane of PANES) {
    if (pane === "communities") continue;
    if (front) keepDrafts($(pane));
    $(pane).replaceChildren();
  }
  front?.leave();
  front = home;
  tab = home.tab;
  home.show();
  letGo(false);
  if (tab) call("app_show",tab);
  measure();
}

function stamp(time) {
  const at = new Date(Number(time.dataset.ms));
  const today = at.toDateString() === new Date().toDateString();
  time.dateTime = at.toISOString();
  time.textContent = at.toLocaleString([], today ? { timeStyle: "short" } : { dateStyle: "medium", timeStyle: "short" });
}

// Authenticated exports can be opened only by this vault. Do not put
// even the original filename into Chrome's download history.
const exportContext = utf8.encode("arterial attachment v1");
async function download(name, bytes) {
  const iv = random(12);
  const body = utf8.encode(JSON.stringify([name,bytes.toBase64()]));
  const data = await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:exportContext},vault.key,body);
  saveBlob(new Blob([iv,data], {type:"application/octet-stream"}),"attachment.arterial");
}

async function openExport(open, bytes) {
  const attempt = key => crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(0,12),additionalData:exportContext},key,bytes.slice(12));
  const earlier = saved.get(EARLIER) ?? new Uint8Array();
  for (let i=0;i<earlier.length;i+=32) {
    try { return await attempt(await importProfileKey(earlier.slice(i,i+32))); } catch { /* Made with another key. */ }
  }
  return attempt(open.key);
}

// Capture both destinations before opening an encrypted export can yield.
async function importFile(input, file) {
  const at = tab, dir = input.closest(".explorer").dataset.parent;
  const encrypted = input.id === "open-export";
  const limit = Number($("local-file").dataset.max);
  input.value = "";
  if (file.size > (encrypted ? 2*limit : limit)) return act("too-large", "");
  try {
    if (encrypted) {
      const restored = JSON.parse(text.decode(await openExport(vault,new Uint8Array(await file.arrayBuffer()))));
      file = new File([Uint8Array.fromBase64(restored[1])],restored[0]);
    }
    await writeFile(at,file,input,"import",dir);
  } catch {
    fileProblem(at,encrypted ? "invalid-export" : "unreadable-file");
  }
}

// Only text nodes and raster images are previewed. Never embed a document
// or interpret file contents as markup. These elements live only in this tab.
function previewFile(bytes) {
  const pane = $("file-preview");
  const info = $("file-info");
  if (!pane || !info) return;
  const name = pane.closest(".inspector").querySelector("h2").textContent;
  crypto.subtle.digest("SHA-256", bytes).then(hash => {
    info.querySelector("textarea").textContent = new Uint8Array(hash).toHex();
    info.hidden = false;
  });
  const signature = bytes.subarray(0,12).toHex();
  const type = signature.startsWith("89504e470d0a1a0a") ? "png" :
    signature.startsWith("ffd8ff") ? "jpeg" : signature.startsWith("47494638") ? "gif" :
    signature.startsWith("52494646") && signature.endsWith("57454250") ? "webp" : "";
  if (type) {
    const image = document.createElement("img");
    image.alt = name;
    image.onerror = () => { pane.textContent = "Image preview unavailable"; };
    image.src = "data:image/" + type + ";base64," + bytes.toBase64();
    pane.replaceChildren(image);
    return;
  }
  if (!bytes.length) { pane.textContent = "Empty file"; return; }
  const sample = bytes.subarray(0,8192);
  try {
    const value = new TextDecoder("utf-8", {fatal:true}).decode(sample, {stream:bytes.length > sample.length});
    if (sample.includes(0)) throw Error();
    const pre = document.createElement("pre");
    pre.textContent = value + (sample.length < bytes.length ? "\n… (preview truncated)" : "");
    pane.replaceChildren(pre);
  } catch {
    pane.textContent = "Preview unavailable for this file type";
  }
}

function stageFile(peer, name, bytes, ask = false) {
  const input = $("file");
  if (input?.form?.dataset.peer !== peer) return false;
  const transfer = new DataTransfer();
  transfer.items.add(new File([bytes], name));
  input.files = transfer.files;
  input.dispatchEvent(new Event("change", {bubbles:true}));
  // A file that is new here starts as Download. Only a restored draft keeps its choice.
  if ($("for-all")) $("for-all").checked = ask;
  return true;
}

function wireExplorer() {
  const pane = $("file-preview");
  if (!pane || pane.dataset.started || !pane.checkVisibility()) return;
  pane.dataset.started = "true";
  // Never re-enter Wasm during host_paint.
  queueMicrotask(() => {
    if (pane.isConnected && pane.checkVisibility()) act("files-read", pane.dataset.key);
  });
}

const outputs = [];
// Native dialogs keep keyboard focus inside the guide, then return it to the opener.
const guide = $("guide");
guide.addEventListener("change", event => {
  if (event.target.id === "helpTopics") {
    const index = event.target.selectedIndex;
    guide.querySelectorAll("nav button")[index].click();
  }
});
$("closeHelp").onclick = () => guide.close();
document.addEventListener("click", event => {
  const button = event.target.closest("[data-help]");
  if (!button || !wasm || stopped) return;
  const inside = guide.contains(button);
  call("app_help", utf8.encode(button.dataset.help), torKind(), Number(!!introductionBroker));
  $("guideBody").innerHTML = text.decode(outputs[15]);
  if (!guide.open) guide.showModal();
  const topic = guide.querySelector("[aria-current]");
  const mobile = $("helpTopics").checkVisibility();
  if (!mobile) topic.scrollIntoView({block:"nearest",inline:"nearest"});
  const focus = inside && button.closest("nav") ? (mobile ? $("helpTopics") : topic) : guide.querySelector("article");
  focus.focus({preventScroll:true});
});

// The post-quantum provider is a second Wasm module. Each slice is a pointer and a length in Blood's memory.
function quantum(name, inputs, results = []) {
  try {
    const made = pq(name,...inputs.map(slice => view(...slice)),...results.map(([,n]) => n));
    if (!Array.isArray(made)) return Number(made);
    made.forEach((bytes,i) => view(...results[i]).set(bytes));
    return 1;
  } catch { return 0; }
}

// What web/peers.blood wants done, for web/static/peers.js.
const peerOrders = [];

const env = {
  host_root: (_kind, handle) => handle,
  host_peer(kind, at, about, flag, rev, rn, ticket, bytes, n, name, nn) {
    peerOrders.push({kind,at,about,flag:!!flag,rev:view(rev,rn).slice(),ticket,bytes:view(bytes,n).slice(),name:view(name,nn).slice()});
  },
  host_pq_public: (s, sn, k, kn) => quantum("pq_public",[[s,sn]],[[k,kn]]),
  host_pq_sign: (s, sn, m, mn, c, cn, o, on) => quantum("pq_sign",[[s,sn],[m,mn],[c,cn]],[[o,on]]),
  host_pq_verify: (k, kn, m, mn, s, sn) => quantum("pq_verify",[[k,kn],[m,mn],[s,sn]]),
  host_pq_kem_public: (s, sn, k, kn) => quantum("pq_kem_public",[[s,sn]],[[k,kn]]),
  host_pq_encap: (s, sn, c, cn, t, tn, o, on) => quantum("pq_encap",[[s,sn],[c,cn]],[[t,tn],[o,on]]),
  host_pq_decap: (s, sn, t, tn, o, on) => quantum("pq_decap",[[s,sn],[t,tn]],[[o,on]]),
  host_signed: (at, signer, frame, n, sign, sn) => Number(homes.get(at).signed(signer, view(frame, n), view(sign, sn))),
  host_emit: (field, ptr, n) => { outputs[field] = view(ptr, n).slice(); },
  host_store_size: (k, kn) => BigInt(saved.get(string(k, kn))?.length ?? -1),
  host_store_read: (k, kn, out, n) => view(out, n).set(saved.get(string(k, kn))),
  host_store_put(k, kn, v, vn) {
    const key = string(k, kn);
    const value = view(v, vn).slice();
    saved.set(key, value);
    writes.push([key, value]);
  },
  host_store_remove(k, kn) {
    const key = string(k, kn);
    saved.delete(key);
    writes.push([key, null]);
  },
  host_store_keys(p, pn, out, n) {
    const prefix = string(p, pn);
    const keys = utf8.encode([...saved.keys()].filter((key) => key.startsWith(prefix)).join("\n"));
    if (n >= keys.length) view(out, n).set(keys);
    return BigInt(keys.length);
  },
  host_now_ms: () => BigInt(Date.now()),
  host_random: (out, n) => void crypto.getRandomValues(view(out, n)),
  host_onion(at, tag, bulk, frame, n) {
    const bytes = view(frame, n).slice();
    sends.push(() => homes.get(at).onionSend(tag, bulk, bytes));
  },
  host_send(at, tag, bulk, frame, n) {
    const bytes = view(frame, n).slice();
    sends.push(() => homes.get(at).transport(tag, bulk, bytes));
  },
  host_banner: (at, id, n, words, wn) => banner(at, string(id, n), string(words, wn)),
  host_paint: (pane, html, n) => paint(pane, string(html, n)),
  host_file(at,kind,len,name,n,place,p,count,peer,k) {
    const args = [at,string(kind,len),string(name,n),string(place,p),Number(count),string(peer,k)];
    queueMicrotask(() => readFile(...args).catch(() => fileProblem(at,"unreadable-file")));
  },
};

// Input.

const act = (name, arg) => call("app_act", tab, utf8.encode(name), utf8.encode(arg));

const closeMenu = () => { if ($("me")) $("me").open = false; };
document.addEventListener("pointerdown", event => { if (!event.target.closest("#me")) closeMenu(); });

// A poll in progress is kept for each room until it is sent or cancelled.
function clearPoll() {
  for (const box of $("asking").querySelectorAll("[data-draft]")) {
    box.value = box.defaultValue;
    drafts.delete("poll/" + box.dataset.draft);
  }
}
function sendPoll() {
  const [question,...answers] = [...$("asking").querySelectorAll("[data-draft]")].map(box => box.value);
  // Clear only what was sent. A refused poll stays on the form, under the notice that says why.
  const keys = [...$("asking").querySelectorAll("[data-draft]")].map(box => "poll/" + box.dataset.draft);
  if (!act("poll",[$("ask").dataset.room,question,...answers].join("\x1f"))) return;
  for (const key of keys) drafts.delete(key);
  toNewest();
  $("text")?.focus();
}

document.addEventListener("click", (event) => {
  const id = event.target.closest("button")?.id;
  if (id === "import-file" || id === "first-import") return $("local-file").click();
  if (id === "ask") return sendPoll();
  if (id === "restore-file") return $("open-export").click();
  if (id === "remove-file") {
    $("file").value = "";
    $("file").dispatchEvent(new Event("change", {bubbles:true}));
    return;
  }
  const button = event.target.closest("[data-act]");
  if (!button) return;
  if (id === "alertSettings") $("alerts").hidePopover();
  const before = frontApp();
  const action = button.dataset.act;
  if (action === "poll-close") clearPoll();
  if (action === "outside-on") return allowNotifications(tab).catch(crash);
  const arg = id === "file-confirm" ? $("file-value")?.value ?? "" : button.dataset.from ? $(button.dataset.from).value : button.dataset.arg ?? "";
  act(action, arg);
  if (action === "files-edit" && arg) {
    ($("file-value") ?? $("file-confirm"))?.focus();
    $("file-value")?.select?.();
  }
  if (action === "files-select" && arg) document.querySelector(".inspector .primary")?.focus({preventScroll:true});
  if (action === "files-dir") document.querySelector(".crumbs button:last-child")?.focus();
  if (action === "answers") $("asking").querySelector(".answer:last-of-type")?.focus();
  if (action === "poll-open") $("question")?.focus();
  if (action === "poll-close") $("poll-open")?.focus();
  if (action === "files-cancel") $("choose-file")?.focus();
  const now = frontApp();
  if (now && now !== before) {
    $("titlebar").focus({preventScroll:true});
    if (now === "Chat") toNewest();
  } else if (before && !now) {
    land("#nav-" + ({Chat:"chat",Directory:"directory"}[before] ?? before),"#nav-chat");
  }
  if (action === "files-open") land(".inspector .primary");
  if (action === "talk") $("text")?.focus();
  if (action === "alert-open") reach(button.dataset.spot);
});

document.addEventListener("change", (event) => {
  if (["open-export","local-file"].includes(event.target.id) && event.target.files[0]) return importFile(event.target, event.target.files[0]);
  if (event.target.id !== "file") return;
  const file = event.target.files[0];
  if (file && file.size > Number(event.target.dataset.max)) {
    event.target.value = "";
    act("too-large", "");
  }
  if ($("ask-all")) {
    $("ask-all").hidden = !event.target.files.length;
    $("for-all").checked = false;
  }
  $("picked").textContent = event.target.files[0]?.name ?? "";
  $("remove-file").hidden = !event.target.files.length;
});

document.addEventListener("input", event => {
  if (event.target.id === "file-search" && !event.isComposing) act("files-search", event.target.value);
});
document.addEventListener("keydown", (event) => {
  if (event.target.id === "titlebar" && event.key.startsWith("Arrow") && !event.ctrlKey && !event.metaKey && !event.altKey) {
    const app = appOf(event.target);
    if (call("app_nudge",tab,utf8.encode(app),utf8.encode(event.key),Number(event.shiftKey),...boundsOf(app))) { nudged = tab; event.preventDefault(); }
    return;
  }
  if (event.key === "Escape" && holding) return letGo(false);
  if (event.target.closest?.(".ask")) {
    if (event.key === "Escape") $("poll-close").click();
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing && !event.target.closest("button")) {
      event.preventDefault();
      $("ask").click();
    }
    return;
  }
  if (event.key === "Escape" && $("me")?.open) {
    closeMenu();
    $("me").querySelector("summary").focus();
    return;
  }
  if (event.target.id === "file-value" && event.key === "Enter" && !event.isComposing) {
    event.preventDefault();
    $("file-confirm").click();
    return;
  }
  if (event.key === "Escape" && event.target.closest(".explorer") && event.target.id !== "file-search") {
    if (document.querySelector(".file-editor")) act("files-edit", "");
    else if (document.querySelector(".inspector")) act("files-select", "");
    else if (document.querySelector(".pick-for")) act("files-cancel", "");
    return;
  }
  if (event.target.id !== "text" || event.key !== "Enter" || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  event.target.form.requestSubmit();
});

document.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const file = $("file").files[0];
  const words = $("text").value;
  const at = tab, peer = form.dataset.peer, ask = !!$("for-all")?.checked;
  try {
    // Detach this draft while the browser reads the file. Typing and
    // sending another message must not overwrite either draft.
    const sending = file ? writeFile(at,file,form,"chat",words,ask) : call("app_compose",tab,utf8.encode(words));
    if (!sending || !form.isConnected) return;
    form.reset();
    if ($("ask-all")) $("ask-all").hidden = true;
    $("picked").textContent = "";
    $("remove-file").hidden = true;
    toNewest();
    if (!file || await sending) return;
    failed.push({at,peer,file,words,ask});
    restoreFailed(true);
  } catch {
    if (form.isConnected) act("unreadable-file", "");
  }
});

// Opens the workspace of community `at`. `pair` is this profile's ML-KEM secret, or empty when the community
// keeps one for each member.
function launch(at, invite, onion, network, pair) {
  const tab = call("app_open", at, switcher, utf8.encode(invite), Number(onion), utf8.encode(network), pair);
  if (!tab) return stop("Cannot open profile", onion ? "This Tor invite is damaged or for another Tor network. No connection was made." : "This saved community could not be read.");
  presence(tab);
  return tab;
}

// Hold the exclusive lock until this document goes away.
function unlock(id, password, create, ready) {
  if (!navigator.locks) return problem("Use a local file, localhost or HTTPS.");
  return navigator.locks.request("arterial-peer/" + id, { ifAvailable:true }, async lock => {
    if (!lock) return problem("This profile is already open in another tab.");
    try {
      await openStore(id, password, create);
      await ready();
      await new Promise(() => {});
    } catch (error) {
      saved.clear();
      vault = null;
      problem(error.name === "NotSupportedError" && $("gate")
        ? "This browser lacks a required storage or encryption feature. Try a recent browser over HTTPS or localhost."
        : error.message);
    }
  }).catch(crash);
}
function problem(reason) { $("problem").textContent = reason; }


// Public values only. Keep each disclosure local to its own row.
document.addEventListener("click", async event => {
  const action = event.target.closest(".show-code, .copy-code");
  if (!action) return;
  const row = action.closest(".public-code");
  const field = row.querySelector("textarea");
  const toggle = row.querySelector(".show-code");
  const status = row.querySelector("[role=status]");
  const copy = action !== toggle;
  let denied = false;
  status.textContent = "";
  if (copy) {
    try { await navigator.clipboard.writeText(field.value); }
    catch { denied = true; }
    if (!row.isConnected) return;
    status.textContent = denied ? "Select Copy in your browser." : "Copied";
  }
  const outcome = !copy ? "toggle" : denied ? "denied" : "copied";
  const visible = !!call("app_code_visible", !field.hidden, utf8.encode(outcome));
  field.hidden = !visible;
  toggle.setAttribute("aria-expanded", String(visible));
  toggle.textContent = (visible ? "Hide " : "Show ") + toggle.dataset.noun;
  if (denied) { field.focus(); field.select(); }
});
