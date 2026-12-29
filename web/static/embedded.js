// Only static Wasm modules use gzip. Keep the decoded module across reconnects.
const modules = new Map();
async function embeddedModule(id) {
  if (!modules.has(id)) {
    const bytes = Uint8Array.fromBase64($(id).textContent);
    // WebKit can cancel a Blob read when navigating away during startup. The bytes are already in memory.
    const stream = new Response(bytes).body.pipeThrough(new DecompressionStream("gzip"));
    modules.set(id, WebAssembly.compileStreaming(new Response(stream, {
      headers: {"Content-Type": "application/wasm"}
    })));
  }
  return modules.get(id);
}
