// Only included in pages with a dedicated privileged pin. The lock covers checks from
// other tabs on this origin too. Keep the highest authenticated offer even on failure.
let desktopRunning, desktopOffered;

async function checkDesktopUpdate(readFile, intent) {
  const home = front;
  const allowed = () => home && home === front && home.tor === false && !stopped;
  let target = 0;
  const result = status => ({status,release:desktopRunning,target});
  if (!["discover","manual","automatic"].includes(intent)) return result("failed");
  if (!allowed() || !releaseSite?.desktopKey || releaseSite.desktopKey === releaseSite.key) return result("failed");
  const key = "arterial.desktop.1." + releaseSite.desktopKey;
  try {
    return await navigator.locks.request(key,async () => {
      if (!allowed()) return result("failed");
      // A press consents to the exact signed body last offered in this page.
      // The shared high-water mark can advance independently in another tab.
      const accepted = desktopOffered;
      desktopOffered = undefined;
      desktopRunning ??= call("app_native_builtin");
      if (!desktopRunning) return result("failed");
      const body = await signedText(await readFile("desktop.txt",2048),releaseSite.desktopKey);
      if (!body || !allowed()) return result("failed");
      const seen = localStorage.getItem(key) ?? "";
      const offer = call("app_native_offer",body,utf8.encode(seen),desktopRunning);
      if (!offer) return result("failed");
      target = Math.abs(offer);
      const manifest = text.decode(body);
      localStorage.setItem(key,manifest);
      if (offer < 0) return result("restart-required");
      if (offer === desktopRunning) return result("current");
      if (intent === "discover" || (intent === "manual" && accepted !== manifest)) {
        desktopOffered = manifest;
        return result("available");
      }

      async function part(name,assets) {
        if (!allowed()) throw Error("Profile changed");
        const bytes = await readFile(name,64 << 20);
        const digest = new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
        if (!allowed() || !call("app_native_part",body,assets,bytes.length,digest)) throw Error("Wrong desktop part");
        return bytes;
      }
      const binary = await part("desktop.wasm",0);
      const data = await part("desktop.assets",1);
      const assets = await stageDesktopAssets(data);
      if (assets.status !== "ready") return result("restart-required");
      let core, committed = false;
      try {
        if (!allowed()) return result("failed");
        core = await stageNativeGeneration(binary);
        if (core.status !== "ready") return result("restart-required");
        // One synchronous turn, including reversal if either participant refuses.
        if (!allowed()) return result("failed");
        if (!core.activate() || !assets.activate()) return result("restart-required");
        desktopRunning = offer;
        committed = true;
        return result("updated");
      } finally {
        if (!committed) {
          try { assets.rollback(); } finally { core?.rollback?.(); }
        }
      }
    });
  } catch { return result("failed"); }
}
