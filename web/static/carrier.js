// The only peer connection in a Tor profile. Keep the browser constructor
// here before the profile removes it from the rest of the page.
function snowflake(config, Peer) {
  const broker = "http://" + config.match(/^broker (127\.0\.0\.1:\d+)$/m)[1] + "/client";
  const stun = "stun:" + config.match(/^stun (127\.0\.0\.1:\d+)$/m)[1];
  const pin = utf8.encode(config.match(/^bridge ([a-fA-F0-9]{40})$/m)[1]);
  return ({opened, bytes, lost, resume, pause}) => {
    const state = call("app_snow_open");
    let pc, channel, request, done = false;
    function close() {
      request?.abort();
      pc?.close();
      pc = channel = request = null;
    }
    async function dial(id) {
      const peer = pc = new Peer({iceServers:[{urls:stun}]});
      const ch = channel = peer.createDataChannel("snowflake");
      ch.binaryType = "arraybuffer";
      ch.onopen = () => step(3,id);
      ch.onerror = ch.onclose = () => step(4,id);
      ch.onmessage = e => step(5,id,new Uint8Array(e.data));
      peer.onconnectionstatechange = () => {
        if (["failed","disconnected"].includes(peer.connectionState)) step(4,id);
      };
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      step(1,id,utf8.encode(offer.sdp));
    }
    async function poll(id,body) {
      request = new AbortController();
      const reply = await fetch(broker,{method:"POST",body,signal:request.signal,credentials:"omit",redirect:"error"});
      step(2,id,new Uint8Array(await reply.arrayBuffer()));
    }
    function step(event,id = 0,data = empty) {
      if (done || stopped) return;
      call("app_snow",state,event,id,BigInt(Math.ceil(performance.now())),event === 5 ? empty : data,pin);
      const [order,n] = decoded(30).split(" ");
      if (order === "dial") dial(Number(n)).catch(() => step(4,Number(n)));
      if (order === "poll") poll(id,decoded(24)).catch(() => step(4,id));
      if (order === "answer") pc.setRemoteDescription({type:"answer",sdp:decoded(24)}).catch(() => step(4,id));
      if (order === "open") opened();
      if (order === "reopen") resume();
      if (order === "read") bytes(data);
      if (order === "close") { close(); pause(); }
      if (order === "end") lost();
    }
    queueMicrotask(() => step(0));
    return {
      tick: () => step(0),
      close() { done = true; close(); },
      send(data) {
        if (channel?.readyState !== "open") return;
        // A send can fail before the browser reports a closed channel.
        // Return from the Wasm import before reporting the failure.
        try {
          for (let i = 0; i < data.length; i += 16384) channel.send(data.subarray(i,i+16384));
        } catch { queueMicrotask(channel.onerror); }
      }
    };
  };
}
