// What the dialogs need from the rest of the page, and what the page knows for them. js/dialogs.js describes the parts
// of `nativeDialogPage`, and `DialogPlace` in web/native/dialogs.blood those of `nativeDialogPlace`. `home` is an entry
// of `homes`. Nothing here reads or changes an element of the page.

// Direct connections of each Standard community. Its link asks for them while it opens, in place of the panel.
const nativeLinks = new Map();
devices = (workspace, receive, _standard, at) => {
  const record = "standard-reconnect/v1/" + workspace;
  let hear, wanted = 0;
  const links = directLinks({
    workspace, receive, introduce,
    stun: () => introduction().stun,
    introduction(slot) {
      // Blood ordered this only after both ticks. It checks the member once more and gives the key of the two.
      const role = call("app_introduction",at,slot,1,1);
      return role ? {key:outputs[30].slice(),identity:outputs[31].slice(),first:role === 1,wait:introduction().wait_ms} : null;
    },
    direct: directConnections(workspace,true),
    remembered() {
      const bytes = saved.get(record);
      return bytes?.length === 33 ? bytes : null;
    },
    remember(bytes) { saved.set(record,bytes); persist(); },
    forget() { if (saved.delete(record)) persist(); },
  });
  function tell() {
    if (!hear || !wanted) return;
    const slot = wanted;
    wanted = 0;
    hear({what:"link-dial",slot});
  }
  nativeLinks.set(at,{...links,watch(news) { links.watch(news); hear = news; tell(); }});
  return {
    send: links.send,
    end: links.end,
    // At the gate the person chose to connect to this member. Blood dials once it shows the community.
    dial(slot) { wanted = slot; tell(); },
    // Blood ends attempts itself when another community comes on screen, and reads the members with each `DialogPlace`.
    show() {},
    refresh() {},
  };
};

const nativeHosted = () => location.protocol === "https:" || (location.protocol === "http:" && isSecureContext);

function nativeDialogPage(home) {
  const {at} = home, listing = () => home.auth.place + "listing/";
  // Asks Blood which keys open the profile afterwards, then makes it so. Gives how many those are.
  async function change(id, add, held) {
    const open = vault;
    if (!call("app_change_keys",await savedKeys(),utf8.encode(open.id),open.used,id,Number(add))) throw refusal();
    const ids = JSON.parse(decoded(24));
    await changeKeys(open,ids,held);
    rememberKey(id,add);
    return ids.length;
  }
  const own = () => ({id:vault.used,material:vault.material});
  return {
    // Without a secure address there is no clipboard, and that is a refusal like any other.
    copy: async text => navigator.clipboard.writeText(text),
    qr(text) {
      const code = qrcode(0,"M");
      code.addData(text,"Byte");
      code.make();
      return {size:code.getModuleCount(),dark:(x,y) => code.isDark(y,x)};
    },
    addMember: async name => (await home.addMember(name)).names.length,
    invitation(slot) {
      if (!call("app_invitation",at,slot)) return null;
      const code = decoded(0);
      const level = guestCode.test(code) ? call("app_invite_links",Number(nativeHosted()),Number(home.tor),Number(!!introduction().by),utf8.encode(code),utf8.encode(torNetwork)) : 0;
      return {code,level:Number(level)};
    },
    // The caller wipes its copy.
    ticket() {
      if (!call("app_device_ticket",at)) return null;
      const ticket = outputs[24].slice();
      outputs[24].fill(0);
      return ticket;
    },
    preview(code) {
      if (!call("app_preview_added",utf8.encode(code),utf8.encode(torNetwork))) throw refusal();
      return JSON.parse(decoded(24));
    },
    async add(tag, text, name) {
      const added = call("app_add",utf8.encode(tag),utf8.encode(text),utf8.encode(name),utf8.encode(torNetwork));
      if (!added) throw refusal();
      try {
        // Nothing of it may leave before it is saved.
        await durable;
        if (stopped) return;
        const opened = connect(added);
        opened.start();
        showHome(opened);
      } catch (error) {
        // The profile has it now, so this is no refusal.
        if (!stopped) crash(error);
        throw error;
      }
    },
    async addKey(signal, tell) {
      const listed = JSON.parse(text.decode(await savedKeys())).flatMap(profile => profile.keys ?? []);
      const known = new Set([...rememberedKeys(),...listed,vault.used.toBase64()]);
      const key = await askKey(true,true,[...known].map(asBytes),{signal,tell});
      try {
        // The browser may say yes to somebody who left. After "Saving" nobody can.
        tell("Saving");
        signal.throwIfAborted();
        return await change(key.id,true,[own(),key]);
      } finally { forgetKey(key.material); }
    },
    async removeKey() {
      const id = vault.record.keys?.map(key => key.id).find(key => key.toBase64() !== vault.used.toBase64());
      if (!id) throw Error("There is no other key to remove.");
      return change(id,false,[own()]);
    },
    // This side shows the code, and has nothing to prepare.
    transport: (session,tor,seed,remote,factor,open,receive) => pairTransport(session,tor,seed,remote,factor,true,open,receive),
    box: signalBox,
    sealFor,
    links: home.tor ? null : nativeLinks.get(at) ?? null,
    listings: () => [...saved].filter(([key]) => key.startsWith(listing())).map(([,token]) => text.decode(token)),
    saveListing(key, token) { saved.set(listing() + key,utf8.encode(token)); persist(); },
    forgetListing(key) { if (saved.delete(listing() + key)) persist(); },
  };
}

// Reads only. The same facts give the same text.
function nativeDialogPlace(home) {
  const {auth, tor} = home, who = introduction();
  const words = id => who.places?.find(place => place.id === id)?.text ?? "";
  const kept = name => auth.owner && saved.has(auth.place + name) ? text.decode(saved.get(auth.place + name)) : "";
  call("app_add_note",Number(tor),Number(!!torNetwork));
  const add_note = decoded(15);
  return {
    title:titleOf(home), names:auth.names, slot:auth.slot, invites:auth.invites,
    manages:auth.manages, space:auth.space, owner:auth.owner, linked:auth.linked, linkable:auth.linkable, rooms:auth.rooms,
    onion:tor, hosted:nativeHosted(), page:location.origin + location.pathname,
    listing:kept("public"), ticket:tor ? "" : kept("host"),
    keys:vault?.used ? vault.record.keys?.length ?? 1 : 0,
    add_note,
    introducing:{
      by:who.by, friend:who.friend ?? "", device:who.device ?? "", approve:who.approve ?? "", delivered:who.delivered ?? "",
      live:words("liveNote"), host:words("hostAutoNote"), internet:words("internetNote"),
      automatic:words("automaticNote"), remember:words("rememberNote"),
    },
  };
}
