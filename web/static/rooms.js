// mailbox/membership.blood reads, checks and changes communities. This only shows the editors.
const roomPacket = "00000000-0000-0000-0000-000000000000";

// What Blood says about the membership `at` after opening or changing it.
function membership(at) {
  if (!call("app_facts",at)) throw refusal();
  const all = outputs[27], keys = [];
  for (let i=0;i<all.length;i+=1952) keys.push(all.subarray(i,i+1952));
  const facts = JSON.parse(decoded(24));
  return {...facts,rev:facts.mark || facts.rev,at,keys,sign:outputs[25],pair:outputs[26],packet:outputs[28],tor:outputs[29]};
}

function manageRooms() {
  const dialog = $("roomEditor");
  document.addEventListener("click", event => {
    const button = event.target.closest("#newRoom,#roomAccess");
    if (!button) return;
    const {auth} = front;
    const editing = button.id === "roomAccess";
    dialog.dataset.room = button.dataset.room || "";
    // The boxes stand for places in the list of members as it is now.
    dialog.dataset.seen = String(auth.rev);
    $("roomCommunity").textContent = titleOf(front);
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
      const own = i === auth.slot-1;
      box.disabled = own || i === 0;
      box.checked = box.disabled || !!(Number(button.dataset.mask) & (1 << i));
      row.append(box,document.createTextNode(name + (own ? " (you)" : i === 0 ? " (creator)" : "")));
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
    const home = front;
    try {
      const mask = $("roomPrivate").checked ? [...$("roomMembers").querySelectorAll(":checked")].reduce((m,x) => m | Number(x.value),0) : 0;
      const rooms = document.querySelectorAll(".rooms li").length;
      const saved = home.changeRoom(dialog.dataset.room,$("roomTitle").value.trim(),mask,dialog.dataset.seen);
      // A new room is in the list already. Opening it only after the save could take the person out of another one.
      if (document.querySelectorAll(".rooms li").length > rooms) document.querySelector(".rooms li:last-child button").click();
      await saved;
      // The person may have closed this and opened another community while it was saved.
      if (stopped || home !== front) return;
      dialog.close();
    } catch (error) { if (!stopped) $("roomError").textContent = error.message; }
    finally {
      // A failed save has already taken the editor off the page.
      if (!stopped) {
        $("roomSave").disabled = false;
        if (dialog.open) land("#roomSave");
      }
    }
  };
}

// The creator makes and removes admins. An admin reads which of their changes did not count.
function manageAdmins() {
  const dialog = $("adminEditor");
  let home, who, on;
  document.addEventListener("click", event => {
    if (event.target.closest("#readLost")) front.readLost().catch(crash);
    const button = event.target.closest("[data-appoint]");
    if (!button) return;
    home = front, who = button.dataset.appoint, on = button.dataset.on === "true";
    if (!call("app_appoint_words",home.at,utf8.encode(who),Number(on))) return;
    const words = JSON.parse(decoded(24));
    $("adminTitle").textContent = words.title;
    $("adminLines").replaceChildren(...words.lines.map(line => Object.assign(document.createElement("p"),{textContent:line})));
    $("adminSave").textContent = words.button;
    $("adminError").textContent = "";
    dialog.showModal();
  });
  $("adminCancel").onclick = () => dialog.close();
  $("adminSave").onclick = async () => {
    $("adminSave").disabled = true;
    try {
      await home.appoint(who,on);
      dialog.close();
    } catch (error) { if (!stopped) $("adminError").textContent = error.message; }
    finally {
      if (!stopped) {
        $("adminSave").disabled = false;
        if (dialog.open) land("#adminSave");
      }
    }
  };
}
