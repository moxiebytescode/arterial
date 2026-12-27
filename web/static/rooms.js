// The invite pins the owner's signing key. Later announcements contain only
// certified public cards, room policy, verification keys and KEM ciphertexts.
const roomSuite = "arterial-rooms-1";
// A Tor community has its own prefix, so a copy that predates Tor refuses it instead of using Standard.
const torSuite = "arterial-tor-1";
const roomPacket = "00000000-0000-0000-0000-000000000000";
const empty = new Uint8Array();
const suiteOf = record => JSON.parse(record.update.body).tor ? torSuite : roomSuite;
const memberToken = record => utf8.encode(suiteOf(record) + "." + utf8.encode(JSON.stringify(record)).toBase64());
const parseMember = bytes => {
  const [prefix,body] = text.decode(bytes).split(".");
  const record = JSON.parse(text.decode(asBytes(body)));
  if (prefix !== suiteOf(record)) throw Error("Invalid community transport.");
  return record;
};
const announcement = body => utf8.encode(roomSuite + "/policy/" + body);

function signBoard(seed, catalog) {
  const body = JSON.stringify(catalog);
  const [signature] = pq("pq_sign",seed,announcement(body),random(32),3309);
  return {body, signature:signature.toBase64()};
}

function editBoard(ticket, previous = empty, id = "", title = "", mask = 0) {
  if (!call("app_edit_rooms",ticket,previous,utf8.encode(id),utf8.encode(title),mask))
    throw Error("Use a unique room name up to 64 bytes and include the creator. Limit 24 rooms.");
  return outputs[14].toBase64();
}

function createCommunity(tor) {
  const seed = random(32);
  const [key] = pq("pq_public",seed,1952);
  const catalog = {rev:1,host:decoded(2),board:editBoard(outputs[0]),keys:[key.toBase64()],boxes:[[]]};
  if (tor) {
    outputs[8] = null;
    call("app_tor_record",utf8.encode(torNetwork));
    catalog.tor = outputs[8].toBase64();
  }
  return memberToken({slot:1,ticket:decoded(0),seed:seed.toBase64(),secret:random(64).toBase64(),
    shared:[],update:signBoard(seed,catalog)});
}

function readCommunity(record, old = null) {
  const {update,slot} = record;
  const catalog = JSON.parse(update.body);
  const {rev,keys,boxes,host} = catalog;
  const invalid = () => { throw Error("Invalid community membership or room update."); };
  if (!Number.isSafeInteger(rev) || rev < 1 || !Number.isInteger(slot) || slot < 0 ||
      !Array.isArray(keys) || !keys.length || keys.length > 8 || slot > keys.length ||
      new Set(keys).size !== keys.length || !Array.isArray(boxes) || boxes.length !== keys.length) invalid();
  if (old && (rev <= old.catalog.rev || old.catalog.keys.some((key,i) => key !== keys[i]))) invalid();
  const publicKeys = keys.map(asBytes);
  if (publicKeys.some((v,i) => v.length !== 1952 || v.toBase64() !== keys[i]) ||
      !pq("pq_verify",publicKeys[0],announcement(update.body),asBytes(update.signature))) invalid();
  const tor = catalog.tor === undefined ? empty : asBytes(catalog.tor);
  const plan = call("app_plan",tor,old?.tor ?? empty,Number(!!old),utf8.encode(torNetwork));
  if (plan === 3) throw Object.assign(Error("This community uses a Tor network that this copy of Arterial doesn’t include. Nothing was sent."),{explained:true});
  if (!plan || (plan === 2) !== (catalog.tor !== undefined)) invalid();
  if (plan === 2 && !slot) throw Object.assign(Error("Tor communities don’t use volunteer mailboxes. Every member’s open tab helps. Ask the creator for a personal invite."),{explained:true});
  const board = asBytes(catalog.board);
  const ticket = utf8.encode(slot ? record.ticket : host);
  if (!call("app_check_rooms",ticket,utf8.encode(host),board,slot,keys.length,old?.board ?? empty)) invalid();
  const auth = {record,slot,ticket,board,catalog,tor,onion:plan === 2,keys:publicKeys,names:keys.map((_,i) => decoded(16+i)),
    packet:utf8.encode(JSON.stringify(update)),pair:empty};
  if (slot === 0) return auth;
  auth.sign = asBytes(record.seed);
  if (pq("pq_public",auth.sign,1952)[0].toBase64() !== keys[slot-1]) invalid();
  auth.pairs = new Uint8Array(keys.length*32);
  for (let i=0;i<keys.length;i++) {
    if (i === slot-1) continue;
    const shared = i < slot-1 ? asBytes(record.shared[i])
      : pq("pq_decap",asBytes(record.secret),asBytes(boxes[i][slot-1]),32)[0];
    if (shared.length !== 32 || (old && i < old.keys.length &&
        !shared.every((byte,j) => old.pairs[i*32+j] === byte))) invalid();
    auth.pairs.set(shared,i*32);
  }
  return auth;
}

// As in the disposable two-person fixture the creator provisions each
// identity. Each new pair gets a separate encapsulation. No room-wide key.
function extendCommunity(auth) {
  const prior = auth.catalog;
  const seed = random(32);
  const [key] = pq("pq_public",seed,1952);
  const boxes = [], shared = [];
  for (let i=0;i<prior.keys.length;i++) {
    const member = i ? parseMember(saved.get("invite/"+(i+1))) : auth.record;
    const [ct,ss] = pq("pq_encap",asBytes(member.secret),random(32),1088,32);
    boxes.push(ct.toBase64());
    shared.push(ss.toBase64());
  }
  const catalog = {rev:prior.rev+1,host:decoded(2),board:editBoard(outputs[0],auth.board),
    keys:[...prior.keys,key.toBase64()],boxes:[...prior.boxes,boxes],tor:prior.tor};
  const update = signBoard(auth.sign,catalog);
  const guest = {slot:catalog.keys.length,ticket:decoded(1),seed:seed.toBase64(),secret:random(64).toBase64(),shared,update};
  return {next:readCommunity({...auth.record,ticket:decoded(0),update},auth),guest:memberToken(guest)};
}

function manageRooms(current, apply) {
  const dialog = $("roomEditor");
  document.addEventListener("click", event => {
    const button = event.target.closest("#newRoom,#roomAccess");
    if (!button) return;
    const auth = current();
    const editing = button.id === "roomAccess";
    dialog.dataset.room = button.dataset.room || "";
    $("roomEditorTitle").textContent = editing ? "Manage room members" : "Create room";
    $("roomTitle").value = "";
    $("roomTitleLabel").hidden = editing;
    $("roomPrivacy").hidden = editing;
    $("roomPrivate").checked = editing;
    $("roomMembers").hidden = !editing;
    $("roomMembers").replaceChildren();
    auth.names.forEach((name,i) => {
      const row = document.createElement("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.value = String(1 << i);
      box.checked = i === 0 || !!(Number(button.dataset.mask) & (1 << i));
      box.disabled = i === 0;
      row.append(box,document.createTextNode(name + (i === 0 ? " (you)" : "")));
      $("roomMembers").append(row);
    });
    $("roomError").textContent = "";
    $("roomSave").textContent = editing ? "Save members" : "Create room";
    dialog.showModal();
    if (!editing) $("roomTitle").focus();
  });
  $("roomPrivate").onchange = () => { $("roomMembers").hidden = !$("roomPrivate").checked; };
  $("roomCancel").onclick = () => dialog.close();
  $("roomTitle").onkeydown = event => { if (event.key === "Enter") $("roomSave").click(); };
  $("roomSave").onclick = async () => {
    $("roomSave").disabled = true;
    try {
      const auth = current();
      const mask = $("roomPrivate").checked ? [...$("roomMembers").querySelectorAll(":checked")].reduce((m,x) => m | Number(x.value),0) : 0;
      const board = editBoard(auth.ticket,auth.board,dialog.dataset.room,$("roomTitle").value.trim(),mask);
      const update = signBoard(auth.sign,{...auth.catalog,rev:auth.catalog.rev+1,board});
      await apply(readCommunity({...auth.record,update},auth));
      dialog.close();
      if (!dialog.dataset.room) document.querySelector(".rooms li:last-child button")?.click();
    } catch (error) { $("roomError").textContent = error.message; }
    finally { $("roomSave").disabled = false; }
  };
}
