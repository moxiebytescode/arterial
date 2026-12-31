// The browser's peer connections for Blood, pkg/webrtc. It never has the constructor by itself. Whoever makes a connection
// lends it when it is needed, so a Tor profile can take it from everything but its volunteer connection.
const rtc = webrtc(() => wasm.memory);
Object.assign(env,rtc.imports);

// The only peer connection in a Tor profile. Keep the browser constructor
// here before the profile removes it from the rest of the page.
// web/volunteer.blood decides everything. This asks the broker, keeps the time and carries bytes.
function snowflake(config, Peer) {
  return ({opened, bytes, lost, resume, pause}) => {
    let request, retry, done = false;
    const pass = rtc.lend(Peer,(peer,channel,what,data) => {
      if (!done && !stopped) obey(call("app_snow_heard",state,peer,channel,what,data,now()),data);
    });
    const state = call("app_snow_open",utf8.encode(config),pass), broker = decoded(24);
    const now = () => BigInt(Math.ceil(performance.now()));
    async function poll(id,body) {
      request = new AbortController();
      const reply = await fetch(broker,{method:"POST",body,signal:request.signal,credentials:"omit",referrerPolicy:"no-referrer",redirect:"error"});
      if (reply.status !== 200 || reply.headers.has("Retry-After")) return step(2,id);
      step(1,id,new Uint8Array(await reply.arrayBuffer()));
    }
    const step = (event,id = 0,data = empty) => {
      if (!done && !stopped) obey(call("app_snow",state,event,id,now(),data,event === 1 ? crypto.getRandomValues(new Uint32Array(1))[0] : 0));
    };
    function obey(wait,data) {
      // Refused, so field 30 still has the order of an earlier call.
      if (wait === false || stopped) return;
      const [order,n] = decoded(30).split(" ");
      if (order === "poll") poll(Number(n),decoded(24)).catch(() => step(2,Number(n)));
      if (order === "open") opened();
      if (order === "reopen") resume();
      if (order === "read") bytes(data);
      if (order === "close") {
        clearTimeout(retry);
        request?.abort();
        if (wait) retry = setTimeout(step,wait,0);
        pause();
      }
      if (order === "end") lost();
    }
    queueMicrotask(() => step(0));
    return {
      tick: () => step(0),
      close() {
        done = true;
        clearTimeout(retry);
        request?.abort();
        rtc.revoke(pass);
      },
      // Tor's Wasm module is running, so a failure waits until it is done.
      send(data) { if (!done && call("app_snow_send",state,data) === 0) queueMicrotask(() => step(3)); }
    };
  };
}
