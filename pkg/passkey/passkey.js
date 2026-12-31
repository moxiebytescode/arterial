// The browser's half of the `passkey` package for Blood. It does what passkey.blood orders and reports what came of it.
// It decides nothing. README.md says how a page uses it.
//
// `memory()` gives the memory of the Wasm module that runs now. A page may replace the module, and everything here stays.
// `hear(number, what, bytes)` must reach `Passkeys.hear`. It never runs during an order. It gets the result of the order:
//   1 what this page is   2 a key answered: its flags, whether it can do `prf`, whether it can be found again (0, 1, or
//   2 if nobody says), the length of its secret, and its ID   3 the number of a key   4 time is up
//   5 it did not work, and the name of the error
// `crypt` is the object of webcrypto.js. A secret goes there to become a key, and nowhere else.
//   imports          What the Wasm module imports.
function passkey(memory, hear, crypt) {
  // The requests that the browser may still answer. A secret is here only while Blood hears of it.
  const asked = new Map(), secrets = new Map(), utf8 = new TextEncoder();
  let last = 0n;
  const view = (at, n) => new Uint8Array(memory().buffer,at >>> 0,n), bytes = list => Uint8Array.from(list);
  const keys = list => list.map(id => ({type:"public-key",id:bytes(id)}));
  const common = ({challenge,timeout,salt}) => ({challenge:bytes(challenge),timeout,extensions:{prf:{eval:{first:bytes(salt)}}}});
  // `ask` runs at once, inside the person's press.
  async function request(number, ask) {
    const control = new AbortController();
    asked.set(number,control);
    try {
      const key = await ask(control.signal), {response} = key, said = key.getClientExtensionResults(), first = said.prf?.results?.first;
      const secret = ArrayBuffer.isView(first) ? new Uint8Array(first.buffer,first.byteOffset,first.byteLength) : new Uint8Array(first ?? 0);
      secrets.set(number,secret);
      const flags = new Uint8Array(response.getAuthenticatorData?.() ?? response.authenticatorData)[32];
      return [2,bytes([flags,said.prf?.enabled ? 1 : 0,Number(said.credProps?.rk ?? 2),Math.min(secret.length,255),...new Uint8Array(key.rawId)])];
    } finally { asked.delete(number); }
  }
  // By their number in page.blood. Each gives a promise, so that no event comes while Blood still gives the order.
  const orders = {
    async 1() {
      const there = !!(globalThis.PublicKeyCredential && navigator.credentials), says = there ? await PublicKeyCredential.getClientCapabilities?.() : null;
      return [1,utf8.encode([isSecureContext,there,says?.["extension:prf"] ?? "",location.protocol,location.hostname].join("\n"))];
    },
    2: (number, _about, wish) => request(number,signal => navigator.credentials.create({signal,publicKey:{
      ...common(wish),rp:{name:wish.app},user:{id:bytes(wish.user),name:wish.name,displayName:wish.name},attestation:"none",
      pubKeyCredParams:[{type:"public-key",alg:-7},{type:"public-key",alg:-257}],
      authenticatorSelection:{residentKey:"required",requireResidentKey:true,userVerification:"required"},
      excludeCredentials:keys(wish.keys),extensions:{...common(wish).extensions,credProps:true}}})),
    3: (number, _about, wish) => request(number,signal => navigator.credentials.get({signal,publicKey:{
      ...common(wish),userVerification:"required",allowCredentials:keys(wish.keys)}})),
    4: (_number, about) => new Promise(done => setTimeout(() => done([4,new Uint8Array()]),Number(about))),
    async 6(_number, about) {
      const secret = secrets.get(about);
      secrets.delete(about);
      return [3,utf8.encode(String(await crypt.adopt(secret)))];
    },
  };
  async function run(what, number, about, wish) {
    let news;
    try { news = await orders[what](number,about,wish); }
    catch (error) { news = [5,utf8.encode(error.name)]; }
    try { hear(number,...news); }
    finally {
      // Blood took it by now, or nobody will.
      secrets.get(number)?.fill(0);
      secrets.delete(number);
    }
  }
  return {
    imports: {
      host_passkey_order(what, about, at, n) {
        // These two have no answer.
        if (what === 5) { asked.get(about)?.abort(); return 0n; }
        if (what === 7) { crypt.forget(about); return 0n; }
        const number = ++last;
        run(what,number,about,n ? JSON.parse(new TextDecoder().decode(view(at,n))) : null);
        return number;
      },
      host_passkey_random(at, n) {
        // The browser gives at most this much at once.
        for (let from = 0; from < n; from += 65536) crypto.getRandomValues(view(at + from,Math.min(65536,n - from)));
      },
    },
  };
}

if (typeof module === "object") module.exports = passkey;
