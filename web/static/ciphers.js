// The browser's cryptography for the page, through pkg/webcrypto. web/ciphers.blood decides the algorithm, the rounds and
// the label of each use. Keys are numbers, and keys, passwords and texts never enter Blood.
//   crypt(what, {key, data, salt, about})   Promise of what came of it: bytes, a key, {iv,data}, or whether it is right.
//                                           An error has the name that the web gives it.
//   forgetKey(key)
//   lacking(...names)                       Promise of whether the browser lacks one of these algorithms. `LACKS` says so.
// It has an instance of the Wasm module to itself. A module that trapped runs no more, and a save from before still has
// to reach the disk.
const asked = new Map();
let cipherWasm, cipherDesk, cipherNews;
const ciphers = webcrypto(() => cipherWasm.memory,(ticket,what,bytes) => {
  try { if (!lend(cipherWasm,"app_cipher_heard",[cipherDesk,ticket,what,bytes])) return; }
  catch (error) {
    // The module broke on the answer. Whoever waits for it hears that, and a save stops the page.
    asked.get(ticket)?.fail(error);
    asked.delete(ticket);
    return;
  }
  const {done,fail} = asked.get(ticket), [[kind,held]] = Object.entries(JSON.parse(cipherNews));
  asked.delete(ticket);
  const taken = () => ciphers.take(BigInt(held.held));
  if (kind === "Failed") fail(Object.assign(Error("The browser could not do this."),{name:held.name}));
  else done({
    Bytes: taken, Sealed: () => ({iv:Uint8Array.from(held.nonce),data:taken()}), Key: () => BigInt(held.key),
    Pair: () => [BigInt(held.private),BigInt(held.public)], Signed: () => held.right, Missing: () => held.algorithms,
  }[kind]());
});
// The instance that has the workspace never gives these orders.
for (const name of Object.keys(ciphers.imports)) env[name] = () => { throw Error("Not here: " + name); };

// What this instance has beside `host_emit`. passkey.js adds its own.
const cipherImports = {...ciphers.imports};
async function startCiphers(module) {
  const own = {...cipherImports,host_emit(_field,at,n) { cipherNews = text.decode(new Uint8Array(cipherWasm.memory.buffer,at >>> 0,n)); }};
  const imports = Object.fromEntries(WebAssembly.Module.imports(module).map(({name}) => [name,own[name] ?? (() => { throw Error("Not here: " + name); })]));
  cipherWasm = (await WebAssembly.instantiate(module,{env:imports})).exports;
  cipherWasm.__wasm_call_ctors?.();
  cipherDesk = lend(cipherWasm,"app_ciphers",[]);
}

const askCiphers = (what, key, data, salt, about) =>
  lend(cipherWasm,"app_cipher",[cipherDesk,utf8.encode(what),key,data,salt,typeof about === "string" ? utf8.encode(about) : about]);
function crypt(what, {key = 0n,data,salt = empty,about = empty} = {}) {
  return new Promise((done,fail) => {
    const held = data ? ciphers.lend(data) : 0n;
    const ticket = askCiphers(what,key,held,salt,about);
    if (ticket) return asked.set(ticket,{done,fail});
    ciphers.forget(held);
    fail(Error("Too much at once."));
  });
}
const forgetKey = key => { askCiphers("forget",key,0n,empty,empty); };
// For a key that is needed once.
async function withKey(making, use) {
  const key = await making;
  try { return await use(key); } finally { forgetKey(key); }
}
async function lacking(...names) {
  const lacks = await crypt("lacks");
  return names.some(name => lacks.includes(name));
}
const LACKS = "This browser lacks a required storage or encryption feature. Try a recent browser over HTTPS or localhost.";
const sha256 = data => crypt("digest",{data});
