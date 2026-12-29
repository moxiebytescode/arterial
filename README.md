<img src="assets/icon.svg" width="64" height="64" alt="">

# Arterial

> [!WARNING]
> **This is not for you.** Arterial is an experiment, made for fun. Do not use it with real data.
>
> The end-to-end encryption and the Tor client are new, nobody has audited them, and they promise no security or anonymity. Use throwaway identities, unique test passphrases and made-up messages, and keep these builds off the public internet.

Arterial is an experimental browser workspace. Chat and Directory share a desktop with Files, Apps and Settings. Apps edits and runs [small Blood apps](docs/blood-apps.md) in the page. Rooms can hold polls. The heartbeat in the system bar shows the connection and opens Pulse. The core, UI, mailboxes and Tor client are written in [Blood](https://github.com/anomalyco/blood). Browser bindings supply storage, WebCrypto, rendering and network I/O.

## Open the single file

Run `./web/bundle`, then open `build/arterial.html` in desktop Chrome. This build embeds a Blood Wasm provider linked with pinned C implementations of ML-KEM and ML-DSA. The first build fetches their sources and that of the Blood compiler, which runs [Blood apps](docs/blood-apps.md), from GitHub. No Arterial server or browser-native post-quantum API is required. Open **Help** for the desktop guide. The question mark in each app opens its guide.

On a private HTTPS hostname or localhost, compatible browsers offer **Use a passkey or security key** when creating or joining. The browser and provider must support WebAuthn PRF. Hardware security keys work as well as passkeys, and a profile can have a backup key. Keep your local profile data and your keys. Direct HTML files use passwords. Existing profiles keep their original unlock method.

Start alone, then invite up to seven guests. The name labels a new member. Copy the private invite and send it to that person yourself. Chat opens in **#general**. Use **+ New** for community or private rooms, or select a name for a direct message. Earlier two-person communities keep their existing messages. Create a new community to try rooms. Every open tab helps deliver messages. **Add a community** in the member menu puts several in one profile. The [baseline guide](docs/baseline.md) covers the exact steps, trust boundaries, private onion build and model checks.

## What you need to build it

Use Linux with Clang 16 or newer, wasm-ld and curl. On Ubuntu install `clang lld curl`. `./web/bundle` calls `./setup`, which downloads the pinned Blood 0.0.24 compiler and verifies its SHA-256. The tests also need Chrome, gocryptfs and working FUSE 3 (`gocryptfs fuse3` on Ubuntu).

The browser needs a secure context for the vault. Open the file directly, or serve it on localhost or over HTTPS.

## Run the tests

New protocols and subsystems must include [model verification](CONTRIBUTING.md#model-verification-is-required).

```sh
CHROME=/path/to/chrome ./check
```

This runs the type checker, the linter, all Blood tests and the desktop tests in separate Chrome profiles. The desktop tests stop the sender and a mailbox, recover the message from another mailbox, compare the file bytes, and check that a wrong password or a damaged profile stays closed. They also check three rules that only the page can break: an answer waits until its data is saved, a changed post-quantum signature gets no answer, and a held packet leaves with the current community revision.

Run `./web/check tor` for a Tor community on a private test network. [Tor communities](docs/baseline.md#tor-communities) explains how to include Tor in the desktop.

[docs/testing.md](docs/testing.md) says what ran and what is not covered.

## Layout

| Path | Contents |
| --- | --- |
| `core/` | Identity, wire format, transport policy, sealing, and the client. It reaches its host only through the services in `core/port.blood`. |
| `mailbox/` | What a mailbox decides: membership, directory, and mailboxes |
| `web/` | The interface in Blood, the Wasm exports, and one small JavaScript host |
| `view/` | How a conversation looks, as releases that an open page can [replace](docs/updates.md) |
| `replay/` | An independent model of delivery, replayed against the real core and mailbox |
| `tor/` | An experimental Tor client that runs in the tab, and its private test network. |
| `e2e/` | The Chrome tests |

Five Blood modules decide how messages travel between tabs. Each has its own model, and the page carries out what they say.

| Module | What it promises | Decides | Page code | Model |
| --- | --- | --- | --- | --- |
| Delivery | Every request gets one result, and the page never learns who helped | `mailbox/delivery.blood` | `web/static/portal.js` | `replay/helpers_tests.blood` |
| Community link | The signed community record picks one way, Tor or this computer, and packets use no other. A request with no way out is held until the route is next reported, for at most a minute. Then it leaves or is reported as not sent | `web/link.blood` | `web/static/link.js` | `web/link_tests.blood` |
| Introductions | An address leaves only after both people agreed, over any introducer, and the introducer is gone afterwards | `web/introduction.blood`, `web/onion_line.blood` | `web/static/introduction.js` | `web/introduction_tests.blood`, `web/onion_line_tests.blood` |
| Members' tabs | Two tabs that are both online keep exactly one connection. Only members of the community get in, and none of them can use up a tab's memory | `web/peers.blood` | `web/static/peers.js` | `web/peers_tests.blood` and [others](docs/tor-hosting.md) |
| Tor carrier | Bytes arrive complete and in order, or the connection ends. One attempt runs at a time | `web/reconnect.blood` | `web/static/carrier.js`, `web/static/tor.js` | `web/reconnect_tests.blood` |

The core in `core/client.blood` keeps each message until it is delivered and asks again after a failure. The link itself never resends.

[docs/protocol.md](docs/protocol.md) explains how an invite binds to membership, how a sender gets the recipient's key, and what the node can see. [docs/decisions.md](docs/decisions.md) lists the open decisions. [docs/tor.md](docs/tor.md) covers the Tor client and its limits. [docs/updates.md](docs/updates.md) covers updates without a reload.

The desktop embeds subsets of [OpenMono](web/fonts/OpenMono-OFL.txt), the Blood project's typeface, under the SIL Open Font License 1.1.

## License

[MIT](LICENSE). [Third-party notices](THIRD-PARTY-NOTICES.md) covers copied code.
