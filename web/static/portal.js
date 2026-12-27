
// Every tab keeps a mailbox and serves the others: see mailbox/delivery.blood. This passes packets
// between that module and the community link, and shows the community.
const decoded = i => text.decode(outputs[i]);
function connect(member, owner, auth) {
  const roster = auth => [auth.catalog ? utf8.encode(auth.catalog.host) : auth.ticket,auth.board ?? empty];
  const delivery = call("app_delivery",...roster(auth),auth.slot);
  if (!delivery) throw Error("Could not open this tab’s mailbox.");
  signed = (...packet) => isSigned(auth,...packet);
  // Which request of this tab an answer belongs to.
  const asked = new Map();
  const revision = () => auth.catalog?.rev ?? 0;
  const policy = () => ({id:roomPacket,reply:true,rev:revision(),bytes:auth.packet});
  function publishPolicy() {
    if (!auth.catalog || stopped) return;
    link.send(0,EVERYONE,policy());
  }
  function installRooms() {
    if (auth.catalog && member && !call("app_rooms",tab,auth.board,auth.pairs,auth.slot))
      throw Error("Could not install this room roster.");
  }
  async function apply(next, guest) {
    if (stopped || next.catalog.rev <= revision()) return;
    if (member && !call("app_rooms",tab,next.board,next.pairs,next.slot)) throw Error("Invalid room update.");
    if (!call("app_delivery_admit",delivery,...roster(next))) return stop("Invalid roster","Reopen this workspace.");
    auth = next;
    saved.set("ticket",memberToken(next.record));
    if (guest) saved.set("invite/"+next.keys.length,guest);
    if (owner) saved.set("host",memberToken({slot:0,update:next.record.update}));
    await persist();
    if (owner) {
      $("hostKey").value = text.decode(saved.get("host"));
      if ($("inviteSelect").value) $("inviteSelect").onchange();
    }
    publishPolicy();
  }
  // Negotiate the signed roster before processing application frames. Revision
  // hints are untrusted. Only the pinned owner can advance the local policy.
  function sync(data, respond) {
    if (!auth.catalog) return false;
    if (data.id === roomPacket) {
      if (data.rev < revision()) respond(policy());
      if (!owner && data.rev > revision() && data.bytes.length <= 262144) {
        try {
          const update = JSON.parse(text.decode(data.bytes));
          const next = readCommunity({...auth.record,update},auth);
          apply(next).catch(crash);
        } catch { /* Ignore invalid, stale or unrelated announcements. */ }
      }
      return true;
    }
    if (data.rev !== revision()) {
      respond(policy());
      return true;
    }
    return false;
  }
  // Another tab asked for something or answered.
  function receive(data, respond) {
    if (stopped || sync(data,respond)) return;
    if (data.reply) {
      const tag = asked.get(data.id);
      if (tag !== undefined) pass(tag,call("app_hear",tab,delivery,tag,data.bytes));
      return;
    }
    if (!call("app_serve",delivery,data.bytes)) return;
    const bytes = outputs[6];
    durable.then(() => { if (!stopped) respond({id:data.id, reply:true, rev:revision(), bytes}); }, () => {});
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
    await link.send(bulk,HOSTS,{id,bytes,get rev() { return revision(); }});
    asked.delete(id);
    pass(tag,call("app_end",tab,delivery,tag));
  }
  const link = communityLink(auth.tor ?? empty,{room:(auth.catalog ? roomSuite : suite) + "/" + decoded(3),workspace:decoded(3)},receive,showRoute);
  const tor = link.tor;
  function showRoute(state) {
    const chip = $("torState");
    chip.dataset.state = state;
    const words = {connected:"Tor connected",connecting:"Connecting to Tor",waiting:"Reconnecting to Tor"}[state];
    chip.title = words;
    chip.setAttribute("aria-label",words);
    chip.querySelector("use").setAttribute("href",{connected:"#icon-tor",connecting:"#icon-tor-wait",waiting:"#icon-tor-off"}[state]);
  }
  // The core hands Tor work only to onionSend, so the other path has nothing to carry it.
  if (tor) onionSend = request;
  else transport = request;
  // A tab that was away learns the directory choices of whoever is here.
  if (member) setInterval(() => { if (!stopped) call("app_announce",tab,delivery); },60000);
  $("pass").value = "";
  $("gate").remove();
  if (!member) $("nav").replaceChildren();
  $("links").hidden = false;
  $("lock").hidden = false;
  $("clock").before($("links"), $("lock"));
  if (tor) {
    // Nothing else in this tab may open a peer connection either.
    globalThis.RTCPeerConnection = undefined;
    const chip = document.createElement("button");
    chip.id = "torState";
    chip.className = "signal";
    chip.dataset.state = "connecting";
    chip.dataset.help = "Connection";
    chip.title = "Connecting to Tor";
    chip.setAttribute("aria-label",chip.title);
    chip.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#icon-tor-wait"/></svg>';
    $("status").after(chip);
    $("pair").remove();
    $("connectNote").textContent = "This community only uses the private Tor network. Members can join from any device that can open this page. Every open tab helps deliver. If nobody else is here, messages wait.";
    $("deviceNote").textContent = "This invite works on other devices too. Open this same address there and choose Join.";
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
  $("role").textContent = decoded(4) + (member ? " · Member" : " · Volunteer");
  $("lock").onclick = async () => {
    link.close();
    stopped = true;
    document.body.replaceChildren();
    await durable;
    location.reload();
  };
  if (!auth.catalog && member) {
    $("connectNote").textContent = "This is an earlier two-person community. Create a new community to use rooms.";
  }
  if (owner) {
    $("role").textContent = "Mailbox running in this tab";
    function showInvite(index) {
      $("copyState").textContent = "";
      $("manual").open = false;
      $("copyGuest").textContent = "Copy invite";
      const name = auth.catalog ? auth.names[index-1] : decoded(10);
      $("inviteName").textContent = "Invite " + name;
      if (auth.catalog) {
        const record = parseMember(saved.get("invite/"+index));
        $("guestKey").value = text.decode(memberToken({...record,update:auth.record.update}));
        $("inviteSelect").replaceChildren(...auth.names.slice(1).map((n,i) => new Option(n,String(i+2))));
        $("inviteSelect").value = String(index);
        $("invitePicker").hidden = auth.keys.length < 3;
      } else $("guestKey").value = text.decode(saved.get("guest"));
      $("hostKey").value = text.decode(saved.get("host"));
    }
    $("inviteSelect").onchange = () => showInvite(Number($("inviteSelect").value));
    if (auth.catalog) {
      manageRooms(() => auth,apply);
      if (auth.keys.length > 1) showInvite(auth.keys.length);
    } else if (saved.has("guest")) showInvite(2);
    const dialog = $("invitations");
    document.body.dataset.owner = "yes";
    const hasGuest = () => auth.catalog ? auth.keys.length > 1 : saved.has("guest");
    const hasSpace = () => auth.catalog ? auth.keys.length < 8 : !hasGuest();
    function updateInvites() {
      $("backup").hidden = tor || !hasGuest();
      $("existingInvite").hidden = !hasGuest();
      $("anotherGuest").hidden = !hasSpace();
    }
    function openInvites(share) {
      const page = call("app_invite_page", Number(hasGuest()), Number(hasSpace()), Number(share));
      if (!page) return;
      $("links").open = false;
      $("share").hidden = page !== 2;
      $("addGuest").hidden = page !== 1;
      $("inviteTitle").textContent = page === 2 ? "Invite ready" : "Invite someone";
      $("inviteError").textContent = "";
      $("guest").value = "";
      if (page === 2) showInvite(Number($("inviteSelect").value) || 2);
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
      (page === 1 ? $("guest") : $("copyGuest")).focus();
    }
    for (const label of dialog.querySelectorAll(".inviteCommunity")) label.textContent = decoded(4);
    updateInvites();
    $("existingInvite").onclick = () => openInvites(true);
    $("anotherGuest").onclick = () => openInvites(false);
    document.addEventListener("click", event => {
      if (event.target.closest("#inviteSomeone,#inviteFromChat")) openInvites(false);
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
      if (!name) { $("inviteError").textContent = "Enter a guest name."; return; }
      $("inviteError").textContent = "";
      $("makeInvite").disabled = $("closeInvite").disabled = $("existingInvite").disabled = true;
      try {
        if (!call("app_add_guest",auth.ticket,saved.get("authority"),utf8.encode(name)))
          throw Error("Choose a name that isn’t already in this community.");
        if (auth.catalog) {
          const {next,guest} = extendCommunity(auth);
          await apply(next,guest);
          $("guest").value = "";
          showInvite(auth.keys.length);
        } else {
          const [ticket,guest,host] = await provisionPair(saved.get("ticket"));
          const next = await readPair(ticket);
          if (!call("app_creator_mailbox", next.ticket) || !call("app_delivery_admit",delivery,...roster(next)) || stopped) throw Error("Could not update the mailbox.");
          saved.set("ticket",ticket);
          saved.set("guest",guest);
          saved.set("host",host);
          saved.delete("authority");
          await persist();
          if (stopped) return;
          if (next.keys && !call("app_install_pair",tab,next.pair))
            return stop("Reopen workspace","Unlock the saved profile to finish opening the invitation.");
          auth = next;
          showInvite(2);
        }
        updateInvites();
        openInvites(true);
      } catch (error) {
        if (!stopped) $("inviteError").textContent = error.message;
      } finally { $("makeInvite").disabled = $("closeInvite").disabled = $("existingInvite").disabled = false; }
    };
    $("copyGuest").onclick = async () => {
      const selected = $("guestKey").value;
      try {
        await navigator.clipboard.writeText(selected);
        if ($("guestKey").value !== selected) return;
        $("copyState").textContent = "Copied. Send it privately or try the guest tab below.";
        $("copyGuest").textContent = "Invite copied";
      } catch {
        if ($("guestKey").value !== selected) return;
        $("manual").open = true;
        $("guestKey").select();
        $("copyGuest").textContent = "Select Copy in your browser";
      }
    };
    if (saved.has("public")) {
      call("app_public_code", saved.get("public"));
      $("publish-list").innerHTML = decoded(8);
      $("my-listing").hidden = false;
    }
    $("links").open = false;
    $("closeInvite").onclick = () => dialog.close();
    dialog.onclose = () => { $("manual").open = false; $("guest").value = ""; };
  }
  for (const [k,v] of saved) if (k.startsWith("listing/")) showListing(v);
  $("import-list").onclick = () => {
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
        saved.set("listing/" + decoded(9),token);
        added++;
      } else if (line.trim()) rejected.push(line);
    }
    if (added) persist();
    $("listing-input").value = rejected.join("\n");
    result.classList.toggle("success", !!added && !rejected.length);
    result.textContent = rejected.length ? added + " verified. Check the remaining lines."
      : added ? added + (added === 1 ? " listing verified." : " listings verified.") : "Paste a listing first.";
  };
  if (member) {
    // Nothing here may be sealed without ML-KEM. Say so before the core refuses each message.
    if (!(auth.pair instanceof Uint8Array)) throw Error("This profile has no post-quantum keys. Nothing was opened.");
    // The signed record already pins the network. The saved pin is checked again on every reopening.
    if (tor) launch(saved.has("onion-network") ? "" : decoded(5),true,torNetwork,auth.pair);
    else launch(decoded(5), false, "", auth.pair);
    installRooms();
  }
  else {
    $("status").textContent = decoded(4);
    $("people").innerHTML = "<div class='gate'><h1>Mailbox running</h1><p>Keep this tab open for offline delivery. Lock the profile to stop.</p></div>";
  }
}

function showListing(token) {
  if (!call("app_listing",token)) return false;
  const id = "listing-" + decoded(9);
  const row = $(id) || document.createElement("article");
  row.id = id;
  row.innerHTML = decoded(8);
  row.querySelector(".forget").onclick = () => {
    saved.delete("listing/" + id.slice(8));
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
    const snapshot = await transaction(undefined,false,id);
    if (!snapshot) continue;
    try {
      const key = await storageKey(password,snapshot.salt);
      const entries = await readSnapshot(id,snapshot,key);
      const label = entries.find(([k]) => k === "profile-label");
      if (label && call("app_access",0,1,1)) matches.push({id,name:text.decode(asBytes(label[1]))});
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

// Tor connects as soon as someone picks it or pastes a Tor invite, before any profile exists.
let inviteTor = false;
function networkStart() {
  if (!$("gate")) return 2;
  const creating = !$("new").hidden;
  const choice = creating ? ($("useTor").checked ? 2 : $("useStandard").checked ? 1 : 0) : !$("join").hidden && inviteTor ? 2 : 1;
  const tor = !!torNetwork && choice === 2;
  if (tor) torOpen(networkStart);
  else torEnd();
  const answer = call("app_network",Number(!!torNetwork),choice,Number(!!torLine?.up));
  $("create").disabled = $("accept").disabled = answer === 1;
  const words = !tor ? "" : answer === 1
    ? "Connecting to Tor… You can " + (creating ? "create the community" : "join") + " once it’s connected."
    : "Connected to Tor.";
  if ($("networkState").textContent !== words) $("networkState").textContent = words;
  return answer;
}

async function enter(action, selectedId = null) {
  const gate = $("gate");
  if (gate.inert) return;
  clearChoices();
  $("resume").hidden = action !== "resume";
  gate.inert = true;
  gate.setAttribute("aria-busy","true");
  $("problem").textContent = "";
  try {
    await accessProfile(action,selectedId);
  } catch (error) {
    if ($("problem")) problem(error.message);
  } finally {
    gate.inert = false;
    gate.removeAttribute("aria-busy");
    if ($("choices") && !$("choices").hidden) $("matches").firstChild.focus();
  }
}

async function accessProfile(action,selectedId) {
  if (action === "create" && !field("community")) return problem("Enter a community name.");
  if (action === "create" && !field("myname")) return problem("Enter your display name.");
  if (action === "accept" && $("preview").hidden) return problem("Paste a complete personal invite from your community’s creator.");
  if (action === "volunteer" && $("volunteer").hidden) return problem("Paste the volunteer ticket from your community’s creator.");
  if (action === "create" || action === "accept") {
    const answer = networkStart();
    if (answer === 0) return problem("Choose how members connect.");
    if (answer === 1) return problem("Wait until Tor is connected.");
  }
  const useTor = $("useTor").checked;
  const usingKey = !$("keyInfo").hidden;
  const oldName = !usingKey && action === "resume" && $("previous").open ? field("oldName") : "";
  let id = selectedId;
  let pass;
  if (usingKey) {
    const profile = await passkeyProfile(action !== "resume");
    id = profile.id;
    pass = profile.material;
  } else {
    pass = $("pass").value;
    if (pass.length < 12) return problem("Use at least 12 characters.");
    if (generated && action === "resume") return problem("Use the original password to unlock a saved profile.");
    if (generated && !$("kept").checked) return problem("Save your generated password, then confirm you’ve saved it.");
    if (action !== "resume") id = "peer-v3/" + crypto.randomUUID();
    else if (!oldName && !id) {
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
  }
  return unlock(oldName || id, pass, action !== "resume", async () => {
    if (action === "create") {
      const fields = ["community","myname"].map(field);
      call("app_create", ...fields.map(v => utf8.encode(v)));
      saved.set("ticket",createCommunity(useTor));
      saved.set("authority",outputs[12]);
      outputs[12] = null;
      saved.set("public",outputs[7]);
    } else if (action !== "resume") saved.set("ticket",utf8.encode(field("ticket")));
    const auth = await readPair(saved.get("ticket"),saved.has("authority"));
    const role = call("app_ticket", auth.ticket, Number(!!auth.onion));
    const member = role === 1;
    if (role && member !== (auth.slot !== 0)) throw Error("Wrong invite role.");
    if (!role || (action === "volunteer" && member) || (action === "accept" && !member))
      throw Error("Check that you used a personal invite for Join or a volunteer ticket for Host mailbox.");
    const creator = saved.has("guest") || saved.has("authority");
    const owner = member && creator && call("app_creator_mailbox", auth.ticket);
    if (creator && !owner) throw Error("Could not verify the creator’s mailbox.");
    if (!!owner !== (auth.slot === 1)) throw Error("Invalid creator credentials.");
    if (action !== "resume") {
      const name = member ? decoded(13) : "Mailbox";
      saved.set("profile-label",utf8.encode(name + " · " + decoded(4)));
      await persist(true);
    }
    connect(member, owner, auth);
  }, id);
}
// Check a pasted ticket before asking the guest to create a profile. Keep the
// input local and recheck on submit. Stale reads cannot replace a later paste.
async function inspectInvite() {
  const value = field("ticket");
  $("ticketStatus").textContent = "";
  $("problem").textContent = "";
  $("preview").hidden = true;
  $("inviteEntry").hidden = false;
  $("accept").hidden = $("join").hidden;
  $("volunteer").hidden = true;
  inviteTor = false;
  networkStart();
  if (!value || $("join").hidden) return;
  try {
    const auth = await readPair(utf8.encode(value));
    if (!$("ticket") || field("ticket") !== value || $("join").hidden) return;
    const kind = call("app_preview_guest", auth.ticket);
    if (!kind || (kind === 2) !== (auth.slot === 0)) throw Error();
    const hosting = kind === 2;
    $("joinCommunity").textContent = decoded(4);
    $("joinRole").textContent = hosting ? "Volunteer mailbox" : "Joining as ";
    $("joinName").textContent = hosting ? "" : decoded(13);
    inviteTor = !!auth.onion;
    $("joinRoute").hidden = !inviteTor;
    networkStart();
    $("inviteEntry").hidden = true;
    $("preview").hidden = false;
    $("accept").hidden = hosting;
    $("volunteer").hidden = !hosting;
    $("ticketStatus").textContent = hosting
      ? "This tab will store the private roster and encrypted deliveries. Keep it open to host."
      : "Check the name and community, then choose your own password.";
    if (!$("gate").inert) ($("keyInfo").hidden ? $("pass") : hosting ? $("volunteer") : $("accept")).focus();
  } catch (error) {
    if ($("ticket") && field("ticket") === value && !$("join").hidden)
      $("ticketStatus").textContent = error.explained ? error.message : "Invite not recognized. Ask the creator to resend the full private invite.";
  }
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
  for (const name of ["Chat","Directory","Files","Settings"]) {
    const el = document.createElement("button");
    el.disabled = true;
    el.title = "Open a community to use " + name;
    el.innerHTML = '<svg aria-hidden="true" class="icon" viewBox="0 0 64 64"><use href="#icon-' + name + '"/></svg><span>' + name + '</span>';
    $("nav").append(el);
  }
  function method(key) {
    const returning = !$("returning").hidden;
    clearChoices();
    $("resume").hidden = !returning;
    $("problem").textContent = "";
    $("passwordFields").hidden = key;
    $("keyInfo").hidden = !key;
    $("keyLabel").hidden = !key;
    $("previous").hidden = key;
    $("passwordLabel").hidden = key;
    $("switchMethod").textContent = key ? "Use a password instead" : "Use a passkey instead";
    $("resume").textContent = key ? "Unlock with passkey" : "Unlock desktop";
    $("keyHint").textContent = returning
      ? "Choose the passkey for this browser’s saved profile."
      : "Create a passkey on your device. You’ll need both the passkey and this browser’s data to return.";
    if (key) visibility(false);
  }
  $("switchMethod").onclick = () => {
    method($("keyInfo").hidden);
    if ($("keyInfo").hidden) $("pass").focus();
  };
  function mode(id) {
    for (const button of $("modes").querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button.dataset.mode === id));
    }
    clearChoices();
    for (const section of ["new","create"]) $(section).hidden = id !== "new";
    $("volunteer").hidden = true;
    for (const section of ["join","accept"]) $(section).hidden = id !== "join";
    for (const section of ["returning","resume"]) $(section).hidden = id !== "resume";
    const returning = id === "resume";
    method(returning && $("gate").dataset.preferKey === "yes");
    $("intro").textContent = returning ? "Open a profile saved in this browser."
      : id === "join" ? "Join a community with an invite from its creator."
      : "Start alone and invite people later.";
    $("passwordLabel").textContent = returning ? "Your password" : "Choose a password";
    $("passwordTools").hidden = returning;
    $("hint").textContent = returning ? "" : "Save your password. It can’t be recovered.";
    $("problem").textContent = "";
    if (returning && generated) {
      $("pass").value = "";
      generated = false;
      $("confirmSave").hidden = true;
      $("copyPass").hidden = true;
    }
    if (returning) visibility(false);
    networkStart();
    if (id === "join") inspectInvite();
  }
  for (const id of ["useStandard","useTor"]) $(id).onchange = () => { $("problem").textContent = ""; networkStart(); };
  $("ticket").oninput = inspectInvite;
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
    $("resume").hidden = $("returning").hidden;
  }
  $("oldName").oninput = resetSelection;
  $("previous").ontoggle = resetSelection;
  $("pass").oninput = () => {
    resetSelection();
    $("copyPass").hidden = !$("pass").value;
    generated = false;
    $("confirmSave").hidden = true;
    $("hint").textContent = $("returning").hidden ? "Save your password. It can’t be recovered." : "";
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
async function boot() {
  const mode = desktop();
  $("gate").inert = true;
  try { await loadProvider(); }
  catch (error) {
    console.error(error);
    return stop("Encryption unavailable","The embedded cryptography could not start. Reopen a verified copy in a recent browser.");
  }
  wasm = (await WebAssembly.instantiate(await embeddedModule("binary"), {env})).exports;
  wasm.__wasm_call_ctors?.();
  await openDatabase().catch(() => {});
  const [passwords, keys, available] = await Promise.all([
    hasSavedProfile("peer-v3/").catch(() => false),
    hasSavedProfile("peer-pk1/").catch(() => false),
    supportsPasskeys().catch(() => false)
  ]);
  const known = passwords || keys;
  $("switchMethod").hidden = !available;
  $("keySupport").hidden = available;
  $("routes").hidden = !torNetwork;
  $("torNote").textContent = torNetwork ? "Private Tor network available" : "Tor not included in this copy";
  $("gate").dataset.preferKey = keys && !passwords && available ? "yes" : "no";
  call("app_landing", Number(location.hash === "#join"), Number(known));
  $("status").textContent = known ? "Profile locked" : "";
  mode(decoded(15));
  // A guest link selects Join once. Locking this tab must return to Unlock.
  if (location.hash === "#join") history.replaceState(null, "", location.href.split("#")[0]);
  $("gate").inert = false;
  for (const id of ["create","accept","resume","volunteer"]) $(id).onclick = () => enter(id);
  document.body.dataset.ready = "yes";
}
boot().catch(crash);
