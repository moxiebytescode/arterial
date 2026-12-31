// What webcrypto.js does with the real cryptography of a browser or of Node: published examples, data of the browser
// itself in both directions, failures, and that no copy of a secret stays. index.html of the example does not need this.
//   node pkg/webcrypto/webcrypto_test.js [COPY-OF-webcrypto.js]      or `checkWebcrypto(webcrypto)` in a page
async function checkWebcrypto(webcrypto) {
  const same = (a, b, what) => { if (String(a) !== String(b)) throw Error(`${what}: ${a} is not ${b}`); };
  const hex = text => Uint8Array.from(text.match(/../g) ?? [],x => parseInt(x,16)), toHex = bytes => Array.from(bytes,x => x.toString(16).padStart(2,"0")).join("");
  const utf8 = new TextEncoder(), text = new TextDecoder(), web = crypto.subtle, none = new Uint8Array();

  // Every buffer that the browser gets from webcrypto.js, to see later what is left in it.
  let given = [];
  const real = {};
  for (const name of ["digest","encrypt","decrypt","importKey","deriveKey","deriveBits","verify"]) {
    real[name] = web[name].bind(web);
    web[name] = (...args) => {
      for (const part of args.flatMap(x => x && Object.getPrototypeOf(x) === Object.prototype ? Object.values(x) : [x])) if (part instanceof Uint8Array) given.push(part);
      return real[name](...args);
    };
  }
  // A module's memory, into which this writes what Blood would lend.
  const memory = new WebAssembly.Memory({initial:3}), waits = new Map();
  let inside = false;
  const c = webcrypto(() => memory,(ticket,what,bytes) => {
    if (inside) throw Error("an event came during an order");
    waits.get(ticket)([what,bytes.slice()]);
    waits.set(ticket,() => { throw Error("a second answer"); });
  });
  function order(what, {key = 0n,n = 0,keep = 0,held = 0n,data = none,salt = none,about = none}) {
    let at = 0;
    const parts = [data,salt,about].flatMap(part => {
      new Uint8Array(memory.buffer,at,part.length).set(part);
      at += part.length;
      return [at - part.length,part.length];
    });
    inside = true;
    const ticket = c.imports.host_crypto_order(what,key,n,keep,held,...parts);
    inside = false;
    // The module goes on and uses its memory for something else.
    new Uint8Array(memory.buffer).fill(9,0,at);
    return new Promise(done => waits.set(ticket,done));
  }
  const bytes = async (what, parts) => { const [kind,data] = await order(what,parts); same(kind,1,"bytes of order " + what); return toHex(data); };
  const keys = async (what, parts) => { const [kind,data] = await order(what,parts); same(kind,3,"a key of order " + what + " " + text.decode(data)); return text.decode(data).split(" ").map(BigInt); };
  const fails = async (what, parts) => { const [kind,data] = await order(what,parts); same(kind,5,"a failure of order " + what); return text.decode(data); };
  const wiped = what => {
    if (!given.length) throw Error("nothing was given: " + what);
    // Labels and the like are cleared as well, since every copy is.
    for (const part of given) if (part.some(x => x)) throw Error("a copy stays: " + what);
    given = [];
  };

  // FIPS 180-2, B.1.
  const abc = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
  same(await bytes(1,{data:utf8.encode("abc")}),abc,"SHA-256");
  wiped("SHA-256");
  const lent = utf8.encode("abc");
  same(await bytes(1,{held:c.lend(lent)}),abc,"SHA-256 of what the page holds");
  same(text.decode(lent),"abc","what the page lent is its own");
  given = [];

  // The GCM specification, test case 16.
  const raw = hex("feffe9928665731c6d6a8f9467308308feffe9928665731c6d6a8f9467308308"), iv = hex("cafebabefacedbaddecaf888"), about = hex("feedfacedeadbeeffeedfacedeadbeefabaddad2");
  const plain = "d9313225f88406e5a55909c5aff5269a86a7a9531534f7da2e4c303d8a318a721c3c0c95956809532fcf0e2449a6b525b16aedf5aa0de657ba637b39";
  const sealed = "522dc1f099567d07f47f37a32a84427d643a8cdcbfe5c0c97598a2bd2555d1aa8cb08e48590dbb3da7b08b1056828838c5f61e6393ba7a0abcc9f66276fc6ece0f4e1768cddf8853bb2d551b";
  const [aes,size] = await keys(7,{data:raw});
  same(size,256,"bits");
  same(await bytes(2,{key:aes,data:hex(plain),salt:iv,about}),sealed,"seal");
  same(await bytes(3,{key:aes,data:hex(sealed),salt:iv,about}),plain,"open");
  wiped("AES-GCM");
  for (const [what,change] of [["the data",{data:hex("00" + sealed.slice(2))}],["the nonce",{salt:hex("00" + toHex(iv).slice(2))}],["the subject",{about:none}],["the length",{data:hex("00")}]])
    same(await fails(3,{key:aes,data:hex(sealed),salt:iv,about,...change}),"OperationError","a change of " + what);
  wiped("AES-GCM after a failure");
  // Some versions of Node call it InvalidAccessException.
  same((await fails(9,{key:aes})).replace("Exception","Error"),"InvalidAccessError","export of a key that may not leave");
  same(await fails(3,{key:9999n,data:hex(sealed),salt:iv}),"TypeError","no such key");
  const [open] = await keys(7,{data:raw,keep:1});
  same(await bytes(9,{key:open}),toHex(raw),"export");
  c.imports.host_crypto_forget(open);
  await fails(9,{key:open});
  given = [];

  // RFC 5869, A.1.
  const okm = "3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf34007208d5b887185865", salt = hex("000102030405060708090a0b0c"), info = hex("f0f1f2f3f4f5f6f7f8f9");
  const secret = new Uint8Array(22).fill(11), adopted = await c.adopt(secret);
  same(secret.some(x => x),false,"an adopted secret stays");
  for (const key of [adopted,(await keys(8,{data:new Uint8Array(22).fill(11)}))[0]]) {
    same(await bytes(5,{key,n:336,salt,about:info}),okm,"HKDF to bits");
    const [derived] = await keys(4,{key,salt,about:info,keep:1});
    same(await bytes(9,{key:derived}),okm.slice(0,64),"HKDF to a key");
    await fails(9,{key});
  }
  await fails(9,{key:(await keys(4,{key:adopted,salt,about:info}))[0]});
  wiped("HKDF");
  const broken = new Uint8Array(4).fill(7), importKey = web.importKey;
  web.importKey = () => Promise.reject(new DOMException("","NotSupportedError"));
  same(await c.adopt(broken).then(() => "made",error => error.name),"NotSupportedError","adopt");
  same(await fails(8,{data:hex("0707")}),"NotSupportedError","a missing algorithm");
  web.importKey = importKey;
  same(broken.some(x => x),false,"a secret that was not adopted stays");

  // RFC 7914, 11. The key cannot leave, so it has to open what the known one sealed.
  const password = hex("50617373776f7264"), [derived] = await keys(6,{data:password,n:80000,salt:utf8.encode("NaCl")});
  wiped("PBKDF2");
  const [known] = await keys(7,{data:hex("4ddcd8f60b98be21830cee5ef22701f9641a4418d04c0414aeff08876b34ab56")});
  same(await bytes(3,{key:derived,salt:iv,data:hex(await bytes(2,{key:known,salt:iv,data:hex("0102")}))}),"0102","PBKDF2");
  await fails(9,{key:derived});

  // RFC 8032, 7.1, the second one.
  const spki = hex("302a300506032b6570032100" + "3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c");
  const signature = hex("92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00");
  same(await order(14,{data:hex("72"),salt:spki,about:signature}),"4,1","Ed25519");
  same(await order(14,{data:hex("73"),salt:spki,about:signature}),"4,0","Ed25519, another text");
  same(await order(14,{data:hex("72"),salt:spki,about:signature.slice(1)}),"4,0","Ed25519, half a signature");
  await fails(14,{data:hex("72"),salt:spki.slice(1),about:signature});

  // The browser itself seals what the package opens, and the other way round.
  const direct = await real.importKey("raw",raw,"AES-GCM",false,["encrypt","decrypt"]), params = {name:"AES-GCM",iv,additionalData:about};
  same(await bytes(3,{key:aes,salt:iv,about,data:new Uint8Array(await real.encrypt(params,direct,hex("abcd")))}),"abcd","from the browser");
  same(toHex(new Uint8Array(await real.decrypt(params,direct,hex(await bytes(2,{key:aes,salt:iv,about,data:hex("abcd")}))))),"abcd","to the browser");
  const [own,,pub,bits] = await keys(10,{n:2048}), label = utf8.encode("label"), rsa = {name:"RSA-OAEP",hash:"SHA-256"};
  same(bits,2048,"RSA bits");
  const shown = hex(await bytes(9,{key:pub})), theirs = await real.importKey("spki",shown,rsa,false,["encrypt"]);
  same(await bytes(13,{key:own,about:label,data:new Uint8Array(await real.encrypt({...rsa,label},theirs,hex("abcd")))}),"abcd","unwrap");
  await fails(9,{key:own});
  const pair = await web.generateKey({...rsa,modulusLength:2048,publicExponent:new Uint8Array([1,0,1])},false,["encrypt","decrypt"]);
  const [other] = await keys(11,{data:new Uint8Array(await web.exportKey("spki",pair.publicKey))}), wrapped = hex(await bytes(12,{key:other,about:label,data:hex("abcd")}));
  same(toHex(new Uint8Array(await real.decrypt({...rsa,label},pair.privateKey,wrapped))),"abcd","wrap");
  same(await fails(13,{key:own,about:label,data:wrapped}),"OperationError","somebody else's");
  given = [];

  // What stays on the page is used once, and is cleared once it was.
  const [kind,number] = await order(3,{key:aes,data:hex(sealed),salt:iv,about,keep:1}), at = BigInt(text.decode(number));
  same(kind,2,"it stays");
  given = [];
  same(await bytes(1,{held:at}),toHex(new Uint8Array(await real.digest("SHA-256",hex(plain)))),"what stayed");
  wiped("bytes that stayed");
  same(await fails(1,{held:at}),"TypeError","a second use");
  // The first of two orders uses it up at once, while both still run.
  const once = c.lend(utf8.encode("abc")), both = [order(1,{held:once}),order(1,{held:once})];
  same((await Promise.all(both)).map(([kind]) => kind),"1,5","two orders with the same bytes");
  // What nobody took is cleared when it is let go.
  let opened;
  const decrypt = web.decrypt;
  web.decrypt = async (...args) => opened = await decrypt(...args);
  const dropped = BigInt(text.decode((await order(3,{key:aes,data:hex(sealed),salt:iv,about,keep:1}))[1]));
  web.decrypt = decrypt;
  same(toHex(new Uint8Array(opened)),plain,"what will be let go");
  c.forget(dropped);
  same(new Uint8Array(opened).some(x => x),false,"bytes that were let go stay");
  const again = BigInt(text.decode((await order(3,{key:aes,data:hex(sealed),salt:iv,about,keep:1}))[1])), mine = c.take(again);
  c.forget(again);
  same(toHex(mine),plain,"taken bytes are the page's");
  if (again <= at) throw Error("a number came again");

  same(await bytes(15,{}),"","nothing is missing");
  const digest = web.digest;
  web.digest = () => { throw new DOMException("","NotSupportedError"); };
  same(text.decode(hex(await bytes(15,{}))),"SHA-256","one is missing");
  same(await fails(1,{}),"NotSupportedError","an error at once");
  web.digest = digest;
  new Uint8Array(memory.buffer).fill(0);
  c.imports.host_crypto_random(1,100000);
  const drawn = new Uint8Array(memory.buffer);
  if (drawn[0] || drawn[100001] || !drawn.slice(1,40).some(x => x) || !drawn.slice(99960,100001).some(x => x)) throw Error("random bytes");
  for (const name in real) delete web[name];
  return "webcrypto.js: PASS";
}

if (typeof require === "function") checkWebcrypto(require(require("node:path").resolve(process.argv[2] ?? __dirname + "/webcrypto.js"))).then(console.log,error => { console.error(error); process.exit(1); });
