// Carries one community's packets over Tor. Members and mailboxes all dial out to the same onion
// address. The exchange there learns two room numbers, sizes and times. Names, rosters and signed
// requests stay inside AES-GCM under a key that only the community's own record contains.
const torNetwork = $("network") ? text.decode(asBytes($("network").textContent)) : "";
// The one address a Tor community dials. A page on HTTPS reaches the forwarder through its own host.
const torForwarder = torNetwork.match(/^forwarder (127\.0\.0\.1:\d+)$/m)?.[1] ?? "127.0.0.1:17800";
const torEndpoint = () => location.protocol === "https:" ? "wss://" + location.host + "/tor" : "ws://" + torForwarder + "/";

// The tab has one Tor client. The first page starts it before a profile exists, and every community of the profile then uses it.
let torLine = null;
function torOpen(changed) {
  if (!torLine) {
    const line = torLine = {up:false,heard:new Set()};
    line.client = torClient(torNetwork,forwarder(torEndpoint()),ready => {
      line.up = ready;
      for (const hears of line.heard) hears(ready);
    });
  }
  torLine.heard.add(changed);
  return torLine;
}
function torEnd() {
  const line = torLine;
  torLine = null;
  line?.client.end();
}

function torBus(record, receive, changed) {
  const lanes = [0,1].map(n => ({n, conn:null, joined:false}));
  let client, key, up = false, closed = false;
  // Small packets and large ones have a connection each.
  const report = () => changed(...lanes.map(l => l.joined));
  async function start() {
    const material = await crypto.subtle.importKey("raw",record.slice(32),"HKDF",false,["deriveKey","deriveBits"]);
    const use = info => ({name:"HKDF",hash:"SHA-256",salt:empty,info:utf8.encode("Arterial exchange v1/" + info)});
    key = await crypto.subtle.deriveKey(use("packets"),material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
    for (const lane of lanes) lane.room = new Uint8Array(await crypto.subtle.deriveBits(use("room/" + lane.n),material,256));
    if (stopped || closed) return;
    const changed = ready => {
      up = ready;
      if (ready) lanes.forEach(join);
      report();
    };
    const line = torOpen(changed);
    client = line.client;
    if (line.up) changed(true);
  }
  function join(lane) {
    if (!up || stopped || closed || lane.conn) return;
    let parts = [], have = 0, need = 8;
    const again = () => {
      if (lane.conn === conn) lane.conn = null;
      lane.joined = false;
      report();
      setTimeout(() => join(lane),2000 + random(1)[0] * 8);
    };
    const conn = lane.conn = client.connect(onionOf(torNetwork),80,{
      open() {
        const hello = new Uint8Array(44);
        hello.set(utf8.encode("arterial-x1"));
        // Every member can answer requests.
        hello[11] = 1;
        hello.set(lane.room,12);
        conn.send(hello);
      },
      data(bytes) {
        parts.push(bytes);
        have += bytes.length;
        while (have >= need) {
          const all = concat(parts,have);
          const head = new DataView(all.buffer,all.byteOffset);
          const size = head.getUint32(4);
          if (size > 5242880) { conn.close(); return again(); }
          need = 8 + size;
          parts = [all];
          if (have < need) break;
          const sender = head.getUint32(0);
          const sealed = all.slice(8,need);
          parts = [all.subarray(need)];
          have -= need;
          need = 8;
          if (sender) open(lane,sender,sealed);
          else if (!lane.joined) {
            lane.joined = true;
            report();
          }
        }
      },
      end: again
    });
    if (!conn) again();
  }
  const context = lane => ({name:"AES-GCM",additionalData:lane.room});
  async function open(lane, sender, sealed) {
    try {
      const plain = new Uint8Array(await crypto.subtle.decrypt({...context(lane),iv:sealed.subarray(0,12)},key,sealed.subarray(12)));
      const at = 2 + (plain[0] << 8 | plain[1]);
      const {id,reply,rev} = JSON.parse(text.decode(plain.subarray(2,at)));
      if (stopped || typeof id !== "string" || id.length !== 36) return;
      receive({id,reply:!!reply,rev,bytes:plain.slice(at)},packet => send(lane.n,sender,packet));
    } catch { /* Not sealed by a member of this community. */ }
  }
  async function send(n, target, {id,reply,rev,bytes}) {
    const lane = lanes[n];
    const conn = lane.conn;
    if (!lane.joined) return false;
    const head = utf8.encode(JSON.stringify({id,reply:!!reply,rev}));
    const plain = concat([new Uint8Array([head.length >> 8,head.length & 255]),head,bytes],2+head.length+bytes.length);
    const iv = random(12);
    const sealed = new Uint8Array(await crypto.subtle.encrypt({...context(lane),iv},key,plain));
    if (stopped || !lane.joined || lane.conn !== conn) return false;
    const frame = new Uint8Array(20 + sealed.length);
    const view = new DataView(frame.buffer);
    view.setUint32(0,target);
    view.setUint32(4,12 + sealed.length);
    frame.set(iv,8);
    frame.set(sealed,20);
    return conn.send(frame);
  }
  start().catch(crash);
  return {
    send,
    close() {
      closed = true;
      torEnd();
    }
  };
}
function concat(parts, length) {
  if (parts.length === 1) return parts[0];
  const out = new Uint8Array(length);
  let at = 0;
  for (const part of parts) { out.set(part,at); at += part.length; }
  return out;
}
