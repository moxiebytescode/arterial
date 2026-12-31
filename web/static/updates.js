// Runs the releases of the conversation view and brings later ones. web/updates.blood decides about all of it.
// A release is a Wasm module that imports nothing. It sees only the bytes lent to it here and answers with bytes,
// so it can reach neither the profile, the keys, the network nor the page.
const running = new Map();
let desktopOptOut = 0, cancelDesktopAutomatic;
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
  host_desktop_fetch(code) {
    // Invalidate even a queued automatic check if the preference changes.
    if (code === 8) {
      desktopOptOut++;
      cancelDesktopAutomatic?.();
      return;
    }
    const consent = desktopOptOut;
    const tor = code >= 4, home = front, session = vault;
    const line = tor && torDesktopSource() ? torLine : null;
    const intent = ["discover","manual","automatic","import"][tor ? code - 4 : code];
    queueMicrotask(() => bringDesktop(intent,tor,consent,home,session,line).catch(crash));
  },
  host_view_fetch(attempt, name, n, size) {
    const file = string(name,n);
    // Never re-enter Wasm from an import.
    queueMicrotask(() => bringUpdate(attempt,file,Number(size)).catch(crash));
  },
});

const desktopPages = "https://sustanza.github.io/arterial/updates/";
function torDesktopSource() {
  const source = releaseSite?.url;
  return source === desktopPages || source === "github" ? source : null;
}

const releasesAPI = "https://api.github.com/repos/sustanza/arterial/releases/";
const releasesMirror = "https://raw.githubusercontent.com/sustanza/arterial/refs/tags/arterial-assets-";
let nextDiscovery = 0, retryGitHub = 0;

function requireStandard() {
  if (!releaseSite || front?.tor !== false) throw Error("Updates are unavailable for this profile");
}

async function releaseRequest(url,asset = false) {
  requireStandard();
  const api = url.startsWith(releasesAPI);
  if (api && Date.now() < retryGitHub) throw Error("GitHub rate limit");
  const answer = await fetch(url,{
    cache:"no-store", credentials:"omit", referrerPolicy:"no-referrer", signal:AbortSignal.timeout(60000),
    redirect:asset ? "manual" : "error", headers:{Accept:asset ? "application/octet-stream" : "*/*"}
  });
  // A browser hides Location. Never follow it, even if another host is also in this page's connect-src.
  if (asset && answer.type === "opaqueredirect") return null;
  if (api && (answer.status === 403 || answer.status === 429 || answer.headers.get("X-RateLimit-Remaining") === "0")) {
    const seconds = Number(answer.headers.get("Retry-After")) || 60;
    const reset = Number(answer.headers.get("X-RateLimit-Reset")) || 0;
    retryGitHub = Math.max(retryGitHub,Date.now()+seconds*1000,reset*1000);
  }
  if (answer.status !== 200) {
    await answer.body?.cancel();
    throw Error("The update server answered " + answer.status);
  }
  return answer;
}

async function boundedRelease(answer,most) {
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

// A check pins one release for all its files, including later manual installation.
// Never accept a URL, path or tag from the server. The callers still verify every signature and digest.
async function openRelease() {
  requireStandard();
  const checked = read => async (name,most) => {
    if (typeof name !== "string" || !/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/.test(name) ||
        !Number.isSafeInteger(most) || most < 1 || most > 1 << 26) throw Error("Invalid update request");
    return read(name,most);
  };
  if (releaseSite.url !== "github") return checked(async (name,most) =>
    boundedRelease(await releaseRequest(releaseSite.url + name),most));
  if (Date.now() < nextDiscovery) throw Error("Please wait a minute before checking again");
  nextDiscovery = Date.now() + 60000;
  const bytes = await boundedRelease(await releaseRequest(releasesAPI + "latest"),1 << 20);
  const read = githubRelease(bytes);
  return checked((name,most) => read(name,most,async (url,limit,asset) => {
    const answer = await releaseRequest(url,asset);
    return answer && boundedRelease(answer,limit);
  }));
}

// One stable listing per check. The transport belongs to the current profile,
// including when an earlier signed offer is accepted with a fresh abort signal.
function githubRelease(bytes) {
  const latest = JSON.parse(text.decode(bytes));
  const positive = n => Number.isSafeInteger(n) && n > 0;
  if (!positive(latest.id) || latest.draft !== false || latest.prerelease !== false || !Array.isArray(latest.assets))
    throw Error("No stable release");
  return async (name,most,request) => {
    const matches = latest.assets.filter(a => a.name === name), [file] = matches;
    if (matches.length !== 1 || file.state !== "uploaded" || !positive(file.id) || !positive(file.size) || file.size > most)
      throw Error("Missing or invalid release asset");
    // GitHub's asset endpoint can return bytes or redirect to a CDN without CORS.
    const direct = await request(releasesAPI + "assets/" + file.id,file.size,true);
    const bytes = direct ?? await request(releasesMirror + latest.id + "/" + name,file.size,false);
    if (bytes.length !== file.size) throw Error("Incomplete release asset");
    if (file.digest != null) {
      const digest = await sha256(bytes);
      const hex = Array.from(digest,b => b.toString(16).padStart(2,"0")).join("");
      if (file.digest !== "sha256:" + hex) throw Error("Wrong release asset");
    }
    return bytes;
  };
}

// The list is `signature BASE64`, a line break, and the text that the signature is for.
async function signedText(bytes,publicKey = releaseSite.key) {
  const end = bytes.indexOf(10), body = bytes.subarray(end + 1), first = text.decode(bytes.subarray(0,Math.max(end,0)));
  if (!first.startsWith("signature ")) return null;
  return await crypt("signed",{data:body,salt:Uint8Array.fromBase64(publicKey),about:Uint8Array.fromBase64(first.slice(10))}) ? body : null;
}

// Each list pins one reader. A failed discovery must never apply an earlier desktop offer.
let desktopFile, sceneFile;
async function bringDesktop(intent,tor,consent,home,session,line) {
  let result = {status:"failed"};
  try {
    const lacks = await lacking("Ed25519");
    if (session !== vault || home !== front || (tor && torDesktopSource() && line !== torLine))
      throw Error("Community changed");
    if (lacks) result = {status:"invalid"};
    else if (tor) {
      if (front?.tor === true && releaseSite?.desktopKey) result = await checkDesktopUpdate(null,intent,consent);
    } else {
      requireStandard();
      if (desktopFile && releaseSite.desktopKey) result = await checkDesktopUpdate(desktopFile,intent,consent);
    }
  } catch (error) { console.warn(error); }
  if (session === vault) call("app_desktop_heard",tab,utf8.encode(result.status),result.release ?? 0,result.target ?? 0);
}

async function bringUpdate(attempt, name, most) {
  // Conversation releases are Standard only.
  if (!releaseSite || front?.tor) return;
  const none = new Uint8Array();
  // Blood names the list of this kind of page. The signature comes before the text that it measures.
  const listed = name.endsWith(".txt");
  // Without Ed25519 no signature is right, so nothing is asked for.
  if (listed && await lacking("Ed25519").catch(() => true)) return call("app_update_heard",tab,attempt,1,none);
  let websiteFile = sceneFile, bytes = none;
  try {
    if (listed) {
      desktopFile = null;
      websiteFile = desktopFile = await openRelease();
    }
    bytes = await websiteFile(name,listed ? most + 128 : most);
  } catch (error) { console.warn(error); }
  if (listed) {
    const signed = bytes.length ? await signedText(bytes).catch(() => null) : null;
    if (call("app_update_heard",tab,attempt,signed ? 2 : bytes.length ? 1 : 0,signed ?? none)) sceneFile = websiteFile;
    return;
  }
  let slot = 0;
  try { if (call("app_update_fits",tab,attempt,bytes)) slot = await startView(await WebAssembly.compile(bytes)); }
  catch (error) { console.warn(error); }
  call("app_update_started",tab,attempt,slot);
}
