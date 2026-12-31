// The browser's half of the `indexeddb` package for Blood. It does what indexeddb.blood orders and reports what happened.
// It decides nothing. README.md says how a page uses it.
//
// `memory()` gives the memory of the Wasm module that runs now. A page may replace the module, and everything here stays.
// hear(db, ticket, what, bytes, number) must reach `Database.hear`. It never runs during an order.
//   imports        What the Wasm module imports.
//   hold(value)    A number for `Value.Held`. The value may be a promise. The transaction then begins once it is there,
//                  and changes nothing if it fails.
//   take(number)   The value again, and forgets it. One that was read can be taken only during its report.
// What it reports, about a database if the ticket is 0:
//   1 open   2 another tab blocks it   3 it cannot be opened, with the name of the error   4 it was closed, or should be
//   5 committed, with nothing found   6 found bytes   7 found something else, under this number
//   8 found keys as JSON, or this many   9 nothing was done, with the name of the error, if there is one
function indexeddb(memory, hear) {
  const databases = new Map(), held = new Map(), utf8 = new TextEncoder(), text = new TextDecoder("utf-8",{ignoreBOM:true});
  let last = 0n;
  const bytes = (at, n) => new Uint8Array(memory().buffer,at >>> 0,n).slice();
  const string = (at, n) => text.decode(bytes(at,n));
  const tell = (id, ticket, what, data = "", number = 0) =>
    hear(id,ticket,what,typeof data === "string" ? utf8.encode(data) : data,BigInt(number));
  function hold(value) { held.set(++last,value); return last; }
  function take(number) { const value = held.get(number); held.delete(number); return value; }

  function open(name, n, version, stores, s) {
    const id = ++last, base = {steps:[],waits:new Set()}, wanted = JSON.parse(string(stores,s));
    databases.set(id,base);
    const failed = error => tell(id,0n,3,error?.name);
    try {
      const request = indexedDB.open(string(name,n),version);
      request.onupgradeneeded = () => {
        for (const store of wanted) if (!request.result.objectStoreNames.contains(store)) request.result.createObjectStore(store);
      };
      request.onblocked = () => tell(id,0n,2);
      request.onerror = () => failed(request.error);
      request.onsuccess = () => {
        const db = base.db = request.result;
        if (!databases.has(id)) return db.close();
        // Another tab that adds stores or deletes the database waits until this one is closed.
        db.onversionchange = db.onclose = () => tell(id,0n,4);
        tell(id,0n,1);
      };
    } catch (error) { queueMicrotask(() => failed(error)); }
    return id;
  }
  const span = range => range.length > 1 ? IDBKeyRange.bound(...range) : range.length ? IDBKeyRange.lowerBound(...range) : null;
  // By their number in page.blood.
  const steps = {
    1: (store, key, value) => store.put(value,key),
    2: (store, key, value) => store.add(value,key),
    3: (store, range) => store.delete(span(range)),
    4: store => store.clear(),
    5: (store, range) => store.get(span(range)),
    6: (store, range, _value, most) => store.getAllKeys(span(range),most),
    7: (store, range) => store.count(span(range)),
  };
  function begin(id, ticket, {db}, list, values) {
    const tx = db.transaction(db.objectStoreNames,list.some(({what}) => what < 5) ? "readwrite" : "readonly",{durability:"strict"});
    let request, refused;
    tx.oncomplete = () => {
      const what = list[0]?.what, found = request?.result;
      if (what === 6) tell(id,ticket,8,JSON.stringify(found));
      else if (what === 7) tell(id,ticket,8,"",found);
      else if (what !== 5 || found === undefined) tell(id,ticket,5);
      else if (found instanceof Uint8Array) tell(id,ticket,6,found);
      else {
        const number = hold(found);
        tell(id,ticket,7,"",number);
        held.delete(number);
      }
    };
    // The browser may give no reason.
    tx.onabort = () => tell(id,ticket,9,(refused ?? tx.error)?.name);
    try { list.forEach(({what,store,keys,number}, i) => { request = steps[what](tx.objectStore(store),JSON.parse(keys),values[i],Number(number)); }); }
    catch (error) { refused = error; tx.abort(); }
  }
  return {
    hold, take,
    imports: {
      host_indexeddb_open: open,
      host_indexeddb_order(id, what, store, s, keys, k, data, n, number) {
        // Never write a record without its value.
        const value = !number || what > 2 ? bytes(data,n) : held.has(number) ? take(number) : Promise.reject(Error("Nothing is held under this number"));
        databases.get(id).steps.push({what,store:string(store,s),keys:string(keys,k),number,value});
      },
      host_indexeddb_run(id) {
        const ticket = ++last, base = databases.get(id), list = base.steps;
        base.steps = [];
        // A promise may never settle, so closing the database can end the wait for it.
        new Promise((ready,ends) => {
          base.waits.add(ends);
          Promise.all(list.map(({value}) => value)).then(ready,ends).finally(() => base.waits.delete(ends));
        }).then(values => begin(id,ticket,base,list,values)).catch(error => tell(id,ticket,9,error?.name));
        return ticket;
      },
      host_indexeddb_close(id) {
        const base = databases.get(id);
        databases.delete(id);
        base?.db?.close();
        for (const ends of base?.waits ?? []) ends(new DOMException("","InvalidStateError"));
      },
    },
  };
}

if (typeof module === "object") module.exports = indexeddb;
