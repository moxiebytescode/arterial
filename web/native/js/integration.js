// Shared by the offline publisher and the pinned module. The descriptor can
// select only known facts. It cannot name a function, script or network.
function parseDesktopAdapter(value) {
  const {version,features} = value;
  if (version !== 1 || !Array.isArray(features) || features.length > 1 ||
      features.some(name => name !== "circuits") ||
      JSON.stringify(value) !== JSON.stringify({version,features}))
    throw Error("Unsupported desktop adapter");
  return Object.freeze({version,features:Object.freeze([...features])});
}

let desktopAdapter;
if (typeof document === "undefined") module.exports = parseDesktopAdapter;
else desktopAdapter = parseDesktopAdapter(JSON.parse(document.getElementById("desktopAdapter").textContent));

// Blood requests diagnostics only for the open panel. The host independently
// restricts reads to the current community and a usable line, across updates.
function nativeCircuits(home,line) {
  if (!desktopAdapter.features.includes("circuits")) return [];
  if (!home?.tor || home.tab !== nativeUi.tab || !line?.up || line.paused) return [];
  return call("app_native_wants_circuits",nativeUi.canvas,home.tab) ? line.client?.circuits?.() ?? [] : [];
}
