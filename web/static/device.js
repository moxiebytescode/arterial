// A private, short-lived rendezvous. The QR carries connection material only.
// Each connection has one recipient key. The desktop compares its fingerprint
// before reading the membership and encrypting it for that recipient.
const linkLimit = 1024*1024;
let phonePair;
function cancelPhone() {
  phonePair?.abort();
  phonePair = null;
  if ($("phonePair")) {
    $("phonePair").hidden = true;
    $("phoneStart").onclick = null;
    $("phoneDigits").textContent = "";
  }
}
$("phoneCancel").onclick = cancelPhone;
function pairingKey(seed) {
  if (!call("app_link_public",seed)) throw Error();
  return outputs[24].slice();
}
function pairSession(desktop) {
  const control = new AbortController(), {signal} = control;
  const started = performance.now(), wall = Date.now();
  const age = () => Math.max(performance.now()-started,Date.now()-wall);
  const active = () => !stopped && !signal.aborted && age() < 300000 &&
    (desktop ? sendingDevice === desktop && front.auth.at === desktop.at && $("devicesDialog").open :
      phonePair === control && $("join") && !$("join").hidden);
  const note = words => {
    const el = $(desktop ? "deviceHelp" : "pairNote");
    if (el && !signal.aborted) el.textContent = words;
  };
  const fail = () => {
    if (signal.aborted) return;
    note("Link closed. Start again on the desktop or use offline transfer.");
    control.abort();
  };
  const timer = setTimeout(fail,300000);
  signal.addEventListener("abort",() => {
    clearTimeout(timer);
    if (desktop && $("compareDevice")) {
      $("compareDevice").hidden = $("deviceFrames").hidden = true;
      $("approveDevice").onclick = null;
      $("deviceQR").width = 0;
    }
  });
  return {control,active,note,fail,age};
}

// Same encrypted signaling as Standard pairing. Only the direct data channel
// carries the device request and the sealed membership.
async function directPair(session,secret,desktop,open,receive) {
  const {control,fail,active} = session;
  const label = "arterial-link";
  let channel;
  await introduce(secret,label,desktop ? 1 : 2,control,gathered => {
    const pc = new RTCPeerConnection({iceServers:[{urls:"stun:stun.cloudflare.com:3478"}]});
    control.signal.addEventListener("abort",()=>pc.close());
    pc.onicecandidate = e => { if (!e.candidate && active()) gathered(pc.localDescription.toJSON()); };
    pc.ondatachannel = e => {
      const dc = e.channel;
      if (channel || !active() || dc.label !== label) return dc.close();
      channel = dc;
      dc.onclose = dc.onerror = fail;
      dc.onmessage = event => receive(event.data);
      dc.onopen = () => open(chunk => dc.send(chunk));
    };
    return pc;
  },fail);
}

// One disposable Tor client per side. Ending it also removes the temporary
// service without disturbing any of the profile's community connections.
function onionPair(session,seed,remote,factor,desktop,open,receive) {
  const {control,active,note,fail} = session;
  const carrier = desktop ? torLine?.carrier : snowflake(torNetwork,globalThis.RTCPeerConnection);
  if (!carrier || !torKind()) return fail();
  let line = 0n, address = 0n, retry, connected = false;
  const dial = () => {
    if (!active() || !address || line) return;
    line = client.dial(address,remote,factor);
    if (!line) retry = setTimeout(dial,3000);
  };
  function ready(up) {
    if (!active()) return;
    if (!up) {
      if (connected) return fail();
      address = line = 0n;
      return;
    }
    address = client.host(seed.slice(),factor,remote,1n,1n);
    if (!address) return fail();
    note(desktop ? "Tor ready. Scan with Join → Scan QR Code on your phone." : "Tor ready. Looking for the desktop…");
    if (!desktop) dial();
  }
  function opened() {
    connected = true;
    open(chunk => { if (!client.send(line,utf8.encode(chunk))) throw Error(); });
  }
  function heard(kind,id,data) {
    if (!active() || !kind) return;
    if (kind === 5) {
      if (!desktop || line || data.length !== 40 || data.subarray(8).toHex() !== remote.toHex()) return client.close(id);
      line = id;
      return opened();
    }
    if (!line || id !== line) return;
    if (kind === 1 && !connected) opened();
    if (kind === 2) receive(text.decode(data));
    if (kind === 3 || kind === 4) {
      if (connected) return fail();
      line = 0n;
      retry = setTimeout(dial,3000);
    }
  }
  const client = torClient(torNetwork,carrier,ready,heard,()=>{});
  control.signal.addEventListener("abort",()=>{ clearTimeout(retry); client.end(); });
}

const rsaLink = {name:"RSA-OAEP",hash:"SHA-256"};
async function digits(bytes) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
  return hash.slice(0,6).toHex().toUpperCase().match(/..../g).join(" ");
}
async function pairChannel(session,desktop,tor,seed,remote,factor) {
  const {active,control,note,fail,age} = session;
  let phase = 0, buffer = "", write, keys, expected = true;
  function transition(event) {
    phase = call("app_link_step",phase,event,Math.min(300000,age()),Number(active()));
    if (!active() || phase !== [0,1,2,4][event]) throw Error();
  }
  function send(value) {
    const line = value+"\n";
    if (!active() || line.length > linkLimit) throw Error();
    for (let i=0;i<line.length;i+=16384) write(line.slice(i,i+16384));
  }
  async function request(keyText) {
    transition(1);
    const bytes = Uint8Array.fromBase64(keyText);
    const key = await crypto.subtle.importKey("spki",bytes,rsaLink,false,["encrypt"]);
    if (key.algorithm.modulusLength !== 3072) throw Error();
    const code = await digits(bytes);
    if (!active()) return;
    $("deviceFrames").hidden = true;
    $("deviceQR").width = 0;
    $("desktopDigits").textContent = code;
    $("compareDevice").hidden = false;
    note("A device wants to link.");
    $("approveDevice").onclick = async () => {
      $("approveDevice").onclick = null;
      try {
        transition(2);
        if (!call("app_device_ticket",desktop.at)) throw Error();
        const ticket = outputs[24], raw = random(32), iv = random(12);
        try {
          const aes = await crypto.subtle.importKey("raw",raw,"AES-GCM",false,["encrypt"]);
          const sealed = await crypto.subtle.encrypt({name:"AES-GCM",iv},aes,ticket);
          const wrap = await crypto.subtle.encrypt(rsaLink,key,raw);
          transition(3);
          expected = true;
          send([new Uint8Array(wrap),iv,new Uint8Array(sealed)].map(b=>b.toBase64()).join("."));
          $("compareDevice").hidden = true;
          note("Approved. Waiting for your phone…");
        } finally { raw.fill(0); ticket.fill(0); }
      } catch { fail(); }
    };
  }
  async function deliver(value) {
    const parts = value.split(".");
    if (parts.length !== 3 || !keys) throw Error();
    const [wrap,iv,sealed] = parts.map(x=>Uint8Array.fromBase64(x));
    const raw = await crypto.subtle.decrypt(rsaLink,keys.privateKey,wrap);
    const aes = await crypto.subtle.importKey("raw",raw,"AES-GCM",false,["decrypt"]);
    const ticket = new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv},aes,sealed));
    if (!active() || !call("app_device_preview",ticket,utf8.encode(torNetwork)) || JSON.parse(decoded(24)).onion !== tor) {
      ticket.fill(0); throw Error();
    }
    send("received");
    phonePair = null;
    setTimeout(()=>control.abort(),1500);
    clearDevice();
    deviceTicket = ticket;
    inspectInvite(true);
  }
  function receive(chunk) {
    if (!active()) return;
    if (!expected || typeof chunk !== "string" || buffer.length+chunk.length > (desktop ? 1024 : linkLimit)) return fail();
    buffer += chunk;
    if (!buffer.includes("\n")) return;
    if (buffer.indexOf("\n") !== buffer.length-1) return fail();
    const line = buffer.slice(0,-1);
    expected = false;
    buffer = "";
    if (desktop && phase === 4) {
      note(line === "received" ? "Transfer complete. Finish setup on the phone." : "Transfer interrupted.");
      return control.abort();
    }
    (desktop ? request(line) : deliver(line)).catch(fail);
  }
  function open(out) {
    if (!active() || write) return fail();
    write = out;
    if (!desktop) {
      note("Compare this code with the desktop before approving.");
      $("phoneDigits").textContent = code;
      try { send(pub.toBase64()); } catch { fail(); }
    }
  }
  let pub,code;
  if (!desktop) {
    keys = await crypto.subtle.generateKey({...rsaLink,modulusLength:3072,publicExponent:new Uint8Array([1,0,1])},false,["decrypt","encrypt"]);
    pub = new Uint8Array(await crypto.subtle.exportKey("spki",keys.publicKey));
    code = await digits(pub);
  }
  if (!active()) return;
  if (tor) onionPair(session,seed,remote,factor,desktop,open,receive);
  else await directPair(session,factor,desktop,open,receive);
}

$("liveDevice").onclick = () => {
  const desktop = sendingDevice;
  if (!desktop || desktop.pair || front.auth.at !== desktop.at) return;
  const session = pairSession(desktop);
  desktop.pair = session.control;
  $("liveDevice").hidden = $("makeDevice").hidden = true;
  try {
    const tor = front.tor, seed = random(32), caller = random(32), factor = random(32);
    const payload = tor ? [pairingKey(seed),caller,factor] : [factor];
    const qr = qrcode(0,"M");
    qr.addData("art-pair-1."+(tor?"t":"s")+"."+payload.map(x=>x.toBase64()).join("."),"Byte");
    qr.make();
    const canvas = $("deviceQR"), n = qr.getModuleCount();
    canvas.width = canvas.height = (n+8)*6;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle = "black";
    for (let y=0;y<n;y++) for (let x=0;x<n;x++) if (qr.isDark(y,x)) ctx.fillRect(24+x*6,24+y*6,6,6);
    $("deviceFrames").hidden = false;
    $("pauseDevice").parentElement.hidden = true;
    session.note("On your phone choose Join → Scan QR Code. This code lasts five minutes."+(tor?" Connecting to Tor…":""));
    pairChannel(session,desktop,tor,seed,tor ? pairingKey(caller) : null,factor).catch(session.fail);
  } catch { session.fail(); }
};
function offerDevice(raw) {
  clearDevice();
  stopTransfer();
  const [,mode,...fields] = raw.split(".");
  const tor = mode === "t";
  if (!(tor || mode === "s") || fields.length !== (tor ? 3 : 1) || fields.some(x=>!/^[A-Za-z0-9+/]{43}=$/.test(x)) ||
      (tor ? !torKind() : !introductionBroker)) {
    $("scanProgress").textContent = "This device link cannot open in this build.";
    return;
  }
  const session = pairSession(null);
  phonePair = session.control;
  $("retrieve").hidden = true;
  $("ticket").value = "";
  $("phonePair").hidden = $("phoneStart").hidden = false;
  session.note(tor ? "Connect to the desktop through Tor only?" : "Direct linking shares your IP with the other device, EMQX and Cloudflare STUN.");
  $("phoneStart").onclick = () => {
    if (!session.active()) return;
    $("phoneStart").hidden = true;
    session.note(tor ? "Connecting to Tor…" : "Connecting to the desktop…");
    const parts = fields.map(x=>Uint8Array.fromBase64(x));
    pairChannel(session,null,tor,parts[1],parts[0],parts.at(-1)).catch(session.fail);
  };
}
