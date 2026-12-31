// A private, short-lived rendezvous. The QR carries connection material only.
// Each connection has one recipient key. The desktop compares its fingerprint
// before reading the membership and encrypting it for that recipient.
const linkLimit = 1024*1024;
let phonePair;
function cancelPhone() {
  phonePair?.abort();
  phonePair = null;
  if ($("phonePair")) {
    $("phonePair").close();
    $("phoneStart").onclick = null;
    $("phoneDigits").textContent = "";
  }
}
$("phoneCancel").onclick = cancelPhone;
$("phonePair").oncancel = cancelPhone;
function pairingKey(seed) {
  if (!call("app_link_public",seed)) throw Error();
  return outputs[24].slice();
}
function pairSession(desktop) {
  const control = new AbortController(), {signal} = control;
  const started = performance.now(), wall = Date.now();
  const age = () => Math.max(performance.now()-started,Date.now()-wall);
  const active = () => !stopped && !signal.aborted && age() < 300000 &&
    (desktop ? sendingDevice === desktop && front.auth.at === desktop.at && front.auth.linkable :
      phonePair === control && $("join") && !$("join").hidden);
  const clock = $(desktop ? "desktopTime" : "pairTime");
  const originalTitle = document.title;
  function tick() {
    const left = Math.max(0,Math.ceil((300000-age())/1000));
    clock.textContent = !desktop ? Math.floor(age()/1000)+"s elapsed" : Math.floor(left/60)+":"+String(left%60).padStart(2,"0")+" left to pair";
  }
  tick();
  const countdown = setInterval(tick,1000);
  const note = (words,title,busy = false) => {
    if (signal.aborted) return;
    if (title) $(desktop ? "devicesTitle" : "pairTitle").textContent = title;
    if (!desktop) $("pairTrace").toggleAttribute("hidden",!busy);
    $(desktop ? "deviceHelp" : "pairNote").textContent = words;
  };
  const fail = why => {
    if (signal.aborted) return;
    note(typeof why === "string" && why || "Open Link a device on the desktop and scan a new QR code, or use offline transfer.",
      age() >= 300000 ? "Pairing expired" : "Couldn’t connect");
    if (!desktop) {
      $("phoneStart").hidden = true;
      $("phoneStart").onclick = null;
      $("phoneDigits").textContent = "";
      $("phoneCancel").textContent = "Back to Join";
    }
    control.abort();
  };
  const timer = setTimeout(fail,300000);
  signal.addEventListener("abort",() => {
    clearTimeout(timer);
    clearInterval(countdown);
    clock.textContent = "";
    if (desktop && document.title === "Approve device · Arterial") document.title = originalTitle;
    if (desktop && $("compareDevice")) {
      desktop.hide = desktop.resume = null;
      $("hideDevice").hidden = $("resumePair").hidden = true;
      if (!$("devicesDialog").open && sendingDevice === desktop) sendingDevice = null;
      $("compareDevice").hidden = $("deviceFrames").hidden = true;
      $("approveDevice").onclick = null;
      $("closeDevice").textContent = "Close";
      $("deviceQR").width = 0;
    }
  });
  return {control,active,note,fail,age,left:() => Math.max(0,Math.ceil(300000-age())),originalTitle};
}

// The introducer carries what people compare. Once both agreed, the direct data
// channel carries the sealed membership. `session.shown()` says that the person
// sees what to compare. `session.direct()` agrees and waits for the channel.
function directPair(session,secret,desktop,open,receive) {
  const {control,fail,active,left} = session;
  const label = session.friend ? "arterial-friend" : "arterial-link";
  let link, joined, isOpen = false, agreed = false;
  const direct = new Promise(done => { joined = done; }), connections = directConnections(label);
  control.signal.addEventListener("abort",() => connections.end());
  const meeting = introduce(secret,label,desktop,control,{left,fail,note:words => { if (agreed) session.note(words); },heard:receive,cover:() => session.cover,met() {
    open(chunk => isOpen ? link.say(chunk) : meeting.say(chunk));
  },make:(offer,hear) => link = pairLine(connections,offer,hear,{over:() => !active(),
    opened() { isOpen = true; meeting.connected(); joined(); },text:receive,lost:() => fail()})});
  session.shown = meeting.shown;
  session.direct = () => { agreed = true; meeting.agree(); return direct; };
}

// Called after consent. A Tor receiver can start finding a volunteer while
// the browser prepares its key. Only a fully prepared receiver may call.
async function pairTransport(session,tor,seed,remote,factor,desktop,open,receive,prepare) {
  const {control,active,note,fail} = session;
  if (await lacking("RSA-OAEP","HKDF","AES-GCM")) return fail(LACKS);
  if (!active()) return;
  if (!tor) {
    if (!desktop) await prepare();
    if (active()) return directPair(session,factor,desktop,open,receive);
    return;
  }
  if (!torKind() || (desktop && (!torLine || torLine.invite))) return fail();
  const route = desktop ? torLine : newTorLine(snowflake(torNetwork,globalThis.RTCPeerConnection));
  const {client} = route;
  let line = 0n, retry, connected = false;
  const dial = () => {
    if (!active() || !route.up || line) return;
    line = client.pair(seed,remote,factor);
    if (!line) retry = setTimeout(dial,3000);
  };
  function ready(up) {
    if (!active()) return;
    if (!up) {
      if (connected) return fail();
      note("Tor disconnected. Keep both screens open while we retry.", "Reconnecting to Tor", true);
      clearTimeout(retry);
      if (desktop) route.invite.address = 0n;
      line = 0n;
      return;
    }
    if (desktop) {
      if (route.invite.address) return;
      route.invite.address = client.invite(seed,factor,remote);
      if (!route.invite.address) return fail();
    }
    if (session.friend) note(desktop ? "Tor connected. Waiting for your friend…" : "Tor connected. Looking for your friend…");
    else if (desktop) note("Tor connected. Waiting for your phone…","Scan with your phone");
    else note("Tor is ready. Keep Arterial open and unlocked on your desktop. An approval request will appear there.","Reaching your desktop",true);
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
      if (session.readingReceipt) return;
      if (connected) return fail();
      line = 0n;
      retry = setTimeout(dial,3000);
    }
  }
  if (desktop) {
    route.changed.add(ready);
    const invite = route.invite = {
      address:0n, fail,
      receive(kind,id,data) {
        if (!kind || !this.address) return false;
        if (kind === 5) {
          if (data.length !== 40 || new DataView(data.buffer,data.byteOffset).getBigUint64(0) !== this.address) return false;
        } else if (!line || line !== id) return false;
        heard(kind,id,data);
        return true;
      }
    };
    route.desktopAvailability?.();
    control.signal.addEventListener("abort",() => {
      route.changed.delete(ready);
      if (route.invite !== invite) return;
      route.invite = null;
      if (invite.address) client.endInvite(invite.address);
      route.desktopAvailability?.();
    },{once:true});
    if (route.up) ready(true);
    return;
  }
  route.heard = heard;
  const stop = () => { clearTimeout(retry); client.end(); };
  control.signal.addEventListener("abort",stop,{once:true});
  await prepare();
  if (!active()) return;
  session.keepTor = ticket => {
    if (stopped || control.signal.aborted || !connected || !route.up || route.paused ||
        !client.finishPair(line)) return;
    clearTimeout(retry);
    control.signal.removeEventListener("abort",stop);
    route.changed.delete(ready);
    route.heard = () => {};
    holdTor(route,ticket);
  };
  route.changed.add(ready);
  if (route.up) ready(true);
}

const rsaLink = {name:"RSA-OAEP",hash:"SHA-256"};
async function requestKey() {
  const [secret,shown] = await crypt("pair");
  try { return [secret,await withKey(shown,key => crypt("export",{key}))]; }
  catch (error) {
    forgetKey(secret);
    throw error;
  }
}
// For one pairing. The private key is forgotten when `signal` ends, or at once if it has. Nothing is opened after that.
async function pairingRequest(signal) {
  const made = await requestKey(), end = () => forgetKey(made[0]);
  if (signal.aborted) end();
  else signal.addEventListener("abort",end,{once:true});
  return made;
}
const unwrapKey = (key, data, about) => crypt("unwrap",{key,data,about});
// Fails unless `spki` is a key of the size that requestKey makes.
const sealFor = (spki, data, about) => withKey(crypt("public key",{data:spki}),key => crypt("wrap",{key,data,about}));
async function digits(bytes) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
  return hash.slice(0,6).toHex().toUpperCase().match(/..../g).join(" ");
}
// Seals the descriptions of a direct connection for the device whose code was compared.
async function linkCover(raw) {
  const key = await crypto.subtle.importKey("raw",raw,"AES-GCM",false,["encrypt","decrypt"]);
  raw.fill(0);
  const params = (iv,kind) => ({name:"AES-GCM",iv,additionalData:utf8.encode("link "+kind)});
  return {
    async seal(kind,words) {
      const iv = random(12);
      return [iv,new Uint8Array(await crypto.subtle.encrypt(params(iv,kind),key,utf8.encode(words)))].map(b=>b.toBase64()).join(".");
    },
    async open(kind,sealed) {
      const [iv,data] = sealed.split(".").map(x=>Uint8Array.fromBase64(x));
      return text.decode(await crypto.subtle.decrypt(params(iv,kind),key,data));
    }
  };
}
async function pairChannel(session,desktop,tor,seed,remote,factor) {
  const {active,control,note,fail,age} = session;
  let phase = 0, buffer = "", write, privateKey, expected = true;
  function transition(event) {
    phase = call("app_link_step",phase,event,Math.min(300000,age()),Number(active()));
    if (!active() || phase !== [0,1,2,4,5,0][event]) throw Error();
  }
  if (desktop) {
    desktop.hide = () => {
      try { transition(4); } catch { return fail(); }
      $("devicesDialog").close();
      $("resumePair").hidden = false;
    };
    desktop.resume = () => {
      try { transition(5); } catch { return fail(); }
      $("resumePair").hidden = true;
      $("devicesDialog").showModal();
    };
    $("hideDevice").hidden = false;
  }
  function send(value) {
    const line = value+"\n";
    if (!active() || line.length > linkLimit) throw Error();
    for (let i=0;i<line.length;i+=16384) write(line.slice(i,i+16384));
  }
  async function request(keyText) {
    transition(1);
    desktop.hide = desktop.resume = null;
    $("hideDevice").hidden = $("resumePair").hidden = true;
    const bytes = Uint8Array.fromBase64(keyText);
    const key = await crypto.subtle.importKey("spki",bytes,rsaLink,false,["encrypt"]);
    if (key.algorithm.modulusLength !== 3072) throw Error();
    const code = await digits(bytes);
    if (!active()) return;
    $("deviceFrames").hidden = true;
    $("deviceQR").width = 0;
    $("desktopDigits").textContent = code;
    $("compareDevice").hidden = false;
    if (!$("devicesDialog").open) $("devicesDialog").showModal();
    document.title = "Approve device · Arterial";
    note("A device wants to link. Do the codes match?"+(tor ? "" : " "+introduction().approve), "Compare codes");
    $("devicesDialog").scrollTop = 0;
    $("devicesTitle").focus({preventScroll:true});
    session.shown?.();
    $("approveDevice").onclick = async () => {
      $("approveDevice").onclick = null;
      try {
        transition(2);
        if (!tor) {
          const raw = random(32);
          send(new Uint8Array(await crypto.subtle.encrypt(rsaLink,key,raw)).toBase64());
          session.cover = linkCover(raw);
          await session.direct();
          if (!active()) return;
        }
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
          document.title = session.originalTitle;
          note("Waiting for your phone to confirm…","Sending your profile");
        } finally { raw.fill(0); ticket.fill(0); }
      } catch { fail(); }
    };
  }
  // Only the desktop that this phone's code was compared on can have wrapped this key.
  function trust(value) {
    expected = true;
    return session.cover = unwrapKey(privateKey,Uint8Array.fromBase64(value)).then(linkCover);
  }
  async function deliver(value) {
    const parts = value.split(".");
    if (parts.length !== 3 || !keys) throw Error();
    const [wrap,iv,sealed] = parts.map(x=>Uint8Array.fromBase64(x));
    const raw = await unwrapKey(privateKey,wrap);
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
    if (deviceTicket === ticket && !$("preview").hidden) session.keepTor?.(ticket);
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
      if (line !== "received") return fail();
      note("On your phone, choose how to unlock your profile and save it.","Profile transferred");
      return control.abort();
    }
    (desktop ? request(line) : !tor && !session.cover ? trust(line) : deliver(line)).catch(fail);
  }
  function open(out) {
    if (!active() || write) return fail();
    write = out;
    if (desktop) note("Phone connected. Waiting for its code…");
    if (!desktop) {
      note(tor ? "If the codes match, choose Approve on your desktop. If they differ, cancel pairing."
        : "If the codes match, approve here and on your desktop. If they differ, cancel pairing. "+introduction().approve,"Compare codes");
      $("phoneDigits").textContent = code;
      if (!tor) {
        session.shown();
        $("phoneStart").textContent = "Codes match · Approve";
        $("phoneStart").hidden = false;
        $("phoneStart").onclick = () => {
          $("phoneStart").hidden = true;
          $("phoneStart").onclick = null;
          $("phoneCancel").focus();
          session.direct();
        };
      }
      try { send(pub.toBase64()); } catch { fail(); }
    }
  }
  let pub,code;
  return pairTransport(session,tor,seed,remote,factor,desktop,open,receive,async () => {
    [privateKey,pub] = await pairingRequest(control.signal);
    code = await digits(pub);
  });
}

function drawPairQR(canvas,value) {
  const qr = qrcode(0,"M");
  qr.addData(value,"Byte");
  qr.make();
  const n = qr.getModuleCount();
  canvas.width = canvas.height = (n+8)*6;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle = "black";
  for (let y=0;y<n;y++) for (let x=0;x<n;x++) if (qr.isDark(y,x)) ctx.fillRect(24+x*6,24+y*6,6,6);
}

$("liveDevice").onclick = () => {
  const desktop = sendingDevice;
  if (!desktop || desktop.pair || front.auth.at !== desktop.at) return;
  const session = pairSession(desktop);
  desktop.pair = session.control;
  $("pairChoices").hidden = true;
  $("closeDevice").textContent = "Cancel pairing";
  try {
    const tor = front.tor, seed = random(32), caller = random(32), factor = random(32);
    const payload = tor ? [pairingKey(seed),caller,factor] : [factor];
    drawPairQR($("deviceQR"),"art-pair-1."+(tor?"t":"s")+"."+payload.map(x=>x.toBase64()).join("."));
    $("deviceFrames").hidden = false;
    session.note(tor ? "Connecting this desktop to Tor…" : "Waiting for your phone…","Scan with your phone");
    $("devicesDialog").scrollTop = 0;
    pairChannel(session,desktop,tor,seed,tor ? pairingKey(caller) : null,factor).catch(session.fail);
  } catch { session.fail(); }
};
function offerDevice(raw) {
  clearDevice();
  stopTransfer();
  const [,mode,...fields] = raw.split(".");
  const tor = mode === "t";
  if (!(tor || mode === "s") || fields.length !== (tor ? 3 : 1) || fields.some(x=>!/^[A-Za-z0-9+/]{43}=$/.test(x)) ||
      (tor ? !torKind() : !introduction().by)) {
    $("scanProgress").textContent = "This device link cannot open in this build.";
    return;
  }
  const session = pairSession(null);
  phonePair = session.control;
  $("retrieve").hidden = true;
  $("ticket").value = "";
  $("phoneStart").textContent = "Connect to desktop";
  $("phoneStart").hidden = false;
  $("phoneCancel").textContent = "Cancel pairing";
  session.note(tor ? "This phone will use Tor. Keep the desktop tab open and unlocked until you approve." : introduction().phone,"Link to your desktop");
  $("phonePair").showModal();
  $("phoneStart").onclick = () => {
    if (!session.active()) return;
    $("phoneStart").hidden = true;
    session.note("Keep this screen open and your desktop unlocked. We’ll ask you to compare codes.",tor ? "Connecting to Tor" : "Reaching your desktop",true);
    $("phoneCancel").focus();
    const parts = fields.map(x=>Uint8Array.fromBase64(x));
    pairChannel(session,null,tor,parts[1],parts[0],parts.at(-1)).catch(session.fail);
  };
}
