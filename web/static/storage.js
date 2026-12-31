// The browser's database for Blood, pkg/indexeddb. web/storage.blood says where each record is and what a failure means.
// A profile and the parts of files get here only encrypted.
const [PROFILE,SAVE_PROFILE,NEW_PROFILE,PROFILE_NAMES,PART,SAVE_PART,ERASE_PARTS,RELEASE,SAVE_RELEASE] = Array(9).keys();
const PROFILES = 0, FILES = 1, RELEASES = 2;
const shelves = [], storageOrders = new Map();
let storage = 0n;
const disk = indexeddb(() => wasm.memory,(db,ticket,what,bytes,number) => {
  if (!inside && intoBlood("app_storage_heard",[storage,db,ticket,what,bytes,number]) !== false) return storageEnded(JSON.parse(decoded(37)));
  // Blood never came back, from this call or an earlier one, so nothing may enter it. Every order ends all the same.
  storageEnded(what === 5 ? {Done:{of:ticket || db}} : {Failed:{of:ticket || db,words:"The page stopped."}});
});
Object.assign(env,disk.imports);

function storageEnded(news) {
  if (!news) return;
  const [[name,{of,held,names,full,words}]] = Object.entries(news), {resolve,reject} = storageOrders.get(BigInt(of)) ?? {};
  storageOrders.delete(BigInt(of));
  if (name === "Failed") return reject?.(Object.assign(Error(words),{name:full ? "QuotaExceededError" : "StorageError"}));
  resolve?.(name === "Found" ? disk.take(BigInt(held)) : name === "Bytes" ? outputs[38] : names);
}
// Every order ends, and a write only once the browser has committed it.
function orderStorage(name, ...args) {
  const number = storage && intoBlood("app_storage_" + name,[storage,...args]);
  if (!number) return Promise.reject(Error("The browser closed Arterial’s storage. Reload the page."));
  return new Promise((resolve,reject) => storageOrders.set(number,{resolve,reject}));
}
// `record` can be a promise. Then it is written once it is there, and nothing changes if it fails.
function askStorage(what, name, place, index, record) {
  const held = record === undefined ? 0n : disk.hold(record);
  return orderStorage("ask",what,utf8.encode(name),utf8.encode(place),index,held).finally(() => disk.take(held));
}
function openShelf(shelf) {
  storage ||= intoBlood("app_storage_new",[]) || 0n;
  // One that could not be opened can be tried again.
  return shelves[shelf] ??= orderStorage("open",shelf).catch(error => { shelves[shelf] = undefined; throw error; });
}

const openDatabase = () => openShelf(PROFILES);
const transaction = (id, snapshot, creating = false) => askStorage(!snapshot ? PROFILE : creating ? NEW_PROFILE : SAVE_PROFILE,id,"",0,snapshot);
async function profileNames(prefix) {
  await openDatabase();
  return askStorage(PROFILE_NAMES,prefix,"",0);
}
// The vault and random place identify a copy, even when several communities use this origin.
async function recordPart(place, index, bytes) {
  await openShelf(FILES);
  if (!stopped) return askStorage(bytes ? SAVE_PART : PART,vault.id,place,index,bytes);
}
async function eraseParts(place) {
  await openShelf(FILES);
  return askStorage(ERASE_PARTS,vault.id,place,0);
}
