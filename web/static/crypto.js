// The embedded Blood provider has no imports. The browser supplies fresh
// entropy and temporary copies across Wasm memories.
const empty = new Uint8Array();
const asBytes = value => Uint8Array.fromBase64(value);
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
  let back = true;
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
    back = false;
    const ok = provider[name](...buffers.flat());
    back = true;
    if (name === "pq_verify") return !!ok;
    if (!ok) throw Error("Invalid key or request.");
    return buffers.filter((_,i) => typeof args[i] === "number").map(buf => view(buf).slice());
  } finally {
    // All of them first: after a trap Blood refuses every further call, and the first `blood_free` would end this loop.
    for (const buf of buffers) view(buf).fill(0);
    if (back) for (const buf of buffers) provider.blood_free(...buf);
  }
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
