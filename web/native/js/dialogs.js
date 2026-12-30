// The browser's part of the dialogs: clipboard, QR codes, unlock keys, meetings and direct connections. It carries
// out what web/native/dialogs.blood asks and reports what happened. It decides nothing, draws nothing and keeps no
// secret longer than its meeting.
//
// `page` is one open community:
//   copy(text)                               Promise. Rejects if the browser refused.
//   qr(text)                                 {size, dark(x,y)}
//   addMember(name)                          Promise of the member's number, once it is saved.
//   invitation(slot)                         {code, level} or nothing. The level is that of `app_invite_links`.
//   ticket()                                 The profile for another device, as bytes, or nothing.
//   preview(code)                            {community, name}. Throws words for the person.
//   add(tag, text, name)                     Promise. `tag` is create or accept.
//   addKey(signal, tell), removeKey()        Promises of how many keys open the profile now. `tell` hears the steps of `askKey`,
//                                            and "Saving" once the key is there. After that `signal` changes nothing.
//   transport(session,tor,seed,remote,factor,open,receive)   `pairTransport` for the member's side. Without Tor it
//                                            gives the session `shown()` and `direct()`.
//   box(secret,scope,side,signal,hear,failed,{reach})        `signalBox`.
//   links                                    `directLinks` below, or null in a Tor community.
//   listings()                               The saved public listings, as text.
//   saveListing(key,text), forgetListing(key)
// `answer` and `nativeOrders` are described in web/native/README.md.
function dialogOrders(page) {
  const bytes = words => words ? Uint8Array.fromBase64(words) : new Uint8Array();
  // Only what the page threw for the person. The browser's own errors can quote what was pasted, and these words are
  // announced.
  const wordsOf = error => error?.name === "Error" && error.message || "That did not work. Try again.";
  const meetings = new Map(), lives = new Map();
  let beat, keyRequest;

  // One meeting with a friend or a device. `answer` stays open until it ends.
  function meet(order, answer) {
    const control = new AbortController(), {signal} = control;
    const start = performance.now(), wall = Date.now();
    const more = (what, rest = {}) => { if (!signal.aborted) answer.more({what,...rest}); };
    const questions = new Map();
    let asked = 0, write;
    const ask = (what, tag, text) => new Promise((resolve, reject) => {
      questions.set(++asked,{resolve,reject});
      more(what,{tag,text,slot:asked});
    });
    const session = {
      control, friend: order.name === "friend",
      active: () => !signal.aborted && !answer.over(),
      // Sleep can stop one clock, and the person can turn back the other.
      left: () => Math.max(0,Math.ceil(order.slot-Math.max(performance.now()-start,Date.now()-wall))),
      note: words => more("meet-note",{text:words}),
      // A reason is words of web/introduction.blood. Anything else that was thrown is none.
      fail(why) { more("meet-lost",{text:typeof why === "string" ? why : ""}); control.abort(); },
      // The addresses in a description leave only as Blood sealed them.
      cover: {seal: (kind, words) => ask("meet-cover",kind,words), open: (kind, words) => ask("meet-uncover",kind,words)},
    };
    signal.addEventListener("abort",() => {
      meetings.delete(order.run);
      for (const {reject} of questions.values()) reject(Error());
      answer({what:"meet-over"});
    },{once:true});
    meetings.set(order.run,{
      stop: late => late ? setTimeout(() => control.abort(),1500) : control.abort(),
      say(text) {
        try { for (let i=0;i<text.length;i+=16384) write(text.slice(i,i+16384)); }
        catch { session.fail(); }
      },
      async wrap({text,name,tag}) {
        const raw = bytes(tag);
        try {
          const key = await crypto.subtle.importKey("spki",bytes(text),{name:"RSA-OAEP",hash:"SHA-256"},false,["encrypt"]);
          if (key.algorithm.modulusLength !== 3072) throw Error();
          const sealed = await crypto.subtle.encrypt({name:"RSA-OAEP",label:new TextEncoder().encode(name)},key,raw);
          more("meet-wrapped",{text:new Uint8Array(sealed).toBase64()});
        } catch { session.fail(); } finally { raw.fill(0); }
      },
      // Blood says when the words or the code are on screen. An agreement before that counts for nothing.
      shown() {
        try { session.shown(); } catch { session.fail(); }
      },
      async direct() {
        try {
          await session.direct();
          more("meet-direct");
        } catch { session.fail(); }
      },
      covered({slot,on,text}) {
        const question = questions.get(slot);
        questions.delete(slot);
        if (on) question?.resolve(text); else question?.reject(Error());
      },
    });
    const [seed,remote,factor] = order.text.split(".").map(bytes);
    const open = send => {
      if (write || !session.active()) return session.fail();
      write = send;
      more("meet-open");
    };
    const receive = chunk => typeof chunk === "string" && chunk.length <= 16384 ? more("meet-heard",{text:chunk}) : session.fail();
    Promise.resolve().then(() => page.transport(session,order.tag === "tor",seed,remote,factor,open,receive)).catch(session.fail);
  }

  // A live link: the sender's page answers whoever has the capability, for as long as the invite is on screen.
  function live(order, answer) {
    const control = new AbortController(), {signal} = control;
    const capability = crypto.getRandomValues(new Uint8Array(32));
    const end = what => {
      if (signal.aborted) return;
      lives.delete(order.run);
      control.abort();
      answer({what});
    };
    const line = {stop: () => end("live-over"), say: () => {}};
    lives.set(order.run,line);
    page.box(capability,"live-invite",1,signal,request => {
      if (!signal.aborted) answer.more({what:"live-asked",text:String(request?.challenge ?? "").slice(0,64)});
    },() => end("live-lost"),{reach:on => { if (!signal.aborted) answer.more({what:"live-reach",on}); }}).then(send => {
      if (signal.aborted) return;
      line.say = text => send(JSON.parse(text)).catch(() => end("live-lost"));
      answer.more({what:"live",text:capability.toHex()});
    },() => end("live-lost"));
  }

  function play(order, answer) {
    clearInterval(beat);
    beat = null;
    if (!order.on) return answer({what:"still"});
    const timer = beat = setInterval(() => {
      // Another `play` has its own timer.
      if (answer.over()) return clearInterval(timer);
      answer.more({what:"beat"});
    },500);
  }

  // Waits for `work`, and says why it failed.
  const settle = (work, answer, done) => work().then(value => answer(done(value)),error => answer({what:"refused",text:wordsOf(error)}));

  const acts = {
    copy(order, answer) {
      // The clipboard needs the press that is still being handled.
      Promise.resolve(page.copy(order.text)).then(() => answer({what:"copied",tag:order.tag,on:true}),() => answer({what:"copied",tag:order.tag}));
    },
    matrix(order, answer) {
      let code;
      try { code = page.qr(order.text); } catch { return answer({what:"matrix",tag:order.tag,slot:order.slot}); }
      let dark = "";
      for (let y=0;y<code.size;y++) for (let x=0;x<code.size;x++) dark += code.dark(x,y) ? "1" : "0";
      answer({what:"matrix",tag:order.tag,slot:order.slot,name:String(code.size),text:dark});
    },
    play,
    member: (order, answer) => settle(async () => page.addMember(order.name),answer,slot => ({what:"added",slot})),
    invitation(order, answer) {
      const invite = page.invitation(order.slot);
      answer({what:"invitation",slot:order.slot,text:invite?.code ?? "",name:String(invite?.level ?? 0)});
    },
    goods(order, answer) {
      if (order.tag === "invite") return answer({what:"goods",text:page.invitation(order.slot)?.code ?? ""});
      const ticket = page.ticket();
      answer({what:"goods",text:ticket?.toBase64() ?? ""});
      ticket?.fill(0);
    },
    live,
    "live-say"(order, answer) { lives.get(order.run)?.say(order.text); answer({what:"said"}); },
    "live-stop"(order, answer) { lives.get(order.run)?.stop(); answer({what:"said"}); },
    meet,
    "meet-say"(order, answer) { meetings.get(order.run)?.say(order.text); answer({what:"said"}); },
    "meet-wrap"(order, answer) { meetings.get(order.run)?.wrap(order); answer({what:"said"}); },
    "meet-shown"(order, answer) { meetings.get(order.run)?.shown(); answer({what:"said"}); },
    "meet-direct"(order, answer) { meetings.get(order.run)?.direct(); answer({what:"said"}); },
    "meet-covered"(order, answer) { meetings.get(order.run)?.covered(order); answer({what:"said"}); },
    "meet-stop"(order, answer) { meetings.get(order.run)?.stop(order.on); answer({what:"said"}); },
    // The browser asks for a key only during the press.
    "key-add"(_order, answer) {
      keyRequest = new AbortController();
      settle(() => page.addKey(keyRequest.signal,step => answer.more({what:"key-" + step.toLowerCase()})),answer,slot => ({what:"keys",slot}));
    },
    "key-leave"(_order, answer) { keyRequest?.abort(); answer({what:"said"}); },
    "key-remove": (_order, answer) => settle(() => page.removeKey(),answer,slot => ({what:"keys",slot})),
    "add-look"(order, answer) {
      try {
        const {community,name} = page.preview(order.text);
        answer({what:"add-seen",tag:order.text,text:community,name});
      } catch (error) { answer({what:"add-unseen",tag:order.text,text:wordsOf(error)}); }
    },
    add: (order, answer) => settle(async () => page.add(order.tag,order.text,order.name),answer,() => ({what:"add-done"})),
    "listing-save"(order, answer) { page.saveListing(order.name,order.text); answer({what:"said"}); },
    "listing-forget"(order, answer) { page.forgetListing(order.name); answer({what:"said"}); },
    // Stays open as long as the community.
    "link-watch"(_order, answer) {
      for (const text of page.listings()) answer.more({what:"listing",text});
      page.links?.watch(news => { if (!answer.over()) answer.more(news); });
    },
  };

  return (order, plain) => {
    // Every answer brings the number of its attempt back.
    const answer = news => plain({...news,run:order.run});
    answer.more = news => plain.more({...news,run:order.run});
    answer.over = () => plain.over();
    if (Object.hasOwn(acts,order.act)) return acts[order.act](order,answer);
    if (!order.act.startsWith("link-") || !page.links) return answer({what:"said"});
    page.links.order(order,answer);
  };
}

// Direct connections of one Standard community, without the panel. `communityLink` gets `send` and `show` from it as it
// does from `devices` in web/static/link.js, and Blood gives the orders. `page`:
//   workspace, at                  The community's key as text, and its membership.
//   receive(packet, respond)       What a device sent.
//   stun()                         The address of the STUN server.
//   introduction(slot)             {key, identity, first, wait} for `introduce`, or nothing if Blood refuses that member.
//   introduce                      The function in web/static/introduction.js.
//   relayAction(mode,links,hop,size,left,frames)
//   remembered(), remember(bytes), forget()      33 bytes: the member's number and identity.
//   stopped()
function directLinks(page) {
  const peers = new Set(), links = new Set(), active = new Map(), attempts = new Map();
  const same = (a, b) => a.length === b.length && a.every((v,i) => v === b[i]);
  // Belongs to the attempt that Blood counts now.
  let say = () => {}, allowed = false, pendingOffer;
  let relay = 0, forwarded = 0, windowEnd = 0, left = 0, frames = 0;
  const report = () => say({what:"link-open",slot:links.size});
  const said = text => say({what:"link-said",text});

  function inbound(packet, source) {
    const now = performance.now();
    if (now >= windowEnd) {
      windowEnd = now + 60000;
      left = 8*1024*1024;
      frames = 256;
    }
    const action = page.relayAction(relay,links.size,packet.hop,packet.bytes.length,left,frames);
    if (action === 1) page.receive(packet,reply => { if (!packet.hop || relay === 1) source(reply,packet.hop ? 1 : 0); });
    else if (action === 2 && links.has(source)) {
      left -= packet.bytes.length;
      frames--;
      for (const target of links) if (target !== source && target(packet,2)) forwarded++;
      say({what:"link-forwarded",slot:forwarded});
    }
  }
  function attach(dc, connected, lost) {
    dc.binaryType = "arraybuffer";
    let frame, offset;
    function send({id,reply,bytes,rev},hop = 0) {
      if (dc.readyState !== "open" || dc.bufferedAmount > 8*1024*1024) return;
      try {
        dc.send(JSON.stringify({id,reply:!!reply,length:bytes.length,rev,hop}));
        for (let i=0;i<bytes.length;i+=16384) dc.send(bytes.subarray(i,i+16384));
        return true;
      } catch { dc.close(); }
    }
    // Any change to the set of connections ends the relay.
    dc.onopen = () => {
      // Chrome can report one channel open twice. The second time the introduction is over, and would close it.
      if (links.has(send)) return;
      if (!allowed || page.stopped()) return dc.close();
      connected?.();
      links.add(send);
      relay = 0;
      report();
    };
    dc.onclose = () => {
      if (links.delete(send)) { relay = 0; report(); }
      lost?.();
    };
    dc.onmessage = ({data}) => {
      if (!allowed || page.stopped()) return dc.close();
      try {
        if (!frame) {
          if (typeof data !== "string" || data.length > 256) return dc.close();
          const {id,reply,length,rev,hop = 0} = JSON.parse(data);
          if (![0,1,2].includes(hop) || (hop && length > 262144) || typeof reply !== "boolean" || typeof id !== "string" ||
              id.length !== 36 || !Number.isInteger(length) || length < 1 || length > 5242880) return dc.close();
          frame = {id,reply,rev,hop,bytes:new Uint8Array(length)};
          offset = 0;
        } else {
          if (!(data instanceof ArrayBuffer) || !data.byteLength || data.byteLength > 16384) return dc.close();
          frame.bytes.set(new Uint8Array(data),offset);
          offset += data.byteLength;
          if (offset === frame.bytes.length) {
            const whole = frame;
            frame = null;
            inbound(whole,send);
          }
        }
      } catch { dc.close(); }
    };
  }
  function connection(route, gathered, connected, lost) {
    if (peers.size >= 7) throw Error();
    const pc = new RTCPeerConnection({iceServers:route === 2 ? [{urls:page.stun()}] : []});
    peers.add(pc);
    pc.ondatachannel = ({channel}) => {
      if (channel.label !== page.workspace || channel.id > 1) return channel.close();
      attach(channel,connected,lost);
    };
    pc.oniceconnectionstatechange = () => {
      if (peers.has(pc) && pc.iceConnectionState === "failed" && !links.size)
        said("Direct connection failed. Disconnect and try again on another network.");
    };
    pc.onicecandidate = event => {
      if (event.candidate || !peers.has(pc)) return;
      const description = pc.localDescription;
      if (gathered) return gathered(description);
      say({what:"link-mine",text:JSON.stringify({workspace:page.workspace,description})});
      if (route === 2 && !description.sdp.includes(" typ srflx "))
        said("No public address found. Try another network or pair on the same Wi-Fi.");
    };
    return pc;
  }
  function drop(pc) {
    peers.delete(pc);
    pc?.close();
  }
  async function byHand(route, offer, text) {
    const own = say;
    try {
      if (offer) {
        pendingOffer = connection(route);
        attach(pendingOffer.createDataChannel(page.workspace));
        await pendingOffer.setLocalDescription(await pendingOffer.createOffer());
        return;
      }
      const code = JSON.parse(text);
      if (code.workspace !== page.workspace) throw Error();
      if (code.description.type === "offer") {
        const pc = connection(route);
        await pc.setRemoteDescription(code.description);
        await pc.setLocalDescription(await pc.createAnswer());
      } else {
        if (code.description.type !== "answer") throw Error();
        await pendingOffer.setRemoteDescription(code.description);
        pendingOffer = null;
      }
      if (say === own) say({what:"link-applied"});
    } catch { if (say === own) said("Cannot pair. Check that both sides opened the same community and pasted the whole code."); }
  }
  // `again` is a member from before. Their key must still be the saved one.
  function reach(slot, again) {
    const found = page.introduction(slot), old = page.remembered();
    if (again && found && !(old && old[0] === slot && same(old.subarray(1),found.identity))) {
      page.forget();
      say({what:"link-remembered",slot:0});
      return say({what:"link-failed",slot});
    }
    if (!found || attempts.has(slot)) return say({what:"link-failed",slot});
    const control = new AbortController(), own = say;
    const start = performance.now(), wall = Date.now();
    let pc, last = "";
    const finish = () => {
      if (control.signal.aborted) return;
      attempts.delete(slot);
      control.abort();
      drop(pc);
      own({what:"link-failed",slot,text:/^Could not/.test(last) ? last : ""});
    };
    attempts.set(slot,() => { control.abort(); attempts.delete(slot); drop(pc); });
    const meeting = page.introduce(found.key,page.workspace,found.first,control,{
      // Two members have a key that only they know, so there is nothing to compare first.
      known: true,
      left: () => Math.max(0,Math.ceil(found.wait-Math.max(performance.now()-start,Date.now()-wall))),
      fail: finish,
      note(words) { if (words !== last) own({what:"link-said",text:last = words}); },
      make(ready) {
        // The other member started over, and the first connection is closed.
        peers.delete(pc);
        return pc = connection(2,ready,() => {
          if (control.signal.aborted) return drop(pc);
          meeting.connected();
          attempts.delete(slot);
          control.abort();
          active.set(slot,{pc,identity:found.identity});
          own({what:"link-active",slot,on:true});
        },() => {
          if (active.get(slot)?.pc !== pc) return;
          active.delete(slot);
          drop(pc);
          own({what:"link-active",slot});
        });
      },
    });
    meeting.agree();
  }
  function pause() {
    for (const cancel of [...attempts.values()]) cancel();
    relay = 0;
  }
  function end() {
    // First, so that closing says nothing about the next attempt.
    say = () => {};
    allowed = false;
    pause();
    active.clear();
    for (const pc of [...peers]) drop(pc);
    links.clear();
    pendingOffer = null;
  }
  const acts = {
    "link-reach": ({slot,on}) => reach(slot,on),
    "link-offer": ({slot}) => byHand(slot,true),
    "link-apply": ({slot,text}) => byHand(slot,false,text),
    "link-relay"({slot}) { relay = links.size === slot ? slot : 0; forwarded = 0; },
    "link-remember"({slot}) {
      const known = active.get(slot);
      if (!known) return;
      page.remember(Uint8Array.of(slot,...known.identity));
      say({what:"link-remembered",slot});
    },
    "link-forget"({slot}) { page.forget(); attempts.get(slot)?.(); },
    "link-pause": pause,
    "link-end"({on}) { if (!on) page.forget(); end(); },
  };
  let line;
  return {
    // Sends to every device, or only to the helper.
    send(packet) {
      if (relay === 1 && packet.bytes.length > 262144) return;
      for (const send of links) send(packet,relay === 1 ? 1 : 0);
    },
    end,
    watch(hear) {
      const old = page.remembered();
      if (old) hear({what:"link-remembered",slot:old[0]});
    },
    order(order, answer) {
      const ends = order.act === "link-end" || order.act === "link-forget" || order.act === "link-pause";
      // The first order after the ticks opens the line for all that follows, until the connections end.
      if (!ends && line !== order.run) {
        line = order.run;
        allowed = true;
        say = news => { if (!answer.over()) answer.more(news); };
        acts[order.act]?.(order);
        return;
      }
      acts[order.act]?.(order);
      answer({what:"said"});
    },
  };
}

if (typeof module === "object") module.exports = {dialogOrders,directLinks};
