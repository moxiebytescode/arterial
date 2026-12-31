# webrtc

Peer connections of the browser for [Blood](https://github.com/anomalyco/blood) apps, with one data channel each. Your Blood code decides everything, and tests run without a browser.

- `webrtc.blood` has `Peer`. It calls or answers, sends text and bytes in pieces, and says what happened as an `Event`.
- `webrtc.js` has the browser's half. It carries numbered orders and events and decides nothing.
- `page.blood` joins the two.

It works in Chrome and Firefox. **Safari is untested.**

## Take the package

```blood
Package {
    name: "app"
    version: "0.1.0"
    deps: [Dep {
        name: "webrtc"
        source: .Git { url: "https://github.com/sustanza/arterial.git", rev: "COMMIT", path: "pkg/webrtc" }
        allow_ffi: true
    }]
    ffi: Ffi { symbols: ["app_*", "host_*"], common: Link { ld_flags: ["--allow-undefined"] } }
}
```

`blood pkg lock` writes the commit and hash into `package.lock`. `blood pkg info webrtc` then prints a folder after `cached:`. Copy `webrtc.js` from there into your page, so that both halves have the same version.

## Use it

In an export of your Wasm module, `provide` the real browser around the calls:

```blood
@export("app_call")
pub fn app_call(pass: u64) -> u64 needs { webrtc.Page } {
    provide { webrtc.Browser.Real } {
        let .Some(peer) = webrtc.Peer.call(pass, ["stun:stun.example.org"], "chat") else { return 0 }
        std.hot.box_new<webrtc.Peer>(peer)
    }
}
```

In the page, give the module the imports, lend it the constructor and pass on what is heard:

```js
const rtc = webrtc(() => wasm.memory);           // the memory of the module that runs now
const env = {...rtc.imports};                    // for WebAssembly.instantiate
const pass = rtc.lend(RTCPeerConnection,(peer,channel,what,bytes) => heard(peer,channel,what,bytes));
```

`heard` calls an export that gives all four to `Peer.hear`. [`example/`](example) is a complete app of two pages:

```sh
pkg/webrtc/example/build build/chat    # then serve build/chat and open it twice
```

1. One side calls `Peer.call`, the other `Peer.answer` with the offer.
2. Each sends its description to the other when `Described` comes. How it gets there is up to the app. With `Address`, an app can send it earlier.
3. The caller gives the answer to `accept`. `Rejected` means that the browser could not use it, and another can follow.
4. After `Open`, `text` and `bytes` send. On the answering side it comes a tenth of a second after the browser opened the channel, or as soon as the caller speaks, because Chrome sometimes loses what that side sends at once. In 9,600 connections it still lost one after that wait, so an app that cannot miss its first message should ask for an answer to it. `Text` and `Bytes` arrive.
5. `Closed` comes once, with the reason. After your own `close` nothing comes.

## What it promises

- **No old news.** Connections have numbers that are never used again. An event of another connection or channel, or one after the end, is `Nothing`. `Described`, `Open` and `Closed` come once. The others can come again: `Address` with each address that is found, `Connected` and `Unsteady` when the devices lose and find each other, and `Accepted` or `Rejected` for each answer.
- **Everything is bounded.** A message leaves in pieces of at most `PIECE`, 16 KiB. Text is never cut inside a character. If more than `MOST_WAITING`, 8 MiB, waits to leave, the call returns `Refused.Full` and sends nothing. A longer message than `MOST_MESSAGE`, 256 KiB, ends the connection. Blood gives that limit to `webrtc.js`, which never copies more than that into the module. `waiting` tells how much waits. An app puts pieces together itself, since only it knows its limits.
- **Events never come during an order.** What the browser refuses at once is reported when Blood is done.
- **The constructor goes only where you lend it.** `lend` gives a random pass. Without it nobody can use the constructor through this package, and `revoke` closes everything made with it. A page can therefore delete `RTCPeerConnection` and keep one connection, as Arterial does for Tor. The package takes nothing while the page loads.
- **A connection survives a new Wasm module.** `Peer` has `bind.Pack` and holds no browser object. Save it, load it in the new module, and let `memory()` give the new memory. `webrtc.js` has to stay.

## Test it

```sh
blood test pkg/webrtc          # a model, the package against it, and eight broken copies
pkg/webrtc/example/check       # the example in Chrome and Firefox, and eight broken copies of webrtc.js
```

For your own tests, write a `layer` for `webrtc.Browser` that records the orders, and call `Peer.hear` with the numbers at the top of `webrtc.js`. The start of `webrtc_tests.blood` has one.
