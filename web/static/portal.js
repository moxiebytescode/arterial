
// Every tab keeps a mailbox for each of its communities and serves the others: see mailbox/delivery.blood. This
// passes packets between that module and each community's link, and shows the community in front.
const decoded = i => text.decode(outputs[i]);
// Blood writes a handle without a sign, and passes the same bits with one.
const handle = words => BigInt.asIntN(64,BigInt(words));
// Blood's list of the open communities.
let switcher;

// Opens community `at`: its membership, its mailbox and its link. All that belongs to it stays in here.
function connect(at) {
  let auth = membership(at);
  const {place} = auth, member = auth.slot > 0;
  const network = utf8.encode(torNetwork);
  const delivery = call("app_delivery",at);
  if (!delivery) throw Error("Could not open this tab’s mailbox.");
  let tab = 0n;
  const signed = (...packet) => isSigned(auth,...packet);
  // Which request of this tab an answer belongs to.
  const asked = new Map();
  const revision = () => link.tor ? String(auth.rev) : auth.rev;
  const policy = () => ({id:roomPacket,reply:true,rev:revision(),bytes:auth.packet});
  // A change is in force here at once, but other tabs may learn of it only once it is saved. The packet is
  // taken now, as a later change may be waiting for its own save by then.
  function publish(send) {
    const packet = policy();
    return durable.then(() => { if (!stopped) send(packet); }, () => {});
  }
  // `outcome` is what Blood answered to a change. It has already put a good one into the core, the mailbox
  // and the saved entries together.
  async function changed(outcome) {
    if (stopped) return;
    if (outcome === 2) return stop("The member list could not be read","Reload and unlock this profile again.");
    if (!outcome) throw refusal();
    auth = membership(at);
    const applied = auth;
    link.admit();
    if (auth.rooms) publish(packet => link.send(0,packet));
    await durable;
    if (stopped) return;
    if (front === home) showRole(home);
    return applied;
  }
  // Negotiate the signed roster before processing application frames. Revision
  // hints are untrusted. Blood checks what the other tab knows and says which of the two is behind.
  // Returns nothing for an application frame that may go on, and otherwise true or the work still to be done.
  function sync(data, respond) {
    if (!auth.rooms) return;
    if (data.id === roomPacket) {
      if (data.rev === revision()) return true;
      const outcome = call("app_follow",at,tab,delivery,data.bytes,network);
      if (outcome === 3) return publish(respond);
      // Invalid and unrelated announcements change nothing.
      if (outcome) changed(outcome).catch(crash);
      return true;
    }
    if (data.rev !== revision()) return publish(respond);
  }
  // Another tab asked for something or answered. The link hears when the work on it is done.
  function receive(data, respond) {
    if (stopped) return;
    const synced = sync(data,respond);
    if (synced) return synced;
    if (data.reply) {
      const tag = asked.get(data.id);
      if (tag === undefined && tab) return files.answer(data).catch(crash);
      if (tag !== undefined) pass(tag,call("app_hear",tab,delivery,tag,data.bytes));
      return;
    }
    if (tab) {
      const result = call("app_give_file",tab,delivery,data.bytes,empty);
      if (result) return files.serve(data,respond,result).catch(crash);
    }
    if (data.file) return;
    if (!call("app_serve",delivery,data.bytes)) return;
    const bytes = outputs[6];
    return durable.then(() => { if (!stopped) respond({id:data.id, reply:true, rev:revision(), bytes}); }, () => {});
  }
  // The answer may leave this tab's mailbox only once its writes are saved.
  function pass(tag, answered) {
    if (!answered) return;
    const answer = outputs[6];
    durable.then(() => { if (!stopped) call("app_reply",tab,tag,answer); }, () => {});
  }
  async function request(tag, bulk, frame) {
    let bytes;
    try { bytes = await signRequest(auth,frame); }
    catch { return stop("Signing unavailable","The request stayed local. Reopen with a compatible browser."); }
    if (stopped) return;
    const id = crypto.randomUUID();
    asked.set(id,tag);
    pass(tag,call("app_ask",tab,delivery,tag,bytes));
    // The link may hold this. Whoever serves it compares the revision, so it is read when it leaves.
    await link.send(bulk,{id,bytes,get rev() { return revision(); }});
    asked.delete(id);
    pass(tag,call("app_end",tab,delivery,tag));
  }
  const names = {at,room:(auth.rooms ? "arterial-rooms-1/" : "arterial-pair-2/") + auth.workspace,workspace:auth.workspace};
  const link = communityLink({record:auth.tor,names,at},receive,() => { if (front === home) showOnion(); });
  const files = fileLink(link,() => auth,() => tab,delivery,revision);
  const lost = tag => call("app_lost",tab,tag);
  const home = {
    at, member, tor:link.tor, signed, dial:link.dial, onion:link.onion,
    get auth() { return auth; },
    get tab() { return tab; },
    // The core hands Tor work only to onionSend, so the other path has nothing to carry it.
    onionSend: link.tor ? request : lost,
    transport: link.tor ? lost : request,
    addMember: name => changed(call("app_add_member",at,tab,delivery,utf8.encode(name),network)),
    changeRoom: (room, title, mask, seen) => changed(call("app_change_room",at,tab,delivery,utf8.encode(room),utf8.encode(title),mask,utf8.encode(seen),network)),
    appoint: (who, on) => changed(call("app_appoint",at,tab,delivery,utf8.encode(who),Number(on),network)),
    readLost: () => changed(call("app_read_lost",at,tab,delivery)),
    start() {
      if (!member) return;
      // Nothing here may be sealed without ML-KEM. Say so before the core refuses each message.
      if (!(auth.pair instanceof Uint8Array)) throw Error("This profile has no post-quantum keys. Nothing was opened.");
      // The signed record already pins the network. The saved pin is checked again on every reopening.
      tab = launch(at,link.tor && saved.has(place + "onion-network") ? "" : auth.invite,link.tor,link.tor ? torNetwork : "",auth.pair);
      if (!tab) return;
      call("app_tick",tab);
      setInterval(() => { call("app_tick",tab); files.next().catch(crash); },TICK_MS);
      if (auth.rooms && !call("app_install_rooms",at,tab)) throw Error("Could not open the rooms of this community.");
      // A tab that was away learns the directory choices of whoever is here.
      setInterval(() => { if (!stopped) call("app_announce",tab,delivery); },60000);
    },
    show() {
      link.show(true);
      showConnections(home);
      showOnion();
      if (member) return;
      $("status").textContent = auth.community;
      $("people").innerHTML = "<div class='gate'><h1>Mailbox running</h1><p>Keep this tab open for offline delivery. Lock the profile to stop.</p></div>";
    },
    leave() { link.show(false); },
    close: () => link.close()
  };
  homes.set(at,home);
  return home;
}

// Two communities may have one name. Then this has part of the key too.
function titleOf(home) {
  call("app_title",home.at,switcher);
  return decoded(15);
}

// The onion button and its panel, for the community in front. web/onion.blood has the words.
function showAttempt(line,stage,button) {
  const words = line?.client?.stage || "";
  if (stage.textContent !== words) stage.textContent = words;
  stage.hidden = !words;
  button.hidden = !line?.client?.canRetry;
  button.onclick = () => {
    if (stopped || line !== torLine || line.up) return;
    line.client.retry();
    showAttempt(line,stage,button);
  };
}
function showOnion() {
  const now = !stopped && front?.onion();
  if (!now) return;
  const chip = $("torState");
  if (chip.dataset.state !== now.icon) {
    chip.dataset.state = now.icon;
    chip.querySelector("use").setAttribute("href",{connected:"#icon-tor",connecting:"#icon-tor-wait",waiting:"#icon-tor-off"}[now.icon]);
  }
  showAttempt(torLine,$("torStage"),$("retryTor"));
  chip.dataset.count = now.count;
  chip.title = now.title;
  // An unchanged line is left alone, or a screen reader would say it every second.
  for (const [id,words] of [["torLabel",now.label],["torTitle",now.title],["torDetail",now.detail],["torRetry",now.retry],["torTime",now.time]])
    if ($(id).textContent !== words) $(id).textContent = words;
}

// The Connections panel and the invitations, for the community in front.
function showConnections(home) {
  const {auth, member, tor} = home, title = titleOf(home);
  $("links").open = false;
  if (friend && (friend.home !== home || !auth.manages)) endFriend();
  if (sendingDevice && (sendingDevice.at !== auth.at || !auth.linkable)) endDevice();
  $("linkDevice").hidden = !auth.linkable;
  $("role").textContent = title + (auth.linked ? " · Linked device" : auth.owner ? " · Creator" : member ? " · Member" : " · Volunteer");
  $("connectNote").textContent = tor
    ? "This community only uses Tor. Members can join from any device that can open this page. Every open tab helps deliver. If nobody else is here, messages wait."
    : member && !auth.rooms ? "This is an earlier two-person community. Create a new community to use rooms."
    : "Tabs at the same address in one browser profile connect automatically. Every member’s open tab helps deliver messages.";
  $("inviteSelect").replaceChildren();
  stopFrames();
  $("guestLink").value = $("guestKey").value = $("hostKey").value = $("copyState").textContent = "";
  for (const label of $("invitations").querySelectorAll(".inviteCommunity")) label.textContent = title;
  showRole(home);
  if (auth.invites.length) showInvite(auth.invites.at(-1));
  const listing = auth.owner && saved.get(auth.place + "public");
  $("my-listing").hidden = !listing;
  $("publish-list").replaceChildren();
  if (listing) {
    call("app_public_code",listing);
    $("publish-list").innerHTML = decoded(8);
  }
  $("listing-input").value = $("listing-result").textContent = "";
  $("catalog").replaceChildren();
  for (const [k,v] of saved) if (k.startsWith(auth.place + "listing/")) showListing(v);
}

// What this member may do can change while the community is on screen.
function showRole({auth, tor}) {
  if (auth.manages) document.body.dataset.manages = "yes";
  else delete document.body.dataset.manages;
  $("backup").hidden = tor || !auth.owner || auth.names.length < 2;
  if (auth.owner) $("hostKey").value = text.decode(saved.get(auth.place + "host"));
  document.body.toggleAttribute("data-invites", auth.manages && auth.invites.length > 0);
  $("existingInvite").hidden = !auth.invites.length;
  $("anotherGuest").hidden = !auth.space || !auth.manages;
  if ($("devicesDialog").open) return;
  const shown = Number($("inviteSelect").value);
  if (auth.invites.includes(shown)) showInvite(shown);
  else if (shown) {
    // Another change came first, or the role ended. The notice says so.
    $("inviteSelect").replaceChildren();
    stopFrames();
    $("guestLink").value = $("guestKey").value = "";
    if (!$("share").hidden) $("invitations").close();
  }
}

function showInvite(index) {
  const {auth} = front;
  $("copyState").textContent = "";
  $("manual").open = false;
  stopFrames();
  $("guestLink").value = $("guestKey").value = "";
  $("hostAuto").hidden = !introduction().by || front.tor;
  $("dialStatus").textContent = "";
  $("dialGuest").onclick = () => front.dial(index,true);
  $("inviteName").textContent = "Invite " + auth.names[index-1];
  if (!call("app_invitation",auth.at,index)) return;
  prepareInvite(decoded(0));
  $("inviteSelect").replaceChildren(...auth.invites.map(slot => new Option(auth.names[slot-1],String(slot))));
  $("inviteSelect").value = String(index);
  $("invitePicker").hidden = auth.invites.length < 2;
}

function manageInvites() {
  const dialog = $("invitations");
  document.addEventListener("click", event => {
    if (!front?.tor && event.target.closest("#openPair")) {
      $("links").open = $("pair").open = true;
      $("consent").focus();
    }
  });
  function openInvites(share, savedCode = false) {
    const {auth} = front;
    const page = call("app_invite_page", Number(auth.invites.length > 0), Number(auth.space), Number(share));
    if (!page) return;
    $("links").open = false;
    stopFrames();
    $("share").hidden = page !== 2;
    $("addGuest").hidden = page !== 1;
    $("friendOption").hidden = !auth.manages || !auth.space || (!front.tor && !introduction().by) || !!sendingDevice;
    $("friendInvite").textContent = friend ? "Resume friend invite" : "Invite a friend";
    $("friendRoute").textContent = friendRoute(front.tor);
    $("inviteTitle").textContent = page === 2 ? "Invite ready" : "Invite someone";
    $("inviteError").textContent = "";
    $("guest").value = "";
    if (page === 2) showInvite(Number($("inviteSelect").value) || auth.invites.at(-1));
    if (page === 2 && savedCode) selectFormat("code");
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    (page === 1 ? $("guest") : $("copyGuest")).focus();
  }
  $("inviteSelect").onchange = () => {
    const format = $("formats").querySelector('[aria-pressed="true"]')?.dataset.format;
    showInvite(Number($("inviteSelect").value));
    if (format === "code" || format === "qr") selectFormat(format);
  };
  $("existingInvite").onclick = () => openInvites(true,true);
  $("anotherGuest").onclick = () => openInvites(false);
  document.addEventListener("click", event => {
    if (!front.auth.manages) return;
    if (event.target.closest("#savedInvites") && front.auth.invites.length) openInvites(true,true);
    else if (event.target.closest("#inviteSomeone,#inviteFromChat")) openInvites(false);
  });
  $("guest").oninput = () => { $("inviteError").textContent = ""; };
  $("guest").onkeydown = event => {
    if (event.key === "Enter" && !event.isComposing) {
      event.preventDefault();
      $("makeInvite").click();
    }
  };
  dialog.oncancel = event => { if ($("makeInvite").disabled) event.preventDefault(); };
  $("makeInvite").onclick = async () => {
    const name = field("guest");
    if (!name) { $("inviteError").textContent = "Enter their name."; return; }
    $("inviteError").textContent = "";
    $("makeInvite").disabled = $("closeInvite").disabled = $("existingInvite").disabled = true;
    try {
      const home = front;
      const applied = await home.addMember(name);
      // The browser may let the person close this and open another community while it was saved.
      if (stopped || home !== front) return;
      $("guest").value = "";
      // Blood checks the saved guest’s identity against the current roster, even if their slot was reused.
      const slot = applied.names.length;
      if (!home.auth.invites.includes(slot)) return dialog.close();
      showInvite(slot);
      openInvites(true);
    } catch (error) {
      if (stopped) return;
      $("inviteError").textContent = error.message;
      land("#guest");
    } finally {
      if (!stopped) $("makeInvite").disabled = $("closeInvite").disabled = $("existingInvite").disabled = false;
    }
  };
  $("copyGuest").onclick = async () => {
    const box = selectedInvite(), selected = box.value;
    try {
      await navigator.clipboard.writeText(selected);
      if (box.hidden || box.value !== selected) return;
      $("copyState").textContent = "Copied. Now send it privately.";
      $("copyGuest").textContent = "Invite copied";
    } catch {
      if (box.hidden || box.value !== selected) return;
      $("manual").open = true;
      box.select();
      $("copyGuest").textContent = "Select Copy in your browser";
    }
  };
  $("closeInvite").onclick = () => dialog.close();
  dialog.onclose = () => { stopFrames(); $("manual").open = false; $("guest").value = ""; };
}

// Joins or creates another community in the open profile. mailbox/profile.blood decides whether it may.
function manageCommunities() {
  const dialog = $("adding"), wrong = $("addProblem");
  let action, busy = false;
  function mode(next) {
    action = next;
    for (const button of $("addModes").querySelectorAll("button")) button.setAttribute("aria-pressed",String(button.dataset.add === next));
    $("addJoin").hidden = next !== "accept";
    $("addCreate").hidden = next !== "create";
    $("addSave").textContent = next === "create" ? "Create community" : "Join community";
    wrong.textContent = "";
    $(next === "create" ? "addTitle" : "addTicket").focus();
  }
  function inspect() {
    $("addSeen").textContent = wrong.textContent = "";
    const value = inviteField("addTicket");
    if (!value) return;
    if (!call("app_preview_added",utf8.encode(value),utf8.encode(torNetwork))) { wrong.textContent = decoded(31); return; }
    const {community,name} = JSON.parse(decoded(24));
    $("addSeen").textContent = community + ". You join as " + name + ".";
  }
  async function add() {
    if (busy) return;
    const first = field(action === "create" ? "addTitle" : "addTicket"), name = field("addName");
    const at = call("app_add",utf8.encode(action),utf8.encode(first),utf8.encode(name),utf8.encode(torNetwork));
    if (stopped) return;
    if (!at) { wrong.textContent = decoded(31); return; }
    busy = $("addSave").disabled = $("closeAdding").disabled = true;
    try {
      // Nothing of it may leave before it is saved.
      await durable;
      if (stopped) return;
      const home = connect(at);
      home.start();
      dialog.close();
      showHome(home);
      $("communities").querySelector("[aria-current]").focus();
    } catch (error) { if (!stopped) crash(error); }
    finally {
      busy = false;
      if (!stopped) $("addSave").disabled = $("closeAdding").disabled = false;
    }
  }
  document.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (button?.dataset.community) showHome(homes.get(handle(button.dataset.community)));
    if (button?.id !== "addCommunity" && button?.id !== "me-add") return;
    for (const id of ["addTicket","addTitle","addName"]) $(id).value = "";
    $("addSeen").textContent = "";
    call("app_add_note",Number(front.tor),Number(!!torNetwork));
    $("addNote").textContent = decoded(15);
    dialog.showModal();
    mode("accept");
  });
  for (const button of $("addModes").querySelectorAll("button")) button.onclick = () => mode(button.dataset.add);
  $("addTicket").oninput = inspect;
  for (const id of ["addTitle","addName"]) $(id).onkeydown = event => {
    if (event.key === "Enter" && !event.isComposing) add();
  };
  $("addSave").onclick = add;
  $("closeAdding").onclick = () => dialog.close();
  dialog.oncancel = event => { if (busy) event.preventDefault(); };
}

// Opens every community of the profile. The first one is on screen.
function openProfile(ats, action) {
  switcher = call("app_switcher",firstView,!!releaseSite,drawsScenes,releaseSite?.url === "github",!!releaseSite?.desktopKey);
  if (!switcher) return stop("Conversations unavailable","The part of this page that shows conversations could not start. Reopen a verified copy.");
  const opened = ats.map(connect), [first] = opened;
  $("pass").value = "";
  if (!first.tor) loading();
  $("gate").remove();
  if (!first.member) $("nav").replaceChildren();
  $("links").hidden = false;
  $("lock").hidden = false;
  $("clock").before($("links"), $("lock"));
  if (first.tor) {
    // Nothing else in this tab may open a peer connection either. The volunteer connection keeps its pass.
    endDirect();
    for (const name of ["RTCPeerConnection","webkitRTCPeerConnection"])
      Object.defineProperty(globalThis,name,{value:undefined,writable:false,configurable:false});
    $("status").after($("torState"),$("torPanel"));
    $("torState").hidden = false;
    // Time passes and members come and go without a change in the link.
    setInterval(showOnion,TICK_MS);
    $("pair").remove();
    $("deviceNote").textContent = "This invite works on up to three devices at once. Open this same address on each and choose Join.";
  }
  document.addEventListener("pointerdown", event => {
    if (!event.target.closest("#links,#inviteSomeone,#guide")) $("links").open = false;
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !$("guide").open && $("links").open) {
      $("links").open = false;
      $("links").querySelector("summary").focus();
    }
  });
  $("lock").onclick = async () => {
    endFriend();
    endDevice();
    for (const home of homes.values()) home.close();
    stopped = true;
    clearBanners();
    endGuests();
    document.body.replaceChildren();
    await Promise.all([durable,Promise.allSettled(Array.from(preparing.keys(),eraseParts))]);
    location.reload();
  };
  $("import-list").onclick = importListings;
  manageInvites();
  manageRooms();
  manageAdmins();
  if (first.member) manageCommunities();
  for (const home of opened) home.start();
  if (stopped) return;
  showHome(first);
  if (first.member && vault.used) manageKeys(vault);
  if (first.tor && !torLine.up) connectingScreen(action);
  else {
    loading();
    land("#nav-chat","#connection","#links summary");
  }
}

function importListings() {
  const lines = field("listing-input").split(/\r?\n/);
  const result = $("listing-result");
  result.classList.remove("success");
  if (lines.length > 32) {
    result.textContent = "Add up to 32 listings at a time.";
    return;
  }
  const rejected = [];
  let added = 0;
  for (const line of lines) {
    const token = utf8.encode(line.trim());
    if (showListing(token)) {
      saved.set(front.auth.place + "listing/" + decoded(9),token);
      added++;
    } else if (line.trim()) rejected.push(line);
  }
  if (added) persist();
  $("listing-input").value = rejected.join("\n");
  result.classList.toggle("success", !!added && !rejected.length);
  result.textContent = rejected.length ? added + " verified. Check the remaining lines."
    : added ? added + (added === 1 ? " listing verified." : " listings verified.") : "Paste a listing first.";
}

function showListing(token) {
  if (!call("app_listing",token)) return false;
  const id = "listing-" + decoded(9);
  const row = $(id) || document.createElement("article");
  row.id = id;
  row.innerHTML = decoded(8);
  row.querySelector(".forget").onclick = () => {
    saved.delete(front.auth.place + "listing/" + id.slice(8));
    row.remove();
    $("listing-result").textContent = "";
    persist();
  };
  $("catalog").append(row);
  return true;
}

// Read one candidate at a time. Nothing from a candidate enters the active
// workspace until we take its exclusive lock and authenticate it again.
async function matchingProfiles(password) {
  await openDatabase();
  const ids = await new Promise((resolve,reject) => {
    const request = db.transaction("vaults").objectStore("vaults").getAllKeys();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const matches = [];
  for (const id of ids) {
    if (typeof id !== "string" || !id.startsWith("peer-v3/")) continue;
    const snapshot = await transaction(id);
    if (!snapshot) continue;
    try {
      const entries = await withKey(storageKey(password,snapshot.salt),key => readSnapshot(id,snapshot,key));
      const label = entries.find(([k]) => k === "profile-label");
      if (label && call("app_may_open",0,1,1,0)) matches.push({id,name:text.decode(asBytes(label[1]))});
    } catch (error) {
      if (error.name !== "OperationError" && error.name !== "DataError") throw error;
    }
  }
  return matches;
}

function clearChoices() {
  $("matches").replaceChildren();
  $("choices").hidden = true;
}
function chooseProfile(matches) {
  for (const {id,name} of matches) {
    const button = document.createElement("button");
    button.textContent = matches.some(m => m.id !== id && m.name === name) ? name + " · " + id.slice(-8) : name;
    button.onclick = () => enter("resume",id);
    $("matches").append(button);
  }
  $("choices").hidden = false;
  $("resume").hidden = true;
}

// null: no invite yet.
let inviteTor = null;
// The slot of the release of the conversation view that is in this page.
let firstView = 0;
function loading(title, detail) {
  if (!$("loading")) return;
  $("loading").hidden = !title;
  if (!title) return;
  $("loadTitle").textContent = title;
  $("loadDetail").textContent = detail;
}

// The encrypted profile is durable before openProfile starts the Tor client.
function connectingScreen(action) {
  const line = torLine, since = performance.now();
  const detail = action === "create" ? "Community saved on this device."
    : action === "device" ? "Your profile is saved. Use Unlock next time."
    : action === "accept" ? "Invite and profile saved on this device." : "Your profile is open.";
  loading("Connecting to Tor",detail + " This can take a minute or more.");
  const clock = $("routeElapsed"), skip = $("backgroundTor");
  function tick() {
    if (stopped || !clock.isConnected) return finish(true);
    showAttempt(line,$("loadStage"),$("loadRetry"));
    const seconds = Math.floor((performance.now() - since) / 1000);
    clock.textContent = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2,"0");
    if (seconds >= 60) $("loadDetail").textContent = detail + " Still trying Tor. You can reopen this profile with Unlock.";
  }
  const timer = setInterval(tick,1000);
  function finish(ready) {
    if (!ready) return;
    clearInterval(timer);
    line.changed.delete(finish);
    if (stopped) return;
    $("loadStage").hidden = $("loadRetry").hidden = true;
    $("loadRetry").onclick = null;
    clock.hidden = skip.hidden = true;
    skip.onclick = null;
    loading();
    land("#nav-chat","#connection","#links summary");
  }
  tick();
  clock.hidden = skip.hidden = false;
  skip.onclick = () => finish(true);
  skip.focus();
  line.changed.add(finish);
}
function networkStart() {
  if (!$("gate")) return 2;
  const creating = !$("new").hidden;
  const choice = creating ? ($("useTor").checked ? 2 : $("useStandard").checked ? 1 : 0) : $("join").hidden ? 1 : inviteTor === null ? 0 : inviteTor ? 2 : 1;
  const tor = !!torNetwork && choice === 2;
  if (tor) stopTransfer();
  const answer = call("app_network",torKind(),choice);
  $("snowNote").textContent = decoded(15);
  $("snowNote").hidden = !$("snowNote").textContent;
  return answer;
}

async function enter(action, selectedId = null, reuse = false) {
  const gate = $("gate"), pressed = document.activeElement;
  if (gate.inert) return;
  clearChoices();
  $("resume").hidden = action !== "resume";
  gate.inert = true;
  gate.setAttribute("aria-busy","true");
  $("problem").textContent = "";
  try {
    await accessProfile(action,selectedId,reuse);
  } catch (error) {
    if ($("problem")) problem(error.message);
  } finally {
    loading();
    gate.inert = false;
    gate.removeAttribute("aria-busy");
    if ($("choices") && !$("choices").hidden) $("matches").firstChild.focus();
    else if (gate.isConnected) {
      // On to what is still missing, or else the password.
      const unset = {radio:() => !gate.querySelector("[name=route]:checked"),checkbox:box => !box.checked};
      const missing = [...gate.querySelectorAll("input,textarea")].find(box => box.checkVisibility() && (unset[box.type] ?? (() => !box.value.trim()))(box));
      land(missing,"#pass",pressed);
    }
  }
}

async function accessProfile(action,selectedId,reuse) {
  const link = action === "accept" && deviceTicket;
  if (reuse && !link) return;
  const start = networkStart();
  const usingKey = reuse || !$("keyInfo").hidden;
  const invited = action === "volunteer" ? !$("volunteer").hidden : !$("preview").hidden;
  const facts = [field("community"),field("myname"),invited,usingKey,generated,$("kept").checked,selectedId];
  const step = call("app_gate",utf8.encode(action),facts.reduce((bits,fact,i) => bits | (fact ? 1 << i : 0),0),start,$("pass").value.length);
  if (!step) return problem(decoded(31));
  const title = {create:"Creating community",accept:link ? "Saving this device" : "Joining community",resume:"Unlocking Arterial",volunteer:"Opening mailbox"}[action];
  loading(title, usingKey ? "Waiting for your passkey…" : step === 1 ? "Preparing your keys…" : "Checking your profile…");
  let id = selectedId;
  let pass = $("pass").value;
  if (usingKey) {
    pass = await askKey(step === 1 && !reuse);
    if (step === 1) {
      if (reuse) {
        await openDatabase();
        if (!call("app_link_key_available",await savedKeys(),pass.id)) return problem(decoded(31));
      }
      call("app_key_slot",pass.id);
      id = decoded(24);
    } else {
      await openDatabase();
      if (!call("app_key_route",await savedKeys(),pass.id)) return problem(decoded(31));
      id = decoded(24);
    }
  } else if (step === 1) id = "peer-v3/" + crypto.randomUUID();
  else if (step === 3) {
    $("hint").textContent = "Checking saved profiles…";
    const matches = await matchingProfiles(pass);
    $("hint").textContent = "";
    switch (call("app_profile_route",matches.length)) {
      case 0: return problem("No profile opened with that password. Use the original browser and address.");
      case 1: id = matches[0].id; break;
      case 2: return chooseProfile(matches);
      default: throw Error("Could not select a profile.");
    }
  }
  const first = action === "create" ? field("community") : field("ticket");
  const onion = Number($("useTor").checked);
  loading(title, step === 1 ? "Setting up your encrypted profile…" : "Opening your encrypted profile…");
  return unlock(id, pass, step === 1, async () => {
    const entered = call("app_enter",utf8.encode(link ? "device" : action),link || utf8.encode(first),utf8.encode(field("myname")),onion,utf8.encode(torNetwork));
    if (!entered) throw refusal();
    loading(title, "Opening your workspace…");
    const ats = decoded(23).trim().split("\n").map(handle);
    await durable;
    if (vault.used) rememberKey(vault.used);
    const dial = action === "accept" && !$("joinAuto").hidden && $("dialOwner").checked;
    if (action === "accept") takeTor(link || first);
    clearDevice();
    openProfile(ats,link ? "device" : action);
    if (dial) front.dial(1,true);
  });
}
function deviceSetup(linked) {
  $("welcome").textContent = linked ? "Finish linking this device" : "Open Arterial";
  $("intro").hidden = $("modes").hidden = linked;
  $("existingDeviceKey").hidden = !linked || $("switchMethod").hidden;
  $("replaceInvite").textContent = linked ? "Cancel" : "Change";
  $("accept").textContent = linked ? "Save profile and open" : "Join community";
  if (!$("switchMethod").hidden && $("keyInfo").hidden)
    $("switchMethod").textContent = linked ? "Create a new passkey" : "Use a passkey or security key";
  if (linked) {
    $("welcome").tabIndex = -1;
    $("welcome").focus();
  }
}
$("existingDeviceKey").onclick = () => enter("accept",null,true);
// Check a pasted ticket before asking the guest to create a profile. Keep the
// input local and recheck on submit.
function inspectInvite(link = false) {
  if (link !== true) clearDevice();
  if ($("modes").hidden) deviceSetup(false);
  stopScan();
  $("joinAuto").hidden = true;
  $("dialOwner").checked = false;
  const value = inviteField("ticket");
  $("ticketStatus").textContent = "";
  $("problem").textContent = "";
  $("preview").hidden = true;
  $("inviteEntry").hidden = false;
  $("accept").hidden = $("join").hidden;
  $("volunteer").hidden = true;
  inviteTor = null;
  networkStart();
  if ((!deviceTicket && !value) || $("join").hidden) return;
  if (!deviceTicket && /^(?:https?:\/\/[^#]*)?#friend=/i.test(value)) {
    $("ticket").value = "";
    return offerFriend(value.slice(value.indexOf("#")));
  }
  if (!deviceTicket && value.startsWith(devicePrefix)) {
    if (value.length > 1000000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value.slice(devicePrefix.length))) {
      $("ticketStatus").textContent = "Paste the complete encrypted device code.";
      return;
    }
    return scannedDevice(value);
  }
  if (deviceTicket ? !call("app_device_preview",deviceTicket,utf8.encode(torNetwork)) :
      !call("app_preview_invite",utf8.encode(value),utf8.encode(torNetwork))) {
    if (deviceTicket) { clearDevice(); $("ticketStatus").textContent = "This device link cannot open in this build."; return; }
    if (!stopped) $("ticketStatus").textContent = decoded(31);
    return;
  }
  const {community,name,volunteer:hosting,onion} = JSON.parse(decoded(24));
  $("joinAuto").hidden = !introduction().by || hosting || onion || !value.startsWith("arterial-rooms-1.");
  $("joinCommunity").textContent = community;
  $("joinRole").textContent = deviceTicket ? "Linking as " : hosting ? "Volunteer mailbox" : "Joining as ";
  $("joinName").textContent = name;
  inviteTor = onion;
  $("joinRoute").hidden = !inviteTor;
  networkStart();
  $("inviteEntry").hidden = true;
  $("preview").hidden = false;
  $("accept").hidden = hosting;
  $("volunteer").hidden = !hosting;
  if (deviceTicket) deviceSetup(true);
  $("ticketStatus").textContent = deviceTicket ? "Profile received. Choose how to unlock it on this device." +
    ($("existingDeviceKey").hidden ? "" : " If your desktop passkey is available here, select it to save and open your profile.") : hosting
    ? "This tab will store the private member list and sealed messages. Keep it open to host."
    : "Check the name and community, then choose your own password.";
  if (!deviceTicket && !$("gate").inert) ($("keyInfo").hidden ? $("pass") : hosting ? $("volunteer") : $("accept")).focus();
}

async function hasSavedProfile(prefix) {
  if (!db) return false;
  return new Promise((resolve, reject) => {
    const request = db.transaction("vaults").objectStore("vaults").count(IDBKeyRange.bound(prefix,prefix+"\uffff"));
    request.onsuccess = () => resolve(request.result > 0);
    request.onerror = () => reject(request.error);
  });
}

let generated = false;
function desktop() {
  $("status").textContent = "";
  $("people").append($("gate"));
  for (const name of ["Chat","Directory","Files","Apps","Settings"]) {
    const el = document.createElement("button");
    el.disabled = true;
    el.title = "Open a community to use " + name;
    el.innerHTML = '<svg aria-hidden="true" class="icon" viewBox="0 0 64 64"><use href="#icon-' + name + '"/></svg><span>' + name + '</span>';
    $("nav").append(el);
  }
  let words, returning = false;
  function method(key) {
    call("app_gate_words",utf8.encode(returning ? "resume" : $("join").hidden ? "new" : "join"),Number(key));
    words = JSON.parse(decoded(24));
    clearChoices();
    $("resume").hidden = !returning;
    $("problem").textContent = "";
    $("passwordFields").hidden = key;
    $("keyInfo").hidden = !key;
    $("keyLabel").hidden = !key;
    $("passwordLabel").hidden = key;
    $("intro").textContent = words.intro;
    $("passwordLabel").textContent = words.password;
    $("switchMethod").textContent = deviceTicket && !key ? "Create a new passkey" : words.other;
    $("resume").textContent = words.unlock;
    $("keyHint").textContent = words.key;
    if (key) visibility(false);
  }
  $("switchMethod").onclick = () => {
    method($("keyInfo").hidden);
    if ($("keyInfo").hidden) $("pass").focus();
  };
  function mode(id) {
    stopTransfer();
    stopScan();
    for (const button of $("modes").querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button.dataset.mode === id));
    }
    clearChoices();
    for (const section of ["new","create"]) $(section).hidden = id !== "new";
    $("volunteer").hidden = true;
    for (const section of ["join","accept"]) $(section).hidden = id !== "join";
    returning = id === "resume";
    $("resume").hidden = !returning;
    $("pass").placeholder = returning ? "" : "12 or more characters";
    method(returning && $("gate").dataset.preferKey === "yes");
    $("passwordTools").hidden = returning;
    $("hint").textContent = words.hint;
    $("problem").textContent = "";
    if (returning && generated) {
      $("pass").value = "";
      generated = false;
      $("confirmSave").hidden = true;
      $("copyPass").hidden = true;
    }
    if (returning) visibility(false);
    networkStart();
    if (id === "join") inspectInvite(); else clearDevice();
  }
  for (const id of ["useStandard","useTor"]) $(id).onchange = () => { $("problem").textContent = ""; networkStart(); };
  $("ticket").oninput = () => { stopTransfer(); inspectInvite(); };
  $("replaceInvite").onclick = () => {
    $("ticket").value = "";
    inspectInvite();
    $("ticket").focus();
  };
  for (const button of $("modes").querySelectorAll("button")) button.onclick = () => {
    mode(button.dataset.mode);
    if (button.dataset.mode === "join" && !$("inviteEntry").hidden) $("ticket").focus();
    else if (button.dataset.mode === "new") $("community").focus();
    else ($("keyInfo").hidden ? $("pass") : $("resume")).focus();
  };
  $("gate").addEventListener("keydown", event => {
    if (event.key !== "Enter" || event.isComposing || !event.target.matches("input:not([type=checkbox])")) return;
    event.preventDefault();
    if (!$("choices").hidden) $("matches").firstChild.focus();
    else if (!$("create").hidden) $("create").click();
    else if (!$("accept").hidden) $("accept").click();
    else if (!$("resume").hidden) $("resume").click();
    else $("volunteer").focus();
  });
  const visibility = visible => {
    $("pass").type = visible ? "text" : "password";
    $("reveal").textContent = visible ? "Hide" : "Show";
  };
  $("generate").onclick = () => {
    call("app_password");
    $("pass").value = decoded(11);
    outputs[11].fill(0);
    generated = true;
    $("copyPass").hidden = false;
    $("confirmSave").hidden = false;
    $("kept").checked = false;
    $("hint").textContent = "Save this password in your password manager before continuing.";
    $("problem").textContent = "";
    visibility(true);
  };
  function resetSelection() {
    clearChoices();
    $("resume").hidden = !returning;
  }
  $("pass").oninput = () => {
    resetSelection();
    $("copyPass").hidden = !$("pass").value;
    generated = false;
    $("confirmSave").hidden = true;
    $("hint").textContent = words.hint;
    $("problem").textContent = "";
  };
  $("reveal").onclick = () => visibility($("pass").type === "password");
  $("copyPass").onclick = async () => {
    if (!$("pass").value) return problem("Enter or generate a password first.");
    try {
      await navigator.clipboard.writeText($("pass").value);
      $("hint").textContent = "Copied to clipboard. Save it in your password manager.";
    } catch {
      visibility(true);
      $("pass").select();
      $("hint").textContent = "Use your browser’s Copy command.";
    }
  };
  return mode;
}
// Gives the fragment. A live link is offered by the caller, since Blood has to run first.
function readGuestLink() {
  const hash = location.hash;
  if (hash !== "#join" && !hash.startsWith("#join=") && !hash.startsWith("#friend=") && !hash.startsWith("#live=")) return "";
  history.replaceState(null, "", location.href.split("#")[0]);
  if (!$("gate")) return "";
  endFriend();
  $("ticket").value = hash.startsWith("#friend=") ? hash : inviteFromHash(hash);
  return hash;
}
// Loads the cryptography, Blood and the conversation view. True if they run.
async function startBlood() {
  loading("Opening Arterial", "Starting encryption…");
  try { await loadProvider(); }
  catch (error) {
    console.error(error);
    stop("Encryption unavailable","The embedded cryptography could not start. Reopen a verified copy in a recent browser.");
    return false;
  }
  loading("Opening Arterial", "Starting the workspace…");
  const module = await embeddedModule("binary");
  await startCiphers(module);
  wasm = (await WebAssembly.instantiate(module, {env})).exports;
  wasm.__wasm_call_ctors?.();
  firstView = await startView(await embeddedModule("view"));
  return true;
}
async function boot() {
  const joining = readGuestLink();
  const mode = desktop();
  $("gate").inert = true;
  if (!await startBlood()) return;
  loading("Opening Arterial", "Checking saved profiles…");
  await openDatabase().catch(() => {});
  const [passwords, keys, available] = await Promise.all([
    hasSavedProfile("peer-v3/").catch(() => false),
    hasSavedProfile("peer-pk1/").catch(() => false),
    supportsPasskeys().catch(() => false)
  ]);
  const known = passwords || keys;
  $("switchMethod").hidden = !available;
  $("keySupport").hidden = available;
  $("standardOnly").hidden = !!torNetwork;
  $("routes").hidden = !torNetwork;
  for (const {id,text} of introduction().places ?? []) $(id).textContent = text;
  if (joining) offerLive(joining);
  call("app_tor",utf8.encode(torNetwork));
  $("torNote").textContent = decoded(15);
  $("gate").dataset.preferKey = keys && !passwords && available ? "yes" : "no";
  call("app_landing", Number(!!joining), Number(known));
  $("status").textContent = known ? "Profile locked" : "";
  mode(decoded(15));
  // A guest link selects Join once. Locking this tab must return to Unlock.
  addEventListener("hashchange", () => {
    const link = readGuestLink();
    if (!link) return;
    offerLive(link);
    mode("join");
  });
  loading();
  $("gate").inert = false;
  for (const id of ["create","accept","resume","volunteer"]) $(id).onclick = () => enter(id);
  // Someone who returns, or follows a guest link, has one thing to fill in.
  if ($("new").hidden) land("#ticket","#pass","#resume");
  document.body.dataset.ready = "yes";
}
boot().catch(crash);
