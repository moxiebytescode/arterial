// Carries one community's packets one way: tabs on this computer with paired devices, or Tor.
// web/link.blood decides which way that is, when a packet may leave and when its wait is over.
const MAX_PACKET = 5*1024*1024;

// `record` is the community's signed transport record. `names` are its names on this computer, and `at`
// is the membership.
// `receive(packet, respond)` gets what arrives, and `changed(state)` hears connecting, connected or waiting.
//   tor                     Whether the one way is Tor.
//   send(bulk, packet)      Resolves once nothing more will come for the packet. False: it never left.
//                           A request may be held first, so the packet is read when it leaves.
//   onion()                 For Tor: the words for the onion button now, or null.
//   show(on)                Whether the panel for pairing devices is this community's now.
//   admit()                 The members changed.
//   close()
function communityLink({record,names,at}, receive, changed) {
  const link = call("app_link_open",record,utf8.encode(torNetwork));
  if (!link) throw Error("This copy can’t use this community’s network. Nothing was sent.");
  const tor = decoded(30) === "tor";
  const waits = new Map();
  let last = 0, timer, closed = false;
  function step(what, id = 0, a = false, b = false) {
    if (closed || stopped) return;
    clearTimeout(timer);
    const wait = call("app_link",link,what,id,Number(a),Number(b),BigInt(Math.ceil(performance.now())));
    // Refused, so field 30 still has the orders of an earlier call.
    if (wait === false || stopped) return;
    if (wait >= 0) timer = setTimeout(step,wait,0);
    for (const line of decoded(30).split("\n")) {
      const [order,first,left] = line.split(" ");
      if (order === "show") changed(first);
      const packet = waits.get(Number(first));
      if (!packet) continue;
      if (order === "send") leave(Number(first),packet);
      else if (order === "over") {
        waits.delete(Number(first));
        way.forget(packet.packet.id);
        packet.done(left === "1");
      }
    }
  }
  async function leave(id, {bulk,packet}) {
    let left = false;
    try { left = await way.send(bulk,packet); }
    catch (error) { console.error(error); }
    step(2,id,left);
  }
  const take = (packet, respond) => {
    if (!closed && packet.bytes instanceof Uint8Array && packet.bytes.length <= MAX_PACKET) return receive(packet,respond);
  };
  // Only this community's way exists.
  const told = (what, id) => { for (const [n,{packet}] of waits) if (packet.id === id && !packet.reply) step(what,n); };
  const way = tor ? torPeers(at,take,told,(chat,bulk) => step(3,0,chat,bulk)) : localBus(names,take,!tor);
  return {
    tor,
    send: (bulk, packet) => new Promise(done => {
      waits.set(++last,{bulk,packet,done});
      step(1,last,bulk,!packet.reply);
    }),
    finished: id => told(5,id),
    dial: way.dial,
    onion: () => way.onion?.() ?? null,
    show: on => way.show?.(on),
    admit: () => way.admit(),
    close() {
      closed = true;
      clearTimeout(timer);
      way.close();
    }
  };
}

// Tabs of this browser, and devices the person paired by hand.
function localBus({room,workspace,at}, receive, standard) {
  const channel = new BroadcastChannel(room);
  const waiting = new Map();
  const inbox = id => new BroadcastChannel(room + "/reply/" + id);
  channel.onmessage = ({data}) => receive(data,reply => {
    if (!reply.file) return channel.postMessage(reply);
    const to = inbox(reply.inbox);
    to.postMessage(reply);
    to.close();
  });
  const direct = devices(workspace,receive,standard,at);
  return {
    send(bulk, packet) {
      if (packet.file) {
        const replies = inbox(packet.inbox);
        waiting.set(packet.id,replies);
        replies.onmessage = ({data}) => receive(data,() => {});
      }
      const {id,bytes,file,rev} = packet;
      channel.postMessage({id,bytes,file,rev});
      direct.send(packet);
      return true;
    },
    dial: direct.dial,
    show: direct.show,
    forget(id) { waiting.get(id)?.close(); waiting.delete(id); },
    admit: direct.refresh,
    close() {
      for (const replies of waiting.values()) replies.close();
      channel.close();
      direct.end();
    }
  };
}

// The browser supplies ordered data channels. STUN and introductions are opt-in. The panel shows one
// community at a time. What it says about this one waits here while another is on screen.
function devices(workspace,receive,standard,at) {
  const panel = {incoming:"",outgoing:"",paired:""};
  let consent = false, internet = false, shown = false;
  const allowed = () => shown ? $("consent").checked : consent;
  function say(id, words) {
    panel[id] = words;
    if (shown && id === "paired") $("dialStatus").textContent = words;
    if (shown) $(id).value = words;
    if (shown && id === "outgoing") $("copyPair").disabled = !words;
  }
  const peers = new Set();
  const links = new Set();
  let pendingOffer;
  const report = () => say("paired",links.size + " direct connections");
  // Session-only opt-in. Any change to this exact set of links ends the grant.
  let relay = 0, forwarded = 0, windowEnd = 0, left = 0, frames = 0;
  function relayPanel() {
    if (!shown) return;
    $("useRelay").disabled = relay !== 0 || links.size !== 1;
    $("runRelay").disabled = relay !== 0 || links.size !== 2;
    $("stopRelay").hidden = !relay;
    $("relayState").textContent = relay === 2 ? "Forwarded " + forwarded + " packets · limit 8 MiB and 256 packets per minute"
      : relay === 1 ? "Using one paired helper" : "Relay off";
  }
  function setRelay(mode) {
    relay = standard && shown && allowed() && links.size === mode ? mode : 0;
    forwarded = 0;
    relayPanel();
  }
  function inbound(packet,source) {
    const now = performance.now();
    if (now >= windowEnd) {
      windowEnd = now + 60000;
      left = 8*1024*1024;
      frames = 256;
    }
    const action = call("app_relay_action",relay,links.size,packet.hop,packet.bytes.length,left,frames);
    if (action === 1) {
      receive(packet,reply => {
        if (!packet.hop || relay === 1) source(reply,packet.hop ? 1 : 0);
      });
    } else if (action === 2 && links.has(source)) {
      left -= packet.bytes.length;
      frames--;
      for (const target of links) if (target !== source && target(packet,2)) forwarded++;
      relayPanel();
    }
  }
  function attach(dc, connected, lost, wait = 0) {
    dc.binaryType = "arraybuffer";
    let frame, offset;
    function send({id,reply,bytes,rev},hop = 0) {
      if (dc.readyState !== "open" || dc.bufferedAmount > 8*1024*1024) return;
      try {
        dc.send(JSON.stringify({id,reply:!!reply,length:bytes.length,rev,hop}));
        for (let i=0;i<bytes.length;i+=16384) dc.send(bytes.subarray(i,i+16384));
        return true;
      } catch { dc.close(); }
    }
    const opened = () => {
      // Chrome can report one channel open twice. The second time the introduction is over, and would close it.
      if (links.has(send) || dc.readyState !== "open") return;
      if (!allowed() || stopped) return dc.close();
      connected?.();
      links.add(send);
      setRelay(0);
      report();
    };
    dc.onopen = () => { if (wait) setTimeout(opened,wait); else opened(); };
    dc.onclose = () => {
      // One that never opened changes no count, and why it failed stays on screen.
      if (links.delete(send)) { setRelay(0); report(); }
      lost?.();
    };
    dc.onmessage = ({data}) => {
      opened();
      if (!allowed() || stopped) return dc.close();
      try {
        if (!frame) {
          if (typeof data !== "string" || data.length>256) return dc.close();
          const {id,reply,length,rev,hop = 0} = JSON.parse(data);
          if (![0,1,2].includes(hop) || (hop && length > 262144)) return dc.close();
          if (typeof reply !== "boolean" || typeof id !== "string" || id.length !== 36 ||
              !Number.isInteger(length) || length<1 || length>5242880) return dc.close();
          frame = {id,reply,rev,hop,bytes:new Uint8Array(length)};
          offset = 0;
        } else {
          if (!(data instanceof ArrayBuffer) || !data.byteLength || data.byteLength>16384) return dc.close();
          frame.bytes.set(new Uint8Array(data),offset);
          offset += data.byteLength;
          if (offset === frame.bytes.length) {
            inbound(frame,send);
            frame = null;
          }
        }
      } catch { dc.close(); }
    };
  }
  function connection(route, gathered, connected, lost) {
    if (peers.size >= 7) throw Error();
    const iceServers = route === 2 ? [{urls:introduction().stun}] : [];
    const pc = new RTCPeerConnection({iceServers});
    peers.add(pc);
    pc.ondatachannel = e => {
      if (e.channel.label !== workspace || e.channel.id > 1) return e.channel.close();
      // As in pkg/webrtc/webrtc.js, Chrome may lose what the answering side sends at once.
      attach(e.channel,connected,lost,100);
    };
    pc.oniceconnectionstatechange = () => {
      if (peers.has(pc) && pc.iceConnectionState === "failed" && !links.size)
        say("paired","Direct connection failed. Disconnect and try again on another network.");
    };
    pc.onicecandidate = event => {
      if (event.candidate || !peers.has(pc)) return;
      const description = pc.localDescription;
      if (gathered) return gathered(description);
      say("outgoing",JSON.stringify({workspace,description}));
      if (route === 2 && !description.sdp.includes(" typ srflx ")) {
        say("paired","No public address found. Try another network or pair on the same Wi-Fi.");
      }
    };
    return pc;
  }
  async function pair(offer) {
    const route = call("app_pair_route",Number(standard),Number(allowed()),Number($("internetPair").checked),Number(shown));
    if (!route) return say("paired","Confirm address sharing first.");
    say("outgoing","");
    try {
      if (offer) {
        pendingOffer = connection(route);
        attach(pendingOffer.createDataChannel(workspace));
        await pendingOffer.setLocalDescription(await pendingOffer.createOffer());
      } else {
        const code = JSON.parse(field("incoming"));
        if (code.workspace !== workspace) throw Error();
        if (code.description.type === "offer") {
          const pc = connection(route);
          await pc.setRemoteDescription(code.description);
          await pc.setLocalDescription(await pc.createAnswer());
        } else {
          if (code.description.type !== "answer") throw Error();
          await pendingOffer.setRemoteDescription(code.description);
          pendingOffer = null;
        }
        say("incoming","");
      }
    } catch { say("paired","Cannot pair. Check that both sides opened the same community and pasted the whole code."); }
  }
  const attempts = new Map(), active = new Map();
  const record = "standard-reconnect/v1/" + workspace;
  let retries = 0, retryTimer;
  function remembered() {
    const bytes = saved.get(record);
    return bytes?.length === 33 ? bytes[0] : 0;
  }
  function updateRemembered() {
    if (!shown || !introduction().by) return;
    const other = remembered();
    $("forgetPeer").hidden = !other;
    $("remembered").textContent = other ? "Reconnect enabled for " + (front.auth.names[other-1] || "unavailable member") : "";
    $("rememberPeer").disabled = !active.has(Number($("partner").value));
  }
  function forget() {
    clearTimeout(retryTimer);
    retries = 0;
    if (saved.delete(record)) persist();
    updateRemembered();
  }
  function reconnect() {
    clearTimeout(retryTimer);
    const other = remembered();
    if (!other || !shown || stopped || !introduction().by || !standard) return;
    const role = call("app_introduction",at,other,1,1);
    // No answer is no reason to forget.
    if (role === false) return;
    const same = role && outputs[31].every((v,i) => v === saved.get(record)[i+1]);
    if (!same) return forget();
    const delay = call("app_reconnect",Number(shown),1,Number(same),Number(active.has(other) || attempts.has(other)),retries);
    if (delay) retryTimer = setTimeout(() => {
      if (!shown || stopped || other !== remembered() || active.has(other)) return;
      const role = call("app_introduction",at,other,1,1);
      if (role === false) return;
      if (!role || !outputs[31].every((v,i) => v === saved.get(record)[i+1])) return forget();
      dial(other,true);
    },delay);
  }
  function retry(other) {
    if (other !== remembered()) return;
    retries++;
    reconnect();
  }
  function refresh() {
    if (!shown) return;
    const {names,slot,rooms} = front.auth;
    $("automatic").hidden = !introduction().by || !slot || !rooms || names.length < 2;
    $("partner").replaceChildren(...names.flatMap((name,i) => i+1 === slot ? [] : [new Option(name,String(i+1))]));
    updateRemembered();
  }
  function dial(other, shortcut = false) {
    if (active.has(other)) return;
    if (!shown || !introduction().by || !standard || stopped) return;
    if (shortcut) $("internetPair").checked = $("consent").checked = true;
    const role = call("app_introduction",at,other,Number(allowed() && $("internetPair").checked),Number(shown));
    if (!role) return say("paired","Choose a member and allow both direct and internet connections.");
    if (attempts.has(other)) return say("paired","Already waiting for this member.");
    const key = outputs[30].slice(), identity = outputs[31].slice();
    const control = new AbortController();
    let pc;
    function finish(success = false) {
      if (control.signal.aborted) return;
      attempts.delete(other);
      control.abort();
      if (!success) {
        pc?.close();
        peers.delete(pc);
        retry(other);
        say("paired",/^Could not/.test(words) ? words : "Could not connect. Retry or exchange codes manually.");
      }
    }
    const fail = () => finish(false);
    const start = performance.now(), wall = Date.now(), {wait_ms} = introduction();
    const left = () => Math.max(0,Math.ceil(wait_ms-Math.max(performance.now()-start,Date.now()-wall)));
    attempts.set(other,fail);
    let words;
    const meeting = introduce(key,workspace,role === 1,control,{known:true,left,fail,note(now) { if (now !== words) say("paired",words = now); },make(offer,hear) {
      // The other member started over, and its first connection is closed.
      peers.delete(pc);
      const mine = pc = connection(2,hear.Described,() => {
        if (control.signal.aborted) return mine.close();
        meeting.connected();
        finish(true);
        active.set(other,{pc:mine,identity});
        if (remembered() === other) retries = 0;
        updateRemembered();
      },() => {
        if (active.get(other)?.pc !== mine) return;
        active.delete(other);
        peers.delete(mine);
        mine.close();
        updateRemembered();
        retry(other);
      });
      mine.addEventListener("connectionstatechange",() => {
        if (mine.connectionState === "connected") hear.Reached();
        if (mine.connectionState === "failed") hear.Lost({why:"failed"});
      });
      if (!offer) mine.ondatachannel({channel:mine.createDataChannel(workspace)});
      (async () => {
        if (offer) await mine.setRemoteDescription({type:"offer",sdp:offer});
        // As in pkg/webrtc/webrtc.js, Chrome needs time for the certificate.
        await (offer ? mine.createAnswer() : mine.createOffer());
        await mine.setLocalDescription();
      })().catch(hear.Rejected);
      return {accept: sdp => mine.setRemoteDescription({type:"answer",sdp}),close: () => mine.close()};
    }});
    meeting.agree();
  }
  function end() {
    clearTimeout(retryTimer);
    active.clear();
    for (const cancel of attempts.values()) cancel();
    clearTimeout(retryTimer);
    consent = internet = false;
    if (shown) $("internetPair").checked = false;
    if (shown) $("consent").checked = false;
    for (const pc of peers) pc.close();
    peers.clear();
    links.clear();
    setRelay(0);
    pendingOffer = null;
    say("incoming","");
    say("outgoing","");
    report();
    updateRemembered();
  }
  function show(on) {
    if (!on) {
      for (const cancel of attempts.values()) cancel();
      clearTimeout(retryTimer);
      consent = $("consent").checked;
      internet = $("internetPair").checked;
      panel.incoming = $("incoming").value;
    }
    shown = on;
    setRelay(0);
    if (!on) return;
    refresh();
    $("useRelay").onclick = () => setRelay(1);
    $("runRelay").onclick = () => setRelay(2);
    $("stopRelay").onclick = () => setRelay(0);
    $("partner").onchange = updateRemembered;
    $("rememberPeer").onclick = () => {
      const other = Number($("partner").value);
      if (!active.has(other) || !call("app_introduction",at,other,Number(allowed() && $("internetPair").checked),Number(shown))) return;
      if (!outputs[31].every((v,i) => v === active.get(other).identity[i])) return;
      saved.set(record,Uint8Array.of(other,...outputs[31]));
      persist();
      retries = 0;
      updateRemembered();
    };
    $("forgetPeer").onclick = () => { const other = remembered(); forget(); attempts.get(other)?.(); };
    updateRemembered();
    reconnect();
    $("findPeer").onclick = () => dial(Number($("partner").value));
    $("consent").checked = consent;
    $("internetPair").checked = internet;
    $("internetPair").onchange = () => {
      if (!$("internetPair").checked) { forget(); end(); }
    };
    for (const id in panel) $(id).value = panel[id];
    $("copyPair").disabled = !panel.outgoing;
    $("copyPair").onclick = async () => {
      try { await navigator.clipboard.writeText(panel.outgoing); }
      catch { if (shown) $("outgoing").select(); }
    };
    $("offer").onclick = () => pair(true);
    $("apply").onclick = () => pair(false);
    $("disconnect").onclick = () => { forget(); end(); };
    $("consent").onchange = () => { if (!$("consent").checked) { forget(); end(); } };
  }
  return {dial,refresh,send(packet) {
    if (relay === 1 && packet.bytes.length > 262144) return;
    for (const send of links) send(packet,relay === 1 ? 1 : 0);
  },show,end};
}
