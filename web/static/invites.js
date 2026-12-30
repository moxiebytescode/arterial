// The fragment is local to the browser. Never follow a pasted URL.
const guestCode = /^arterial-(rooms-1|pair-2|tor-1|admins-1)\./;
function inviteFromHash(hash) {
  if (!hash.startsWith("#join=") || hash.length > 1000000) return "";
  try {
    const code = decodeURIComponent(hash.slice(6));
    return guestCode.test(code) ? code : "";
  } catch { return ""; }
}

function inviteField(id) {
  const value = field(id);
  if (/^https?:\/\//i.test(value)) {
    try {
      const code = inviteFromHash(new URL(value).hash);
      if (code) return $(id).value = code;
    } catch {}
  }
  return value;
}

// Some messaging apps split the URL at the literal period before the
// long payload. Old builds already decode percent escapes before parsing.
function inviteURL(code) {
  return location.origin + location.pathname + "#join=" + encodeURIComponent(code).replace(".", "%2E");
}

function prepareInvite(code) {
  $("guestKey").value = code;
  const hosted = location.protocol === "https:" || (location.protocol === "http:" && isSecureContext);
  const link = guestCode.test(code) && call("app_invite_links",Number(hosted),Number(front.tor),Number(!!introduction().by),utf8.encode(code),utf8.encode(torNetwork));
  $("guestLink").value = link ? inviteURL(code) : "";
  $("liveShare").dataset.available = String(link === 2);
  $("torShort").hidden = !front.tor || !front.auth.manages;
  $("shareSavedTor").textContent = hosted ? "Make 15-minute link" : "Make 15-minute QR code";
  $("formats").querySelector('[data-format="link"]').disabled = !link;
  selectFormat(link ? "link" : "code");
}

function selectedInvite() { return $("guestKey").hidden ? $("guestLink") : $("guestKey"); }

function selectFormat(format) {
  stopFrames();
  for (const b of $("formats").children) b.setAttribute("aria-pressed", String(b.dataset.format === format));
  $("manual").open = false;
  $("copyState").textContent = "";
  $("liveShare").hidden = $("liveShare").dataset.available !== "true" || format !== "link";
  $("splitShare").hidden = format !== "code" || !$("guestLink").value;
  $("joinPage").hidden = true;
  $("joinPage").value = $("splitShare").hidden ? "" : location.origin + location.pathname + "#join";
  $("guestKey").hidden = format !== "code";
  $("guestLink").hidden = format !== "link";
  $("qrShare").hidden = format !== "qr";
  $("manual").hidden = $("copyGuest").hidden = format === "qr";
  $("copyGuest").textContent = format === "link" ? "Copy link" : "Copy code";
  $("formatHelp").textContent = {
    link: (front.tor ? "Opening this link loads the website before Tor starts. " : "") + "If Messages splits the link, choose Code to send the Join page and code separately.",
    code: "Paste the entire code into Join." + ($("guestLink").value ? "" : " Links require a secure hosted page."),
    qr: "On the other device, choose Join → Scan QR Code. Keep the camera steady through the sequence. Missed frames repeat."
  }[format];
  if (format === "qr") showFrames($("guestKey").value);
}
$("copyJoinPage").onclick = async () => {
  const box = $("joinPage"), page = box.value;
  if (!page) return;
  try {
    await navigator.clipboard.writeText(page);
    if (box.value === page) $("copyState").textContent = "Join page copied. Send it, then copy the private code.";
  } catch {
    if (box.value !== page) return;
    box.hidden = false;
    box.select();
    $("copyState").textContent = "Copy this page address, then send the private code separately.";
  }
};
for (const b of $("formats").children) b.onclick = () => selectFormat(b.dataset.format);

async function inviteDigest(code) {
  const bytes = await crypto.subtle.digest("SHA-256", utf8.encode(code));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,"0")).join("");
}

let animation;
function stopFrames() {
  stopTransfer();
  clearInterval(animation?.timer);
  animation = null;
  // Lock and fatal errors replace the whole page before pagehide.
  if (!$("shortState")) return;
  $("shortValue").value = $("shortState").textContent = "";
  $("shortResult").hidden = true;
  $("shortLink").disabled = false;
  $("pauseQR").onclick = $("nextQR").onclick = null;
  $("inviteQR").width = 0;
  $("qrCount").textContent = "";
}

async function showFrames(code) {
  const pause = $("pauseQR"), next = $("nextQR");
  const counter = $("qrCount");
  const help = $("formatHelp");
  const count = Math.ceil(code.length / 400);
  const state = animation = {timer:null};
  const canvas = $("inviteQR");
  pause.disabled = next.disabled = true;
  if (count > 512) {
    help.textContent = "This invite is too large for the scanner. Choose Code.";
    return;
  }
  try {
    const digest = await inviteDigest(code);
    if (animation !== state) return;
    let i = 0;
    function draw() {
      const qr = qrcode(0,"M");
      qr.addData(["art1",digest,count,i,code.slice(i*400,(i+1)*400)].join(":"),"Byte");
      qr.make();
      const n = qr.getModuleCount();
      canvas.width = canvas.height = (n+8)*5;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "white";
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle = "black";
      for (let y=0; y<n; y++) for (let x=0; x<n; x++) {
        if (qr.isDark(y,x)) ctx.fillRect((x+4)*5,(y+4)*5,5,5);
      }
      counter.textContent = (i+1) + " / " + count;
      i = (i+1)%count;
    }
    function play(on) {
      clearInterval(state.timer);
      state.timer = on ? setInterval(draw,500) : null;
      pause.textContent = on ? "Pause" : "Resume";
    }
    pause.disabled = next.disabled = false;
    pause.onclick = () => play(!state.timer);
    next.onclick = () => { play(false); draw(); };
    draw();
    play(true);
  } catch {
    if (animation === state) help.textContent = "QR unavailable. Choose Code.";
  }
}

let camera;
function stopScan(message = "") {
  clearTimeout(camera?.timer);
  camera?.stream?.getTracks().forEach(t => t.stop());
  camera = null;
  if (!$("inviteCamera")) return;
  $("inviteCamera").srcObject = null;
  $("inviteCamera").hidden = true;
  $("scanInvite").textContent = "Scan QR Code";
  $("scanProgress").textContent = message;
}

$("scanInvite").onclick = async () => {
  if (camera) return stopScan();
  stopTransfer();
  clearDevice();
  const state = camera = {};
  const video = $("inviteCamera");
  $("scanInvite").textContent = "Stop scanning";
  $("scanProgress").textContent = "Allow camera access to scan the invitation.";
  try {
    const stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1920},height:{ideal:1080}},audio:false});
    if (camera !== state) return stream.getTracks().forEach(t => t.stop());
    state.stream = video.srcObject = stream;
    video.hidden = false;
    await video.play();
    if (camera !== state) return;
    $("scanProgress").textContent = "Center the whole QR code in the camera.";
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d",{willReadFrequently:true});
    const parts = new Map();
    let zoom = false, group = "", last = performance.now(), missing = 0;
    async function read() {
      if (camera !== state) return;
      try {
        const w = video.videoWidth, h = video.videoHeight;
        if (!w || !h || video.readyState < 2) {
          state.timer = setTimeout(read,110);
          return;
        }
        // Match the square preview. Keep the camera's detail instead of shrinking
        // a small code along with the unused sides of a landscape video.
        zoom = !zoom;
        const side = Math.floor(Math.min(w,h) * (zoom ? 0.5 : 1));
        const size = Math.min(1080,zoom ? side * 2 : side);
        if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size;
        ctx.drawImage(video,(w-side)/2,(h-side)/2,side,side,0,0,size,size);
        const raw = self.jsQR(ctx.getImageData(0,0,size,size).data,size,size,{inversionAttempts:"dontInvert"})?.data;
        if (raw?.includes("#friend=")) {
          stopScan();
          $("ticket").value = raw.slice(raw.indexOf("#"));
          return inspectInvite();
        }
        if (raw?.startsWith("art-pair-1.")) { stopScan(); return offerDevice(raw); }
        const match = /^art1:([a-f0-9]{64}):([1-9]\d{0,2}):(0|[1-9]\d{0,2}):([ -~]{1,400})$/.exec(raw);
        if (match) {
          const [,digest,total,index,piece] = match;
          const key = digest + ":" + total;
          const action = call("app_invite_part",+total,+index,parts.size,piece.length,Number(!group || key === group),Number(parts.has(+index)));
          if (action) {
            group = key;
            parts.set(+index,piece);
            last = performance.now();
            missing = 0;
            while (parts.has(missing)) missing++;
            $("scanProgress").textContent = parts.size + " of " + total + " frames scanned";
            if (action === 2) {
              const code = Array.from({length:+total},(_,i) => parts.get(i)).join("");
              const actual = await inviteDigest(code);
              if (camera !== state) return;
              if (actual !== digest) return stopScan("Frames did not match. Scan again.");
              stopScan();
              if (code.startsWith(devicePrefix)) return scannedDevice(code);
              $("ticket").value = code;
              inspectInvite();
              return;
            }
          }
        }
        if (performance.now()-last > 3500) {
          $("scanProgress").textContent = parts.size
            ? parts.size + " collected. Waiting for frame " + (missing+1) + ". Keep scanning or use Pause and Next."
            : "No frames read. Move closer until the white square fills the preview. For device linking, you can paste the encrypted code instead.";
          last = performance.now();
        }
        state.timer = setTimeout(read,110);
      } catch { if (camera === state) stopScan("Could not read the camera. Try again or paste the code."); }
    }
    read();
  } catch { if (camera === state) stopScan("Camera unavailable. Allow camera access or paste the code."); }
};
addEventListener("pagehide", () => { stopFrames(); stopScan(); });

// A short link carries a random capability. The sender must still have this
// invitation open and the receiver explicitly requests it through the introducer.
let liveTransfer;
function stopTransfer() {
  liveTransfer?.abort();
  liveTransfer = null;
}
// The age of a temporary invite. Computer sleep can stop one clock, and the user can turn back the other.
// Blood holds the limit, and every use asks again: timers do not run in a suspended tab.
function inviteClock() {
  const start = performance.now(), wall = Date.now();
  const age = () => Math.min(0xffffffff,Math.floor(Math.max(performance.now()-start,Date.now()-wall)));
  const left = () => call("app_invite_left",age());
  return {age,left,words() {
    const seconds = Math.ceil(left()/1000);
    return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0")+" left on this link";
  }};
}
function watchInvite(signal,tick) {
  const timer = setInterval(tick,1000);
  signal.addEventListener("abort",() => clearInterval(timer),{once:true});
  document.addEventListener("visibilitychange",tick,{signal});
  tick();
}
function liveWindow(clock,expire,show = () => {}) {
  stopTransfer();
  const {signal} = liveTransfer = new AbortController();
  watchInvite(signal,() => {
    if (clock.left()) return show();
    stopTransfer();
    expire();
  });
  return signal;
}
$("shortLink").onclick = async () => {
  if (front.tor || $("liveShare").dataset.available !== "true") return;
  const code = $("guestKey").value, clock = inviteClock();
  const capability = crypto.getRandomValues(new Uint8Array(32));
  function done() {
    stopTransfer();
    $("shortResult").hidden = true;
    $("shortValue").value = "";
    $("shortState").textContent = "Live link ended. Make another or copy the full link.";
    $("shortLink").disabled = false;
  }
  const signal = liveWindow(clock,done,() => { $("shortTime").textContent = clock.words(); });
  $("shortLink").disabled = true;
  $("shortState").textContent = introduction().by === "onion" ? "Connecting to Tor…" : "Starting…";
  const works = "Keep this invite open. Link works for 15 minutes.";
  try {
    let last = -Infinity;
    const send = await signalBox(capability,"live-invite",1,signal,async request => {
      const now = performance.now();
      if (signal.aborted || now-last < 1500) return;
      if (!call("app_live_invite",Number($("invitations").open && code === $("guestKey").value),
        Number(/^[a-f0-9]{32}$/.test(request?.challenge)),clock.age(),utf8.encode(code),utf8.encode(torNetwork))) return;
      last = now;
      await send({challenge:request.challenge,code});
    },done,{reach:on => { $("shortState").textContent = on ? works : "The link cannot be reached right now. Keep this invite open."; }});
    if (signal.aborted) return;
    $("shortValue").value = location.origin + location.pathname + "#live=" + capability.toHex();
    $("shortState").textContent = works;
    $("shortResult").hidden = false;
  } catch { if (!signal.aborted) done(); }
};
$("copyShort").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("shortValue").value);
    if (liveTransfer) $("shortState").textContent = "Copied. Keep this invite open until they receive it.";
  } catch { $("shortValue").select(); }
};
function offerLive(hash) {
  const match = /^#live=([0-9a-f]{64})$/.exec(hash);
  $("retrieve").hidden = !match || !introduction().by;
  if (!match || !introduction().by) return;
  $("retrieveLink").onclick = async () => {
    if (phonePair) return;
    const challenge = crypto.getRandomValues(new Uint8Array(16)).toHex();
    const clock = inviteClock();
    function failed() {
      stopTransfer();
      $("ticketStatus").textContent = "Invite unavailable. Ask for a new link or the full code.";
    }
    const signal = liveWindow(clock,failed);
    $("ticketStatus").textContent = "Waiting for the sender…";
    try {
      const send = await signalBox(Uint8Array.fromHex(match[1]),"live-invite",2,signal,response => {
        if (signal.aborted || typeof response?.code !== "string") return;
        if (!call("app_live_invite",Number(!$("join").hidden),Number(response.challenge === challenge),clock.age(),utf8.encode(response.code),utf8.encode(torNetwork))) return;
        stopTransfer();
        $("ticket").value = response.code;
        inspectInvite();
      },failed);
      if (signal.aborted) return;
      const ask = () => send({challenge}).catch(() => { if (!signal.aborted) failed(); });
      const timer = setInterval(ask,3000);
      signal.addEventListener("abort",() => clearInterval(timer),{once:true});
      ask();
    } catch { if (!signal.aborted) failed(); }
  };
}
addEventListener("pagehide",stopTransfer);

// A transfer is local to these screens. Only ciphertext goes to the QR encoder.
// The second screen asks for the random key after the camera stops.
const devicePrefix = "art-device-1.";
let pendingDevice, deviceTicket, sendingDevice;
function clearDevice() {
  discardTor();
  cancelPhone();
  pendingDevice = null;
  deviceTicket?.fill(0);
  deviceTicket = null;
  if ($("deviceKey")) {
    $("deviceKey").value = "";
    $("unlockDevice").hidden = true;
  }
}
function scannedDevice(code) {
  clearDevice();
  $("ticket").value = "";
  pendingDevice = code;
  $("unlockDevice").hidden = false;
  $("scanProgress").textContent = "Choose Show link key on the original device. Type it here. Never send the key with the code.";
  $("deviceKey").focus();
}
$("cancelDevice").onclick = () => { clearDevice(); stopScan(); };
$("readDevice").onclick = async () => {
  const code = pendingDevice;
  if (!code) return;
  try {
    const bytes = Uint8Array.fromBase64(code.slice(devicePrefix.length));
    const raw = Uint8Array.fromHex(field("deviceKey").replace(/[ -]/g,""));
    if (raw.length !== 16) throw Error();
    const key = await crypto.subtle.importKey("raw",raw,"AES-GCM",false,["decrypt"]);
    const ticket = new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(0,12),additionalData:utf8.encode(devicePrefix)},key,bytes.subarray(12)));
    if (code !== pendingDevice) { ticket.fill(0); return; }
    clearDevice();
    deviceTicket = ticket;
    inspectInvite(true);
  } catch {
    if (code === pendingDevice) {
      $("scanProgress").textContent = "Could not unlock. Check the link key or paste the code again.";
      $("deviceKey").focus();
      $("deviceKey").select();
    }
  }
};
function endDevice() {
  if (!sendingDevice) return;
  clearTimeout(sendingDevice.timeout);
  sendingDevice.pair?.abort();
  $("compareDevice").hidden = true;
  $("desktopDigits").textContent = "";
  $("approveDevice").onclick = null;
  sendingDevice = null;
  if (!$("deviceQR")) return;
  $("deviceQR").width = 0;
  $("linkSecret").textContent = $("offlineCode").value = "";
  $("devicesDialog").close();
}
function togglePairHint(button, expanded) {
  button.setAttribute("aria-expanded",String(expanded));
  $(button.getAttribute("aria-controls")).hidden = !expanded;
}
for (const hint of document.querySelectorAll(".pairHint")) {
  hint.onclick = () => togglePairHint(hint,hint.getAttribute("aria-expanded") !== "true");
}
$("linkDevice").onclick = () => {
  const {auth} = front;
  if (!auth.linkable) return;
  if (sendingDevice?.resume) {
    $("links").open = false;
    return sendingDevice.resume();
  }
  $("links").open = false;
  $("linkIdentity").textContent = auth.names[auth.slot-1] + " · " + auth.community;
  $("pairChoices").hidden = false;
  for (const hint of document.querySelectorAll(".pairHint")) togglePairHint(hint,false);
  $("liveChoice").hidden = !front.tor && !introduction().by;
  $("devicesTitle").textContent = "Link a device";
  $("deviceFrames").hidden = $("deviceOptions").hidden = true;
  $("copyDevice").textContent = "Copy encrypted code";
  $("deviceQR").hidden = false;
  $("deviceHelp").textContent = front.tor ? "QR linking uses Tor on both devices." : introduction().device;
  endFriend();
  sendingDevice = {at:auth.at};
  $("devicesDialog").showModal();
};
$("makeDevice").onclick = async () => {
  const state = sendingDevice;
  if (!state || state.at !== front.auth.at || !call("app_device_ticket",state.at)) return;
  const ticket = outputs[24];
  $("pairChoices").hidden = true;
  $("devicesTitle").textContent = "Offline transfer";
  try {
    const raw = random(16), iv = random(12);
    const key = await crypto.subtle.importKey("raw",raw,"AES-GCM",false,["encrypt"]);
    const encrypted = await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:utf8.encode(devicePrefix)},key,ticket);
    if (state !== sendingDevice || stopped) return;
    const bytes = new Uint8Array(12+encrypted.byteLength);
    bytes.set(iv); bytes.set(new Uint8Array(encrypted),12);
    state.secret = raw.toHex().match(/.{4}/g).join(" ");
    state.timeout = setTimeout(endDevice,300000);
    state.code = devicePrefix + bytes.toBase64();
    $("offlineCode").value = state.code;
    $("deviceOptions").hidden = false;
    $("deviceHelp").textContent = "Paste the encrypted code into Join on the phone. Then show the key and type it separately. This window closes in five minutes.";
  } catch {
    if (state === sendingDevice) $("deviceHelp").textContent = "Could not prepare the link. Close and try again.";
  } finally { ticket.fill(0); }
};
$("copyDevice").onclick = async () => {
  const state = sendingDevice;
  if (!state?.code) return;
  try {
    await navigator.clipboard.writeText(state.code);
    if (state === sendingDevice) $("copyDevice").textContent = "Copied · Paste into Join";
  } catch {
    if (state === sendingDevice) {
      $("offlineCode").select();
      $("deviceHelp").textContent = "Copy the selected code manually and paste it into Join on the phone.";
    }
  }
};
$("showDeviceKey").onclick = () => {
  if (!sendingDevice?.secret) return;
  $("offlineCode").value = "";
  $("deviceOptions").hidden = true;
  $("deviceHelp").textContent = "Enter this key on your phone, then close this window.";
  $("linkSecret").textContent = sendingDevice.secret;
};
$("closeDevice").onclick = endDevice;
$("devicesDialog").oncancel = event => {
  event.preventDefault();
  if (sendingDevice?.hide) sendingDevice.hide();
  else endDevice();
};
$("hideDevice").onclick = () => sendingDevice?.hide?.();
$("resumePair").onclick = () => sendingDevice?.resume?.();
addEventListener("pagehide", () => { endDevice(); clearDevice(); });
