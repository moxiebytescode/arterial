// Runs the releases of the conversation view and brings later ones. web/updates.blood decides about all of it.
// A release is a Wasm module that imports nothing. It sees only the bytes lent to it here and answers with bytes,
// so it can reach neither the profile, the keys, the network nor the page.
const running = new Map();
let slots = 0, viewAnswer;

// Throws if the module is no release. Nothing of it is on screen before Blood says so.
async function startView(module) {
  // It gets nothing to import, so a module that wants something fails here.
  const exports = (await WebAssembly.instantiate(module,{})).exports;
  exports.__wasm_call_ctors?.();
  running.set(++slots,{exports,at:exports.view_start()});
  return slots;
}

// One call. A release that trapped, or has no such export, gives no answer.
function viewCall(slot, name, ...args) {
  const {exports,at} = running.get(slot);
  try { return lend(exports,name,[at,...args]); }
  catch (error) { console.warn(error); return null; }
}

const MOST_ANSWER = 1 << 26;
function viewText(slot, name, ...args) {
  const size = viewCall(slot,name,...args);
  if (size === null || size < 0 || size > MOST_ANSWER) return -1;
  const {exports,at} = running.get(slot);
  try {
    const ptr = size && exports.blood_alloc(size,16) >>> 0;
    if (!exports.view_copy(at,ptr,size)) return -1;
    viewAnswer = new Uint8Array(exports.memory.buffer,ptr,size).slice();
    if (size) exports.blood_free(ptr,size);
    return size;
  } catch (error) { console.warn(error); return -1; }
}

Object.assign(env,{
  host_view_about: slot => viewText(slot,"view_about"),
  host_view_opened: (slot, at, order) => Number(viewCall(slot,"view_opened",at,order) !== null),
  host_view_act: (slot, at, arg, n) => Number(viewCall(slot,"view_act",at,view(arg,n)) !== null),
  host_view_draw: (slot, pane, model, n) => viewText(slot,"view_draw",pane,view(model,n)),
  host_view_save: slot => viewText(slot,"view_save"),
  host_view_take: (slot, form, state, n) => Number(!!viewCall(slot,"view_take",form,view(state,n))),
  host_view_answer: (out, n) => view(out,n).set(viewAnswer),
  host_view_stop: slot => { running.delete(slot); },
  host_view_fetch(attempt, name, n, size) {
    const file = string(name,n);
    // Never re-enter Wasm from an import.
    queueMicrotask(() => bringUpdate(attempt,file,Number(size)).catch(crash));
  },
});

// A file of the website, or an error. The request has no cookie and no referrer, and may not be sent on elsewhere.
async function websiteFile(name, most) {
  const answer = await fetch(releaseSite.url + name,{
    cache:"no-store", credentials:"omit", redirect:"error", referrerPolicy:"no-referrer", signal:AbortSignal.timeout(60000)
  });
  if (!answer.ok) throw Error("The website answered " + answer.status);
  const parts = [];
  let size = 0;
  for (const reader = answer.body.getReader();;) {
    const {done,value} = await reader.read();
    if (done) return new Uint8Array(await new Blob(parts).arrayBuffer());
    size += value.length;
    if (size > most) { await reader.cancel(); throw Error("The answer is too long"); }
    parts.push(value);
  }
}

// The list is `signature BASE64`, a line break, and the text that the signature is for.
async function signedText(bytes) {
  const end = bytes.indexOf(10), body = bytes.subarray(end + 1), first = text.decode(bytes.subarray(0,Math.max(end,0)));
  if (!first.startsWith("signature ")) return null;
  const key = await crypto.subtle.importKey("spki",Uint8Array.fromBase64(releaseSite.key),"Ed25519",false,["verify"]);
  return await crypto.subtle.verify("Ed25519",key,Uint8Array.fromBase64(first.slice(10)),body) ? body : null;
}

async function bringUpdate(attempt, name, most) {
  // Blood asks nothing for a Tor profile. Neither does this.
  if (!releaseSite || front?.tor) return;
  const none = new Uint8Array();
  // Blood names the list of this kind of page. The signature comes before the text that it measures.
  const listed = name.endsWith(".txt");
  const bytes = await websiteFile(name,listed ? most + 128 : most).catch(error => { console.warn(error); return none; });
  if (listed) {
    const signed = bytes.length ? await signedText(bytes).catch(() => null) : null;
    call("app_update_heard",tab,attempt,signed ? 2 : bytes.length ? 1 : 0,signed ?? none);
    return;
  }
  let slot = 0;
  try { if (call("app_update_fits",tab,attempt,bytes)) slot = await startView(await WebAssembly.compile(bytes)); }
  catch (error) { console.warn(error); }
  call("app_update_started",tab,attempt,slot);
}
