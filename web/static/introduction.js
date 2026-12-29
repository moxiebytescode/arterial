// Who introduces two people of a Standard community on this page, and what they read first. web/introduction_words.blood.
let introduced;
function introduction() {
  if (!introduced && call("app_introducer",utf8.encode(torNetwork),Number(!!introductionBroker)) !== false) introduced = JSON.parse(decoded(15));
  return introduced ?? {by:""};
}

// The browser part of each introducer. It carries sealed bytes between two pages that hold one secret, and may lose
// or repeat them. `derive(name)` gives 32 bytes that both know. `side` is 1 or 2. It ends with `signal`.
//   introducer(derive, side, signal, hear(bytes), failed, {again, reach(on)}) -> Promise of send(bytes)
// The promise waits until the other side can come. `reach` may tell later changes. `again`: the two may use this
// secret another time.
const rendezvous = {broker: brokerLine, onion: onionLine};

// An ephemeral, non-retained MQTT mailbox. Only in pages built with `web/bundle online`.
async function brokerLine(derive, side, signal, hear, failed) {
  const topic = "arterial/v1/" + (await derive("address")).toHex() + "/";
  if (signal.aborted) throw Error();
  const client = new Paho.Client(introductionBroker,crypto.randomUUID().slice(0,22));
  const close = () => { try { client.disconnect(); } catch {} };
  signal.addEventListener("abort",close,{once:true});
  client.onConnectionLost = () => { if (!signal.aborted) failed(); };
  client.onMessageArrived = msg => {
    if (!msg.retained && msg.destinationName === topic+(3-side)) hear(new Uint8Array(msg.payloadBytes));
  };
  await new Promise((resolve,reject) => {
    signal.addEventListener("abort",() => reject(Error()),{once:true});
    client.connect({timeout:10,cleanSession:true,mqttVersion:4,onFailure:reject,onSuccess() {
      if (signal.aborted) return close();
      client.subscribe(topic+(3-side),{timeout:8,onSuccess:resolve,onFailure:reject});
    }});
  });
  return data => client.send(topic+side,data,0,false);
}

// A Tor client of its own, which ends with the introduction. Side 1 hosts a temporary address that only side 2 can
// call. web/onion_line.blood decides when to host, call and send.
async function onionLine(derive, side, signal, hear, failed, {again, reach}) {
  const [host,caller,factor] = await Promise.all(["onion host","onion caller","onion factor"].map(derive));
  if (signal.aborted || !torKind()) throw Error();
  const line = newTorLine(snowflake(torNetwork,globalThis.RTCPeerConnection)), {client} = line;
  const address = pairingKey(host), guest = pairingKey(caller);
  const handle = call("app_onion_line_open",side === 1 ? guest : empty,Number(!again));
  let ready;
  function step(what, id = 0n, data = empty) {
    if (signal.aborted || stopped || call("app_onion_line",handle,what,BigInt(id),data,BigInt(Math.ceil(performance.now()))) === false) return;
    const orders = decoded(30).trim(), bytes = outputs[24]?.slice();
    for (const order of orders ? orders.split("\n") : []) {
      if (signal.aborted) return;
      const [act,which] = order.split(" ");
      if (act === "host") step(10,client.host(host,factor,guest,1n,0n));
      if (act === "invite") step(10,client.invite(host,factor,guest));
      if (act === "reach") { ready?.(); reach?.(which === "1"); }
      if (act === "dial") step(10,client.pair(caller,address,factor));
      if (act === "send") client.send(BigInt(which),bytes);
      if (act === "hang") client.close(BigInt(which));
      if (act === "heard") hear(bytes);
    }
  }
  line.heard = line.found = step;
  line.changed.add(up => step(8,up ? 1n : 0n));
  signal.addEventListener("abort",() => {
    client.end();
    call("app_onion_line_close",handle);
  },{once:true});
  await new Promise((resolve,reject) => {
    ready = resolve;
    signal.addEventListener("abort",() => reject(Error()),{once:true});
  });
  return data => step(9,0n,data);
}

// Seals what two pages say through the page's introducer. No other one is tried.
async function signalBox(secret, scope, side, signal, receive, failed, extra = {}) {
  const material = await crypto.subtle.importKey("raw",secret,"HKDF",false,["deriveBits"]);
  const derive = async name => new Uint8Array(await crypto.subtle.deriveBits({
    name:"HKDF",hash:"SHA-256",salt:utf8.encode(scope),info:utf8.encode(name)
  },material,256));
  const key = await crypto.subtle.importKey("raw",await derive("messages"),"AES-GCM",false,["encrypt","decrypt"]);
  const topic = "arterial/v1/" + (await derive("address")).toHex() + "/";
  const from = topic + side, to = topic + (3-side);
  const line = rendezvous[introduction().by];
  if (signal.aborted || !line || torLine || front?.tor || stopped) throw Error();
  let waiting = 0, reading = Promise.resolve();
  async function read(data) {
    try {
      if (signal.aborted || stopped) return;
      const plain = await crypto.subtle.decrypt({name:"AES-GCM",iv:data.slice(0,12),additionalData:utf8.encode(to)},key,data.subarray(12));
      const value = JSON.parse(text.decode(plain));
      if (!signal.aborted && !stopped) await receive(value);
    } catch {} finally { waiting--; }
  }
  const put = await line(derive,side,signal,data => {
    if (data.length < 29 || data.length > 262144 || waiting >= 8) return;
    waiting++;
    reading = reading.then(() => read(data));
  },failed,extra);
  return async value => {
    if (signal.aborted || stopped) return;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const sealed = await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:utf8.encode(from)},key,utf8.encode(JSON.stringify(value)));
    if (signal.aborted || stopped) return;
    const data = new Uint8Array(12+sealed.byteLength);
    data.set(iv);
    data.set(new Uint8Array(sealed),12);
    put(data);
  };
}

// Brings two pages to a direct connection. web/introduction.blood decides what is said, when an address may leave and
// when the introducer goes. `make(gathered)` makes the connection, `left()` is the time that remains, and `cover()`
// gives the key for the descriptions, once people compared one. `known`: the secret belongs to two members, who have
// nothing to compare. Otherwise `agree` counts only after `shown`. `note` gets the state in words, and `fail` the
// reason if there is one to give. After `control` ends this stays for up to three seconds, to tell the other side.
function introduce(secret, label, offers, control, {known = false, make, left, fail, note, met = () => {}, heard = () => {}, cover}) {
  const {signal} = control, line = new AbortController();
  const meeting = call("app_meeting_open",Number(!!offers),Number(known),utf8.encode(crypto.randomUUID()));
  let pc, send, over = false, turn = 0;
  const rest = everySecond(() => step(0));
  function quit() {
    over = true;
    rest();
    line.abort();
  }
  function step(what, words = "") {
    if (over) return;
    if (stopped || call("app_meeting",meeting,what,utf8.encode(words),left()) === false) return quit();
    const orders = JSON.parse(decoded(30));
    if (!signal.aborted) note?.(decoded(15));
    if (orders.some(({act}) => act === "end")) quit();
    for (const {act,text} of orders) {
      const at = turn;
      run(act,text).catch(() => {
        if (act === "say") step(6);
        else if (at === turn) step(7);
      });
    }
  }
  async function run(act, words) {
    if (act === "failed" && !signal.aborted) return fail(words);
    if (act === "say") return over ? 0 : send?.(words);
    // Someone who cancelled only says goodbye.
    if (over || signal.aborted) return;
    if (act === "drop") {
      turn++;
      return pc?.close();
    }
    // The other side may start over while the browser works on this.
    const at = turn, gone = () => over || signal.aborted || at !== turn;
    if (act === "met") return met();
    if (act === "text") return heard(words);
    const seal = await cover?.();
    const read = async kind => ({type:kind,sdp:seal ? await seal.open(kind,words) : words});
    if (act === "accept") {
      const answer = await read("answer");
      return gone() ? 0 : pc.setRemoteDescription(answer);
    }
    const offer = act === "answer" && await read("offer");
    if (gone()) return;
    pc = make(({sdp}) => Promise.resolve(seal ? seal.seal(act,sdp) : sdp).then(own => { if (!gone()) step(4,own); }).catch(() => { if (!gone()) step(7); }));
    const mine = pc;
    mine.addEventListener("connectionstatechange",() => {
      if (gone()) return;
      if (mine.connectionState === "connected") step(5);
      if (mine.connectionState === "failed") step(9);
    });
    if (offer) await mine.setRemoteDescription(offer);
    else mine.ondatachannel({channel:mine.createDataChannel(label)});
    await mine.setLocalDescription(offer ? await mine.createAnswer() : await mine.createOffer());
  }
  signal.addEventListener("abort",() => step(7),{once:true});
  signalBox(secret,"pair/"+label,offers ? 1 : 2,line.signal,words => { if (typeof words === "string") step(3,words); },() => step(6),{again:known})
    .then(put => { send = put; step(0); }).catch(() => step(7));
  return {agree:() => step(1),say:words => step(2,words),connected:() => step(5),shown:() => step(8)};
}
