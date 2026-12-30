// Only included in pages with a dedicated privileged pin. Serialize the
// authenticated floor and activation across tabs, never the transfer.
let desktopRunning, desktopOffered;

// Public release bytes only. One transaction replaces all three files. Nothing
// about the importing profile is stored, and no cache hit is trusted.
async function desktopCache(key, bundle) {
  const db = await new Promise((resolve,reject) => {
    const request = indexedDB.open("arterial.desktop",1);
    request.onupgradeneeded = () => request.result.createObjectStore("releases");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  try {
    return await new Promise((resolve,reject) => {
      const tx = db.transaction("releases",bundle ? "readwrite" : "readonly");
      const store = tx.objectStore("releases");
      const request = bundle ? store.put(bundle,key) : store.get(key);
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

// Open during the user gesture, before waiting for a cross-tab lock.
function chooseDesktopFiles() {
  return new Promise((resolve,reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.oncancel = () => resolve(null);
    input.onchange = () => {
      const files = new Map(Array.from(input.files,file => [file.name,file]));
      if (input.files.length !== 3 || files.size !== 3) return reject(Error("Select three desktop files"));
      resolve(files);
    };
    input.showPicker();
  });
}

async function localDesktopReader(files,key) {
  const cached = files ? null : await desktopCache(key);
  if (!files && !cached) return null;
  return async (name,most) => {
    if (files) {
      const file = files.get(name);
      if (!file || file.size > most) throw Error("Missing or oversized desktop file");
      return new Uint8Array(await file.arrayBuffer());
    }
    const bytes = cached[name];
    if (!(bytes instanceof Uint8Array) || bytes.length > most) throw Error("Invalid local desktop file");
    return bytes;
  };
}

// A live line can be temporarily reserved for pairing or its carrier paused
// without another Tor connection event. Leave the peer callbacks untouched.
function observeDesktopLine(line,changed) {
  line.changed.add(changed);
  line.desktopAvailability = changed;
  return () => {
    line.changed.delete(changed);
    if (line.desktopAvailability === changed) delete line.desktopAvailability;
  };
}

function desktopLineReady(line) {
  return line?.up && !line.paused && !line.invite;
}

// A cold automatic check leaves no lock or download pending. Only the
// original session may request another decision from Blood on first connect.
let stopDesktopRetry;
function retryDesktopOnConnect(line,valid) {
  const unwatch = observeDesktopLine(line,ready);
  const stop = () => {
    unwatch();
    if (stopDesktopRetry === stop) stopDesktopRetry = undefined;
    if (cancelDesktopAutomatic === stop) cancelDesktopAutomatic = undefined;
  };
  function ready() {
    if (!valid()) return stop();
    if (!desktopLineReady(line)) return;
    queueMicrotask(() => {
      if (stopDesktopRetry !== stop || !desktopLineReady(line)) return;
      stop();
      if (valid()) act("update-connected","");
    });
  }
  stopDesktopRetry = cancelDesktopAutomatic = stop;
}

async function checkDesktopUpdate(readFile, intent, consent = desktopOptOut) {
  const tor = readFile === null, home = front, session = vault;
  const allowed = () => home && home === front && session === vault && home.tor === tor && !stopped;
  let target = 0;
  const result = status => ({status,release:desktopRunning,target});
  if (!["discover","manual","automatic"].includes(intent) && !(tor && intent === "import")) return result("failed");
  if (!allowed() || !releaseSite?.desktopKey || releaseSite.desktopKey === releaseSite.key) return result("failed");
  stopDesktopRetry?.();
  const prior = desktopOffered;
  desktopOffered = undefined;
  prior?.close();
  const source = torDesktopSource();
  const local = tor && (!source || intent === "import" || (intent === "manual" && prior?.local));
  const remote = tor && !local;
  const line = remote ? torLine : null, client = line?.client;
  const controller = new AbortController();
  const abort = () => controller.abort();
  let unwatch;
  const pin = releaseSite.desktopKey;
  const valid = () => allowed() && releaseSite.desktopKey === pin && !controller.signal.aborted &&
    (!remote || (line === torLine && client === line?.client && torDesktopSource() === source));
  const ready = () => valid() && (!remote || desktopLineReady(line));
  const cancelled = () => !ready() || (intent === "automatic" && consent !== desktopOptOut);
  const close = () => {
    unwatch?.();
    if (cancelDesktopAutomatic === abort) cancelDesktopAutomatic = undefined;
  };
  const key = "arterial.desktop.1." + pin;
  let failure = "failed", listing;
  try {
    if (intent === "manual" && prior && !prior.ready()) return result("cancelled");
    if (remote) {
      if (!ready()) {
        if (intent !== "automatic" || !line || consent !== desktopOptOut) return result("offline");
        retryDesktopOnConnect(line,valid);
        return result("connecting");
      }
      unwatch = observeDesktopLine(line,() => { if (!ready()) abort(); });
      // One additional stream for the entire check. A failed part is
      // read from byte zero against the original authenticated manifest.
      let retried = false;
      async function request(expected,url,most,asset = false) {
        for (;;) {
          if (cancelled() ||
              (expected && localStorage.getItem(key) !== expected)) {
            failure = "cancelled";
            throw Error("Offer withdrawn");
          }
          let response;
          try {
            response = await client.readRelease(url,most,controller.signal);
          } catch (error) {
            if (cancelled() || error.name === "AbortError") { failure = "cancelled"; throw error; }
            if (error.name !== "NetworkError") throw error;
            if (retried) {
              failure = "interrupted";
              throw error;
            }
            retried = true;
            await new Promise(resolve => setTimeout(resolve,1000));
            continue;
          }
          if (cancelled()) { failure = "cancelled"; throw Error("Profile changed"); }
          const {status,bytes} = response;
          if (status === 302 && asset) return null;
          if (status !== 200) {
            failure = "interrupted";
            throw Error("GitHub release unavailable");
          }
          if (!(bytes instanceof Uint8Array) || bytes.length > most) throw Error("Invalid GitHub response");
          return bytes;
        }
      }
      if (intent === "manual") listing = prior?.listing;
      readFile = async (name,most,manifest) => {
        if (!["desktop.txt","desktop.wasm","desktop.assets"].includes(name)) throw Error("Invalid desktop request");
        const read = request.bind(null,manifest);
        failure = "invalid";
        if (source === "github") listing ??= githubRelease(await read(releasesAPI + "latest",1 << 20));
        const bytes = source === desktopPages ? await read(desktopPages + name,most) : await listing(name,most,read);
        failure = "failed";
        return bytes;
      };
    }
    const files = intent === "import" ? await chooseDesktopFiles() : null;
    if (intent === "import" && !files) return result("cancelled");
    if (cancelled()) return result("cancelled");
    if (intent === "automatic") cancelDesktopAutomatic = abort;
    // Wait for any earlier publisher before starting traffic. A queued check
    // can still be withdrawn without contacting GitHub.
    const exclusive = fn => navigator.locks.request(key,{signal:controller.signal},fn);
    const floor = await exclusive(() => localStorage.getItem(key));
    if (cancelled()) return result("cancelled");
    desktopRunning ??= call("app_native_builtin");
    if (!desktopRunning) return result("failed");
    if (local) readFile = await localDesktopReader(files,key);
    if (!readFile) return result("empty");
    const envelope = await readFile("desktop.txt",2048);
    if (remote) failure = "invalid";
    const body = await signedText(envelope,pin);
    if (!body || cancelled()) return result(failure);
    failure = "failed";
    const manifest = text.decode(body);
    // A competing tab can advance the floor during any read. Never base a
    // write on the preflight snapshot alone, or forget an authenticated offer.
    const offer = await exclusive(() => {
      if (cancelled()) return 0;
      const seen = localStorage.getItem(key) ?? floor ?? "";
      const next = call("app_native_offer",body,utf8.encode(seen),desktopRunning);
      if (next) localStorage.setItem(key,manifest);
      return next;
    });
    if (cancelled()) return result("cancelled");
    if (!offer) return result(remote ? "invalid" : "failed");
    target = Math.abs(offer);
    if (offer < 0) return result("restart-required");
    const current = offer === desktopRunning;
    const discover = files || intent === "discover" || (intent === "manual" && prior?.manifest !== manifest);
    async function part(name,assets) {
      if (cancelled()) throw Error("Profile changed");
      const bytes = await readFile(name,64 << 20,manifest);
      const digest = new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
      if (cancelled()) throw Error("Profile changed");
      if (!call("app_native_part",body,assets,bytes.length,digest)) {
        if (remote) failure = "invalid";
        throw Error("Wrong desktop part");
      }
      return bytes;
    }
    // Offline offers require both verified parts. Network discovery only
    // needs the envelope until the user approves that exact signed body.
    let binary, data;
    if (local || (!current && !discover)) {
      binary = await part("desktop.wasm",0);
      if (localStorage.getItem(key) !== manifest) return result("cancelled");
      data = await part("desktop.assets",1);
      if (localStorage.getItem(key) !== manifest) return result("cancelled");
    }
    if (files) {
      const published = await exclusive(async () => {
        if (cancelled() || localStorage.getItem(key) !== manifest) return false;
        await desktopCache(key,{"desktop.txt":envelope,"desktop.wasm":binary,"desktop.assets":data});
        return true;
      });
      if (!published || cancelled()) return result("cancelled");
    }
    if (current) return result("current");
    if (discover) {
      desktopOffered = {manifest,local,listing,ready,close};
      return result("available");
    }

    // Stage the verified bytes once and recheck the floor at commit.
    if (remote) failure = "activation";
    const assets = await stageDesktopAssets(data);
    if (assets.status !== "ready") return result("restart-required");
    let core, settled = false;
    function rollback() {
      if (settled) return;
      settled = true;
      try { assets.rollback(); } finally { core?.rollback?.(); }
    }
    try {
      if (cancelled()) return result("cancelled");
      core = await stageNativeGeneration(binary);
      if (core.status !== "ready") return result("restart-required");
      const deadline = performance.now() + 30000;
      for (;;) {
        if (cancelled()) return result("cancelled");
        if (performance.now() >= deadline) return result(nativeWriterBusy() ? "busy" : "contended");
        if (!nativeWriterBusy()) {
          const answer = await navigator.locks.request(key,{ifAvailable:true},lock => {
            if (!lock) return null;
            // One synchronous turn. Another tab may have advanced the floor
            // or a file write may have started since the previous check.
            if (cancelled() || localStorage.getItem(key) !== manifest || desktopRunning >= offer)
              return result("cancelled");
            if (performance.now() >= deadline) return result(nativeWriterBusy() ? "busy" : "contended");
            if (nativeWriterBusy()) return null;
            // The core can retire its previous memory in a microtask. Reverse
            // a failed activation before returning from this lock callback.
            try {
              if (!core.activate() || !assets.activate()) return result("restart-required");
              desktopRunning = offer;
              settled = true;
              core.finalize?.();
              assets.finalize?.();
              return result("updated");
            } finally { rollback(); }
          });
          if (answer) return answer;
        }
        await new Promise(resolve => setTimeout(resolve,250));
      }
    } finally { rollback(); }
  } catch (error) {
    if (controller.signal.aborted && error === controller.signal.reason) return result("cancelled");
    return result(intent === "automatic" && consent !== desktopOptOut ? "cancelled" : failure);
  } finally {
    // Keep observing the connection only while a manual offer is visible.
    if (desktopOffered?.close !== close) close();
  }
}
