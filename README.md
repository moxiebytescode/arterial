<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/arterial-still.svg">
    <img src="assets/arterial.svg" width="800" alt="Arterial, an experimental browser OS written in Blood and compiled to WebAssembly. With Tor configured, Standard can use a temporary onion service to introduce peers before direct WebRTC. Tor communities keep traffic on Tor. More routes are planned. Messages use hybrid post-quantum encryption by default.">
  </picture>
</p>

<p align="center">
  <a href="https://sustanza.github.io/arterial/">Open the alpha</a> ·
  <a href="#run-arterial">Run Arterial</a> ·
  <a href="docs/blood-apps.md">Write an app</a> ·
  <a href="#how-peers-connect">Connect peers</a> ·
  <a href="docs/updates.md">Live updates</a>
</p>

**Arterial is an experimental browser OS written in [Blood](https://github.com/anomalyco/blood).**
It is a personal hobby project by [@sustanza](https://github.com/sustanza).
The **full Blood desktop** is now the default build on `main`.
[Get v0.2.0-alpha.1](https://github.com/sustanza/arterial/releases/tag/v0.2.0-alpha.1) or [read what changed](docs/releases/v0.2.0-alpha.1.md) since
[the first alpha](https://github.com/sustanza/arterial/releases/tag/v0.1.0-alpha.1).

The desktop builds into one HTML file. On the [hosted alpha](https://sustanza.github.io/arterial/),
a tab can run a temporary Tor onion service to introduce two peers, then
shut down that service once they connect directly over WebRTC.
Each unlocked tab keeps a mailbox and helps deliver messages for a small, invite-only community.

<p align="center">
  <a href="https://sustanza.github.io/arterial/inside-arterial.mp4"><img src="assets/reel.png" width="800" alt="Play Inside Arterial, a 58-second tour of the browser OS"></a><br>
  <a href="https://sustanza.github.io/arterial/inside-arterial.mp4">Watch Inside Arterial</a> · 58 seconds · <a href="https://github.com/sustanza/arterial/releases/download/v0.2.0-alpha.1/arterial.mp4">4K edition</a>
</p>

## Inside the desktop

- **[Hot reload a Blood app](docs/blood-apps.md#run-it)**. Choose **Apps → Counter → Run**. Click **Add** a few times, then rename the button in the code. Pause for half a second. The new code receives the current count. A broken edit leaves the last working version running.
- **[Share files peer to peer](docs/baseline.md#files-and-chat-attachments)**. In **Files**, choose **Add to Shared**. Members download the file from your tab while it's open and unlocked. Locking pauses the transfer.
- **[Update the running desktop](docs/updates.md)**. With an update feed configured, a compatible signed release can take over your open windows, connections and drafts.

The [Blood desktop](web/native/README.md) compiles to WebAssembly and handles windows, layout and input.
A JavaScript adapter connects the desktop to browser storage, graphics and networking.

## How peers connect

Arterial uses [hybrid post-quantum message encryption](docs/baseline.md#experimental-browser-cryptography) by default.
Each message key combines **ML-KEM-768** and **X25519**. The browser encrypts the message before sending it.
WebRTC and Tor still use classical cryptography for their connections.
The community’s signed settings determine the route.

### Tor for the introduction or the whole session?

With Tor configured, **the browser tab can host its own temporary onion service**.
That lets two devices find each other without a separate signaling server run by
Arterial. What happens next depends on the community.

- **Standard** · After both people approve, the tabs exchange WebRTC connection
  details through the onion service. Once the direct connection opens, the tabs
  shut down the introduction and its Tor client. Chat and files go directly
  between devices. **Peers can see each other’s IP addresses.**
- **[Tor](docs/tor.md)** · The Blood Tor client stays in the tab for the entire
  session. Peers never open a direct connection. If Tor disconnects, messages
  wait for it to return.

The offline build skips Tor. To pair devices, exchange codes by hand.
Tabs in the same browser profile at the same origin use BroadcastChannel.
See [how introductions work](docs/introductions.md) for the optional broker
and what each participant can see. More routes are planned.

## Where this is going

Today, peers share files and deliver messages. Apps run locally in an
[isolated evaluator](runtime/ABI.md) that supports a subset of Blood.
An app can draw in its own window, but it has no direct access to your files or network.

We plan to expand the runtime to host **distributed applications**, starting with
first-class support for Blood. The goal is for an app to split work across peers.
How each peer chooses which tasks to run and limits the resources it shares is still open.

See the [open design questions](docs/decisions.md) for more on key recovery, mobile delivery and app approval.

## Run Arterial

> [!NOTE]
> The encryption and Tor client are unaudited. Use test identities and data, keep invites and backups private, and assume no security or anonymity.

**To try it with a friend**, open the [hosted alpha](https://sustanza.github.io/arterial/),
create a Standard community and choose **Chat → + Invite → Invite a friend**.
Send the private link and keep your tab unlocked. The link lasts 15 minutes.
Compare all three words over a channel you already trust before approving.
[Read the invite guide](docs/baseline.md) for the full flow and key ownership.

**To build it yourself**, follow the steps below. The default build works offline and includes Standard communities. It has no update feed or Tor configuration.

On Linux, install Node.js 20 or newer, Clang 16 or newer, `wasm-ld` (from LLD), Git with sparse checkout, curl, tar, gzip and GNU coreutils. The first build downloads the pinned Blood compiler, its source and dependencies, including ML-KEM and ML-DSA.

```sh
./web/bundle
```

### Try it in two tabs

1. **Create** a community. Open `build/arterial.html` in desktop Chrome or Firefox. Choose **Create**, enter community and display names, set a password of at least 12 characters and select **Create community**.
2. **Invite** a test member. In **Chat** or **Directory**, choose **+ Invite**, name the guest and select **Create private invite**. Copy the code and leave the tab unlocked.
3. **Join** from a second tab in the same browser profile. Open the same file, choose **Join**, paste the code and set a different password. Send a message in **#general**. Click the heartbeat to watch delivery in **Pulse**.

The inviter keeps the guest’s keys and can read and send messages as that guest. Share the app address and private invite separately. The address alone grants no membership.

You can invite up to seven guests. For another device of your own, use **Connections → Link a device**.
Open **Help** for a tour or see the [community guide](docs/baseline.md) for saved invites, device pairing and backup mailboxes.

## Contributing

`./web/bundle native` writes the same desktop to `build/native.html`. `./web/bundle legacy` builds the HTML fixture for compatibility tests only.

Run `./check` for type checking, lint, Blood tests and browser checks. Install Node.js, Chrome, gocryptfs and FUSE 3 first. Set `CHROME` if the browser is outside `PATH`. Run `./web/check tor` for the private Tor network tests. See the [testing guide](docs/testing.md) for coverage and gaps.

Follow the [model verification requirement](CONTRIBUTING.md#model-verification-is-required) for new protocols, subsystems and behavior changes. Include an independent Blood model, implementation checks and a deliberately broken case, or cite existing coverage for changes to existing behavior.

## License

[MIT](LICENSE) · [Third-party notices](THIRD-PARTY-NOTICES.md) · [OpenMono subsets under the SIL Open Font License 1.1](web/fonts/OpenMono-OFL.txt)
