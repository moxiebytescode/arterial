// The fragment is local to the browser. Never follow a pasted URL.
const guestCode = /^arterial-(rooms-1|pair-2|tor-1)\./;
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
  const link = guestCode.test(code) && call("app_invite_links",Number(hosted),Number(front.tor),Number(!!introductionBroker));
  $("guestLink").value = link ? inviteURL(code) : "";
  $("liveShare").dataset.available = String(link === 2);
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
  $("shortValue").value = $("shortState").textContent = "";
  $("shortResult").hidden = true;
  $("shortLink").disabled = false;
  clearInterval(animation?.timer);
  animation = null;
  $("pauseQR").onclick = $("nextQR").onclick = null;
  $("inviteQR").width = 0;
  $("qrCount").textContent = "";
}

async function showFrames(code) {
  const count = Math.ceil(code.length / 400);
  const state = animation = {timer:null};
  const canvas = $("inviteQR");
  $("pauseQR").disabled = $("nextQR").disabled = true;
  if (count > 512) {
    $("formatHelp").textContent = "This invite is too large for the scanner. Choose Code.";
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
      $("qrCount").textContent = (i+1) + " / " + count;
      i = (i+1)%count;
    }
    function play(on) {
      clearInterval(state.timer);
      state.timer = on ? setInterval(draw,500) : null;
      $("pauseQR").textContent = on ? "Pause" : "Resume";
    }
    $("pauseQR").disabled = $("nextQR").disabled = false;
    $("pauseQR").onclick = () => play(!state.timer);
    $("nextQR").onclick = () => { play(false); draw(); };
    draw();
    play(true);
  } catch {
    if (animation === state) $("formatHelp").textContent = "QR unavailable. Choose Code.";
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
  const state = camera = {};
  const video = $("inviteCamera");
  $("scanInvite").textContent = "Stop scanning";
  $("scanProgress").textContent = "Allow camera access to scan the invitation.";
  try {
    const stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
    if (camera !== state) return stream.getTracks().forEach(t => t.stop());
    state.stream = video.srcObject = stream;
    video.hidden = false;
    await video.play();
    if (camera !== state) return;
    $("scanProgress").textContent = "Center the whole QR code in the camera.";
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d",{willReadFrequently:true});
    const parts = new Map();
    let group = "";
    async function read() {
      if (camera !== state) return;
      try {
        const scale = Math.min(1,960/Math.max(video.videoWidth,video.videoHeight));
        const w = canvas.width = Math.round(video.videoWidth*scale);
        const h = canvas.height = Math.round(video.videoHeight*scale);
        ctx.drawImage(video,0,0,w,h);
        const raw = self.jsQR(ctx.getImageData(0,0,w,h).data,w,h,{inversionAttempts:"dontInvert"})?.data;
        const match = /^art1:([a-f0-9]{64}):([1-9]\d{0,2}):(0|[1-9]\d{0,2}):([ -~]{1,400})$/.exec(raw);
        if (match) {
          const [,digest,total,index,piece] = match;
          const key = digest + ":" + total;
          const action = call("app_invite_part",+total,+index,parts.size,piece.length,Number(!group || key === group),Number(parts.has(+index)));
          if (action) {
            group = key;
            parts.set(+index,piece);
            $("scanProgress").textContent = parts.size + " of " + total + " frames scanned";
            if (action === 2) {
              const code = Array.from({length:+total},(_,i) => parts.get(i)).join("");
              const actual = await inviteDigest(code);
              if (camera !== state) return;
              if (actual !== digest) return stopScan("Frames did not match. Scan again.");
              stopScan();
              $("ticket").value = code;
              inspectInvite();
              return;
            }
          }
        }
        state.timer = setTimeout(read,110);
      } catch { if (camera === state) stopScan("Could not read the camera. Try again or paste the code."); }
    }
    read();
  } catch { if (camera === state) stopScan("Camera unavailable. Allow camera access or paste the code."); }
};
addEventListener("pagehide", () => { stopFrames(); stopScan(); });

// A short link carries a random capability. The sender must still have this
// invitation open and the receiver explicitly requests it from the broker.
let liveTransfer;
function stopTransfer() {
  liveTransfer?.abort();
  liveTransfer = null;
}
function liveWindow(expire) {
  stopTransfer();
  const control = liveTransfer = new AbortController();
  const timer = setTimeout(() => { stopTransfer(); expire(); },120000);
  control.signal.addEventListener("abort",() => clearTimeout(timer),{once:true});
  return control.signal;
}
$("shortLink").onclick = async () => {
  if (!introductionBroker || front.tor || !$("guestLink").value) return;
  const code = $("guestKey").value, start = performance.now();
  const capability = crypto.getRandomValues(new Uint8Array(32));
  function done() {
    stopTransfer();
    $("shortResult").hidden = true;
    $("shortValue").value = "";
    $("shortState").textContent = "Live link ended. Make another or copy the full link.";
    $("shortLink").disabled = false;
  }
  const signal = liveWindow(done);
  $("shortLink").disabled = true;
  $("shortState").textContent = "Starting…";
  try {
    let last = -Infinity;
    const send = await signalBox(capability,"live-invite",1,signal,async request => {
      const now = performance.now();
      if (signal.aborted || now-last < 1500) return;
      if (!call("app_live_invite",Number($("invitations").open && code === $("guestKey").value),
        Number(/^[a-f0-9]{32}$/.test(request?.challenge)),Math.floor(now-start),code.length)) return;
      last = now;
      await send({challenge:request.challenge,code});
    },done);
    if (signal.aborted) return;
    $("shortValue").value = location.origin + location.pathname + "#live=" + capability.toHex();
    $("shortState").textContent = "Keep this invite open. Link works for two minutes.";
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
  $("retrieve").hidden = !match || !introductionBroker;
  if (!match || !introductionBroker) return;
  $("retrieveLink").onclick = async () => {
    const challenge = crypto.getRandomValues(new Uint8Array(16)).toHex();
    const start = performance.now();
    function failed() {
      stopTransfer();
      $("ticketStatus").textContent = "Invite unavailable. Ask for a new link or the full code.";
    }
    const signal = liveWindow(failed);
    $("ticketStatus").textContent = "Waiting for the sender…";
    try {
      const send = await signalBox(Uint8Array.fromHex(match[1]),"live-invite",2,signal,response => {
        if (signal.aborted || typeof response?.code !== "string" || !response.code.startsWith("arterial-rooms-1.")) return;
        if (!call("app_live_invite",Number(!$("join").hidden),Number(response.challenge === challenge),Math.floor(performance.now()-start),response.code.length)) return;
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
