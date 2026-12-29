<img src="assets/icon.svg" width="64" height="64" alt="">

# Arterial

Arterial is a browser desktop for small communities, packaged in one HTML file. Chat in rooms, share files, run polls and write [Blood apps](docs/blood-apps.md). Each unlocked tab helps deliver messages. The desktop runs offline without an Arterial server.

> [!WARNING]
> **Experimental.** The encryption and Tor client are unaudited. Assume no security or anonymity. Use throwaway identities, unique test passwords and made-up data. Keep builds off the public internet.

## Try it in two tabs

On Linux, install Node.js 20 or newer, Clang 16 or newer, `wasm-ld` (from LLD), Git with sparse checkout, curl, tar, gzip and GNU coreutils. The first build downloads the pinned [Blood](https://github.com/anomalyco/blood) compiler, its source and dependencies, including ML-KEM and ML-DSA.

```sh
./web/bundle
```

1. Open `build/arterial.html` in desktop Chrome. Choose **Create**, enter community and display names, then set a password of at least 12 characters. Select **Create community**.
2. In **Chat** or **Directory**, choose **+ Invite** and create a private invite for a second test member. Copy the code. The inviter keeps the guest’s keys and can act as that guest.
3. Leave the first tab unlocked. Open the same file in another tab in the same browser profile. Choose **Join**, paste the code and set a different password. Try sending a message in **#general**.

You can invite up to seven guests. Open **Help** for a tour or the heartbeat for delivery status. See the [community guide](docs/baseline.md) for saved invites, device pairing and backup mailboxes.

## How it works

The [native desktop](web/native/) uses Blood’s own UI toolkit. Blood compiles to WebAssembly (Wasm) and controls the windows, input handling and layout. JavaScript binds that code to the browser.

```text
Blood desktop and apps ── messaging core and mailbox
          │                         │
          └──── browser bindings ───┘
                       │
      ┌────────────────┼──────────────────┐
 WebGPU or Canvas 2D   WebCrypto and      Tab and device
                       local storage      connections
```

- **Drawing** uses WebGPU when it passes a rendering check and falls back to Canvas 2D.
- **[Encrypted profiles](docs/baseline.md#local-storage)** keep keys, messages and mailbox state in the browser. Reopen the same location in the same browser profile to unlock. Local files use passwords. On localhost or private HTTPS, compatible browsers and authenticators also support passkeys or security keys with WebAuthn PRF.
- **[Community routing](docs/protocol.md)** follows the signed community record. Standard connects local tabs through BroadcastChannel and paired devices through WebRTC, which exposes peer IP addresses. [Tor communities](docs/baseline.md#tor-communities) require a network configuration at build time. The in-tab [Tor client](docs/tor.md) carries their traffic. If Tor goes down, messages stay queued.
- The **[Apps editor](docs/blood-apps.md)** runs your Blood code in a separate worker. Its [Wasm evaluator](runtime/ABI.md) has no imports. The desktop checks the controls and labels it returns before drawing them.
- **[Signed hot updates](docs/updates.md)** are opt-in at build time. One key authorizes conversation views. A separate key can authorize compatible desktop and core changes while the profile stays unlocked and connections stay open.

## Contributing

`./web/bundle native` writes the same desktop to `build/native.html`. `./web/bundle legacy` builds the HTML fixture for compatibility tests only.

Run `./check` for type checking, lint, Blood tests and browser checks. Install Node.js, Chrome, gocryptfs and FUSE 3 first. Set `CHROME` if the browser is outside `PATH`. Run `./web/check tor` for the private Tor network tests. See the [testing guide](docs/testing.md) for coverage and gaps.

Follow the [model verification requirement](CONTRIBUTING.md#model-verification-is-required) for new protocols, subsystems and behavior changes. Include an independent Blood model, implementation checks and a deliberately broken case, or cite existing coverage for changes to existing behavior.

## License

[MIT](LICENSE) · [Third-party notices](THIRD-PARTY-NOTICES.md) · [OpenMono subsets under the SIL Open Font License 1.1](web/fonts/OpenMono-OFL.txt)
