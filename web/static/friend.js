// The fragment opens a rendezvous, never a membership. Only the approved
// requester receives the ordinary saved guest invite, through the same route.
let friend;
const friendEncoding = {alphabet:"base64url",omitPadding:true};
const friendRoute = tor => tor ? "Both of you connect through Tor. Keep this tab open and unlocked."
  : introduction().friend;
function endFriend() { friend?.close(); }
addEventListener("pagehide",endFriend);
$("friendDialog").oncancel = endFriend;
$("friendCancel").onclick = () => {
  endFriend();
  $("friendDialog").close();
};
$("friendInvite").onclick = () => {
  if ($("makeInvite").disabled || !front.auth.manages || !front.auth.space) return;
  shareFriend(null);
};
$("shareSavedTor").onclick = () => {
  const {auth,tor} = front;
  const slot = Number($("inviteSelect").value);
  if (!tor || !auth.manages || !auth.invites.includes(slot) || !call("app_invitation",auth.at,slot)) return;
  shareFriend({slot,name:auth.names[slot-1],code:decoded(0)});
};
function shareFriend(existing) {
  $("invitations").close();
  if (friend) {
    if (friend.existing?.code === existing?.code) return friend.resume();
    endFriend();
  }
  endDevice();
  const seed = random(32), caller = random(32), factor = random(32);
  const payload = front.tor ? new Uint8Array([...pairingKey(seed),...caller,...factor]) : factor;
  const hash = "#friend="+(existing ? "r" : front.tor ? "t" : "s")+payload.toBase64(friendEncoding);
  startFriend(front,hash,seed,front.tor ? pairingKey(caller) : null,factor,existing);
}
function offerFriend(hash) {
  endFriend();
  const tor = /^#friend=[tr]/.test(hash);
  if (!/^#friend=(s[A-Za-z0-9_-]{43}|[tr][A-Za-z0-9_-]{128})$/.test(hash) ||
      (tor ? !torKind() : !introduction().by)) {
    $("ticketStatus").textContent = "This link is incomplete or needs another build. Ask for a saved invite.";
    return;
  }
  const data = Uint8Array.fromBase64(hash.slice(9),{alphabet:"base64url"});
  if (data.toBase64(friendEncoding) !== hash.slice(9)) {
    $("ticketStatus").textContent = "Ask for a complete friend link.";
    return;
  }
  startFriend(null,hash,data.slice(32,64),data.slice(0,32),data.slice(-32));
}

function startFriend(home,hash,seed,remote,factor,existing = null) {
  const resend = hash.startsWith("#friend=r");
  const dialog = $("friendDialog"), action = $("friendAction"), cancel = $("friendCancel");
  action.hidden = true;
  action.onclick = null;
  const tor = /^#friend=[tr]/.test(hash), control = new AbortController();
  const clock = inviteClock();
  const active = () => friend === session && !control.signal.aborted && !stopped && clock.left()>0 &&
    (home ? home === front && home.auth.manages : $("join") && !$("join").hidden);
  let stage = 0, saving = false, slot;
  function step(event,expected) {
    stage = call("app_friend_step",stage,event,clock.age(),Number(active()));
    if (stage !== expected) throw Error();
  }
  function note(message) { if (active()) $("friendNote").textContent = message; }
  function show(title,message) {
    $("friendTitle").textContent = title;
    $("friendNote").textContent = message;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }
  function clearShare() {
    $("friendShare").hidden = $("friendHide").hidden = true;
    $("friendQR").width = 0;
    $("friendURL").value = "";
    $("friendCopy").onclick = $("friendHide").onclick = null;
  }
  function close(delayed = false) {
    if (friend !== session) return;
    friend = null;
    if (delayed) setTimeout(()=>control.abort(),1500);
    else control.abort();
    if (stopped) return;
    clearShare();
    action.hidden = $("friendLabel").hidden = true;
    action.onclick = null;
    $("friendTime").textContent = $("friendWords").textContent = $("friendName").value = "";
    dialog.close();
  }
  function finish(title,message) {
    if (friend !== session) return;
    close();
    if (stopped) return;
    cancel.textContent = "Close";
    $("friendTrust").textContent = "";
    show(title,message);
  }
  function fail(why) {
    finish(!clock.left() ? "Link expired" : "Invite interrupted",typeof why === "string" && why ? why : saving
      ? "Check saved invites before trying again. The member may already have been added."
      : "Ask for a new link or use a saved invite. Both tabs need to stay open.");
  }
  function resume() {
    if (!active()) return fail();
    if (stage === 5) step(5,0);
    if (!dialog.open) dialog.showModal();
  }
  const session = friend = {home,control,left:clock.left,active,note,fail,close,resume,existing,friend:true};
  watchInvite(control.signal,() => {
    if (!active()) return fail();
    $("friendTime").textContent = clock.words();
  });
  cancel.textContent = "Cancel";
  $("friendTrust").textContent = home
    ? "Approval adds a permanent member. You keep a copy of their keys and can read and send messages as them."
    : "Only join someone you trust. They keep a copy of your keys and can read and send messages as you.";
  if (existing) $("friendTrust").textContent = "Only approve the original recipient. They’ll be able to read and send messages as "+existing.name+". This won’t add a member.";
  function compare(name,words) {
    if (!active()) return fail();
    clearShare();
    $("friendWords").textContent = words;
    show(existing ? "Share the invite for "+existing.name+"?" : home ? "Let "+name+" in?" : "Compare these words",
      "Call your friend or use a chat you already trust. "+(home ? "Ask them to read all three words in order. Cancel if any differ."
        : tor ? "Read all three words in order. Keep this open while they approve." : "Read all three words in order. Cancel if any differ.") + (tor ? "" : " "+introduction().approve));
    if (!tor) session.shown();
    if (home) {
      cancel.textContent = "Decline";
      cancel.focus();
      action.hidden = false;
      action.textContent = "Words match · Approve";
      action.onclick = async () => {
        action.hidden = true;
        action.onclick = null;
        try {
          step(2,2);
          // Nobody is added if the devices cannot reach each other.
          if (!tor) {
            await session.direct();
          }
          if (existing) {
            if (!home.auth.invites.includes(existing.slot) || !call("app_invitation",home.auth.at,existing.slot) ||
                decoded(0) !== existing.code) throw Error();
            return await release(existing.code);
          }
          if (!home.auth.space) throw Error();
          saving = true;
          note("Saving membership…");
          const applied = await home.addMember(name);
          slot = applied.names.length;
          if (!active() || !home.auth.invites.includes(slot) || !call("app_invitation",home.auth.at,slot)) throw Error();
          await release(decoded(0));
        } catch { fail(); }
      };
    } else if (!tor) {
      // The address of this device leaves only after this. In a Tor community there is no address to share.
      action.hidden = false;
      action.textContent = "Words match · Approve";
      action.onclick = () => {
        action.hidden = true;
        action.onclick = null;
        session.direct();
      };
    }
  }
  let release;
  async function connect(name) {
    note(tor || introduction().by === "onion" ? "Connecting to Tor…" : "Waiting for your friend…");
    release = await friendChannel(session,hash,seed,remote,factor,name,compare,step,() => {
      if (!active()) return fail();
      if (tor || !home.auth.owner) return finish("Invite delivered","Your friend can now save their profile. The link has closed.");
      finish("Invite delivered",introduction().delivered);
      action.hidden = false;
      action.textContent = "Connect to guest";
      action.onclick = () => {
        if (front !== home || !home.auth.invites.includes(slot)) return;
        home.dial(slot,true);
        action.hidden = true;
        $("friendNote").textContent = $("dialStatus").textContent || "Check Connections for status.";
      };
    });
  }
  if (home) {
    show(existing ? "Invite for "+existing.name : "Invite to "+home.auth.community,"");
    $("friendTrust").textContent = "Share privately. Keep this tab unlocked. " + (existing ? "Reopen through Saved invites. " : "Reopen through + Invite. ") + $("friendTrust").textContent;
    const hosted = location.protocol === "https:" || (location.protocol === "http:" && isSecureContext);
    const url = (hosted ? location.origin+location.pathname : "")+hash;
    $("friendShare").hidden = $("friendHide").hidden = false;
    $("friendURL").hidden = $("friendCopy").hidden = !hosted;
    $("friendURL").value = url;
    $("friendCopy").textContent = "Copy link";
    $("friendCopy").onclick = async () => {
      try {
        await navigator.clipboard.writeText(url);
        if (active()) $("friendCopy").textContent = "Link copied";
      } catch { if (active()) { $("friendURL").select(); note("Copy the selected link privately."); } }
    };
    drawPairQR($("friendQR"),url);
    $("friendHide").onclick = () => { if (!active()) return fail(); step(4,5); dialog.close(); };
    connect().catch(fail);
  } else {
    show(resend ? "Retrieve your saved invite" : "Request an invite",friendRoute(tor));
    $("friendLabel").hidden = resend;
    action.hidden = false;
    action.textContent = resend ? "Request invite" : "Request to join";
    if (!resend) $("friendName").focus();
    action.onclick = () => {
      const name = $("friendName").value.trim();
      if (!resend && !name) return note("Enter your display name.");
      action.hidden = $("friendLabel").hidden = true;
      action.onclick = null;
      connect(resend ? "" : name).catch(fail);
    };
  }
}

// One request, one fresh challenge and one release. Bind the displayed name,
// request key and rendezvous to both the challenge and the comparison words.
async function friendChannel(session,hash,seed,remote,factor,name,compare,step,delivered) {
  const {home,active,fail,close} = session, tor = /^#friend=[tr]/.test(hash);
  const resend = hash.startsWith("#friend=r");
  let send, privateKey, publicKey, key, context, buffer = "", expected = home ? "request" : "challenge";
  function write(message) {
    const line = JSON.stringify(message)+"\n";
    if (!active() || line.length>linkLimit) throw Error();
    for (let i=0;i<line.length;i+=16384) send(line.slice(i,i+16384));
  }
  function open(channel) {
    if (send || !active()) return fail();
    send = channel;
    try { if (!home) write([name,publicKey]); } catch { fail(); }
  }
  async function install(raw) {
    if (!active() || raw.length !== 32) throw Error();
    call("app_friend_words",utf8.encode(JSON.stringify([context,raw.toBase64()])));
    const words = decoded(24);
    key = await crypto.subtle.importKey("raw",raw,"AES-GCM",false,["encrypt","decrypt"]);
    raw.fill(0);
    // The words vouch for this key, so an address stays closed to others who have the link.
    session.cover = {seal:async (kind,value) => JSON.stringify(await seal(kind,value)),open:(kind,value) => read(kind,JSON.parse(value))};
    return words;
  }
  const params = (iv,purpose) => ({name:"AES-GCM",iv,additionalData:utf8.encode(context+purpose)});
  async function seal(purpose,value) {
    const iv = random(12);
    const data = await crypto.subtle.encrypt(params(iv,purpose),key,utf8.encode(value));
    return [iv.toBase64(),new Uint8Array(data).toBase64()];
  }
  async function read(purpose,[iv,data]) {
    return text.decode(await crypto.subtle.decrypt(params(Uint8Array.fromBase64(iv),purpose),key,Uint8Array.fromBase64(data)));
  }
  let words;
  async function handle(kind,message) {
    if (kind === "request" || kind === "challenge") {
      if (home) {
        step(1,6);
        $("friendHide").hidden = true;
        [name,publicKey] = message;
        if (typeof name !== "string" || (resend ? name !== "" : !name) || name.trim() !== name || name.length>32 ||
            /[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(name) || typeof publicKey !== "string") throw Error();
      }
      context = JSON.stringify(["friend-v1",hash,name,publicKey]);
      const wrap = {...rsaLink,label:utf8.encode(context)};
      if (home) {
        const pub = await crypto.subtle.importKey("spki",Uint8Array.fromBase64(publicKey),rsaLink,false,["encrypt"]);
        if (pub.algorithm.modulusLength !== 3072) throw Error();
        const raw = random(32);
        const challenge = await crypto.subtle.encrypt(wrap,pub,raw);
        words = await install(raw);
        expected = "proof";
        write(new Uint8Array(challenge).toBase64());
      } else {
        words = await install(await unwrapKey(privateKey,Uint8Array.fromBase64(message),wrap.label));
        const proof = await seal("proof","ready");
        expected = "invite";
        write(proof);
        compare(name,words);
      }
    } else if (kind === "proof") {
      if (await read(kind,message) !== "ready") throw Error();
      step(6,1);
      compare(name,words);
    } else if (kind === "invite") {
      const code = await read(kind,message);
      if (!active() || !guestCode.test(code) || !call("app_preview_invite",utf8.encode(code),utf8.encode(torNetwork))) throw Error();
      const preview = JSON.parse(decoded(24));
      if ((!resend && preview.name !== name) || preview.volunteer || preview.onion !== tor) throw Error();
      write(await seal("ack","received"));
      close(true);
      $("ticket").value = code;
      inspectInvite();
      if (!$("preview").hidden) session.keepTor?.(code);
    } else if (kind === "ack" && await read(kind,message) === "received") delivered();
    else throw Error();
  }
  function receive(chunk) {
    if (!active() || !expected || typeof chunk !== "string" || buffer.length+chunk.length>(home ? 2048 : linkLimit)) return fail();
    buffer += chunk;
    if (!buffer.endsWith("\n")) return;
    const kind = expected;
    // A Tor close can arrive in the same batch as the final receipt. Let
    // WebCrypto verify the complete receipt before reporting the outcome.
    if (kind === "ack") session.readingReceipt = true;
    expected = null;
    try { handle(kind,JSON.parse(buffer)).catch(fail); } catch { fail(); }
    buffer = "";
  }
  await pairTransport(session,tor,seed,remote,factor,!!home,open,receive,async () => {
    const [secret,pub] = await pairingRequest(session.control.signal);
    privateKey = secret;
    publicKey = pub.toBase64();
  });
  return async code => {
    const message = await seal("invite",code);
    step(3,4);
    expected = "ack";
    write(message);
  };
}
