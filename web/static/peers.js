// Connects this tab to the other members' tabs, each at their own address over Tor. web/peers.blood decides
// everything. This does its orders in turn, and tells it what Tor reports, the time and what the page has done.
//   tor                       What `torStart` returned. It belongs to this community from now on.
//   member                    The membership. After a change, call `admit`.
//   receive(packet, respond)  Returns a promise if work on the packet goes on afterwards.
//   told(what, id)            4: packet `id` or its answer is moving. 5: nobody is left to answer it.
//   changed(chat, bulk)       Whether small packets and large ones can leave.
function torPeers(tor, member, receive, told, changed) {
  const peers = call("app_peers_open",member);
  if (!peers) throw Error("Could not open this tab’s connections.");
  const leaving = new Map();
  const orders = [];
  let busy = false, closed = false;
  const now = () => BigInt(Math.ceil(performance.now()));
  function step(what, about = 0n, bytes = empty) {
    if (closed || stopped) return;
    call("app_peers",peers,what,about,bytes,now(),random(32));
    obey();
  }
  function pass(seat, large, {id,reply,rev,bytes}) {
    if (closed || stopped) return false;
    const taken = !!call("app_peers_send",peers,seat,large,!!reply,utf8.encode(id),BigInt(rev),bytes,now());
    obey();
    return taken;
  }
  function left(id, whole) {
    leaving.get(id)?.(whole);
    leaving.delete(id);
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
  function follow({kind,about,flag,rev,ticket,bytes,name}) {
    const {client} = tor;
    if (kind === 1) {
      client.host(name,bytes.subarray(0,32),bytes.subarray(32));
      name.fill(0);
    } else if (kind === 2) client.callers(bytes);
    else if (kind === 3) step(9,client.dial(bytes.subarray(0,32),bytes.subarray(32)),name);
    else if (kind === 4) {
      if (client.send(about,bytes)) return;
      client.close(about);
      step(3,about);
    } else if (kind === 5) {
      console.debug("Closed a connection:",text.decode(name));
      client.close(about);
    } else if (kind === 6) client.pause(about,flag);
    else if (kind === 7) {
      const packet = {id:text.decode(name),reply:flag,rev:Number(rev),bytes};
      const work = receive(packet,answer => pass(about,false,answer));
      if (ticket) Promise.resolve(work).then(() => step(10,ticket));
    } else if (kind === 8) left(text.decode(name),true);
    else told(kind === 9 ? 4 : 5,text.decode(name));
  }
  const route = ready => {
    step(8,ready ? 1n : 0n);
    changed(ready,ready);
  };
  tor.heard = step;
  tor.changed = route;
  if (tor.up) queueMicrotask(() => route(tor.up));
  return {
    // Resolves once one other tab has all of a request, or with false if none will.
    send: (large, packet) => new Promise(done => {
      if (!packet.reply) leaving.set(packet.id,done);
      if (!pass(0n,large,packet)) {
        leaving.delete(packet.id);
        done(false);
      } else if (packet.reply) done(true);
    }),
    forget(id) {
      if (closed || stopped) return;
      left(id,false);
      call("app_peers_forget",peers,utf8.encode(id),now());
      obey();
    },
    admit() {
      if (closed || stopped) return;
      call("app_peers_admit",peers,member);
      obey();
    },
    close() {
      if (closed) return;
      closed = true;
      tor.client.end();
      call("app_peers_close",peers);
    }
  };
}
