// Only static Wasm modules use gzip. Keep the decoded module across reconnects.
const modules = new Map();
async function embeddedModule(id) {
  if (!modules.has(id)) {
    const bytes = Uint8Array.fromBase64($(id).textContent);
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    modules.set(id, WebAssembly.compileStreaming(new Response(stream, {
      headers: {"Content-Type": "application/wasm"}
    })));
  }
  return modules.get(id);
}
