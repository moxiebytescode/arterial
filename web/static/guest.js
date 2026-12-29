// Runs the apps that members write, as web/wasm orders it. runtime/ABI.md describes the evaluator, a Wasm module that
// imports nothing. An app's source is data to it, never a script, so an app reaches only the numbers and text it is
// given. It runs in a worker, because only a worker can be ended in the middle of a call. Each community has its own.
const GUEST_START_MS = 60000, GUEST_RUN_MS = 5000;
const [GUEST_ANSWERED, GUEST_TRAPPED, GUEST_LATE, GUEST_BROKEN] = [0,2,3,4];
const guests = new Map();

// The worker's whole script. Every run gets a new instance, so nothing of one run is left for the next.
// A worker may connect wherever its page may, and a page for Tor or for updates has a server to ask. The evaluator could
// not use that. The worker gives it up anyway, with all storage and further workers, and does not start if it cannot.
const GUEST_WORKER = `
  const unused = ["fetch","XMLHttpRequest","WebSocket","WebSocketStream","WebTransport","EventSource","importScripts","FontFace","fonts",
    "Worker","SharedWorker","BroadcastChannel","Notification","indexedDB","caches","cookieStore","navigator"];
  for (let o = self; o; o = Object.getPrototypeOf(o)) for (const name of unused) delete o[name];
  if (unused.some(name => name in self)) throw Error("This browser keeps " + unused.filter(name => name in self));
  let module;
  onmessage = async ({data}) => {
    if (!module) { module = data; return postMessage("ready"); }
    let answer = null;
    try {
      const {memory,blood_alloc,evaluator_run,__wasm_call_ctors} = (await WebAssembly.instantiate(module,{})).exports;
      __wasm_call_ctors?.();
      const room = 65536, {source} = data;
      const at = blood_alloc(source.length || 1,16) >>> 0, out = blood_alloc(room,16) >>> 0;
      if (!at || !out) throw Error("out of memory");
      new Uint8Array(memory.buffer,at,source.length).set(source);
      const size = evaluator_run(at,source.length,data.state,data.event,out,room) >>> 0;
      if (size && size <= room) answer = new Uint8Array(memory.buffer,out,size).slice();
    } catch (error) { console.warn(error); }
    postMessage(answer);
  };`;
let guestScript;

const guestIsCurrent = guest => guests.get(guest.at) === guest;

function endGuest(at) {
  const guest = guests.get(at);
  if (!guest) return;
  guests.delete(at);
  clearTimeout(guest.timer);
  guest.worker?.terminate();
}
function endGuests() { for (const at of [...guests.keys()]) endGuest(at); }

// Drain admitted jobs, including those still waiting for worker startup.
function retireGuests() {
  for (const guest of guests.values()) {
    if (!guest.job && guest.generation !== modules.get("evaluator")) endGuest(guest.at);
  }
}

// Blood hears of each run once, unless it stopped or replaced it.
function guestDone(guest, outcome, answer = new Uint8Array()) {
  const {id} = guest.job;
  clearTimeout(guest.timer);
  guest.job = null;
  guest.busy = false;
  if (outcome === GUEST_LATE || outcome === GUEST_BROKEN || guest.generation !== modules.get("evaluator")) endGuest(guest.at);
  call("app_guest_done",homes.get(guest.at).tab,id,outcome,answer);
}

function sendGuest(guest) {
  guest.busy = true;
  guest.timer = setTimeout(() => guestDone(guest,GUEST_LATE),GUEST_RUN_MS);
  guest.worker.postMessage(guest.job);
}

async function startGuest(guest) {
  guest.timer = setTimeout(() => guestDone(guest,GUEST_BROKEN),GUEST_START_MS);
  try {
    const loading = embeddedModule("evaluator");
    guest.generation = modules.get("evaluator");
    const module = await loading;
    if (!guestIsCurrent(guest)) return;
    guestScript ??= URL.createObjectURL(new Blob([GUEST_WORKER],{type:"text/javascript"}));
    const worker = guest.worker = new Worker(guestScript);
    worker.onerror = event => {
      event.preventDefault();
      // An ended one may still say so.
      if (guests.get(guest.at) !== guest) return;
      if (!guest.job) return endGuest(guest.at);
      guestDone(guest,GUEST_BROKEN);
    };
    worker.onmessage = ({data}) => {
      if (!guestIsCurrent(guest)) return;
      if (data === "ready") {
        clearTimeout(guest.timer);
        return sendGuest(guest);
      }
      guestDone(guest,data ? GUEST_ANSWERED : GUEST_TRAPPED,data ?? undefined);
    };
    worker.postMessage(module);
  } catch (error) {
    console.warn(error);
    if (guestIsCurrent(guest)) guestDone(guest,GUEST_BROKEN);
  }
}

Object.assign(env,{
  host_guest_run(at, id, state, event, source, n) {
    const job = {id,state,event,source:view(source,n).slice()};
    // A run cannot be interrupted, so a newer one needs a new worker. One that still starts takes the newer job.
    const prior = guests.get(at);
    if (prior && (prior.busy || prior.generation !== modules.get("evaluator"))) endGuest(at);
    let guest = guests.get(at);
    if (guest) {
      const idle = !guest.job;
      guest.job = job;
      if (idle) sendGuest(guest);
      return;
    }
    guest = {at,job,busy:false,worker:null,timer:0};
    guests.set(at,guest);
    startGuest(guest);
  },
  host_guest_stop: at => endGuest(at),
});
// A page that the browser keeps is frozen with its workers. Any other ends them.
addEventListener("pagehide", event => { if (!event.persisted) endGuests(); });
