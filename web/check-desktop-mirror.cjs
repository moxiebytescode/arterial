const assert = require("node:assert/strict");
const {test} = require("node:test");
const {generateKeyPairSync, createHash, sign} = require("node:crypto");
const {mkdtempSync, rmSync, writeFileSync} = require("node:fs");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const {connect} = require("node:net");
const {once} = require("node:events");
const {mirror, github, fixture, serve} = require("./desktop-mirror");

const {privateKey, publicKey} = generateKeyPairSync("ed25519");
const names = ["desktop.txt","desktop.wasm","desktop.assets"];
function release(n, suffix = "") {
  const files = {"desktop.wasm":Buffer.from("core"+n), "desktop.assets":Buffer.from("assets"+n+suffix)};
  let body = "arterial desktop release 1\nrelease "+n+"\ninterface 1\n";
  for (const [name,bytes] of Object.entries(files))
    body += name+" "+bytes.length+" sha256 "+createHash("sha256").update(bytes).digest("hex")+"\n";
  const signature = sign(null,Buffer.from(body),privateKey).toString("base64");
  files["desktop.txt"] = Buffer.from("signature "+signature+"\n"+body);
  return files;
}
function directory(t) {
  const dir = mkdtempSync(join(tmpdir(),"mirror-"));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  return dir;
}
const api = "https://api.github.com/repos/moxiebytescode/arterial/releases/";
function simulated(files, change = () => {}) {
  const metadata = {draft:false, prerelease:false, assets:names.map((name,i) => ({name,id:i+1}))};
  change(metadata);
  return github(async (url,options) => {
    assert.equal(options.redirect,"manual");
    assert(options.signal instanceof AbortSignal);
    if (url === api+"latest") return Response.json(metadata);
    const index = names.findIndex((_,i) => url === api+"assets/"+(i+1));
    assert(index >= 0);
    return new Response(files[names[index]]);
  });
}
test("a stable release survives restart",async t => {
  const path = join(directory(t),"cache");
  const m = await mirror(publicKey,path);
  const two = release(2);
  await m.refresh(simulated(two));
  assert.deepEqual(m.current(),two);
  assert.deepEqual((await mirror(publicKey,path)).current(),two);
});

async function request(server,line) {
  const socket = connect(server.address().port,"127.0.0.1");
  socket.write(line+"\r\n\r\n");
  const chunks = [];
  for await (const bytes of socket) chunks.push(bytes);
  return Buffer.concat(chunks);
}
test("fixture serves only three exact paths, with one response per connection",async t => {
  const dir = directory(t), two = release(2);
  for (const name of names) writeFileSync(join(dir,name),two[name]);
  const m = await mirror(publicKey);
  const server = serve(m,0);
  t.after(() => server.close());
  await once(server,"listening");
  assert.equal(server.address().address,"127.0.0.1");
  assert.match(String(await request(server,"GET /desktop.txt HTTP/1.0")),/^HTTP\/1.0 503 /);
  await m.refresh(fixture(dir));
  for (const name of names) {
    const header = "HTTP/1.0 200 OK\r\nContent-Length: "+two[name].length+"\r\nConnection: close\r\n\r\n";
    assert.deepEqual(await request(server,"GET /"+name+" HTTP/1.0\r\nHost: trial.onion"),
      Buffer.concat([Buffer.from(header),two[name]]));
  }
  for (const line of ["POST /desktop.txt","GET /desktop.txt?x","GET /../desktop.txt","GET https://github.com","GET /private.pem"])
    assert.match(String(await request(server,line+" HTTP/1.0")),/^HTTP\/1.0 404 /);
});

// Replay the model's empty, two and three states through the real refresh path.
for (const n of [0,2,3]) test("publication from revision "+n,async t => {
  const path = join(directory(t),"cache");
  const m = await mirror(publicKey,path);
  const initial = n ? release(n) : undefined;
  if (initial) await m.refresh(simulated(initial));
  const candidate = release(n === 2 ? 3 : 4);
  const tampered = {...candidate,"desktop.txt":Buffer.from(candidate["desktop.txt"])};
  tampered["desktop.txt"][12] ^= 1;
  for (const source of [
    simulated(tampered),
    simulated({...candidate,"desktop.assets":Buffer.from("corrupt")}),
    simulated({...candidate,"desktop.wasm":Buffer.from("short".slice(1))}),
    simulated({...candidate,"desktop.assets":Buffer.alloc(8)}),
    simulated(candidate,r => r.assets.pop()),
    simulated(candidate,r => r.assets.push(r.assets[0])),
    simulated(candidate,r => r.draft = true),
    simulated(candidate,r => r.prerelease = true),
    simulated(release("02")),
    github(async () => new Response(null,{status:503})),
    github(async () => new Response(Buffer.alloc((1 << 20)+1)))
  ]) {
    await assert.rejects(m.refresh(source));
    assert.deepEqual(m.current(),initial);
  }
  if (n) {
    await assert.rejects(m.refresh(simulated(release(n,"different"))),/conflicting/);
    await assert.rejects(m.refresh(simulated(release(n-1))),/Old/);
    await m.refresh(simulated(initial));
    assert.deepEqual((await mirror(publicKey,path)).current(),initial);
  }
  writeFileSync(path+".next","interrupted");
  assert.deepEqual((await mirror(publicKey,path)).current(),initial);
  await m.refresh(simulated(candidate));
  assert.deepEqual(m.current(),candidate);
  writeFileSync(path,"corrupt");
  await assert.rejects(mirror(publicKey,path));
});

test("only a single GitHub asset redirect is followed",async () => {
  const files = release(2);
  for (const origin of ["https://release-assets.githubusercontent.com","https://example.org","http://release-assets.githubusercontent.com"]) {
    const m = await mirror(publicKey);
    const source = github(async url => {
      if (url === api+"latest") return Response.json({draft:false,prerelease:false,assets:names.map((name,i) => ({name,id:i+1}))});
      if (url.startsWith(api+"assets/")) return Response.redirect(origin+"/"+url.at(-1),302);
      assert.equal(origin,"https://release-assets.githubusercontent.com");
      return new Response(files[names[+url.at(-1)-1]]);
    });
    if (origin === "https://release-assets.githubusercontent.com") {
      await m.refresh(source);
      assert.deepEqual(m.current(),files);
    } else await assert.rejects(m.refresh(source),/Unexpected asset redirect/);
  }
});

test("concurrent demand shares one download, readers see the old set until completion",async () => {
  const m = await mirror(publicKey);
  const two = release(2), three = release(3);
  await m.refresh(simulated(two));
  let signalWaiting, resume;
  const waiting = new Promise(resolve => { signalWaiting = resolve; });
  const resumed = new Promise(resolve => { resume = resolve; });
  const pending = m.refresh(async () => async name => {
    if (name === "desktop.assets") { signalWaiting(); await resumed; }
    return three[name];
  });
  await waiting;
  assert.equal(m.refresh(simulated(two)),pending);
  assert.deepEqual(m.current(),two);
  resume();
  await pending;
  assert.deepEqual(m.current(),three);
});

test("failed cache write keeps the previous set live and durable",async t => {
  const path = join(directory(t),"cache");
  const m = await mirror(publicKey,path);
  const two = release(2);
  await m.refresh(simulated(two));
  require("node:fs").mkdirSync(path+".next");
  await assert.rejects(m.refresh(simulated(release(3))),{code:"EISDIR"});
  assert.deepEqual(m.current(),two);
  assert.deepEqual((await mirror(publicKey,path)).current(),two);
});

test("fixture CLI reloads a newly signed directory on operator demand", {timeout:10000}, async t => {
  const dir = directory(t);
  const pin = join(dir,"test.pub.pem");
  writeFileSync(pin,publicKey.export({type:"spki",format:"pem"}));
  function publish(n) {
    for (const [name,bytes] of Object.entries(release(n))) writeFileSync(join(dir,name),bytes);
  }
  publish(2);
  const probe = require("node:net").createServer().listen(0,"127.0.0.1");
  await once(probe,"listening");
  const address = probe.address();
  probe.close();
  await once(probe,"close");
  const child = require("node:child_process").spawn(process.execPath,
    [join(__dirname,"desktop-mirror"),pin,String(address.port),"--fixture",dir],{stdio:["ignore","pipe","inherit"]});
  t.after(() => child.kill());
  const lines = require("node:readline").createInterface({input:child.stdout})[Symbol.asyncIterator]();
  assert.match((await lines.next()).value,/Listening/);
  publish(3);
  child.kill("SIGHUP");
  assert.match((await lines.next()).value,/checked/);
  const response = await request({address:() => address},"GET /desktop.wasm HTTP/1.0");
  assert(String(response).endsWith("\r\n\r\ncore3"));
});
