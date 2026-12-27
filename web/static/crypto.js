// The embedded Blood provider has no imports. The browser supplies fresh
// entropy, ticket serialization and temporary copies across Wasm memories.
const suite = "arterial-pair-2";
const asBytes = value => Uint8Array.fromBase64(value);
const wrapTicket = record => utf8.encode(suite + "." + utf8.encode(JSON.stringify(record)).toBase64());
let provider;

async function loadProvider() {
  const module = await embeddedModule("pq");
  if (WebAssembly.Module.imports(module).length) throw Error("Unexpected provider imports.");
  provider = (await WebAssembly.instantiate(module, {})).exports;
  provider.__wasm_call_ctors?.();
}

// Numeric arguments reserve output slices. Recreate views after memory growth.
function pq(name, ...args) {
  const buffers = [];
  const view = ([ptr,n]) => new Uint8Array(provider.memory.buffer, ptr, n);
  try {
    for (const arg of args) {
      const size = typeof arg === "number" ? arg : arg.length;
      const ptr = provider.blood_alloc(size, 16) >>> 0;
      if (!ptr) throw Error("Insufficient memory for cryptography.");
      const buf = [ptr,size];
      buffers.push(buf);
      if (typeof arg !== "number") view(buf).set(arg);
    }
    const ok = provider[name](...buffers.flat());
    if (name === "pq_verify") return !!ok;
    if (!ok) throw Error("Invalid key or request.");
    return buffers.filter((_,i) => typeof args[i] === "number").map(buf => view(buf).slice());
  } finally {
    for (const buf of buffers) {
      view(buf).fill(0);
      provider.blood_free(...buf);
    }
  }
}


async function provisionPair(previous) {
  const owner = JSON.parse(text.decode(asBytes(text.decode(previous).slice(suite.length+1))));
  const secret = random(64);
  const [ciphertext,shared] = pq("pq_encap",secret,random(32),1088,32);
  const guest = random(32);
  const [key] = pq("pq_public",guest,1952);
  const keys = [owner.keys[0],key.toBase64()];
  // The volunteer receives only the verification keys and Blood roster.
  return [
    wrapTicket({ticket:decoded(0),keys,slot:1,seed:owner.seed,shared:shared.toBase64()}),
    wrapTicket({ticket:decoded(1),keys,slot:2,seed:guest.toBase64(),secret:secret.toBase64(),
      ciphertext:ciphertext.toBase64()}),
    wrapTicket({ticket:decoded(2),keys,slot:0})
  ];
}

async function readPair(bytes, solo = false) {
  if (!bytes || bytes.length > 262144) throw Error("Invalid invite size.");
  const token = text.decode(bytes);
  if (token.startsWith(roomSuite + ".") || token.startsWith(torSuite + ".")) return readCommunity(parseMember(bytes));
  if (!token.startsWith(suite + "."))
    throw Error("This profile or invite has no post-quantum keys, so Arterial won’t open it. Nothing was changed.");
  const record = JSON.parse(text.decode(asBytes(token.slice(suite.length+1))));
  const {keys,slot,ticket,seed,shared,secret,ciphertext} = record;
  if (![0,1,2].includes(slot) || !Array.isArray(keys) || keys.length !== (solo ? 1 : 2) || (solo && slot !== 1) ||
      keys[0] === keys[1])
    throw Error("Invalid verification keys.");
  const publicKeys = keys.map(asBytes);
  if (publicKeys.some((key,i) => key.length !== 1952 || key.toBase64() !== keys[i]))
    throw Error("Invalid verification key encoding.");
  const result = {ticket:utf8.encode(ticket),slot,keys:publicKeys};
  if (slot === 0) return result;
  result.sign = asBytes(seed);
  const [publicKey] = pq("pq_public",result.sign,1952);
  if (publicKey.toBase64() !== keys[slot-1]) throw Error("The invite signing key does not match this member.");
  if (solo) return {...result,pair:new Uint8Array()};
  result.pair = slot === 1 ? asBytes(shared) : pq("pq_decap",asBytes(secret),asBytes(ciphertext),32)[0];
  if (result.pair.length !== 32) throw Error("Missing pair key.");
  return result;
}

async function signRequest(auth, frame) {
  const [signature] = pq("pq_sign",auth.sign,frame,random(32),3309);
  const out = new Uint8Array(1 + signature.length + frame.length);
  out[0] = auth.slot;
  out.set(signature,1);
  out.set(frame,1+signature.length);
  return out;
}

// Blood reads the packet and checks who signed it. This checks the post-quantum half.
const isSigned = (auth, signer, frame, sign) => !!auth.keys[signer-1] && pq("pq_verify",auth.keys[signer-1],frame,sign);
