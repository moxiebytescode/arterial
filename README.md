<img src="assets/icon.svg" width="64" height="64" alt="">

# Arterial

**A desktop for small communities, in one HTML file.** Chat in rooms, share files, run polls and write [Blood apps](docs/blood-apps.md). Each unlocked tab helps deliver messages. When nobody else is online, messages wait.

[Try it locally](#try-it-in-two-tabs) · [Invite a friend](docs/baseline.md#one-html-file-and-browser-mailboxes) · [How it works](#how-it-works) · [Check for updates](docs/updates.md#check-for-updates)

> [!WARNING]
> **Experimental.** The encryption and Tor client are unaudited. Assume no security or anonymity. Use throwaway identities, unique test passwords and made-up data. Keep private invites and profile backups out of public channels.

## Try it in two tabs

The default build works offline and includes Standard communities. It has no update feed or Tor configuration.

On Linux, install Node.js 20 or newer, Clang 16 or newer, `wasm-ld` (from LLD), Git with sparse checkout, curl, tar, gzip and GNU coreutils. The first build downloads the pinned [Blood](https://github.com/anomalyco/blood) compiler, its source and dependencies, including ML-KEM and ML-DSA.

```sh
./web/bundle
```

1. Open `build/arterial.html` in desktop Chrome or Firefox. Choose **Create**, enter community and display names, then set a password of at least 12 characters. Select **Create community**.
2. In **Chat** or **Directory**, choose **+ Invite** and create a private invite for a second test member. Copy the code. The inviter keeps the guest’s keys and can act as that guest.
3. Leave the first tab unlocked. Open the same file in another tab in the same browser profile. Choose **Join**, paste the code and set a different password. Try sending a message in **#general**.

You can invite up to seven guests. Open **Help** for a tour or the heartbeat for delivery status. See the [community guide](docs/baseline.md) for saved invites, device pairing and backup mailboxes.

## How it works

The [native desktop](web/native/README.md) runs Blood compiled to WebAssembly. Blood owns the windows, layout and input. A JavaScript adapter connects it to the browser.

| Layer | What it does |
| --- | --- |
| **Desktop** | Blood draws through `ui.web`. The browser uses WebGPU when it passes a rendering check and falls back to Canvas 2D. |
| **[Profile](docs/baseline.md#local-storage)** | The browser stores encrypted keys, messages and mailbox state. Reopen the same location in the same browser profile to unlock. |
| **[Delivery](docs/protocol.md)** | Each tab keeps a mailbox. The signed community record determines how members connect. |
| **[Apps](docs/blood-apps.md)** | A worker runs Blood code in an [evaluator](runtime/ABI.md) with no Wasm imports. The desktop checks the returned controls and labels before drawing them. |
| **[Updates](docs/updates.md)** | Separate signing keys authorize conversation views and desktop releases. Compatible changes preserve the open session and drafts. |

### Connecting with friends

**Standard** connects tabs in one browser profile through BroadcastChannel. Devices connect directly over WebRTC and can see each other’s IP addresses. A configured build can use [Tor for the introduction](docs/introductions.md) before connecting directly.

**[Tor communities](docs/baseline.md#tor-communities)** use the [in-tab Tor client](docs/tor.md) for delivery throughout the session. They require a build with a Tor network configuration. If the connection drops, messages wait.

Share the app address and a **private invite** separately. Opening the app alone doesn’t grant membership. For a second device of your own, use **Connections → Link a device**.

## Contributing

`./web/bundle native` writes the same desktop to `build/native.html`. `./web/bundle legacy` builds the HTML fixture for compatibility tests only.

Run `./check` for type checking, lint, Blood tests and browser checks. Install Node.js, Chrome, gocryptfs and FUSE 3 first. Set `CHROME` if the browser is outside `PATH`. Run `./web/check tor` for the private Tor network tests. See the [testing guide](docs/testing.md) for coverage and gaps.

Follow the [model verification requirement](CONTRIBUTING.md#model-verification-is-required) for new protocols, subsystems and behavior changes. Include an independent Blood model, implementation checks and a deliberately broken case, or cite existing coverage for changes to existing behavior.

## License

[MIT](LICENSE) · [Third-party notices](THIRD-PARTY-NOTICES.md) · [OpenMono subsets under the SIL Open Font License 1.1](web/fonts/OpenMono-OFL.txt)
