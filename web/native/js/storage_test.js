// web/static/storage.js between a browser's database and a Blood of stand-ins. Every order ends, also one whose answer
// Blood cannot take.
const assert = require("node:assert"), {test} = require("node:test"), fs = require("node:fs"), vm = require("node:vm"), path = require("node:path");
const source = fs.readFileSync(process.env.STORAGE || path.join(__dirname,"../../static/storage.js"),"utf8");
const utf8 = new TextEncoder(), text = new TextDecoder();

// `heard` is what Blood does with a report. It gives a `StorageNews`, or throws as a module does that traps.
async function page(heard) {
  let last = 0n, report;
  const outputs = [];
  const g = vm.createContext({
    env:{},utf8,outputs,inside:false,stopped:false,wasm:{},Error,
    indexeddb(_memory,hear) { report = hear; return {imports:{},hold:() => 9n,take:() => "the record"}; },
    decoded:field => text.decode(outputs[field]),
    // As in web/host/host.js: a call that failed gives false, and nothing enters Blood after it.
    intoBlood(name,args) {
      if (g.inside) { if (name === "app_storage_heard") g.entered = true; return false; }
      if (name === "app_storage_new") return 1n;
      if (name !== "app_storage_heard") return ++last;
      try { outputs[37] = utf8.encode(JSON.stringify(heard(...args))); } catch { g.inside = true; return false; }
    },
  });
  vm.runInContext(source + "\nObject.assign(globalThis,{openDatabase,transaction});",g);
  return Object.assign(g,{report:(...news) => report(...news)});
}
const ended = work => Promise.race([work.then(value => ["done",value],error => ["failed",error.message]),new Promise(done => setTimeout(done,50,["still waiting"]))]);

test("an order whose answer Blood takes ends with it", async () => {
  const g = await page((_storage,db,ticket,what) => ({[what === 7 ? "Found" : "Done"]:{of:Number(ticket || db),held:9}}));
  const open = g.openDatabase();
  g.report(1n,0n,1,new Uint8Array(),0n);
  await open;
  const read = g.transaction("peer");
  await null;
  g.report(1n,2n,7,new Uint8Array(),9n);
  assert.deepEqual(await ended(read),["done","the record"]);
});

test("the order whose answer broke Blood ends, and so do those before and after it", async () => {
  for (const [what,says] of [[5,["done",undefined]],[7,["failed","The page stopped."]],[9,["failed","The page stopped."]]]) {
    const g = await page((_storage,db,ticket) => { if (ticket) throw Error("trapped"); return {Done:{of:Number(db)}}; });
    const open = g.openDatabase();
    g.report(1n,0n,1,new Uint8Array(),0n);
    await open;
    const first = g.transaction("peer"), second = g.transaction("peer");
    await null;
    g.report(1n,2n,what,new Uint8Array(),0n);
    assert.deepEqual(await ended(first),says);
    g.report(1n,3n,what,new Uint8Array(),0n);
    assert.deepEqual(await ended(second),says);
    assert.equal((await ended(g.transaction("peer")))[0],"failed");
    assert.ok(!g.entered,"a report entered Blood after it broke");
  }
});

test("a database that opens into a broken Blood does not keep anybody waiting", async () => {
  const g = await page(() => { throw Error("trapped"); }), open = g.openDatabase();
  g.report(1n,0n,1,new Uint8Array(),0n);
  assert.deepEqual(await ended(open),["failed","The page stopped."]);
});
