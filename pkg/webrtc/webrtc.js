// The browser's half of the `webrtc` package for Blood. It does what webrtc.blood orders and reports what happened. It
// decides nothing. README.md says how a page uses it.
//
// `memory()` gives the memory of the Wasm module that runs now. A page may replace the module, and everything here stays.
//   imports                What the Wasm module imports.
//   lend(Peer, hear)       A pass for `Peer.call` and `Peer.answer`. Only who has it can use `Peer`, the browser's
//                          constructor. The constructor is kept nowhere else, so a page can take it away from all others.
//                          hear(peer, channel, what, bytes) must reach `Peer.hear`. It never runs during an order.
//   revoke(pass)           Closes every connection that was made with the pass. Nothing more is made with it or heard.
// What it reports, with bytes or UTF-8 text:
//   1 our description as it is now, again with each address that is found   2 the same with every address
//   3 the state of the connection   4 the other side made the channel with this label
//   5 a channel is open   6 text came   7 bytes came   8 a channel closed or failed   9 the browser refused the order with this number
//   10 the browser took the other side's answer   11 a message came with more bytes than Blood wants, which stays here
function webrtc(memory) {
  const passes = new Map(), peers = new Map(), utf8 = new TextEncoder(), text = new TextDecoder();
  let last = 0n;
  const view = (at, n) => new Uint8Array(memory().buffer,at >>> 0,n);

  function open(pass, at, n, most) {
    const user = passes.get(pass), urls = text.decode(view(at,n)).split("\n").filter(Boolean);
    let pc;
    try { pc = new user.Peer({iceServers:urls.length ? [{urls}] : []}); } catch { return 0n; }
    const id = ++last, peer = {pass,pc,channels:new Map(),made:0};
    peer.tell = (channel, what, data = "") => {
      if (peers.has(id)) user.hear(id,channel,what,typeof data === "string" ? utf8.encode(data) : data);
    };
    peer.watch = (channel, wait = 0) => {
      const number = ++peer.made;
      peer.channels.set(number,channel);
      channel.binaryType = "arraybuffer";
      let opened = () => { opened = () => {}; peer.tell(number,5); };
      channel.onopen = () => { if (wait) setTimeout(() => opened(),wait); else opened(); };
      channel.onmessage = ({data}) => {
        opened(); // Whoever hears something may also speak.
        const what = typeof data === "string" ? 6 : 7;
        // A text has no fewer bytes than characters, so a far too long one is not even encoded.
        const bytes = what === 7 ? new Uint8Array(data) : data.length <= most ? utf8.encode(data) : null;
        if (!bytes || bytes.length > most) peer.tell(number,11); else peer.tell(number,what,bytes);
      };
      channel.onclose = channel.onerror = () => { opened = () => {}; peer.tell(number,8); };
      return number;
    };
    peer.described = what => peer.tell(0,what,pc.localDescription?.sdp);
    pc.onicecandidate = ({candidate}) => { if (candidate) peer.described(1); };
    pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === "complete") peer.described(2); };
    // A listener, because Firefox gives a handler property no event that a script made, and browser checks make this one.
    pc.addEventListener("connectionstatechange",() => peer.tell(0,3,pc.connectionState));
    // Chrome takes what the answering side sends right after the opening, and now and then loses it without a word. After
    // a tenth of a second that is about one in ten thousand, and it does not get rarer later.
    pc.ondatachannel = ({channel}) => peer.tell(peer.watch(channel,100),4,channel.label);
    peers.set(id,peer);
    return id;
  }
  function close(id) {
    const {pc} = peers.get(id);
    peers.delete(id);
    pc.close();
  }
  // By their number in page.blood.
  const orders = {
    1: ({pc,watch}, _channel, label) => { watch(pc.createDataChannel(text.decode(label))); },
    // Right after `open` Chrome may refuse this for good, because its certificate is not in place yet. Making an
    // offer, or an answer to one, waits for the certificate. Nobody uses what is made here.
    2: ({pc,described}) => pc.createOffer().catch(() => pc.createAnswer()).catch(() => {}).then(() => pc.setLocalDescription()).then(() => described(1)),
    3: ({pc}, _channel, sdp) => pc.setRemoteDescription({type:"offer",sdp:text.decode(sdp)}),
    4: ({pc,tell}, _channel, sdp) => pc.setRemoteDescription({type:"answer",sdp:text.decode(sdp)}).then(() => tell(0,10)),
    5: (_peer, channel, words) => channel.send(text.decode(words)),
    6: (_peer, channel, bytes) => channel.send(bytes),
    7: ({channels}, channel, _none, number) => { channels.delete(number); channel.close(); },
  };
  return {
    imports: {
      host_rtc_open: open,
      host_rtc_order(id, number, what, at, n) {
        const peer = peers.get(id);
        if (!peer) return;
        if (what === 8) return close(id);
        const refused = () => peer.tell(number,9,String(what));
        // Blood is still running, so a refusal waits until it is done.
        try { orders[what](peer,peer.channels.get(number),view(at,n),number)?.catch(refused); } catch { queueMicrotask(refused); }
      },
      host_rtc_waiting: (id, number) => BigInt(peers.get(id)?.channels.get(number)?.bufferedAmount ?? 0),
    },
    lend(Peer, hear) {
      // Signed, as Wasm gives a 64-bit number back.
      const [pass] = crypto.getRandomValues(new BigInt64Array(1));
      passes.set(pass,{Peer,hear});
      return pass;
    },
    revoke(pass) {
      passes.delete(pass);
      for (const [id,peer] of peers) if (peer.pass === pass) close(id);
    },
  };
}

if (typeof module === "object") module.exports = webrtc;
