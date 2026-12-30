// Passkeys and hardware security keys, for local encryption only. The public credential ID finds a profile
// and can never replace the secret returned by WebAuthn's PRF extension. web/vault.blood decides which keys
// open which profile.
async function supportsPasskeys() {
  if (!isSecureContext || !window.PublicKeyCredential || !navigator.credentials ||
      !(location.protocol === "https:" || location.hostname === "localhost") ||
      /^[0-9.]+$/.test(location.hostname) || location.hostname.startsWith("[")) return false;
  const caps = await PublicKeyCredential.getClientCapabilities?.();
  return caps?.["extension:prf"] !== false;
}

// Asks for a key and returns its credential {id, material}. `create` registers a new one, which none of the
// authenticators holding a credential in `exclude` may do. `backup` is a second key of an open profile.
// A browser may never say how its prompt ended. `signal` takes the request back, though not every browser then ends it.
// `tell` hears "Again" when a second request begins, and "Slow" when one has gone unanswered for a while.
const KEY_SLOW_MS = 10000;
async function askKey(create, backup = false, exclude = [], {signal, tell} = {}) {
  let clock;
  const quiet = () => clearTimeout(clock);
  const watch = () => { quiet(); if (tell) clock = setTimeout(tell,KEY_SLOW_MS,"Slow"); };
  signal?.addEventListener("abort",quiet);
  const extensions = {prf:{eval:{first:utf8.encode("Arterial local encryption v1/" + location.origin)}}};
  const request = {userVerification:"required", timeout:60000, extensions};
  const refuse = name => {
    call("app_key_problem",utf8.encode(name),Number(create && !backup));
    return refusal();
  };
  try {
    let registration;
    signal?.throwIfAborted();
    watch();
    if (create) {
      const user = random(32);
      const label = "Arterial " + user.subarray(0,4).toHex();
      registration = await navigator.credentials.create({signal,publicKey:{
        rp:{name:"Arterial"}, user:{id:user,name:label,displayName:label},
        challenge:random(32), timeout:60000, attestation:"none",
        pubKeyCredParams:[{type:"public-key",alg:-7},{type:"public-key",alg:-257}],
        authenticatorSelection:{residentKey:"required",requireResidentKey:true,userVerification:"required"},
        excludeCredentials:exclude.map(id => ({type:"public-key",id})),
        extensions:{...extensions,credProps:true}
      }});
      if (!registration?.getClientExtensionResults().prf?.enabled ||
          registration.getClientExtensionResults().credProps?.rk === false) throw refuse("");
      request.allowCredentials = [{type:"public-key",id:registration.rawId}];
    }
    // Some authenticators can only evaluate PRF on a subsequent assertion.
    let credential = registration;
    if (!registration?.getClientExtensionResults().prf?.results?.first) {
      // Whoever left is not asked again.
      signal?.throwIfAborted();
      if (registration) { tell?.("Again"); watch(); }
      credential = await navigator.credentials.get({signal,publicKey:{...request,challenge:random(32)}});
    }
    if (!credential || (registration && credential.id !== registration.id)) throw Error("Use the key you just added.");
    const auth = credential === registration ? credential.response.getAuthenticatorData() : credential.response.authenticatorData;
    const secret = new Uint8Array(credential.getClientExtensionResults().prf?.results?.first ?? 0);
    try {
      if (!call("app_passkey_ready",new Uint8Array(auth)[32] ?? 0,secret.length,credential.rawId.byteLength)) throw refuse("");
      const material = await crypto.subtle.importKey("raw",secret,"HKDF",false,["deriveKey"]);
      return {id:new Uint8Array(credential.rawId),material};
    } finally { secret.fill(0); }
  } catch (error) {
    throw error instanceof DOMException ? refuse(error.name) : error;
  } finally { quiet(); }
}

// Every key profile saved here, with the credential IDs in its record. A profile that never had a second key
// lists none.
async function savedKeys() {
  const profiles = await new Promise((resolve, reject) => {
    const rows = [];
    const scan = db.transaction("vaults").objectStore("vaults").openCursor(IDBKeyRange.bound("peer-pk1/","peer-pk1/\uffff"));
    scan.onerror = () => reject(scan.error);
    scan.onsuccess = () => {
      const row = scan.result;
      if (!row) return resolve(rows);
      const {keys} = row.value;
      let ids = null;
      // A damaged record opens with no key. It must not keep the other profiles closed.
      try { if (keys !== undefined) ids = Array.from(keys,key => key.id.toBase64()); } catch { ids = []; }
      rows.push({slot:row.key,keys:ids});
      row.continue();
    };
  });
  return utf8.encode(JSON.stringify(profiles));
}

// A record with one key holds only a hash of its credential ID, and an authenticator can be asked only about
// whole IDs. So the browser also keeps the IDs that it has seen. They are public, and losing them only means
// that an authenticator which opens another profile is not refused.
const SEEN = "arterial-keys";
function rememberedKeys() {
  try { return JSON.parse(localStorage.getItem(SEEN) ?? "[]"); } catch { return []; }
}
function rememberKey(id, keep = true) {
  const others = rememberedKeys().filter(known => known !== id.toBase64());
  try { localStorage.setItem(SEEN,JSON.stringify(keep ? [...others,id.toBase64()] : others)); } catch { /* See above. */ }
}

// The dialog where a member adds a backup key or removes one. `open` is the profile it is about.
function manageKeys(open) {
  const dialog = $("keys"), body = $("keysBody"), state = $("keysState"), wrong = $("keysProblem");
  let busy = false;
  const ids = () => open.record.keys?.map(key => key.id) ?? [open.used];
  function show(asking = false) {
    call("app_key_page",ids().length,Number(asking));
    body.innerHTML = decoded(15);
  }
  // Asks Blood which keys open the profile afterwards, then makes it so.
  async function change(id, add, held) {
    if (!call("app_change_keys",await savedKeys(),utf8.encode(open.id),open.used,id,Number(add))) throw refusal();
    await changeKeys(open,JSON.parse(decoded(24)),held);
    rememberKey(id,add);
  }
  const own = () => ({id:open.used,material:open.material});
  async function add() {
    const listed = JSON.parse(text.decode(await savedKeys())).flatMap(profile => profile.keys ?? []);
    const known = new Set([...rememberedKeys(),...listed,open.used.toBase64()]);
    const key = await askKey(true,true,[...known].map(asBytes));
    await change(key.id,true,[own(),key]);
    return "Backup key added. Either key now opens this profile.";
  }
  async function remove() {
    const id = ids().find(key => key.toBase64() !== open.used.toBase64());
    await change(id,false,[own()]);
    return "Key removed. Only the key you unlocked with opens this profile now.";
  }
  async function run(work, waiting) {
    if (busy) return;
    busy = true;
    wrong.textContent = "";
    state.textContent = waiting;
    for (const button of dialog.querySelectorAll("button")) button.disabled = true;
    try { state.textContent = await work(); }
    catch (error) {
      state.textContent = "";
      wrong.textContent = error.message;
    } finally {
      busy = false;
      if (!stopped) {
        $("closeKeys").disabled = false;
        show();
        (body.querySelector("button") ?? $("closeKeys")).focus();
      }
    }
  }
  body.onclick = event => {
    const id = event.target.closest("button")?.id;
    if (id === "addKey") run(add,"Follow your browser’s prompt. Use the new key, not the one you unlocked with.");
    if (id === "confirmRemove") run(remove,"Removing the key…");
    if (id === "removeKey" || id === "keepKey") {
      wrong.textContent = state.textContent = "";
      show(id === "removeKey");
      body.querySelector("button").focus();
    }
  };
  document.addEventListener("click", event => {
    if (busy || !event.target.closest("#me-keys")) return;
    wrong.textContent = state.textContent = "";
    show();
    dialog.showModal();
    body.querySelector("button").focus();
  });
  $("closeKeys").onclick = () => dialog.close();
  dialog.oncancel = event => { if (busy) event.preventDefault(); };
  document.body.dataset.keys = "yes";
}
