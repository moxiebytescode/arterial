// Only for check-tor-generation's disposable checkout and loopback Tor network.
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {readFileSync,writeFileSync} = require("node:fs");
const {join} = require("node:path");
const {createServer} = require("node:https");

const pages = "moxiebytescode.github.io";
const api = "api.github.com";
const raw = "raw.githubusercontent.com";
const releases = "/repos/moxiebytescode/arterial/releases/";
const tag = "/moxiebytescode/arterial/refs/tags/arterial-assets-17/";
const names = ["desktop.txt","desktop.wasm","desktop.assets"];

// Compile only the starting provider with the test root and private exit.
// Refuse stale substitutions rather than let the test try a public destination.
function prepare(dir,base) {
  assert(Number.isInteger(base) && base > 0 && base + 911 <= 65535);
  const tor = join(dir,"trial/tor");
  const port = base+911;
  const openssl = args => execFileSync("openssl",args.split(" "),{cwd:dir});
  openssl("req -new -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -days 2 -subj /CN=TrialCA -addext basicConstraints=critical,CA:TRUE -addext keyUsage=critical,keyCertSign -keyout ca.key -out ca.pem");
  openssl("req -new -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -subj /CN="+api+" -keyout server.key -out server.csr");
  writeFileSync(join(dir,"extensions"),"basicConstraints=CA:FALSE\nkeyUsage=digitalSignature\nextendedKeyUsage=serverAuth\nsubjectAltName=DNS:"+api+",DNS:"+raw+",DNS:"+pages+"\n");
  openssl("x509 -req -in server.csr -CA ca.pem -CAkey ca.key -CAcreateserial -days 1 -extfile extensions -out server.pem");
  const root = readFileSync(join(dir,"ca.pem"),"utf8");
  writeFileSync(join(tor,"github_roots.blood"),"namespace tor\nconst GITHUB_ROOTS: str = "+JSON.stringify(root)+"\n");
  function change(name,pattern,replacement) {
    const path = join(tor,name), source = readFileSync(path,"utf8");
    const result = source.replace(pattern,() => replacement);
    assert.notEqual(source,result,"fixture could not configure "+name);
    writeFileSync(path,result);
  }
  for (const host of [api,raw,pages]) change("exit.blood",host+":443\\0","127.0.0.1:"+port+"\\0");
  change("path.blood",/^ *if spot is \.Exit &&.*$/m,
    "        if spot is .Exit && r.port != "+(base+8)+" { continue }");
  change("testnet","ExitRelay 0",`$(if [ "$1" = relay8 ]; then
    echo "ExitRelay 1"
    echo "ExitPolicyRejectPrivate 0"
    echo "ExitPolicyRejectLocalInterfaces 0"
    echo "ExitPolicy accept 127.0.0.1:${port}, reject *:*"
  else echo "ExitRelay 0"; fi)`);
}

function github(dir) {
  const bytes = names.map(name => readFileSync(join(dir,"release",name)));
  const assets = names.map((name,i) => ({name,id:71+i,size:bytes[i].length,state:"uploaded"}));
  const listing = Buffer.from(JSON.stringify({id:17,draft:false,prerelease:false,assets}));
  const reads = [];
  const server = createServer({
    key:readFileSync(join(dir,"server.key")),cert:readFileSync(join(dir,"server.pem")),
    minVersion:"TLSv1.3",ALPNProtocols:["http/1.1"]
  },(req,res) => {
    const host = req.socket.servername;
    assert.equal(req.method,"GET");
    assert([host,host+":443"].includes(req.headers.host));
    reads.push("https://"+host+req.url);
    function send(status,body,headers = {}) {
      res.writeHead(status,{"Content-Length":body.length,Connection:"close",...headers});
      res.end(body);
    }
    if (host === pages) {
      const index = names.findIndex(name => req.url === "/arterial/updates/"+name);
      assert(index >= 0,"unexpected Pages path");
      return send(200,bytes[index]);
    }
    if (host === api && req.url === releases+"latest") return send(200,listing);
    const index = assets.findIndex(a => req.url === releases+"assets/"+a.id);
    if (host === api && index >= 0) {
      assert.equal(req.headers.accept,"application/octet-stream");
      if (index === 0) return send(200,bytes[index]);
      return send(302,"",{Location:"https://unused.invalid/"});
    }
    const file = names.findIndex(name => req.url === tag+name);
    assert(host === raw && file > 0,"unexpected fixture URL "+req.url);
    send(200,bytes[file]);
  });
  return {server,reads};
}

module.exports = {github};
if (require.main === module) prepare(process.argv[2],Number(process.argv[3]));
