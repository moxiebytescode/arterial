// In place of web/static/ciphers.js for checks of the update code, which run without the Wasm module. The real one has
// web/ciphers_check.mjs.
const sha256 = async data => new Uint8Array(await crypto.subtle.digest("SHA-256",data));
const lacking = async () => false;
async function crypt(what, {data,salt,about}) {
  if (what !== "signed") throw Error("Not in the stand-in: " + what);
  return crypto.subtle.verify("Ed25519",await crypto.subtle.importKey("spki",salt,"Ed25519",false,["verify"]),about,data);
}
