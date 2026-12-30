// What the gate needs of a browser: saved profiles, key prompts, the camera, the clipboard and the way to another device.
// web/native/gate_host.blood reads invites and codes, and decides what a talk with somebody else says. Each order gets
// an `answer` of its own, see web/native/README.md.
{
  let made, talk = null, linked = null;
  const gate = () => made ??= call("app_gate_open");
  const network = () => utf8.encode(torNetwork);

  function forget() {
    talk?.leave();
    discardTor();
    linked = null;
  }
  let stopScanOnHide;
  addEventListener("pagehide",() => { stopScanOnHide?.(); forget(); });

  // An invite in the address lets people in, so it leaves the address and the history before anything else can fail. It is
  // nowhere but in memory then, and a page that stops has to say that a reload does not bring it back.
  // `invite` waits for `start`, once. `owed` lasts until a profile is saved or the person drops the invite.
  let invite = "", owed = false, started = false;
  function takeInvite() {
    const found = location.hash;
    if (stopped || !/^#(join$|join=|friend=|live=)/.test(found)) return "";
    history.replaceState(null,"",location.href.split("#")[0]);
    if (found !== "#join") owed = true;
    return found;
  }
  invite = takeInvite();
  // A link that is opened while the page is already here.
  addEventListener("hashchange",() => {
    const found = takeInvite();
    if (!found) return;
    if (!started) invite = found;
    else if (found !== "#join") {
      nativePasted(found);
      // The gate just dropped the invite before this one.
      owed = true;
    }
  });
  const end = stop;
  stop = (title,words) => end(title,owed ? words + " Your invite was not kept. After that, open the original invite link again." : words);

  // A talk with whoever holds the other end of a link. Blood says what, and this carries it.
  async function meet({link,name},answer) {
    forget();
    const clock = () => [BigInt(Math.ceil(performance.now())),BigInt(Date.now())];
    if (!call("app_guest_open",gate(),utf8.encode(link),utf8.encode(name),Number(introduction().by === "onion"),...clock(),random(16))) return;
    const label = decoded(15), keys = outputs[24].slice(), onion = keys.length === 96, live = label === "live-invite";
    const control = new AbortController(), {signal} = control;
    let secret, tor, line = 0n, send, meeting, agreed = false, told = false, reading = Promise.resolve();
    const self = talk = {leave: () => step(13),agree: () => step(14)};
    const over = () => signal.aborted || stopped;
    // The reason is for the person. Errors of the browser are not.
    const lost = why => step(12,0n,typeof why === "string" ? why : "");
    const rest = everySecond(() => step(!told && answer.over() ? 13 : 0));
    function end() {
      if (signal.aborted) return;
      control.abort();
      rest();
      if (talk === self) talk = null;
    }
    signal.addEventListener("abort",() => {
      if (!tor || tor.kept) return;
      // Ending the client tells nobody. The other side would go on asking about somebody who left.
      if (line) tor.client.close(line);
      tor.client.end();
    });

    function step(what, id = 0n, data = empty) {
      if (signal.aborted) return;
      if (stopped || call("app_guest",gate(),what,BigInt(id),typeof data === "string" ? utf8.encode(data) : data,...clock(),network(),random(12)) === false) return end();
      run(JSON.parse(decoded(30)));
    }
    function run(orders) {
      for (const order of orders) {
        if (over()) return end();
        const [act,held] = typeof order === "string" ? [order,{}] : Object.entries(order)[0];
        try { acts[act](held); } catch { return lost(); }
      }
    }
    const acts = {
      MakeKey() {
        requestKey().then(([key,open]) => { secret = key; step(5,0n,open.toBase64()); }).catch(lost);
      },
      Unwrap({sealed,label}) {
        const way = label ? {...rsaLink,label:utf8.encode(label)} : rsaLink;
        // A description that comes right behind the key waits for it.
        reading = crypto.subtle.decrypt(way,secret,new Uint8Array(sealed)).then(raw => {
          raw = new Uint8Array(raw);
          step(8,0n,raw);
          raw.fill(0);
        },() => step(9));
      },
      Introduce() {
        if (live) {
          signalBox(keys,label,2,signal,words => step(7,0n,JSON.stringify(words)),lost,{reach:on => step(10,Number(on))}).then(put => {
            send = words => { put(JSON.parse(words)).catch(lost); };
            step(6);
          }).catch(lost);
        } else direct();
      },
      StartTor() {
        tor = newTorLine(snowflake(torNetwork,globalThis.RTCPeerConnection));
        tor.changed.add(up => step(10,Number(up)));
        tor.heard = (what,id,data) => { if (what >= 1 && what <= 4) step(what,id,data); };
        send = words => pieces(words,part => { if (!tor.client.send(line,utf8.encode(part))) throw Error(); });
      },
      Dial() {
        line = tor.client.pair(keys.slice(32,64),keys.slice(0,32),keys.slice(64));
        step(11,line);
      },
      Say(held) { send(held[0]); },
      // The gate has the words by now, and is drawn before anybody can press.
      Shown() { if (!told && !answer.over()) meeting.shown(); },
      Agree() { agreed = true; meeting.agree(); },
      Keep(held) {
        if (!tor.up || tor.paused || !tor.client.finishPair(line)) return;
        tor.kept = true;
        tor.changed.clear();
        tor.heard = () => {};
        // The code of the invite, or for a device whatever stands for its profile here.
        linked = held[0] ? null : {};
        holdTor(tor,held[0] || linked);
      },
      Tell(held) {
        const news = held[0];
        if (told || answer.over()) return;
        if (news.Meeting || news.Compare) return answer.more(news);
        told = true;
        answer(news);
      },
      End: end,
    };
    function pieces(words,put) { for (let i=0;i<words.length;i+=16384) put(words.slice(i,i+16384)); }

    // The introducer carries what people compare, and the direct connection everything after they agreed.
    function direct() {
      let channel, isOpen = false;
      const left = () => call("app_guest_left",gate(),...clock());
      const heard = words => step(7,0n,words);
      // Without a key from the comparison no description leaves or is read.
      const covered = async (open,kind,words) => {
        await reading;
        if (over() || !call("app_guest_cover",gate(),Number(open),utf8.encode(kind),utf8.encode(words),random(12))) throw Error();
        return decoded(30);
      };
      let state = "";
      meeting = introduce(keys,label,false,control,{left,fail:lost,heard,
        note(words) {
          if (!agreed || words === state) return;
          state = words;
          acts.Tell([{Meeting:{note:words,title:"",time:""}}]);
        },
        cover:() => ({seal:(kind,words) => covered(false,kind,words),open:(kind,words) => covered(true,kind,words)}),
        met() {
          send = words => pieces(words,part => isOpen ? channel.send(part) : meeting.say(part));
          step(6);
        },
        make(gathered) {
          const pc = new RTCPeerConnection({iceServers:[{urls:introduction().stun}]});
          signal.addEventListener("abort",() => pc.close());
          pc.onicecandidate = e => { if (!e.candidate && !over()) gathered(pc.localDescription.toJSON()); };
          pc.ondatachannel = ({channel:dc}) => {
            if (channel || over() || dc.label !== label) return dc.close();
            channel = dc;
            dc.onclose = dc.onerror = lost;
            dc.onmessage = event => typeof event.data === "string" ? heard(event.data) : lost();
            dc.onopen = () => { isOpen = true; meeting.connected(); };
          };
          return pc;
        }});
    }
    run(JSON.parse(decoded(30)));
    step(0);
  }

  async function profiles(prefix) {
    return new Promise((resolve,reject) => {
      const request = db.transaction("vaults").objectStore("vaults").getAllKeys(IDBKeyRange.bound(prefix,prefix+"\uffff"));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function start(answer) {
    answer.more({Doing:{title:"Opening Arterial",detail:"Checking saved profiles…"}});
    await openDatabase().catch(() => {});
    const some = prefix => profiles(prefix).then(ids => ids.length > 0,() => false);
    const [passwords,keys,able] = await Promise.all([some("peer-v3/"),some("peer-pk1/"),supportsPasskeys().catch(() => false)]);
    const joining = !!invite;
    if (joining && invite !== "#join") answer.more({Pasted:{0:invite}});
    invite = "";
    started = true;
    const kind = call("app_tor",utf8.encode(torNetwork)), words = introduction();
    const place = id => words.places?.find(place => place.id === id)?.text ?? "";
    answer({Ready:{0:{joining,passwords,keys,can_use_keys:able,tor:[null,"Private","Public"][Number(kind)] ?? null,
      touch:matchMedia("(pointer: coarse)").matches,by:words.by,friend_note:words.friend ?? "",phone_note:words.phone ?? "",
      live_note:place("retrieveNote"),approve_note:words.approve ?? "",dial_note:place("dialOwnerNote")}}});
  }

  async function matching(password) {
    const matches = [];
    for (const id of await profiles("peer-v3/")) {
      const snapshot = await transaction(id);
      if (!snapshot) continue;
      try {
        const entries = await readSnapshot(id,snapshot,await storageKey(password,snapshot.salt));
        const label = entries.find(([key]) => key === "profile-label");
        if (label && call("app_may_open",0,1,1,0)) matches.push({id,name:text.decode(Uint8Array.fromBase64(label[1]))});
      } catch (error) {
        // Another password. Anything else is a broken store.
        if (error.name !== "OperationError" && error.name !== "DataError") throw error;
      }
    }
    return matches;
  }

  // Takes back the request for a passkey that is under way.
  let keyRequest;
  // Nothing may come before `askKey`: it needs the press that led here.
  async function enter(entry,answer) {
    keyRequest = new AbortController();
    const make = entry.key === "Make", asked = entry.key === "No" ? null : askKey(make,false,[],{signal:keyRequest.signal,tell:step => answer.more({Key:{0:step}})});
    const fail = words => answer({Failed:{0:words}});
    try {
      const credential = await asked;
      // The browser may say yes to somebody who left, and to an attempt before this one.
      if (answer.over()) return;
      await openDatabase();
      let id = entry.id;
      if (credential) {
        const free = make || !entry.fresh || call("app_link_key_available",await savedKeys(),credential.id);
        if (!free || (!entry.fresh && !call("app_key_route",await savedKeys(),credential.id))) return fail(decoded(31));
        if (entry.fresh) call("app_key_slot",credential.id);
        id = decoded(24);
      } else if (entry.fresh) id = "peer-v3/" + crypto.randomUUID();
      else if (!id) return answer({Found:{0:await matching(entry.password)}});
      if (!navigator.locks) return fail("Use a local file, localhost or HTTPS.");
      // From here on nobody can leave. Whoever did so before must not hold the lock of the next attempt.
      answer.more({Step:{0:entry.fresh ? "Setting up your encrypted profile…" : "Opening your encrypted profile…"}});
      if (answer.over()) return;
      await navigator.locks.request("arterial-peer/" + id,{ifAvailable:true},async lock => {
        if (!lock) return fail("This profile is already open in another tab.");
        // Whoever left meanwhile gets no profile.
        if (answer.over()) return;
        try {
          await openStore(id,credential ?? entry.password,entry.fresh);
          let first = utf8.encode(entry.action === "create" ? entry.community : entry.ticket);
          if (entry.action === "device") {
            call("app_gate_device",gate());
            first = outputs[24].slice();
            outputs[24].fill(0);
          }
          if (!call("app_enter",utf8.encode(entry.action),first,utf8.encode(entry.name),Number(entry.onion),utf8.encode(torNetwork))) throw refusal();
          const ats = decoded(23).trim().split("\n").map(handle);
          answer.more({Step:{0:"Opening your workspace…"}});
          await durable;
          owed = false;
          if (vault.used) rememberKey(vault.used);
          // The Tor client that brought the invite goes on for the community.
          if (entry.action === "device") takeTor(linked);
          else if (entry.action === "accept") takeTor(entry.ticket);
          call("app_gate_forget",gate());
          forget();
          nativeOpen({ats,action:entry.action,dial:entry.dial},answer);
        } catch (error) {
          saved.clear();
          vault = null;
          return fail(error.name === "NotSupportedError"
            ? "This browser lacks a required storage or encryption feature. Try a recent browser over HTTPS or localhost." : error.message);
        }
        // The lock is held for as long as the page lives.
        await new Promise(() => {});
      });
    } catch (error) { fail(error.message); }
  }

  async function scan(answer) {
    const say = (words,on = true) => answer.more({Scanning:{on,words}});
    const end = words => answer({Scanning:{on:false,words}});
    const video = Object.assign(document.createElement("video"),{muted:true,playsInline:true});
    let stream;
    // A page in the back-forward cache may not run the next timer or finish video.play().
    const release = () => {
      stream?.getTracks().forEach(track => track.stop());
      stream = null;
      if (video.srcObject) {
        video.srcObject = null;
        nativePlace(4,null);
      }
    };
    const hide = () => {
      release();
      if (!answer.over()) end("");
    };
    stopScanOnHide?.();
    stopScanOnHide = hide;
    say("Allow camera access to scan the invitation.");
    try {
      stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1920},height:{ideal:1080}},audio:false});
      if (answer.over()) return;
      video.srcObject = stream;
      nativePlace(4,video);
      await video.play();
      if (answer.over()) return;
      say("Center the whole QR code in the camera.");
      const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d",{willReadFrequently:true});
      const parts = new Map();
      let zoom = false, group = "", last = performance.now(), missing = 0;
      for (;; await new Promise(next => setTimeout(next,110))) {
        if (answer.over()) return;
        const w = video.videoWidth, h = video.videoHeight;
        if (!w || !h || video.readyState < 2) continue;
        // Match the square preview, and look closer every other time for a small code.
        zoom = !zoom;
        const side = Math.floor(Math.min(w,h) * (zoom ? 0.5 : 1)), size = Math.min(1080,zoom ? side * 2 : side);
        if (canvas.width !== size) canvas.width = canvas.height = size;
        ctx.drawImage(video,(w-side)/2,(h-side)/2,side,side,0,0,size,size);
        const raw = self.jsQR(ctx.getImageData(0,0,size,size).data,size,size,{inversionAttempts:"dontInvert"})?.data;
        if (raw?.includes("#friend=") || raw?.startsWith("art-pair-1.")) return answer({Pasted:{0:raw}});
        const match = /^art1:([a-f0-9]{64}):([1-9]\d{0,2}):(0|[1-9]\d{0,2}):([ -~]{1,400})$/.exec(raw);
        if (match) {
          const [,digest,total,index,piece] = match, key = digest + ":" + total;
          const action = call("app_invite_part",+total,+index,parts.size,piece.length,Number(!group || key === group),Number(parts.has(+index)));
          if (action) {
            group = key;
            parts.set(+index,piece);
            last = performance.now();
            while (parts.has(missing)) missing++;
            say(parts.size + " of " + total + " frames scanned");
            if (action === 2) {
              const code = Array.from({length:+total},(_,i) => parts.get(i)).join("");
              const actual = new Uint8Array(await crypto.subtle.digest("SHA-256",utf8.encode(code))).toHex();
              if (answer.over()) return;
              return actual === digest ? answer({Pasted:{0:code}}) : end("Frames did not match. Scan again.");
            }
          }
        }
        if (performance.now() - last > 3500) {
          say(parts.size ? parts.size + " collected. Waiting for frame " + (missing+1) + ". Keep scanning or use Pause and Next."
            : "No frames read. Move closer until the white square fills the preview. For device linking, you can paste the encrypted code instead.");
          last = performance.now();
        }
      }
    } catch { if (!answer.over()) end(stream ? "Could not read the camera. Try again or paste the code." : "Camera unavailable. Allow camera access or paste the code."); }
    finally {
      release();
      if (stopScanOnHide === hide) stopScanOnHide = null;
    }
  }

  const orders = {
    Start: start,
    Forget(answer) { forget(); owed = false; answer(); },
    Meet: meet,
    Agree(answer) { talk?.agree(); answer(); },
    Enter: enter,
    GiveUp(answer) { keyRequest?.abort(); answer(); },
    Scan: scan,
    async Copy({text:value,id},answer) {
      let done = true;
      try { await navigator.clipboard.writeText(value); } catch { done = false; }
      answer({Copied:{id,done}});
    },
  };
  // An order without a value is its name. One with a value is {name: {0: value}} or {name: {link, name}}.
  nativeOrders.gate = (order,answer) => {
    if (call("app_gate_answer",gate(),utf8.encode(JSON.stringify(order)),network(),random(32))) return answer(JSON.parse(decoded(30)));
    const [name,held] = typeof order === "string" ? [order,null] : Object.entries(order)[0];
    if (!orders[name]) return answer();
    return held ? orders[name](0 in held ? held[0] : held,answer) : orders[name](answer);
  };
}
