# passkey

Passkeys and security keys for Blood, to derive a key from. A person unlocks with one instead of a password. Blood gets the
number of a key of the [`webcrypto`](../webcrypto/README.md) package, and never the secret.

It says whether this browser can do that, registers a key, asks for it again and takes a request back. `example/` is a
small app that locks a note with a passkey. Signing in to a server is not covered: nobody checks a signature here.

## Use it

In `package.blood`, with the address and tag of this repository:

```
Dep { name: "passkey", source: .Git { url: "...", tag: "...", path: "pkg/passkey" }, allow_ffi: true }
Dep { name: "webcrypto", source: .Git { url: "...", tag: "...", path: "pkg/webcrypto" }, allow_ffi: true }
```

The Wasm package of your app also needs `ffi: Ffi { symbols: [...], common: Link { ld_flags: ["--allow-undefined"] } }`.
Blood does not deliver JavaScript. Copy `passkey.js` and `webcrypto.js` from the same tag into your page.

The page connects them:

```js
const crypt = webcrypto(() => wasm.memory, (ticket, what, bytes) => call("app_crypto", ticket, what, bytes));
const keys = passkey(() => wasm.memory, (number, what, bytes) => call("app_key", number, what, bytes), crypt);
// Give {...crypt.imports, ...keys.imports} to WebAssembly.instantiate as part of `env`.
```

`app_key` is an export of your app that hands all three to `Passkeys.hear`. In Blood:

```
// In the export that the button calls:
let ticket = keys.register(passkey.NewKey { app: "Notes", name: "Ada", user: keys.random(32), salt, known: [] })?
// later, in app_key
match keys.hear(number, what, data) {
    .Key { id, key, .. } => { save(id); let _ = crypto.derive_key(key, [], "my app, notes v1", false)? }
    .Again { .. } => tell("Confirm once more.")
    .Slow { .. } => tell("Look for your browser’s prompt, or cancel.")
    .Over { why, .. } => tell(words(why))
    ...
}
```

`keys.ask(salt, id)` asks for that key again, or for any that this page made if `id` is empty. The same key and the same
`salt` give the same secret. Wrap the calls in `provide { passkey.Browser.Real }`. Your tests provide a layer of their own
there, as `passkey_tests.blood` does.

**Call `register` and `ask` during the person's press**, with no `await` before. The browser is asked inside that call.
The page needs HTTPS or `localhost`, and a name: an IP address has no passkeys.

## What you can rely on

- A request ends once, with `Key` or `Over`. What comes later, twice or from an older request is `Nothing`.
- `take_back` ends a request at once, also if the browser never answers. The browser is told, and may ignore it. It may
  have saved a new key by then, so tell the person.
- Some keys give the secret only when they are asked a second time. The package does that by itself, and `Again` says that
  another prompt is coming. The second request accepts only the key that was just made.
- A key counts only if it checked who holds it, by a PIN, a fingerprint or the like, and if it is the one you asked for.
- `Slow` comes ten seconds after each prompt began, once, and ends nothing.
- `Over` has the reason, as far as the browser tells it. `NotAllowed` can be a person who canceled, a prompt that ran out of time or
  no key that fits. Browsers do not say which, so do not tell the person that you know.
- One request at a time. A second one is refused with `Busy`, and too long input with `TooLong`. Then nobody was asked.
- The secret goes from the browser to `webcrypto.js` and nowhere else. It becomes a key that cannot be exported, and its
  bytes are cleared, also when the key was refused or the request taken back.
- `check` answers `Yes`, `No`, or `Unsaid` for a browser that does not tell. Then the key itself decides.
- `Passkeys` can be saved with `bind.Pack`. A new copy of your Wasm module goes on with an open request while the page stays.

Forget the key with `Crypto.forget` once you derived what you need.

## What it does not protect against

- **Losing the key.** Nobody can derive the secret without it. Let people add a second key, and encrypt your data with a
  random key that each of theirs wraps.
- Another address. A key belongs to the host name of the page, so a page that moves loses it.
- Other code in the same page, extensions, or a changed browser. The browser may keep copies of its own.

## Checks

`blood test pkg/passkey` runs the model, the package against it, and copies with one rule taken away. `example/check` runs
`passkey_test.js` in Node with copies of `passkey.js` that have one fault each, then the example in Chrome with a virtual
authenticator. In Firefox it only starts the example, asks and takes the request back, because Firefox has no virtual
authenticator here. `example/check --faults` needs only Node and Python 3.

Chrome’s simulated key gives its secret at once, so the second request was tested only with made-up answers.

**Not tested: a passkey or security key in Firefox, anything in Safari, and any real authenticator.**
