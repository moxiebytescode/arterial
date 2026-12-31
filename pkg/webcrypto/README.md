# webcrypto

The browser's own cryptography for Blood. Keys stay in the browser, and Blood has only their numbers.

It covers SHA-256, AES-GCM, HKDF (to a key and to bits), PBKDF2, RSA-OAEP with SHA-256, Ed25519 signatures (checking
only) and random bytes. `example/` is a small app that locks a note with a password.

## Use it

In `package.blood`, with the address and tag of this repository:

```
Dep { name: "webcrypto", source: .Git { url: "...", tag: "...", path: "pkg/webcrypto" }, allow_ffi: true }
```

The Wasm package of your app also needs `ffi: Ffi { symbols: [...], common: Link { ld_flags: ["--allow-undefined"] } }`.
Blood does not deliver JavaScript. Copy `webcrypto.js` from the same tag into your page. The two belong together.

The page connects them:

```js
const crypt = webcrypto(() => wasm.memory, (ticket, what, bytes) => call("app_heard", ticket, what, bytes));
// Give {...crypt.imports} to WebAssembly.instantiate as part of `env`.
```

`app_heard` is an export of your app that hands all three to `Crypto.hear`. In Blood:

```
let ticket = crypto.password_key(.Bytes(password), salt, 600_000)?
// later, in app_heard
match crypto.hear(ticket, what, data) {
    .Key { key, .. } => { let _ = crypto.seal(key, .Bytes(note), "my app, notes v1", .Blood)? }
    .Sealed { nonce, out: .Bytes(bytes), .. } => save(nonce, bytes)
    .Done { out: .Bytes(bytes), .. } => show(bytes)
    .Unreadable { .. } => tell("Another password, or the data was changed.")
    ...
}
```

Wrap the calls in `provide { webcrypto.Browser.Real }`. Your tests provide a layer of their own there, as
`webcrypto_tests.blood` does.

## What you can rely on

- Each order gets one answer. A repeated one, or one to somebody else, is `Nothing`. Numbers are never used again.
- What does not open is `Unreadable`, and a wrong signature is `Forged`. Neither carries data.
- `seal` chooses the nonce: a random start for each key, then one more each time. So a key never has one twice, even if
  the browser drew the same bytes again. After 2^32 - 1 seals the key is refused.
- `check` names the algorithms that this browser lacks. Ask before somebody relies on one.
- Three things have a limit, and what is above it is refused by `Refusal` with nothing started: `MOST_WAITING`, 256, orders
  that wait. `MOST_BYTES`, 64 MiB, from your module in one order, with its nonce, salt and label. `MOST_KEYS`, 1024, keys that sealed
  something and were not forgotten.
- Nothing limits how many keys the page keeps or how large held bytes are. `forget` each key that you no longer need, and
  bound the bytes that you lend.
- `Crypto` can be saved with `bind.Pack`. A new copy of your Wasm module goes on with the same keys while the page stays.

## Secrets that Blood should not see

A key that was not made exportable cannot leave the browser. `export_key` is refused.

Bytes can stay out of the Wasm memory as well. `crypt.lend(bytes)` in the page gives a number for `Data.Held`, which one
order uses up. With `To.Page` a result stays on the page, and `crypt.take(number)` gives it to the page's own code.
`crypt.adopt(secret)` turns a secret, such as that of a passkey, into a key for `derive_key` and clears it.

`webcrypto.js` clears every copy it made once the order is over, also after a failure. You clear what is yours: the bytes
you lent, those you took, and those in your Blood values. A page that lends a password to Wasm should overwrite that
memory afterwards, as `call` in the example does.

`forget` lets go of a key or of bytes that nobody took.

## What it does not protect against

- Other code in the same page. It can use every key, and read what is typed. Keep foreign scripts out.
- Extensions, a changed browser, or somebody who can read the memory of the computer. JavaScript cannot promise that a
  cleared buffer had no other copy, and the browser decides when it gives up a key.
- A weak password. PBKDF2 only makes each guess slower.
- The same AES key under two numbers or in two `Crypto`s. Each starts at a random nonce of 96 bits, so they are very
  unlikely to meet, but that is chance and no rule.
- An old text put in place of a newer one. `about` ties a text to its place, not to its time.

## Checks

`blood test pkg/webcrypto` runs the model, the package against it, and copies with one rule taken away.
`example/check` runs the example and `webcrypto_test.js` in Chrome and in Firefox, with published examples for SHA-256,
AES-GCM, HKDF, PBKDF2 and Ed25519. RSA-OAEP has none, as the private key cannot be put in. It is checked against the
browser itself, in both directions. `example/check --faults` needs only Node and Python 3.

Safari was not tested.
