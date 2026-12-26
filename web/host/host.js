// The thin browser side of web/wasm/exports.blood. It moves bytes between the Wasm core and IndexedDB,
// fetch and the DOM, and decides nothing about the workspace.

const PANES = ["status", "nav", "people", "thread", "composer", "notice", "announce"];
const TICK_MS = 1000;
const TIMEOUT_MS = [15_000, 120_000]; // chat, bulk

const $ = (id) => document.getElementById(id);
const utf8 = new TextEncoder();
const text = new TextDecoder();

let wasm;
let tab = 0n;
let stopped = false;

/** Shows why the page cannot go on, and lets nothing else run. */
function stop(title, words) {
  if (stopped) return;
  stopped = true;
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

/** Calls a Wasm export, lending it each byte array as a pointer and a length. */
function call(name, ...args) {
  if (stopped) return false;
  const lent = [];
  try {
    const flat = args.flatMap((arg) => {
      if (!(arg instanceof Uint8Array)) return [arg];
      if (arg.length === 0) return [0, 0];
      const ptr = wasm.blood_alloc(arg.length, 16) >>> 0;
      if (ptr === 0) throw new Error("out of memory");
      lent.push([ptr, arg.length]);
      view(ptr, arg.length).set(arg);
      return [ptr, arg.length];
    });
    const result = wasm[name](...flat);
    for (const [ptr, len] of lent) wasm.blood_free(ptr, len);
    commit();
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

function openStore() {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open("arterial", 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore("kv");
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      db = opening.result;
      const reading = db.transaction("kv").objectStore("kv").openCursor();
      reading.onerror = () => reject(reading.error);
      reading.onsuccess = () => {
        const at = reading.result;
        if (!at) return resolve();
        saved.set(at.key, at.value);
        at.continue();
      };
    };
  });
}

function commit() {
  if (writes.length > 0) {
    const batch = writes;
    writes = [];
    const written = new Promise((resolve, reject) => {
      const tx = db.transaction("kv", "readwrite", { durability: "strict" });
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
      const kv = tx.objectStore("kv");
      for (const [key, value] of batch) value ? kv.put(value, key) : kv.delete(key);
    });
    durable = Promise.all([durable, written]);
    durable.catch((error) => {
      console.error(error);
      stop("This browser could not save", "Chrome refused to store your messages, so nothing more was sent. Free some disk space, then reload.");
    });
  }
  for (const send of sends) durable.then(send, () => {});
  sends = [];
}

// Requests. Each ends in exactly one app_reply or app_lost.

async function send(tag, bulk, frame) {
  if (stopped) return;
  let answer;
  try {
    const response = await fetch("/v1", {
      method: "POST",
      body: frame,
      headers: { "content-type": "application/octet-stream" },
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS[bulk]),
    });
    if (response.ok) answer = new Uint8Array(await response.arrayBuffer());
  } catch {
    // No answer: the core decides when to try again.
  }
  answer ? call("app_reply", tab, tag, answer) : call("app_lost", tab, tag);
}

// Painting.

const drafts = new Map();

function paint(pane, html) {
  const el = $(PANES[pane]);
  const focused = el.contains(document.activeElement) ? document.activeElement.id : "";
  const form = el.querySelector("form");
  if (form) drafts.set(form.dataset.peer, $("text").value);
  const thread = el.id === "thread";
  const peer = thread && el.querySelector("ol")?.dataset.peer;
  const atEnd = thread && el.scrollHeight - el.scrollTop - el.clientHeight < 80;

  el.innerHTML = html;

  for (const time of el.querySelectorAll("time")) stamp(time);
  const draft = el.querySelector("form") && drafts.get(el.querySelector("form").dataset.peer);
  if (draft) $("text").value = draft;
  if (focused) $(focused)?.focus();
  if (thread && (atEnd || peer !== el.querySelector("ol")?.dataset.peer)) el.scrollTop = el.scrollHeight;
}

function stamp(time) {
  const at = new Date(Number(time.dataset.ms));
  const today = at.toDateString() === new Date().toDateString();
  time.dateTime = at.toISOString();
  time.textContent = at.toLocaleString([], today ? { timeStyle: "short" } : { dateStyle: "medium", timeStyle: "short" });
}

function download(name, bytes) {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
  Object.assign(document.createElement("a"), { href: url, download: name || "file" }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const env = {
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
  host_send(tag, bulk, frame, n) {
    const bytes = view(frame, n).slice();
    sends.push(() => send(tag, bulk, bytes));
  },
  host_paint: (pane, html, n) => paint(pane, string(html, n)),
  host_save: (name, nn, bytes, n) => download(string(name, nn), view(bytes, n).slice()),
};

// Input.

const act = (name, arg) => call("app_act", tab, utf8.encode(name), utf8.encode(arg));

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-act]");
  if (!button) return;
  act(button.dataset.act, button.dataset.arg);
  if (button.dataset.act === "talk") $("text")?.focus();
});

document.addEventListener("change", (event) => {
  if (event.target.id !== "file") return;
  const file = event.target.files[0];
  if (file && file.size > Number(event.target.dataset.max)) {
    event.target.value = "";
    act("too-large", "");
  }
  $("picked").textContent = event.target.files[0]?.name ?? "";
});

document.addEventListener("keydown", (event) => {
  if (event.target.id !== "text" || event.key !== "Enter" || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  event.target.form.requestSubmit();
});

let composing = false;

document.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (composing) return;
  composing = true;
  const form = event.target;
  const file = $("file").files[0];
  let bytes = new Uint8Array();
  try {
    if (file) bytes = new Uint8Array(await file.arrayBuffer());
    // The person may have opened another conversation while the file was read.
    if (form.isConnected && call("app_compose", tab, utf8.encode($("text").value), file ? 1 : 0, utf8.encode(file?.name ?? ""), bytes)) {
      form.reset();
      $("picked").textContent = "";
      $("thread").scrollTop = $("thread").scrollHeight;
    }
  } catch {
    act("unreadable-file", "");
  } finally {
    composing = false;
  }
});

window.addEventListener("hashchange", () => {
  if (location.hash.startsWith("#invite=")) location.reload();
});

// One tab per profile: whoever is already open answers, and the newcomer stops.

function claimProfile() {
  const channel = new BroadcastChannel("arterial");
  const born = performance.timeOrigin + Math.random();
  return new Promise((resolve) => {
    channel.onmessage = ({ data }) => {
      if (data.born === born || stopped) return;
      if (data.born > born) channel.postMessage({ born });
      else stop("Already open", "This workspace is open in another tab of this Chrome profile. Use that tab, or close it and reload this one.");
    };
    channel.postMessage({ born });
    setTimeout(resolve, 250);
  });
}

async function start() {
  const [module] = await Promise.all([
    WebAssembly.instantiateStreaming(fetch("/app.wasm"), { env }),
    openStore(),
    claimProfile(),
  ]);
  if (stopped) return;
  wasm = module.instance.exports;
  wasm.__wasm_call_ctors?.();
  const invite = location.hash.startsWith("#invite=") ? location.hash.slice(8) : "";
  tab = call("app_open", utf8.encode(invite));
  if (stopped) return;
  if (!tab) return stop("Saved data cannot be read", "This profile's saved workspace is damaged. Nothing was changed.");
  if (call("app_invite_saved", tab)) {
    await durable;
    history.replaceState(null, "", location.pathname);
  }
  call("app_tick", tab);
  setInterval(() => call("app_tick", tab), TICK_MS);
}

start().catch(crash);
