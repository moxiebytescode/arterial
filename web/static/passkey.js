// Passkeys and hardware security keys, for local encryption only, through pkg/passkey. The public credential ID finds a
// profile and can never replace the secret, which becomes a key of web/static/ciphers.js. web/passkeys.blood decides what
// a key is asked for and what is said when none came, and web/vault.blood which keys open which profile.
const keyWaits = new Map();
let keyDesk;
const passkeys = passkey(() => cipherWasm.memory,(...news) => { if (askKeys("heard",...news)) keyTold(); },ciphers);
Object.assign(cipherImports,passkeys.imports);
// The instance that has the workspace never gives these orders.
for (const name of Object.keys(passkeys.imports)) env[name] = () => { throw Error("Not here: " + name); };
const askKeys = (name, ...args) => lend(cipherWasm,"app_passkey_" + name,[keyDesk ??= lend(cipherWasm,"app_passkeys",[]),...args]);

function keyTold() {
  const {ticket,news} = JSON.parse(cipherNews), {done,fail,tell} = keyWaits.get(BigInt(ticket));
  if (typeof news === "string") return tell?.(news);
  keyWaits.delete(BigInt(ticket));
  const {Able,Key,Refused} = news;
  if (Refused) fail(Error(Refused.words));
  else done(Key ? {id:Uint8Array.from(Key.id),material:BigInt(Key.key)} : Able.able);
}
// Blood looks once at a time, so whoever asks meanwhile gets the same answer. A key is of no use without the algorithms
// that open a profile with it, and the person must not register one first.
let keysAble;
const supportsPasskeys = () => keysAble ??= new Promise((done,fail) => { keyWaits.set(askKeys("check"),{done,fail}); })
  .then(async able => able && !await lacking("HKDF","AES-GCM")).finally(() => { keysAble = undefined; });

// Asks for a key and returns its credential {id, material}. `create` registers a new one, which none of the
// authenticators holding a credential in `exclude` may do. `backup` is a second key of an open profile.
// A browser may never say how its prompt ended. `signal` takes the request back, though not every browser then ends it.
// `tell` hears "Again" when a second request begins, and "Slow" when one has gone unanswered for a while.
// The first request begins during this call, inside the person's press.
const askKey = (create, backup = false, exclude = [], {signal, tell} = {}) => new Promise((done,fail) => {
  signal?.throwIfAborted();
  askKeys("ask",Number(create),Number(backup),utf8.encode(location.origin),utf8.encode(JSON.stringify(exclude.map(id => [...id]))));
  const {ticket,news} = JSON.parse(cipherNews), at = BigInt(ticket);
  if (!ticket) return fail(Error(news.Refused.words));
  keyWaits.set(at,{done,fail,tell});
  signal?.addEventListener("abort",() => { if (askKeys("leave",at)) keyTold(); });
});

// Every key profile saved here, with the credential IDs in its record. A profile that never had a second key
// lists none.
async function savedKeys() {
  const profiles = [];
  for (const slot of await profileNames("peer-pk1/")) {
    const keys = (await transaction(slot))?.keys;
    let ids = null;
    // A damaged record opens with no key. It must not keep the other profiles closed.
    try { if (keys !== undefined) ids = Array.from(keys,key => key.id.toBase64()); } catch { ids = []; }
    profiles.push({slot,keys:ids});
  }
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
