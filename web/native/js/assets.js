// Compare the external function types, including i64 vs i32. Function indices
// and private types may change. Only the numeric Wasm subset emitted by Blood.
function desktopAssetInterface(bytes,id) {
  const sections = nativeSections(bytes);
  if (sections.has(8) || sections.get(5)?.[0] !== 1 || sections.get(5)[1] > 1)
    throw Error("Unexpected startup or memory");
  function vector(id,read) {
    const data = sections.get(id), cursor = {at:0};
    const uint = () => nativeUint(data,cursor);
    const byte = () => data[cursor.at++];
    function field() {
      const n = uint(), at = cursor.at;
      cursor.at += n;
      return data.subarray(at,cursor.at).toHex();
    }
    const out = [];
    if (data) {
      for (let n = uint(); n; n--) out.push(read(uint,byte,field));
      if (cursor.at !== data.length) throw Error("Unknown Wasm interface");
    }
    return out;
  }
  const types = vector(1,(_,byte,field) => {
    if (byte() !== 96) throw Error("Unexpected function type");
    const args = field(), results = field();
    if (!/^(7[b-f])*$/.test(args + results)) throw Error("Unexpected value type");
    return [args,results];
  });
  const imports = vector(2,(uint,byte,field) => {
    const from = field(), name = field();
    if (byte() !== 0) throw Error("Unexpected import");
    return [from,name,types[uint()]];
  });
  const functions = imports.map(i => i[2]).concat(vector(3,uint => types[uint()]));
  const exports = vector(7,(uint,byte,field) => {
    const name = field(), kind = byte(), index = uint();
    if (kind !== 0 && kind !== 2) throw Error("Unexpected export");
    return [name,kind,kind === 0 ? functions[index] : index];
  });
  // Adapter v1 can opt into exactly one additional Tor diagnostic.
  // Never hide a changed signature or a missing previously available export.
  const diagnostic = utf8.encode("tor_circuits").toHex();
  const index = id === "tor" ? exports.findIndex(([name]) => name === diagnostic) : -1;
  if (index >= 0) {
    const [,kind,type] = exports.splice(index,1)[0];
    if (kind !== 0 || type[0] !== "7e" || type[1] !== "") throw Error("Invalid Tor diagnostic");
  }
  return {abi:JSON.stringify([imports,exports]),circuits:index >= 0};
}

let desktopRuntimes = new Map();
async function desktopRuntime(bytes,id) {
  const digest = await crypto.subtle.digest("SHA-256",bytes);
  return {...desktopAssetInterface(bytes,id),digest:new Uint8Array(digest).toHex()};
}

// Called only after the dedicated desktop signature and both digests passed.
// Never interpret downloaded JS, replace the network or lend a trial live state.
async function stageDesktopAssets(bytes) {
  const restart = {status:"restart-required"}, previous = provider;
  const prior = desktopRuntimes, previousAdapter = desktopAdapter;
  try {
    const raw = new TextDecoder("utf-8",{fatal:true}).decode(bytes);
    const {version,script,style,evaluator,tor,pq,network,adapter} = JSON.parse(raw);
    if (version !== 1 && version !== 2 || version === 1 && adapter !== undefined) return restart;
    const integration = version === 2 ? parseDesktopAdapter(adapter) : previousAdapter;
    const enableCircuits = version === 2 && integration.features.includes("circuits");
    // ui.web prepends its own named stylesheet for accessibility controls.
    const sheet = document.querySelector("head > style:not([id])");
    if (!previous || !sheet || typeof style !== "string" || !style.trim() ||
        raw !== JSON.stringify({version,script,style,evaluator,tor,pq,network,adapter}) ||
        network !== ($("network")?.textContent ?? "") || (!$("tor") && tor !== "")) return restart;
    const source = document.querySelector('script[type="module"]').textContent;
    const hash = await crypto.subtle.digest("SHA-256",utf8.encode(source));
    if (new Uint8Array(hash).toHex() !== script) return restart;
    const trial = new CSSStyleSheet();
    trial.replaceSync(style);
    if (!trial.cssRules.length) return restart;
    const next = new Map(), runtimes = new Map();
    let replacement = previous;
    const parts = $("tor") ? {pq,evaluator,tor} : {pq,evaluator};
    for (const [id,data] of Object.entries(parts)) {
      if (typeof data !== "string") return restart;
      const candidate = await nativeEmbeddedBytes(id,data);
      const before = prior.get(id) ?? await desktopRuntime(await nativeEmbeddedBytes(id),id);
      const after = await desktopRuntime(candidate,id);
      const circuits = before.circuits || (id === "tor" && enableCircuits);
      if (before.abi !== after.abi || after.circuits !== circuits) return restart;
      runtimes.set(id,after);
      if (before.digest === after.digest) continue;
      const module = await WebAssembly.compile(candidate);
      // Detect unsatisfied memory limits and invalid initializers before cutover.
      // No start section, no live imports. Evaluator code runs only in its worker.
      const isolated = Object.fromEntries(WebAssembly.Module.imports(module).map(({name}) =>
        [name,() => { throw Error("Unexpected trial effect"); }]));
      const instance = await WebAssembly.instantiate(module,{env:isolated});
      if (id !== "evaluator") instance.exports.__wasm_call_ctors?.();
      if (id === "pq") replacement = instance.exports;
      next.set(id,module);
    }
    let pending = true, saved, oldStyle;
    return {
      status:"ready",
      activate() {
        if (!pending || desktopRuntimes !== prior || provider !== previous || !sheet.isConnected) return false;
        pending = false;
        oldStyle = sheet.textContent;
        saved = new Map([...next.keys()].map(id => [id,modules.get(id)]));
        desktopRuntimes = runtimes;
        desktopAdapter = integration;
        sheet.textContent = style;
        for (const [id,module] of next) modules.set(id,module);
        provider = replacement;
        return true;
      },
      rollback() {
        pending = false;
        if (!saved || desktopRuntimes !== runtimes) return;
        desktopRuntimes = prior;
        desktopAdapter = previousAdapter;
        provider = previous;
        for (const [id,module] of saved) {
          if (module) modules.set(id,module);
          else modules.delete(id);
        }
        sheet.textContent = oldStyle;
      },
      finalize() {
        if (!saved || desktopRuntimes !== runtimes) return;
        saved = null;
        // A host callback failure after commit cannot reverse the workspace.
        // Stale workers and attempts also check their generation on next use.
        try { if (next.has("evaluator")) retireGuests(); } catch (error) { console.warn(error); }
        try { if (next.has("tor") && !torLine?.invite) torLine?.client.refresh(); } catch (error) { console.warn(error); }
      }
    };
  } catch { return restart; }
}
