// Carries one community's packets one way: tabs on this computer with paired devices, or Tor.
// web/link.blood decides which way that is, when a packet may leave and when its wait is over.
const EVERYONE = 0, HOSTS = 1;
const MAX_PACKET = 5*1024*1024;

// `record` is the community's signed transport record. `names` are its names on this computer.
// `receive(packet, respond)` gets what arrives, and `changed(state)` hears connecting, connected or waiting.
//   tor                     Whether the one way is Tor.
//   send(bulk, to, packet)  Resolves once nothing more will come for the packet. False: it never left.
//                           A request may be held first, so the packet is read when it leaves.
//   close()
function communityLink(record, names, receive, changed) {
  const link = call("app_link_open",record,utf8.encode(torNetwork));
  if (!link) throw Error("This copy can’t use this community’s network. Nothing was sent.");
  const tor = decoded(30) === "tor";
  const waits = new Map();
  let last = 0, timer, closed = false;
  function step(what, id = 0, a = false, b = false) {
    if (closed || stopped) return;
    clearTimeout(timer);
    const wait = call("app_link",link,what,id,Number(a),Number(b),BigInt(Math.ceil(performance.now())));
    if (stopped) return;
    if (wait >= 0) timer = setTimeout(step,wait,0);
    for (const line of decoded(30).split("\n")) {
      const [order,first,left] = line.split(" ");
      if (order === "show") changed(first);
      const packet = waits.get(Number(first));
      if (!packet) continue;
      if (order === "send") leave(Number(first),packet);
      else if (order === "over") {
        waits.delete(Number(first));
        packet.done(left === "1");
      }
    }
  }
  async function leave(id, {bulk,to,packet}) {
    let left = false;
    try { left = await way.send(bulk,to,packet); }
    catch (error) { console.error(error); }
    step(2,id,left);
  }
  const take = (packet, respond) => {
    if (!closed && packet.bytes instanceof Uint8Array && packet.bytes.length <= MAX_PACKET) receive(packet,respond);
  };
  // Only this community's way exists.
  const way = tor ? torBus(record,take,(chat,bulk) => step(3,0,chat,bulk)) : localBus(names,take);
  return {
    tor,
    send: (bulk, to, packet) => new Promise(done => {
      waits.set(++last,{bulk,to,packet,done});
      step(1,last,bulk,!packet.reply);
    }),
    close() {
      closed = true;
      clearTimeout(timer);
      way.close();
    }
  };
}

// Tabs of this browser, and devices the person paired by hand.
function localBus({room,workspace}, receive) {
  const channel = new BroadcastChannel(room);
  channel.onmessage = ({data}) => receive(data,reply => channel.postMessage(reply));
  const direct = devices(workspace,receive);
  return {
    send(bulk, to, packet) {
      channel.postMessage(packet);
      direct(packet);
      return true;
    },
    close() {
      channel.close();
      $("disconnect").click();
    }
  };
}

// Chrome supplies ordered data channels. No broker, ICE service or automatic dialing.
function devices(workspace,receive) {
  const peers = new Set();
  const links = new Set();
  let pendingOffer;
  const report = () => { $("paired").textContent = links.size + " direct connections"; };
  function attach(dc) {
    dc.binaryType = "arraybuffer";
    let frame, offset;
    function send({id,reply,bytes,rev}) {
      if (dc.readyState !== "open" || dc.bufferedAmount > 8*1024*1024) return;
      try {
        dc.send(JSON.stringify({id,reply:!!reply,length:bytes.length,rev}));
        for (let i=0;i<bytes.length;i+=16384) dc.send(bytes.subarray(i,i+16384));
      } catch { dc.close(); }
    }
    dc.onopen = () => { links.add(send); report(); };
    dc.onclose = () => { links.delete(send); report(); };
    dc.onmessage = ({data}) => {
      if (!$("consent").checked || stopped) return dc.close();
      try {
        if (!frame) {
          if (typeof data !== "string" || data.length>256) return dc.close();
          const {id,reply,length,rev} = JSON.parse(data);
          if (typeof reply !== "boolean" || typeof id !== "string" || id.length !== 36 ||
              !Number.isInteger(length) || length<1 || length>5242880) return dc.close();
          frame = {id,reply,rev,bytes:new Uint8Array(length)};
          offset = 0;
        } else {
          if (!(data instanceof ArrayBuffer) || !data.byteLength || data.byteLength>16384) return dc.close();
          frame.bytes.set(new Uint8Array(data),offset);
          offset += data.byteLength;
          if (offset === frame.bytes.length) {
            receive(frame,send);
            frame = null;
          }
        }
      } catch { dc.close(); }
    };
  }
  function connection() {
    if (peers.size >= 7) throw Error();
    const pc = new RTCPeerConnection({iceServers:[]});
    peers.add(pc);
    pc.ondatachannel = e => {
      if (e.channel.label !== workspace || e.channel.id > 1) return e.channel.close();
      attach(e.channel);
    };
    pc.onicecandidate = event => {
      if (!event.candidate && peers.has(pc)) $("outgoing").value = JSON.stringify({workspace,description:pc.localDescription});
    };
    return pc;
  }
  async function pair(offer) {
    if (!$("consent").checked) return $("paired").textContent = "Confirm address sharing first.";
    $("outgoing").value = "";
    try {
      if (offer) {
        pendingOffer = connection();
        attach(pendingOffer.createDataChannel(workspace));
        await pendingOffer.setLocalDescription(await pendingOffer.createOffer());
      } else {
        const code = JSON.parse(field("incoming"));
        if (code.workspace !== workspace) throw Error();
        if (code.description.type === "offer") {
          const pc = connection();
          await pc.setRemoteDescription(code.description);
          await pc.setLocalDescription(await pc.createAnswer());
        } else {
          if (code.description.type !== "answer") throw Error();
          await pendingOffer.setRemoteDescription(code.description);
          pendingOffer = null;
        }
        $("incoming").value = "";
      }
    } catch { $("paired").textContent = "Cannot pair. Check that both sides opened the same community and pasted the whole code."; }
  }
  $("offer").onclick = () => pair(true);
  $("apply").onclick = () => pair(false);
  $("disconnect").onclick = () => {
    $("consent").checked = false;
    for (const pc of peers) pc.close();
    peers.clear();
    links.clear();
    pendingOffer = null;
    $("incoming").value = $("outgoing").value = "";
    report();
  };
  $("consent").onchange = () => { if (!$("consent").checked) $("disconnect").click(); };
  return packet => { for (const send of links) send(packet); };
}
