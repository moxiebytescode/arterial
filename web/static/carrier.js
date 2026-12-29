// The only peer connection in a Tor profile. Keep the browser constructor
// here before the profile removes it from the rest of the page.
function snowflake(config, Peer) {
  return ({opened, bytes, lost, resume, pause}) => {
    const state = call("app_snow_open",utf8.encode(config)), broker = decoded(24);
    let pc, channel, request, retry, done = false;
    function close() {
      clearTimeout(retry);
      request?.abort();
      pc?.close();
      pc = channel = request = null;
    }
    // The browser reports its addresses one by one. The offer has them all, or those known when Blood asks.
    const offer = (id,peer) => step(1,id,utf8.encode(peer.localDescription?.sdp || ""));
    async function dial(id,stun) {
      const peer = pc = new Peer({iceServers:[{urls:stun}]});
      const ch = channel = peer.createDataChannel("snowflake");
      ch.binaryType = "arraybuffer";
      ch.onopen = () => step(3,id);
      ch.onerror = ch.onclose = () => step(4,id);
      ch.onmessage = e => step(5,id,new Uint8Array(e.data));
      peer.onconnectionstatechange = () => {
        if (["failed","disconnected"].includes(peer.connectionState)) step(4,id);
      };
      peer.onicecandidate = e => {
        if (e.candidate?.type === "srflx") step(8,id,utf8.encode(peer.localDescription?.sdp || ""));
      };
      peer.onicegatheringstatechange = () => { if (peer.iceGatheringState === "complete") offer(id,peer); };
      await peer.setLocalDescription();
    }
    async function poll(id,body) {
      request = new AbortController();
      const reply = await fetch(broker,{method:"POST",body,signal:request.signal,credentials:"omit",referrerPolicy:"no-referrer",redirect:"error"});
      if (reply.status !== 200 || reply.headers.has("Retry-After")) return step(4,id);
      step(2,id,new Uint8Array(await reply.arrayBuffer()));
    }
    function step(event,id = 0,data = empty) {
      if (done || stopped) return;
      const entropy = event === 2 ? crypto.getRandomValues(new Uint32Array(1))[0] : 0;
      const wait = call("app_snow",state,event,id,BigInt(Math.ceil(performance.now())),event === 5 ? empty : data,entropy);
      // Refused, so field 30 still has the order of an earlier call.
      if (wait === false || stopped) return;
      const [order,n] = decoded(30).split(" ");
      if (order === "dial") dial(Number(n),decoded(24).split(" ")).catch(() => step(4,Number(n)));
      if (order === "offer") offer(Number(n),pc);
      if (order === "poll") poll(id,decoded(24)).catch(() => step(4,id));
      if (order === "answer") pc.setRemoteDescription({type:"answer",sdp:decoded(24)}).catch(() => step(4,id));
      if (order === "open") opened();
      if (order === "reopen") resume();
      if (order === "read") bytes(data);
      if (order === "close") {
        close();
        if (wait) retry = setTimeout(step,wait,0);
        pause();
      }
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
