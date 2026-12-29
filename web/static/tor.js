// The Tor network this copy of the page was built for, or nothing.
const torNetwork = $("network") ? text.decode(asBytes($("network").textContent)) : "";
// 0 none, 1 a private one, 2 the public one. Asked when needed: Blood starts after this line.
const torKind = () => torNetwork ? call("app_tor",utf8.encode(torNetwork)) : 0;
const PORT = 80;

// The tab has one Tor client. Opening a saved Tor profile starts it for all its communities.
// `changed` runs whenever Tor becomes ready or is lost. web/static/peers.js sets `heard(what, line,
// bytes)`, which gets the events 1 to 5 and 7 of tor/wasm/exports.blood, and 0 once a second.
let torLine = null;
function torOpen(changed) {
  if (!torLine) {
    const line = torLine = {up:false,paused:false,changed:new Set(),heard() {}};
    line.client = torClient(torNetwork,snowflake(torNetwork,globalThis.RTCPeerConnection),ready => {
      line.up = ready;
      line.paused = false;
      for (const hears of line.changed) hears(ready);
    },(...event) => line.heard(...event), paused => {
      line.paused = paused;
      line.onPause?.();
    });
  }
  torLine.changed.add(changed);
  return torLine;
}
function torEnd() {
  const line = torLine;
  torLine = null;
  line?.client.end();
}

// One optional encrypted record per profile. Read while the volunteer is
// connecting. A blocked or failed database must never gate the Tor client.
const relayRecord = "tor-microdescriptors-v1";
const relayContext = profile => relayRecord + "/" + profile.id + "/" + torNetwork;
async function loadRelayRecord(profile) {
  const record = await recordPart(relayRecord,0);
  if (!record || profile !== vault || record.data.byteLength > 16*1024*1024+16) return;
  const plain = await crypto.subtle.decrypt({name:"AES-GCM",iv:record.iv,additionalData:utf8.encode(relayContext(profile))},profile.key,record.data);
  return new Uint8Array(plain);
}
async function saveRelayRecord(profile,bytes) {
  const record = await sealSnapshot(relayContext(profile),profile.key,bytes);
  if (profile === vault && !stopped) await recordPart(relayRecord,0,record);
}

// Runs the Blood Tor client in this tab over a carrier, and knows no other way out. web/reconnect.blood
// decides when to try again. A lost carrier ends every connection. The caller decides what to send again.
function torClient(config, carrier, changed, heard, paused) {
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
    let tor, handle, gone = false;
    const profile = vault;
    let savedRelays = empty;
    loadRelayRecord(profile).then(data => { if (!gone && !handle && data) savedRelays = data; }).catch(() => {});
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
        const result = tor[name](...flat);
        for (const pair of lent) {
          bytes(...pair).fill(0);
          tor.blood_free(...pair);
        }
        return result;
      } catch { lost(); }
    }
    function event(kind,id,data) {
      if (gone) return;
      if (kind === 8) return saveRelayRecord(profile,data).catch(() => {});
      if (kind === 0) return step(2,n);
      if (kind === 4 && !id) return lost();
      if (kind !== 6) heard(kind,id,data);
    }
    async function start() {
      // Blood saves the stamp of a descriptor while it runs, so this needs a store that answers at once.
      const stampKey = (p,size) => "arterial-stamp-" + bytes(p,size).toHex();
      const imports = {
        host_stamp(p,size) {
          try { return BigInt(localStorage.getItem(stampKey(p,size)) ?? 0); } catch { return 0n; }
        },
        host_save_stamp(p,size,stamp) {
          // Without storage only a clock that went back can delay the next descriptor.
          try { localStorage.setItem(stampKey(p,size),stamp); } catch { /* See above. */ }
        },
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
      invoke("tor_prepare_relays",handle,savedRelays);
      savedRelays = empty;
    }
    const link = carrier({
      opened: () => step(1,n),
      // The relay speaks only after the client does.
      bytes: data => { if (!handle || !invoke("tor_receive",handle,data,now())) lost(); },
      pause: () => { if (handle && !gone) invoke("tor_adrift",handle); if (usable()) paused(true); },
      resume: () => {
        if (!handle || !invoke("tor_replace",handle)) return lost();
        if (usable()) paused(false);
      },
      lost
    });
    const self = {
      start: () => { start().catch(lost); },
      tick() { link.tick(); if (handle && !gone && !invoke("tor_receive",handle,empty,now())) lost(); },
      drop() {
        if (gone) return;
        gone = true;
        if (current === self) current = null;
        link.close();
      },
      ask: (name, ...args) => usable() ? invoke(name,handle,...args) : 0
    };
    return self;
  }
  step(0);
  const rest = everySecond(() => {
    step(0);
    live?.tick();
    if (stopped) rest();
    else heard(0);
  });
  const ask = (...args) => current?.ask(...args) || 0;
  return {
    // Returns the number of the hosted address. The other calls take it. 0n: it is not hosted.
    host: (seed, factor, callers, saved, at) => ask("tor_host",seed,factor,PORT,callers,saved,at) || 0n,
    callers: (address, keys) => ask("tor_callers",address,keys),
    // Returns the line, or 0n when nothing can be dialed now.
    dial: (address, key, factor) => ask("tor_dial",address,key,factor,PORT,now()) || 0n,
    send: (line, bytes) => !!ask("tor_send",line,bytes),
    pause: (line, on) => ask("tor_pause",line,on),
    close: line => ask("tor_close",line),
    end() {
      ended = true;
      rest();
      step(4);
    }
  };
}
