// Connects this tab to the other members' tabs, each at their own address over Tor. All Tor communities of the
// profile share one Tor client. web/homes.blood decides everything. This does its orders in turn, and tells it what
// Tor reports, the time and what the page has done.
let tabPeers = null;

// The way of community `at`, which is its membership. After a change, call `admit`.
//   receive(packet, respond)  Returns a promise if work on the packet goes on afterwards.
//   told(what, id)            4: packet `id` or its answer is moving. 5: nobody is left to answer it.
//   changed(chat, bulk)       Whether small packets and large ones can leave.
function torPeers(at, receive, told, changed) {
  tabPeers ??= openPeers();
  return tabPeers.join(at,{receive,told,changed,leaving:new Map()});
}

function openPeers() {
  const now = () => BigInt(Math.ceil(performance.now()));
  const peers = call("app_peers_open",now());
  const joined = new Map();
  const orders = [];
  // A refused call gave no orders. Any that wait here are those of a call that is not done.
  const ask = (...args) => {
    const answer = call(...args);
    if (answer !== false) obey();
    return answer;
  };
  let busy = false, closed = false;
  function step(what, about = 0n, bytes = empty, at = 0n) {
    if (closed || stopped) return;
    ask("app_peers",peers,at,what,about,bytes,now(),random(32));
  }
  function pass(at, seat, large, {id,reply,rev,bytes}) {
    if (closed || stopped) return false;
    return !!ask("app_peers_send",peers,at,seat,large,!!reply,utf8.encode(id),utf8.encode(rev),bytes,now());
  }
  function left(home, id, whole) {
    home.leaving.get(id)?.(whole);
    home.leaving.delete(id);
  }
  // What follows from one order waits until the earlier ones are done. Otherwise a resume could overtake the
  // pause that came before it.
  function obey() {
    orders.push(...peerOrders.splice(0));
    if (busy) return;
    busy = true;
    try { while (orders.length && !closed && !stopped) follow(orders.shift()); }
    finally { busy = false; }
  }
  function follow({kind,at,about,flag,rev,ticket,bytes,name}) {
    const {client} = tor, home = joined.get(at);
    if (kind === 1) {
      // Only the final address can be temporary. End it before adding a community.
      if (tor.invite?.address) tor.invite.fail();
      const address = client.host(name,bytes.subarray(0,32),bytes.subarray(32),BigInt(joined.size),at);
      name.fill(0);
      step(11,address,empty,at);
      if (home && !address && !home.ready) home.changed(false,false);
    } else if (kind === 2) client.callers(about,bytes);
    else if (kind === 3) step(9,client.dial(about,bytes.subarray(0,32),bytes.subarray(32)),name,at);
    else if (kind === 4) {
      if (client.send(about,bytes)) return;
      client.close(about);
      step(3,about);
    } else if (kind === 5) {
      console.debug("Closed a connection:",text.decode(name));
      client.close(about);
    } else if (kind === 6) client.pause(about,flag);
    else if (!home) return;
    else if (kind === 7) {
      const packet = {id:text.decode(name),reply:flag,rev:text.decode(rev),bytes};
      const work = home.receive(packet,answer => pass(at,about,!!answer.file,answer));
      if (ticket) Promise.resolve(work).then(() => step(10,ticket,empty,at));
    } else if (kind === 8) left(home,text.decode(name),true);
    else if (kind === 11) { home.ready = true; report(home); }
    else home.told(kind === 9 ? 4 : 5,text.decode(name));
  }
  const route = ready => {
    step(8,ready ? 1n : 0n);
    if (!ready) for (const home of joined.values()) {
      home.ready = false;
      home.changed(false,false);
    }
  };
  const tor = torOpen(route);
  tor.heard = step;
  function report(home) {
    if (home.ready) home.changed(!tor.paused,!tor.paused);
  }
  tor.onPause = () => joined.forEach(report);
  if (tor.up) step(8,1n);
  return {
    join(at, home) {
      if (!call("app_peers_join",peers,at,now(),random(32))) throw Error("Could not open this tab’s connections.");
      joined.set(at,home);
      // The link that asked for this does not know it yet.
      queueMicrotask(obey);
      const {leaving} = home;
      return {
        // Resolves once one other tab has all of a request, or with false if none will.
        send: (large, packet) => new Promise(done => {
          if (!packet.reply) leaving.set(packet.id,done);
          if (!pass(at,0n,large,packet)) {
            leaving.delete(packet.id);
            done(false);
          } else if (packet.reply) done(true);
        }),
        forget(id) {
          if (closed || stopped) return;
          left(home,id,false);
          ask("app_peers_forget",peers,at,utf8.encode(id),now());
        },
        admit() {
          if (closed || stopped) return;
          ask("app_peers_admit",peers,at,now());
        },
        // What the onion says now, or nothing once this is closed. It only looks.
        onion: () => !closed && call("app_peers_onion",peers,at,Number(tor.paused),now()) ? JSON.parse(decoded(24)) : null,
        close() {
          if (!joined.delete(at)) return;
          ask("app_peers_leave",peers,at);
          if (joined.size) return;
          closed = true;
          tabPeers = null;
          torEnd();
          call("app_peers_close",peers);
        }
      };
    }
  };
}
