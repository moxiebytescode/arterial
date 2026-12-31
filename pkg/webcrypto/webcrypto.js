// The browser's half of the `webcrypto` package for Blood. It does what webcrypto.blood orders and reports what came of
// it. It decides nothing. README.md says how a page uses it.
//
// `memory()` gives the memory of the Wasm module that runs now. A page may replace the module, and everything here stays.
// `hear(ticket, what, bytes)` must reach `Crypto.hear`. It never runs during an order. It gets the result of the order:
//   1 bytes   2 bytes that stay here under this number   3 keys, each as its number and its size in bits
//   4 whether a signature is right, 1 or 0   5 it did not work, and the name of the error
//   imports          What the Wasm module imports.
//   lend(bytes)      A number for `Data.Held`, so that these bytes never enter the module. The page clears them itself.
//   take(number)     The bytes of `Output.Held`. From then on they belong to the page.
//   adopt(secret)    Promise of the number of a key for `Crypto.derive_key`. It cannot be exported, and `secret` is cleared.
//   forget(number)   Lets go of a key or of bytes.
function webcrypto(memory, hear) {
  // Keys and bytes. The bytes that were made here are cleared once they were used.
  const held = new Map(), made = new WeakSet(), utf8 = new TextEncoder();
  let last = 0n;
  const keep = value => { held.set(++last,value); return last; };
  const view = (at, n) => new Uint8Array(memory().buffer,at >>> 0,n);
  const hash = "SHA-256", rsa = {name:"RSA-OAEP",hash}, sealing = ["encrypt","decrypt"], aes = {name:"AES-GCM",length:256};
  function forget(number) {
    const value = held.get(number);
    held.delete(number);
    if (made.has(value)) value.fill(0);
  }
  const web = () => {
    if (!globalThis.crypto?.subtle) throw new DOMException("","NotSupportedError");
    return crypto.subtle;
  };
  const secretKey = raw => web().importKey("raw",raw,"HKDF",false,["deriveKey","deriveBits"]);
  // Each uses one algorithm in the cheapest way. The Ed25519 key is the first of RFC 8032, 7.1.
  const probes = {
    "SHA-256": () => web().digest(hash,new Uint8Array()),
    "AES-GCM": () => web().importKey("raw",new Uint8Array(32),"AES-GCM",false,sealing),
    HKDF: () => secretKey(new Uint8Array(32)),
    PBKDF2: () => web().importKey("raw",new Uint8Array(1),"PBKDF2",false,["deriveKey"]),
    "RSA-OAEP": () => web().importKey("jwk",{kty:"RSA",e:"AQAB",n:"_".repeat(341) + "w"},rsa,false,["encrypt"]),
    Ed25519: () => web().importKey("raw",Uint8Array.from("d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a".match(/../g),x => parseInt(x,16)),"Ed25519",false,["verify"]),
  };
  // By their number in page.blood.
  const orders = {
    1: ({data}) => web().digest(hash,data),
    2: ({key,data,salt,about}) => web().encrypt({name:"AES-GCM",iv:salt,additionalData:about},key,data),
    3: ({key,data,salt,about}) => web().decrypt({name:"AES-GCM",iv:salt,additionalData:about},key,data),
    4: ({key,flag,salt,about}) => web().deriveKey({name:"HKDF",hash,salt,info:about},key,aes,flag,sealing),
    5: ({key,n,salt,about}) => web().deriveBits({name:"HKDF",hash,salt,info:about},key,n),
    6: async ({data,n,salt}) => web().deriveKey({name:"PBKDF2",hash,salt,iterations:n},await web().importKey("raw",data,"PBKDF2",false,["deriveKey"]),aes,false,sealing),
    7: ({data,flag}) => web().importKey("raw",data,"AES-GCM",flag,sealing),
    8: ({data}) => secretKey(data),
    9: ({key}) => web().exportKey(key.type === "public" ? "spki" : "raw",key),
    10: ({n}) => web().generateKey({...rsa,modulusLength:n,publicExponent:new Uint8Array([1,0,1])},false,sealing),
    11: ({data}) => web().importKey("spki",data,rsa,false,["encrypt"]),
    12: ({key,data,about}) => web().encrypt({name:"RSA-OAEP",label:about},key,data),
    13: ({key,data,about}) => web().decrypt({name:"RSA-OAEP",label:about},key,data),
    14: async ({data,salt,about}) => web().verify("Ed25519",await web().importKey("spki",salt,"Ed25519",false,["verify"]),about,data),
    15: async () => {
      const missing = await Promise.all(Object.entries(probes).map(async ([name,probe]) => { try { await probe(); return []; } catch { return [name]; } }));
      return utf8.encode(missing.flat().join("\n"));
    },
  };
  async function run(ticket, what, order, copies) {
    let kind = 5, news;
    try {
      const result = await orders[what](order);
      if (result instanceof ArrayBuffer || ArrayBuffer.isView(result)) [kind,news] = [1,new Uint8Array(result)];
      else if (typeof result === "boolean") [kind,news] = [4,Uint8Array.of(result)];
      else {
        const keys = result.privateKey ? [result.privateKey,result.publicKey] : [result];
        [kind,news] = [3,keys.map(key => keep(key) + " " + (key.algorithm.modulusLength ?? key.algorithm.length ?? 0)).join(" ")];
      }
    } catch (error) {
      news = error.name;
      // An order can fail at once, while Blood still runs.
      await null;
    } finally {
      for (const copy of copies) copy.fill(0);
    }
    if (kind === 1 && order.flag) {
      made.add(news);
      [kind,news] = [2,String(keep(news))];
    }
    const bytes = typeof news === "string" ? utf8.encode(news) : news;
    try { hear(ticket,kind,bytes); } finally { bytes.fill(0); }
  }
  return {
    imports: {
      host_crypto_order(what, key, n, flag, number, ...parts) {
        // Copies, as Blood goes on while the browser works.
        const copies = [0,2,4].map(i => view(parts[i],parts[i + 1]).slice()), [bytes,salt,about] = copies, data = number ? held.get(number) : bytes, ticket = ++last;
        // Used up from now on. What the page lent stays its own, and what was made here is cleared like the copies.
        held.delete(number);
        if (made.has(data)) copies.push(data);
        run(ticket,what,{key:held.get(key),n,flag:!!flag,data,salt,about},copies);
        return ticket;
      },
      host_crypto_random(at, n) {
        // The browser gives at most this much at once.
        for (let from = 0; from < n; from += 65536) crypto.getRandomValues(view(at + from,Math.min(65536,n - from)));
      },
      host_crypto_forget: forget,
    },
    lend: keep,
    take(number) {
      const bytes = held.get(number);
      held.delete(number);
      made.delete(bytes);
      return bytes;
    },
    async adopt(secret) {
      try { return keep(await secretKey(secret)); } finally { secret.fill(0); }
    },
    forget,
  };
}

if (typeof module === "object") module.exports = webcrypto;
