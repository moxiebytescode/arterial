// An ephemeral, non-retained MQTT mailbox. Only encrypted introductions go here.
async function signalBox(secret, scope, side, signal, receive, failed) {
  const material = await crypto.subtle.importKey("raw",secret,"HKDF",false,["deriveBits"]);
  const derive = async name => new Uint8Array(await crypto.subtle.deriveBits({
    name:"HKDF",hash:"SHA-256",salt:utf8.encode(scope),info:utf8.encode(name)
  },material,256));
  const key = await crypto.subtle.importKey("raw",await derive("messages"),"AES-GCM",false,["encrypt","decrypt"]);
  const topic = "arterial/v1/" + (await derive("address")).toHex() + "/";
  const from = topic + side, to = topic + (3-side);
  if (signal.aborted || !introductionBroker || torLine || front?.tor || stopped) throw Error();
  const client = new Paho.Client(introductionBroker,crypto.randomUUID().slice(0,22));
  const close = () => { try { client.disconnect(); } catch {} };
  signal.addEventListener("abort",close,{once:true});
  client.onConnectionLost = () => { if (!signal.aborted) failed(); };
  let busy = false;
  client.onMessageArrived = async msg => {
    if (busy || signal.aborted || stopped || msg.retained || msg.destinationName !== to) return;
    busy = true;
    try {
      const data = new Uint8Array(msg.payloadBytes);
      if (data.length < 29 || data.length > 262144) return;
      const plain = await crypto.subtle.decrypt({name:"AES-GCM",iv:data.slice(0,12),additionalData:utf8.encode(to)},key,data.subarray(12));
      const value = JSON.parse(text.decode(plain));
      if (!signal.aborted && !stopped) await receive(value);
    } catch {} finally { busy = false; }
  };
  await new Promise((resolve,reject) => {
    signal.addEventListener("abort",() => reject(Error()),{once:true});
    client.connect({timeout:10,cleanSession:true,mqttVersion:4,onFailure:reject,onSuccess() {
      if (signal.aborted) return close();
      client.subscribe(to,{timeout:8,onSuccess:resolve,onFailure:reject});
    }});
  });
  return async value => {
    if (signal.aborted || stopped) return;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const sealed = await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:utf8.encode(from)},key,utf8.encode(JSON.stringify(value)));
    if (signal.aborted || stopped) return;
    const data = new Uint8Array(12+sealed.byteLength);
    data.set(iv);
    data.set(new Uint8Array(sealed),12);
    client.send(from,data,0,false);
  };
}

// Bind both SDP descriptions to this attempt. Old offers cannot answer a new challenge.
async function introduce(key,workspace,role,control,make,fail) {
  const {signal} = control;
  const nonce = crypto.randomUUID();
  let remote, pc, local, send, applying = false;
  const publish = () => send({nonce,echo:remote,description:local}).catch(fail);
  async function receive(message) {
    if (typeof message?.nonce !== "string" || message.nonce.length !== 36 || applying || !send) return;
    if (message.echo && message.echo !== nonce) return;
    if (!remote || !pc) remote = message.nonce;
    if (remote !== message.nonce || message.echo !== nonce) return;
    const desc = message.description;
    if (desc && (typeof desc.sdp !== "string" || desc.sdp.length > 32768)) return;
    try {
      if (!pc) {
        if (role === 2 && desc?.type !== "offer") return;
        pc = make(description => { local = description; publish(); });
        if (role === 1) {
          pc.ondatachannel({channel:pc.createDataChannel(workspace)});
          await pc.setLocalDescription(await pc.createOffer());
        } else {
          await pc.setRemoteDescription(desc);
          await pc.setLocalDescription(await pc.createAnswer());
        }
      } else if (role === 1 && local && desc?.type === "answer") {
        applying = true;
        await pc.setRemoteDescription(desc);
      }
    } catch { if (!signal.aborted) fail(); }
  }
  send = await signalBox(key,"pair/"+workspace,role,signal,receive,fail);
  if (signal.aborted) return;
  const timer = setInterval(publish,1500);
  signal.addEventListener("abort",() => clearInterval(timer),{once:true});
  publish();
}
