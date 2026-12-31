// Direct connections with one label: those of a Standard community's devices, which carry `packets`, or the one of a
// pairing, which carries text. web/direct.blood decides everything. A Tor profile has none, see `endDirect`.
//   connect(stun, offer, hear)   Answers `offer`, or makes one if it is empty. Throws if there are too many, or if the page
//                                has no WebRTC. `hear` has a function for each `DirectNews` that it wants, by name. That of
//                                `Packet` gets the bytes too. Gives {accept(sdp), say(text), close()}. Nothing is heard after `close`.
//   send(packet), answer(line, hop, packet), relay(mode)
//   end()                        Closes all and forgets the browser's constructor. A later `connect` starts again.
const directs = new Set();
function endDirect() { for (const direct of directs) direct.end(); }
function directConnections(label, packets = false) {
  const lines = new Map();
  let state, pass;
  const ask = (name,...args) => state ? call("app_direct_" + name,state,...args) : false;
  function heard(...report) {
    if (stopped) return self.end();
    if (ask("heard",...report,BigInt(Math.ceil(performance.now()))) === false) return;
    const bytes = outputs[24];
    for (const news of JSON.parse(decoded(30))) {
      const [[name,held]] = Object.entries(news), hear = lines.get(held.line);
      if (name === "Lost") lines.delete(held.line);
      hear?.[name]?.(held,bytes);
    }
  }
  const put = (line, hop, {id,reply,rev,bytes}) =>
    !!ask("send",BigInt(line),hop,Number(!!reply),utf8.encode(id),utf8.encode(JSON.stringify(rev) ?? "null"),bytes);
  const self = {
    connect(stun, offer, hear) {
      if (!state) {
        pass = rtc.lend(globalThis.RTCPeerConnection,heard);
        state = call("app_direct_open",pass,utf8.encode(label),Number(packets));
        directs.add(self);
      }
      const at = ask("connect",utf8.encode(stun),utf8.encode(offer)), line = Number(at);
      if (!line) throw Error();
      lines.set(line,hear);
      return {
        accept: sdp => { ask("accept",at,utf8.encode(sdp)); },
        say(words) { if (!ask("say",at,utf8.encode(words))) throw Error(); },
        close() { if (lines.delete(line)) ask("drop",at); },
      };
    },
    send: packet => put(0,0,packet),
    answer: put,
    relay: mode => { ask("relay",mode); },
    end() {
      if (!state) return;
      rtc.revoke(pass);
      ask("close");
      state = 0n;
      lines.clear();
      directs.delete(self);
    },
  };
  return self;
}
// The one line of a pairing. `hear` is that of `introduce`, and `text` gets what is said. `lost` is for a line that was
// open or was refused. One that never opened is for web/introduction.blood to tell.
function pairLine(connections, offer, hear, {over, opened, text, lost}) {
  return connections.connect(introduction().stun,offer,{...hear,
    Described: news => { if (!over()) hear.Described(news); },
    Open: opened,
    Text: news => text(news.text),
    Lost(news) { hear.Lost(news); if (news.was || news.why !== "failed") lost(); },
  });
}
