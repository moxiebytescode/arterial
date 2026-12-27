// A carrier moves bytes between this tab and the Tor entry relay. Bytes arrive complete and in order,
// or the carrier ends. It ends once and says nothing afterwards. `close` ends it without a report.
//   carrier({opened, bytes, lost}) -> {send(bytes), close()}
// This one is a WebSocket to a forwarder.
const forwarder = endpoint => ({opened, bytes, lost}) => {
  let ws, over = false;
  function close() {
    if (over) return;
    over = true;
    if (!ws) return;
    ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
    ws.close();
  }
  const end = () => { if (!over) { close(); lost(); } };
  try { ws = new WebSocket(endpoint); }
  catch { queueMicrotask(end); return {send: () => false, close}; }
  ws.binaryType = "arraybuffer";
  ws.onopen = () => { if (!over) opened(); };
  ws.onmessage = ({data}) => {
    if (over) return;
    if (data instanceof ArrayBuffer && data.byteLength) bytes(new Uint8Array(data));
    else end();
  };
  ws.onclose = ws.onerror = end;
  return {
    send(data) {
      if (over || ws.readyState !== WebSocket.OPEN) return false;
      ws.send(data);
      return true;
    },
    close
  };
};
