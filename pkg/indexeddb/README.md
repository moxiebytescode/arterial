# indexeddb

The browser's database for [Blood](https://github.com/anomalyco/blood) apps. Your Blood code decides everything, and tests run without a browser.

- `indexeddb.blood` has `Database`. It saves, reads, lists, counts and deletes records in named stores, and says what came of it as an `Event`.
- `indexeddb.js` has the browser's half. It carries numbered orders and answers and decides nothing.
- `page.blood` joins the two.

It works in Chrome and Firefox. **Safari is untested.**

## Take the package

```blood
Package {
    name: "app"
    version: "0.1.0"
    deps: [Dep {
        name: "indexeddb"
        source: .Git { url: "https://github.com/sustanza/arterial.git", rev: "COMMIT", path: "pkg/indexeddb" }
        allow_ffi: true
    }]
    ffi: Ffi { symbols: ["app_*", "host_*"], common: Link { ld_flags: ["--allow-undefined"] } }
}
```

`blood pkg lock` writes the commit and hash into `package.lock`. `blood pkg info indexeddb` then prints a folder after `cached:`. Copy `indexeddb.js` from there into your page, so that both halves have the same version.

## Use it

In an export of your Wasm module, `provide` the real browser around the calls:

```blood
@export("app_start")
pub fn app_start() -> u64 needs { indexeddb.Page } {
    provide { indexeddb.Browser.Real } {
        std.hot.box_new<indexeddb.Database>(indexeddb.Database.open("notes", 1, ["notes", "drafts"]))
    }
}
```

In the page, give the module the imports and pass on what is heard:

```js
const disk = indexeddb(() => wasm.memory,(db,ticket,what,bytes,number) => heard(db,ticket,what,bytes,number));
const env = {...disk.imports};                   // for WebAssembly.instantiate
```

`heard` calls an export that gives all five to `Database.hear`. [`example/`](example) is a complete app:

```sh
pkg/indexeddb/example/build build/notes    # then serve build/notes and open it in two tabs
```

1. `Database.open` names the stores. Missing ones are made. Raise the version, which starts at 1, to add a store later. `Opened` or `Closed` follows.
2. `save` takes changes: `Put` writes, `Add` writes only if the key is new, and `Delete` takes one record, a range or all.
3. `get`, `list` and `count` read. `Keys` picks `All`, `One`, everything `Under` the start of a text or list, or a range `Between` two keys.
4. Each order returns a ticket, and one event with that ticket ends it: `Saved`, `Found`, `Listed`, `Counted` or `Failed`.

Keys are texts, numbers up to 32 bits, or lists of them. A value is `Bytes`, or `Held`: something else that the page has, such as a `CryptoKey`. `disk.hold(value)` gives its number, and `disk.take(number)` returns one that `Found` names, only while that event is reported. A held promise is written once it is fulfilled. If it fails, or the database closes first, nothing changes and `Failed` comes.

## What it promises

- **All or nothing.** The changes of one `save` are one transaction. If a tab closes or the browser ends in the middle, the last complete state stays.
- **`Saved` means committed.** It comes after the browser has committed the transaction, which asks for `durability: "strict"`. How well that survives a loss of power is up to the browser and the disk.
- **Every order is answered once**, also when the database closes first. Tickets and databases have numbers that are never used again, so an old or repeated answer is `Nothing`.
- **Each failure has a name.** `Failed` and `Closed` say why:

| `Fault` | |
|---|---|
| `Full` | There is no room |
| `Taken` | `Add` found a record with this key |
| `Newer` | A newer version of the app made this database |
| `Closed` | The database closed first |
| `Interrupted` | The browser ended the transaction and gave no reason |
| `Refused` | The browser does not allow it here, or cannot do it |

- **Everything is bounded.** `save` and the reads return `Refused.Busy` if `MOST_WAITING`, 4096, transactions wait, and `Refused.TooLarge` above `MOST_CHANGES`, 1024, `MOST_BYTES`, 64 MiB, or `MOST_KEY`, 4096 bytes for one key or one end of a range as JSON. `list` gives at most as many keys as it is asked for, none for 0, and never more than `MOST_LISTED`, 65536. The package cannot see how large a held value is, so the app limits those.
- **Events never come during an order.**
- **Keys of others are not sorted out.** `Under` is exact for the keys that this package writes. If other code saves dates, bytes or fractions as keys in the same store, a prefix may include some of them.
- **A database survives a new Wasm module.** `Database` has `bind.Pack` and holds no browser object. Save it, load it in the new module, and let `memory()` give the new memory. `indexeddb.js` has to stay.

## Several tabs

Transactions of two tabs never mix, but the later `Put` wins. Use `Add` when a record must not replace another tab's. To read and then write without another tab in between, take a [Web Lock](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API) first, as Arterial does for each profile.

A tab with a higher version, or one that deletes the database, needs the others to close. Theirs get `Closed`, and its own gets `Opened`. `Blocked` comes meanwhile if one does not close.

## Test it

```sh
blood test pkg/indexeddb          # a model, the package against it, and broken copies
pkg/indexeddb/example/check       # Chrome and Firefox: the example, indexeddb.js alone, tabs and browsers that end in the
                                  # middle of a save, and eight broken copies of indexeddb.js
```

For your own tests, write a `layer` for `indexeddb.Browser` that records the orders, and call `Database.hear` with the numbers at the top of `indexeddb.js`. The start of `indexeddb_tests.blood` has one.
