// Included only in the temporary interop page. Use the original Chrome
// Web Crypto provider as an independent reference in both directions.
window.checkPQ = async () => {
  const dsa = "ML-DSA-65", kem = "ML-KEM-768", c = crypto.subtle;
  const same = (a,b) => new Uint8Array(a).toBase64() === new Uint8Array(b).toBase64();
  const pair = await c.generateKey(dsa,true,["sign","verify"]);
  const seed = new Uint8Array(await c.exportKey("raw-seed",pair.privateKey));
  const [pk] = pq("pq_public",seed,1952);
  if (!same(pk,await c.exportKey("raw-public",pair.publicKey))) throw Error("public key mismatch");
  const msg = random(257);
  const sig = new Uint8Array(await c.sign(dsa,pair.privateKey,msg));
  if (!pq("pq_verify",pk,msg,sig)) throw Error("reference signature rejected");
  const [fresh] = pq("pq_sign",seed,msg,random(32),3309);
  if (!await c.verify(dsa,pair.publicKey,fresh,msg)) throw Error("Wasm signature rejected");
  if (pq("pq_verify",pk,msg,sig.subarray(1))) throw Error("short signature accepted");
  msg[0] ^= 1;
  if (pq("pq_verify",pk,msg,sig)) throw Error("changed frame accepted");
  const exchange = await c.generateKey(kem,true,["encapsulateBits","decapsulateBits"]);
  const secret = new Uint8Array(await c.exportKey("raw-seed",exchange.privateKey));
  const {sharedKey,ciphertext} = await c.encapsulateBits(kem,exchange.publicKey);
  const [decoded] = pq("pq_decap",secret,new Uint8Array(ciphertext),32);
  if (!same(decoded,sharedKey)) throw Error("Wasm decapsulation mismatch");
  const [open] = pq("pq_kem_public",secret,1184);
  if (!same(open,await c.exportKey("raw-public",exchange.publicKey))) throw Error("encapsulation key mismatch");
  const [ct,shared] = pq("pq_encap",open,random(32),1088,32);
  if (!same(shared,await c.decapsulateBits(kem,exchange.privateKey,ct))) throw Error("reference decapsulation mismatch");
  let refused = false;
  try { pq("pq_encap",open.fill(255),random(32),1088,32); } catch { refused = true; }
  if (!refused) throw Error("an encapsulation key out of range was accepted");
  return true;
};
