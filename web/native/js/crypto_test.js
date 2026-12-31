// web/static/crypto.js with a stand-in for the provider. After a trap Blood refuses every further call into the module,
// also `blood_free`, so the keys in its memory have to be gone before that.
const assert = require("node:assert"), {test} = require("node:test"), fs = require("node:fs"), vm = require("node:vm"), path = require("node:path");
const source = fs.readFileSync(process.env.CRYPTO || path.join(__dirname,"../../static/crypto.js"),"utf8");

// `sign` is what the export does with the memory. A call that throws ends the module.
function page(sign) {
  const memory = {buffer:new ArrayBuffer(4096)}, live = new Map();
  let next = 16, dead = false;
  const entered = run => (...args) => {
    if (dead) throw new WebAssembly.RuntimeError("retired");
    try { return run(...args); } catch (error) { dead = true; throw error; }
  };
  const provider = {memory,
    blood_alloc:entered(size => { const at = next; next += size; live.set(at,size); return at; }),
    blood_free:entered((at,size) => { assert.equal(live.get(at),size); live.delete(at); }),
    pq_sign:entered(sign)};
  const g = vm.createContext({provider_:provider,Uint8Array,WebAssembly});
  vm.runInContext(source + "\nprovider = provider_;",g);
  return {g,live,left:() => new Uint8Array(memory.buffer).some(b => b !== 0)};
}
const secret = new Uint8Array(32).fill(7), frame = new Uint8Array(8).fill(9);

test("a call that comes back leaves nothing in the memory, and gives all of it back", () => {
  const p = page((key,n,at,m,out) => { p.view = out; return 1; });
  assert.equal(p.g.pq("pq_sign",secret,frame,16)[0].length,16);
  assert.deepEqual([p.left(),p.live.size],[false,0]);
});

test("a refusal does too", () => {
  const p = page(() => 0);
  assert.throws(() => p.g.pq("pq_sign",secret,frame,16),/Invalid key or request/);
  assert.deepEqual([p.left(),p.live.size],[false,0]);
});

test("a trap wipes every buffer, and it is the trap that is told", () => {
  const p = page(() => { throw new WebAssembly.RuntimeError("the trap itself"); });
  assert.throws(() => p.g.pq("pq_sign",frame,secret,16),/the trap itself/);
  assert.equal(p.left(),false);
});
