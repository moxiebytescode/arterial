// The file store holds only authenticated records. The vault and random place
// identify a copy, even when several communities use this origin.
let parts;
function partStore() {
  return parts ??= new Promise((resolve,reject) => {
    const open = indexedDB.open("arterial-files",1);
    open.onupgradeneeded = () => open.result.createObjectStore("parts");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}
async function recordPart(place, index, bytes) {
  const db = await partStore();
  if (stopped) return;
  return new Promise((resolve,reject) => {
    const tx = db.transaction("parts",bytes ? "readwrite" : "readonly",{durability:"strict"});
    const store = tx.objectStore("parts"), key = [vault.id,place,index];
    const r = bytes ? store.put(bytes,key) : store.get(key);
    tx.oncomplete = () => resolve(r.result);
    tx.onabort = () => reject(tx.error);
  });
}

async function eraseParts(place) {
  const db = await partStore();
  db.transaction("parts","readwrite").objectStore("parts").delete(IDBKeyRange.bound([vault.id,place],[vault.id,place,[]]));
}

const fileProblem = (at,why) => call("app_act",at,utf8.encode(why),empty);

async function writeFile(at,file,element,value,chat,shared = false) {
  const handle = call("app_begin_file",at,utf8.encode(file.name),BigInt(file.size),chat && !!$("for-all")?.checked,shared);
  if (!handle) return fileProblem(at,"unreadable-file");
  const place = decoded(32), step = Number(decoded(33));
  let kept = false;
  try {
    for (let pos=0; pos<file.size && !stopped; pos+=step) {
      const bytes = new Uint8Array(await file.slice(pos,pos+step).arrayBuffer());
      if (!call("app_slice",handle,bytes)) throw Error();
      await recordPart(place,pos/step,outputs[34]);
    }
    kept = call("app_finish_file",handle,element.isConnected && at===tab,chat,utf8.encode(value));
    return kept;
  } catch (error) {
    call("app_finish_file",handle,false,false,empty);
    fileProblem(at,error.name==="QuotaExceededError" ? "file-space" : "unreadable-file");
  } finally {
    if (!kept) await eraseParts(place);
  }
}

async function readFile(at,kind,name,place,count,peer) {
  if (kind==="erase") return durable.then(() => eraseParts(place));
  const pane = $("file-preview");
  if (kind==="plain" && !confirm("Anyone with access to the saved copy can read it. Save without encryption?")) return;
  const pieces = [];
  for (let i=0; i<count; i++) {
    const bytes = await recordPart(place,i);
    if (stopped || at!==tab || (kind==="preview" && !pane?.isConnected)) return;
    if (!bytes || !call("app_read_file",at,utf8.encode(place),BigInt(i),bytes)) throw Error();
    pieces.push(new Blob([outputs[34]]));
  }
  const file = new File(pieces,name,{type:"application/octet-stream"});
  if (kind==="stage") return stageFile(peer,name,file);
  if (kind==="plain") return saveBlob(file,name);
  if (kind==="publish") return writeFile(at,file,$("dock"),"",false,true);
  if (kind==="copy") {
    const explorer = document.querySelector(".explorer");
    if (explorer) return writeFile(at,file,explorer,explorer.dataset.dir,false);
    return;
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (stopped || tab!==at) return;
  if (kind==="encrypted") return download(name,bytes);
  if (pane?.isConnected) previewFile(bytes);
}

function saveBlob(file,name) {
  if (stopped) return;
  const url = URL.createObjectURL(file);
  Object.assign(document.createElement("a"), {href:url,download:name}).click();
  setTimeout(() => URL.revokeObjectURL(url),60000);
}

// One outstanding request per community. Link owns the wait, including Tor's
// progress reports. A committed part can immediately start the next request.
function fileLink(link, auth, tab, post, revision) {
  let pending;
  async function next() {
    if (pending || !tab() || !call("app_file_next",tab())) return;
    const id = crypto.randomUUID(), inbox = decoded(32), frame = outputs[34], index = BigInt(decoded(33));
    const work = pending = {id,frame,index};
    const bytes = await signRequest(auth(),frame);
    if (stopped) return;
    await link.send(0,{id,bytes,file:true,inbox,get rev() { return revision(); }});
    if (pending===work && !work.writing) pending = null;
  }
  async function answer(data) {
    const work = pending;
    if (!work || work.writing || work.id!==data.id) return;
    const result = call("app_file_answer",tab(),work.index,work.frame,data.bytes);
    if (!result) return;
    work.writing = true;
    link.finished(data.id);
    if (result===2) {
      const place = decoded(32), index = Number(decoded(33));
      let ok = false;
      try { await recordPart(place,index,outputs[34]); ok = true; }
      catch { /* Report the failed write to the page and leave earlier parts intact. */ }
      call("app_file_written",tab(),utf8.encode(place),BigInt(index),ok);
    }
    await durable;
    pending = null;
    await next();
  }
  async function serve(data,respond,result) {
    if (result===2) {
      const disk = await recordPart(decoded(32),Number(decoded(33)));
      if (!disk || call("app_give_file",tab(),post,data.bytes,disk)!==1) return;
    }
    const bytes = outputs[34], inbox = decoded(32);
    await durable;
    if (!stopped) respond({id:data.id,reply:true,file:true,inbox,rev:revision(),bytes});
  }
  return {next,answer,serve};
}
