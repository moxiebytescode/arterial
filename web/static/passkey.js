// Local encryption only. The public credential ID locates a snapshot and
// can never replace the secret returned by WebAuthn's PRF extension.
async function supportsPasskeys() {
  if (!isSecureContext || !window.PublicKeyCredential || !navigator.credentials ||
      !(location.protocol === "https:" || location.hostname === "localhost") ||
      /^[0-9.]+$/.test(location.hostname) || location.hostname.startsWith("[")) return false;
  const caps = await PublicKeyCredential.getClientCapabilities?.();
  return caps?.["extension:prf"] !== false;
}

async function passkeyProfile(create) {
  const scope = utf8.encode("Arterial local encryption v1/" + location.origin);
  const extensions = {prf:{eval:{first:scope}}};
  const request = {userVerification:"required", timeout:60000, extensions};
  const unsupported = "This passkey can’t encrypt a local profile. Use a provider with PRF support or choose a password for a new profile.";
  try {
    let registration;
    if (create) {
      const user = random(32);
      const label = "Arterial " + user.subarray(0,4).toHex();
      registration = await navigator.credentials.create({publicKey:{
        rp:{name:"Arterial"}, user:{id:user,name:label,displayName:label},
        challenge:random(32), timeout:60000, attestation:"none",
        pubKeyCredParams:[{type:"public-key",alg:-7},{type:"public-key",alg:-257}],
        authenticatorSelection:{residentKey:"required",requireResidentKey:true,userVerification:"required"},
        extensions:{...extensions,credProps:true}
      }});
      if (!registration?.getClientExtensionResults().prf?.enabled ||
          registration.getClientExtensionResults().credProps?.rk === false) throw Error(unsupported);
      request.allowCredentials = [{type:"public-key",id:registration.rawId}];
    }
    // Some authenticators can only evaluate PRF on a subsequent assertion.
    const credential = registration?.getClientExtensionResults().prf?.results?.first ? registration :
      await navigator.credentials.get({publicKey:{...request,challenge:random(32)}});
    if (!credential || (registration && credential.id !== registration.id)) throw Error("Select the passkey you just created.");
    const auth = credential === registration ? credential.response.getAuthenticatorData() : credential.response.authenticatorData;
    const secret = new Uint8Array(credential.getClientExtensionResults().prf?.results?.first ?? 0);
    try {
      if (!call("app_passkey_ready",new Uint8Array(auth)[32] ?? 0,secret.length,credential.rawId.byteLength)) throw Error(unsupported);
      const digest = await crypto.subtle.digest("SHA-256",credential.rawId);
      const material = await crypto.subtle.importKey("raw",secret,"HKDF",false,["deriveKey"]);
      return {id:"peer-pk1/"+new Uint8Array(digest).toHex(), material};
    } finally { secret.fill(0); }
  } catch (error) {
    if (error.name === "NotAllowedError" || error.name === "AbortError")
      throw Error("Passkey canceled or unavailable. Try again with your passkey provider.");
    if (error instanceof DOMException) throw Error(unsupported);
    throw error;
  }
}
