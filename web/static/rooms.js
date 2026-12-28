// mailbox/membership.blood reads, checks and changes communities. This only shows the room editor.
const roomPacket = "00000000-0000-0000-0000-000000000000";

// What Blood says about the membership `at` after opening or changing it.
function membership(at) {
  if (!call("app_facts",at)) throw refusal();
  const all = outputs[27], keys = [];
  for (let i=0;i<all.length;i+=1952) keys.push(all.subarray(i,i+1952));
  return {...JSON.parse(decoded(24)),at,keys,sign:outputs[25],pair:outputs[26],packet:outputs[28],tor:outputs[29]};
}

function manageRooms() {
  const dialog = $("roomEditor");
  document.addEventListener("click", event => {
    const button = event.target.closest("#newRoom,#roomAccess");
    if (!button) return;
    const {auth} = front;
    const editing = button.id === "roomAccess";
    dialog.dataset.room = button.dataset.room || "";
    $("roomCommunity").textContent = auth.community;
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
    const home = front;
    try {
      const mask = $("roomPrivate").checked ? [...$("roomMembers").querySelectorAll(":checked")].reduce((m,x) => m | Number(x.value),0) : 0;
      await home.changeRoom(dialog.dataset.room,$("roomTitle").value.trim(),mask);
      // The person may have closed this and opened another community while it was saved.
      if (home !== front) return;
      dialog.close();
      if (!dialog.dataset.room) document.querySelector(".rooms li:last-child button")?.click();
    } catch (error) { $("roomError").textContent = error.message; }
    finally { $("roomSave").disabled = false; }
  };
}
