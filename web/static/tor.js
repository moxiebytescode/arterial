// The Tor network this copy of the page was built for, or nothing.
const torNetwork = $("network") ? text.decode(asBytes($("network").textContent)) : "";
// 0 none, 1 a private one, 2 the public one. Asked when needed: Blood starts after this line.
const torKind = () => torNetwork ? call("app_tor",utf8.encode(torNetwork)) : 0;
const PORT = 80;

// The tab has one Tor client. Opening a saved Tor profile starts it for all its communities.
// `changed` runs whenever Tor becomes ready or is lost. web/static/peers.js sets `heard(what, line,
// bytes)`, which gets the events 1 to 5 and 7 of tor/wasm/exports.blood, and 0 once a second. `found` gets event 6.
let torLine = null;
function newTorLine(carrier) {
  const line = {up:false,paused:false,carrier,changed:new Set(),heard() {},found() {}};
  line.client = torClient(torNetwork,carrier,ready => {
    line.up = ready;
    line.paused = false;
    for (const hears of line.changed) hears(ready);
  },(kind,id,data) => {
    if (kind === 6) return line.found(kind,id,data);
    if (!line.invite?.receive(kind,id,data)) line.heard(kind,id,data);
  }, paused => {
    line.paused = paused;
    line.onPause?.();
    line.desktopAvailability?.();
  });
  return line;
}

// Only the receiving tab has a caller-only link. While the user saves the
// verified ticket, retain its entry connection without any pairing callbacks.
// Replacing the preview, leaving the page or losing the link ends the hold.
let pendingTor;
function discardTor() {
  const pending = pendingTor;
  if (!pending) return;
  pendingTor = null;
  clearTimeout(pending.timer);
  pending.line.client.end();
}
function holdTor(line,ticket) {
  discardTor();
  const drop = () => { if (pendingTor?.line === line) discardTor(); };
  line.changed.add(drop);
  line.onPause = drop;
  pendingTor = {line,ticket,start:performance.now(),timer:setTimeout(drop,120000)};
}
function takeTor(ticket) {
  if (!pendingTor) return;
  const {line,ticket:expected,start,timer} = pendingTor;
  pendingTor = null;
  clearTimeout(timer);
  line.changed.clear();
  line.onPause = null;
  const elapsed = BigInt(Math.ceil(performance.now()-start));
  if (!torLine && !stopped && line.up && !line.paused && line.client.takePair(ticket === expected,elapsed)) torLine = line;
  else line.client.end();
}
function torOpen(changed) {
  torLine ??= newTorLine(snowflake(torNetwork,globalThis.RTCPeerConnection));
  torLine.changed.add(changed);
  return torLine;
}
function torEnd() {
  const line = torLine;
  torLine = null;
  line?.desktopAvailability?.();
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

// One stream per part. Only the pinned onion sees the fixed request. Blood
// validates the v3 address in tor_connect and the mirror's canonical framing.
function torReleaseReader(ask) {
  let active;
  // tor_close removes the connection synchronously. Its already queued
  // events may still run this turn, including Pending after the last Data.
  const closing = new Set();
  function read(address,name,most,signal) {
    return new Promise((resolve,reject) => {
      const limit = name === "desktop.txt" ? 2048 : 64 << 20;
      if (active || signal?.aborted || stopped || !releaseSite?.onion || address !== releaseSite.onion ||
          !/^[a-z2-7]{56}\.onion$/.test(address) || !["desktop.txt","desktop.wasm","desktop.assets"].includes(name) ||
          !Number.isSafeInteger(most) || most <= 0 || most > limit) throw Error("Invalid Tor release request");
      const id = ask("tor_connect",utf8.encode(address),PORT,BigInt(Date.now()));
      if (!id) throw new DOMException("Tor unavailable","NetworkError");
      const header = new Uint8Array(128);
      let used = 0, body, offset = 0, sent = false;
      const timeout = setTimeout(interrupt,180000);
      active = {id,receive,cancel};
      signal?.addEventListener("abort",cancel,{once:true});
      function cancel() { finish("AbortError"); }
      function interrupt() { finish("NetworkError"); }
      function finish(error) {
        if (active?.id !== id) return;
        active = null;
        clearTimeout(timeout);
        signal?.removeEventListener("abort",cancel);
        closing.add(id);
        ask("tor_close",id);
        queueMicrotask(() => closing.delete(id));
        if (error) reject(new DOMException("Tor release read failed",error));
        else resolve(body);
      }
      function receive(kind,data) {
        if (stopped || signal?.aborted) return cancel();
        if (kind === 7) return;
        if (kind === 1 && !sent) {
          sent = true;
          const request = "GET /"+name+" HTTP/1.0\r\nHost: "+address+"\r\nConnection: close\r\n\r\n";
          if (!ask("tor_send",id,utf8.encode(request))) interrupt();
          return;
        }
        if (kind === 3) return body && offset === body.length ? finish() : interrupt();
        if (kind === 4) return interrupt();
        if (kind !== 2 || !sent) return finish("DataError");
        let i = 0;
        while (!body && i < data.length) {
          header[used++] = data[i++];
          if (used >= 4 && header[used-4] === 13 && header[used-3] === 10 &&
              header[used-2] === 13 && header[used-1] === 10) {
            const size = call("app_native_onion_size",header.subarray(0,used),most);
            if (!size || size > most) return finish("DataError");
            body = new Uint8Array(size);
          } else if (used === header.length) return finish("DataError");
        }
        if (!body) return;
        if (data.length - i > body.length - offset) return finish("DataError");
        body.set(data.subarray(i),offset);
        offset += data.length - i;
      }
    });
  }
  return {
    read,
    cancel() { active?.cancel(); },
    receive(kind,id,data) {
      // Found is indexed by hosted address, not connection.
      if (kind === 6) return false;
      if (active?.id !== id) return closing.has(id);
      try { active.receive(kind,data); } catch { active?.cancel(); }
      return true;
    }
  };
}

// Runs the Blood Tor client in this tab over a carrier, and knows no other way out. web/reconnect.blood
// decides when to try again. A lost carrier ends every connection. The caller decides what to send again.
function torClient(config, carrier, changed, heard, paused) {
  const now = () => BigInt(Date.now());
  const dialer = call("app_dialer_open");
  let current = null, live = null, timer, ended = false;
  let stage = "";
  function step(what, n = 0) {
    if (stopped) return live?.drop();
    clearTimeout(timer);
    const entropy = crypto.getRandomValues(new Uint32Array(1))[0];
    const wait = call("app_dialer",dialer,what,n,BigInt(Math.ceil(performance.now())),entropy);
    // Refused, so field 30 still has the order of an earlier call.
    if (wait === false || stopped) return live?.drop();
    if (wait >= 0) timer = setTimeout(step,wait,0);
    const [order,which] = decoded(30).split(" ");
    if (order) stage = order;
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
    let tor, handle, snapshot, generation, gone = false;
    const profile = vault;
    // Disk and the volunteer race. Deliver the result once both the client and
    // the read are ready. Blood ignores it once directory requests are decided.
    let savedRelays;
    if (profile) loadRelayRecord(profile).catch(() => empty).then(data => {
      if (gone || stopped || profile !== vault) return;
      if (handle) invoke("tor_prepare_relays",handle,data ?? empty);
      else savedRelays = data ?? empty;
    });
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
    const releases = torReleaseReader((...args) => self.ask(...args));
    function event(kind,id,data) {
      if (gone) return;
      if (kind === 8) return saveRelayRecord(profile,data).catch(() => {});
      if (kind === 0) return step(2,n);
      if (kind === 4 && !id) return lost();
      if (!releases.receive(kind,id,data)) heard(kind,id,data);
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
          // Only tor_circuits replies synchronously. Never forward it to a peer or storage.
          if (k === 9) { snapshot = JSON.parse(text.decode(bytes(p,size))); return; }
          const data = bytes(p,size).slice();
          queueMicrotask(() => event(k,i,data));
        }
      };
      const loading = embeddedModule("tor");
      generation = modules.get("tor");
      tor = (await WebAssembly.instantiate(await loading,{env:imports})).exports;
      if (gone) return;
      tor.__wasm_call_ctors?.();
      handle = invoke("tor_start",utf8.encode(config),random(32),now());
      if (!handle) return lost();
      if (savedRelays) invoke("tor_prepare_relays",handle,savedRelays);
      savedRelays = undefined;
    }
    const link = carrier({
      opened: () => { if (!gone) step(1,n); },
      // The relay speaks only after the client does.
      bytes: data => { if (gone) return; if (!handle || !invoke("tor_receive",handle,data,now())) lost(); },
      pause: () => { releases.cancel(); if (handle && !gone) invoke("tor_adrift",handle); if (usable()) paused(true); },
      resume: () => {
        if (gone) return;
        if (!handle || !invoke("tor_replace",handle)) return lost();
        if (usable()) paused(false);
      },
      lost
    });
    const self = {
      lost,
      readRelease:releases.read,
      refresh() {
        if (generation && generation !== modules.get("tor")) lost();
      },
      start: () => { start().catch(lost); },
      tick() { if (gone) return; link.tick(); if (handle && !gone && !invoke("tor_receive",handle,empty,now())) lost(); },
      drop() {
        if (gone) return;
        gone = true;
        releases.cancel();
        if (current === self) current = null;
        link.close();
      },
      circuits() {
        if (!usable()) return [];
        // A missing or unreadable diagnostic must never tell the dialer the link failed.
        try { tor.tor_circuits?.(handle); return snapshot ?? []; }
        catch { return []; }
        finally { snapshot = undefined; }
      },
      ask: (name, ...args) => usable() ? invoke(name,handle,...args) : 0
    };
    return self;
  }
  step(0);
  const rest = everySecond(() => {
    step(0);
    // Pairing owns its transport through receipt or cancellation. A held
    // caller may also become the profile line after the upgrade.
    if (torLine?.client === client && !torLine.invite) live?.refresh();
    live?.tick();
    if (stopped) rest();
    else heard(0);
  });
  const ask = (...args) => current?.ask(...args) || 0;
  const client = {
    async readRelease(...args) {
      if (!current || torLine?.client !== client || torLine.paused || torLine.invite) throw Error("Tor unavailable");
      return current.readRelease(...args);
    },
    refresh: () => live?.refresh(),
    circuits: () => current?.circuits() ?? [],
    get stage() {
      if (ended || current) return "";
      if (stage === "drop") return "Waiting before the next attempt";
      return stage === "start" ? "Starting Tor through the volunteer" : "Looking for a Snowflake volunteer";
    },
    get canRetry() { return !ended && !current && (stage === "dial" || stage === "start"); },
    retry() {
      // Report the active attempt lost. Blood closes it once and schedules the usual backoff.
      if (this.canRetry) live?.lost();
    },
    // Returns the number of the hosted address. The other calls take it. 0n: it is not hosted.
    host: (seed, factor, callers, saved, at) => ask("tor_host",seed,factor,PORT,callers,saved,at) || 0n,
    callers: (address, keys) => ask("tor_callers",address,keys),
    // Returns the line, or 0n when nothing can be dialed now.
    dial: (address, key, factor) => ask("tor_dial",address,key,factor,PORT,now()) || 0n,
    invite: (seed,factor,caller) => ask("tor_invite",seed,factor,caller,PORT,now()) || 0n,
    endInvite: address => ask("tor_end_invite",address),
    pair: (seed,key,factor) => ask("tor_pair",seed,key,factor,PORT,now()) || 0n,
    finishPair: line => !!ask("tor_finish_pair",line,now()),
    takePair: (same,elapsed) => !!ask("tor_take_pair",Number(same),elapsed,now()),
    send: (line, bytes) => !!ask("tor_send",line,bytes),
    pause: (line, on) => ask("tor_pause",line,on),
    close: line => ask("tor_close",line),
    end() {
      ended = true;
      rest();
      step(4);
    }
  };
  return client;
}
