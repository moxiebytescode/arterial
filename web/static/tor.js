// Runs the Blood Tor client in this tab over a carrier, and knows no other way out. web/reconnect.blood
// decides when to try again. A lost carrier ends every connection. The caller decides what to send again.
function torClient(config, carrier, changed) {
  const now = () => BigInt(Date.now());
  const dialer = call("app_dialer_open");
  let current = null, live = null, timer, ended = false;
  function step(what, n = 0) {
    if (stopped) return live?.drop();
    clearTimeout(timer);
    const entropy = crypto.getRandomValues(new Uint32Array(1))[0];
    const wait = call("app_dialer",dialer,what,n,BigInt(Math.ceil(performance.now())),entropy);
    if (stopped) return live?.drop();
    if (wait >= 0) timer = setTimeout(step,wait,0);
    const [order,which] = decoded(30).split(" ");
    if (order === "dial") live = attempt(Number(which));
    else if (order === "start") live.start();
    else if (order === "up") {
      current = live;
      changed(true);
    } else if (order === "drop") {
      live.drop();
      if (!ended) changed(false);
    }
  }
  function attempt(n) {
    let tor, handle, ticker, gone = false;
    const conns = new Map();
    const lost = () => { if (!gone) step(3,n); };
    const usable = () => !gone && current === self;
    const bytes = (p,size) => new Uint8Array(tor.memory.buffer, p >>> 0, size);
    function invoke(name,...args) {
      const lent = [];
      try {
        const flat = args.flatMap(x => {
          if (!(x instanceof Uint8Array)) return [x];
          if (!x.length) return [0,0];
          const p = tor.blood_alloc(x.length,16);
          if (!p) throw Error("Tor allocation failed");
          bytes(p,x.length).set(x);
          lent.push([p,x.length]);
          return [p,x.length];
        });
        return tor[name](...flat);
      } catch { lost(); }
      finally { for (const pair of lent) tor.blood_free(...pair); }
    }
    function event(kind,id,data) {
      if (gone) return;
      if (kind === 0) return step(2,n);
      if (kind === 4 && !id) return lost();
      const conn = conns.get(id);
      if (!conn) return;
      if (kind === 1) conn.open();
      else if (kind === 2) conn.data(data);
      else { conns.delete(id); conn.end(kind === 3); }
    }
    async function start() {
      const imports = {
        host_relay: (p,size) => { link.send(bytes(p,size).slice()); },
        host_event: (k,i,p,size) => {
          const data = bytes(p,size).slice();
          queueMicrotask(() => event(k,i,data));
        }
      };
      tor = (await WebAssembly.instantiate(await embeddedModule("tor"),{env:imports})).exports;
      if (gone) return;
      tor.__wasm_call_ctors?.();
      handle = invoke("tor_start",utf8.encode(config),random(32),now());
      if (!handle) return lost();
      if (gone) return;
      ticker = setInterval(() => {
        if (stopped || !invoke("tor_receive",handle,new Uint8Array(),now())) lost();
      },1000);
    }
    const link = carrier({
      opened: () => step(1,n),
      // The relay speaks only after the client does.
      bytes: data => { if (!handle || !invoke("tor_receive",handle,data,now())) lost(); },
      lost
    });
    const self = {
      start: () => { start().catch(lost); },
      drop() {
        if (gone) return;
        gone = true;
        if (current === self) current = null;
        clearInterval(ticker);
        link.close();
        for (const conn of [...conns.values()]) conn.end(false);
        conns.clear();
      },
      // Returns null when nothing can be dialed now.
      connect(address, port, handlers) {
        const id = usable() && invoke("tor_connect",handle,utf8.encode(address),port,now());
        if (!id) return null;
        conns.set(id,handlers);
        return {
          send: data => usable() && conns.has(id) && !!invoke("tor_send",handle,id,data),
          close: () => { if (conns.delete(id) && usable()) invoke("tor_close",handle,id); }
        };
      }
    };
    return self;
  }
  step(0);
  return {
    connect: (...args) => current ? current.connect(...args) : null,
    end() {
      ended = true;
      step(4);
    }
  };
}
const onionOf = config => config.split("\n").find(x => x.startsWith("onion ")).slice(6).trim();
