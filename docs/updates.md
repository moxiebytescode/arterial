# Live updates

Open **Settings → Updates** to see what’s running in this tab. **Desktop** covers the workspace and core. **Conversations** covers the view inside Chat. Their release numbers advance independently.

## Check for updates

1. Choose **Check for updates**. Keep the tab open while it checks the configured source.
2. With automatic updates on, compatible desktop releases install as part of the check. With automatic updates off, choose **Update desktop** when offered.
3. Look for the installation notice and confirm the new **Desktop** number in Settings. Each open tab activates its own update.

Automatic checks run shortly after you unlock and every six hours. Reloading starts the copy built into the page. It can then pick up a newer signed release again.

| If you see… | What to do |
| --- | --- |
| A different release in another window | Check the **Desktop** row in each window. One tab may still be downloading or waiting to install. |
| A busy desktop | Let file writes or another installation finish, then check again. |
| A request for a newer page | Open the trusted current page and unlock again. The running browser adapter cannot apply this change live. |

The default offline build makes no update requests. A configured build checks the source chosen by its publisher. Standard uses browser HTTPS. [Tor communities](#desktop-delivery-for-tor-profiles) fetch desktop updates through Tor and skip conversation checks.

**For publishers** · [Sign a desktop release](#signed-native-desktop-releases) · [Publish a conversation view](#publish-a-conversation-release) · [Check compatibility](#verification-and-activation)

## What a conversation key can replace

| Part | In an open page |
| --- | --- |
| The conversation view: messages, polls, files, filters and what a screen reader hears | Replaced live |
| The core: identity, encryption, storage, delivery, rooms, connections, and the other windows | Needs a new page |
| The Tor client, the post-quantum provider, the evaluator for Blood apps, the page’s script and styles | Needs a new page |

A new page means opening Arterial again and unlocking it. Formats, invites, profiles and the protocol between members do not depend on the release of the view. Members with different releases, or with pages from before live updates, talk to each other as before.

A tab opened before this feature existed has nothing that could load a release. It needs one ordinary reload to get it.

## How a conversation release takes over

A release is a Wasm module built from [`view/`](../view). It imports nothing. The page gives it a description of the open conversation and gets HTML back, or a scene for a page that draws by itself. So it holds no key, profile or connection. As in Erlang, the old and the new code are loaded together, and calls move over.

1. The page fetches the list for its kind, `releases.txt` or `scenes.txt`, and checks its Ed25519 signature against the key it was built with.
2. It picks the newest release that fits, fetches it and compares its size and SHA-256 with the list.
3. The release starts beside the running one. It takes a copy of the running one’s state, migrates it, reads back what it would save, and draws the open conversation.
4. Only then do new calls go to it. The release before stays loaded with its own state.

If any step fails, the running release goes on and nothing was changed. If the new release stops later, the one before it takes over again. Choices made in between, such as a filter, are lost. Messages and drafts are not affected, because the view never holds them.

A page checks four seconds after a profile opens and then every six hours. **Settings → Updates** shows the release, checks now, updates now, and switches automatic updates off or on. That switch is saved in the profile.

## Versions

| Number | Meaning |
| --- | --- |
| Release | The code. Pages only move to a higher one |
| Interface | How the page and a release call each other. A release with another interface needs a new page |
| Form | How a release writes its state. Each release says which forms it reads and which one it writes |
| Revision | The list. It rises with every list, and a page refuses a lower one than it has seen, also after a restart |
| Floor | The oldest release still supported |

The repository has three releases for pages that show HTML, and one for pages that draw scenes. Release 1 is built into every page that shows HTML. Release 2 filters a community’s conversations by files or polls. Release 3 adds links and remembers the filter for each conversation. Opening a notification sets the filter back to **All**, so it cannot hide what the notification was about.

**Two kinds of pages.** Interface 1 answers with HTML. Interface 2 is for the desktop that draws on a canvas, and answers with a *scene*: text, and buttons from a fixed set of actions, as JSON ([`view/scene.blood`](../view/scene.blood)). A scene has no markup, address, colour or position. A button names no person, file or message. It belongs to the message it stands in, and the page looks up the rest. The page refuses a scene that is too long for its conversation, nests too deep, names a message that is not there, or offers what cannot be done. For the page, a release with such an answer has stopped, so it does not take over, or the one before it returns.

Each kind has a signed list of its own, with its own revisions, floor and releases:

| Page | List | First line of the signed text | Kept in the profile as |
| --- | --- | --- | --- |
| Shows HTML | `releases.txt` | `arterial view releases 1` | `updates` |
| Draws scenes | `scenes.txt` | `arterial scene releases 1` | `updates-scenes` |

So ending a release for one kind, or publishing one, says nothing to the other. Both lists have the same key and lie in the same folder. The first line is part of what is signed. A page that gets the other kind of list ignores it before it reads a revision or floor. The switch for automatic updates is also separate for each kind. Pages from before scenes know only `releases.txt`, which keeps its name and format.

Release 10 is built into the page that draws scenes. It says what release 3 says and takes no state from the releases for HTML. Its number only keeps people from mixing up the two kinds.

**Migrations.** Each release contains the ordered steps from every form it reads. Release 3 takes form 1 to form 2 to form 3. The original state stays with the running release until the new one has proved that it works, so an interrupted migration starts again from the original. A state that a release cannot read is refused before anything changes.

**Skipping releases.** A release may drop old steps. A page that is too old for it then goes through a release in between, if the list still has one. That one must not be below the floor.

**End of support.** The publisher raises the floor and signs that. Nothing ends because of its age. A page with an ended release updates if there is a way. If there is none, it says so in a notice and in Settings, and explains how to go on with a new page. It keeps working. It never locks, deletes anything or reloads by itself. The floor covers the conversation view only. It cannot end support for an invite, a saved profile or the protocol between members.

| Situation | What happens |
| --- | --- |
| No answer, or no signature by the pinned key | Nothing changes. Settings says why |
| A list in another format, or older than one seen before | Ignored |
| Bytes that are not the signed ones | Thrown away. Tried again at the next check |
| A release that does not start, or fails with the state or the open conversation | Left out in this page. **Check for updates** tries it again |
| A scene that the page may not show | Counts as a release that stopped |
| Another interface, or no steps from the state in use | Never fetched. A new page is needed |

## Privacy and trust

- **Tor profiles skip conversation updates.** Only Standard profiles ask the website for conversation releases. Desktop releases have a separate policy below.
- A check tells the website the network address and the time. It sends no cookie, account or referrer. A browser may add the address of the page’s own site.
- The signer decides what conversations look like. A bad release can show wrong text or buttons. It cannot read keys or connect, and the page’s policy stops images, forms and requests in what it draws. In HTML it could still draw a link or a redirect that carries the open conversation to another site. A scene cannot. Protect the key like the page itself.
- A release that loops forever freezes the page, because it runs in the page’s main thread. Opening the page again starts with the built-in release. The page may then load the bad one again, so publish a list without it at once.
- The website can hold back a new list. A page cannot tell that from having no news.
- Ed25519 is not post-quantum.

## Publish a conversation release

You need a machine that you trust for signing. **The private key never goes into this repository, GitHub, a workflow, an artifact or the website.** The checks make their own keys and throw them away. Never use those for a real page.

**Once: make the key.** Keep it offline with a backup. Keep the public half with the build settings. It is not secret, and every page build must use the same one.

```sh
openssl genpkey -algorithm ed25519 -out release-key.pem
openssl pkey -in release-key.pem -pubout -out release-key.pub.pem
```

**Build the page** with the address of the folder on your site. The other arguments stay as they were. The one for GitHub Pages is:

```sh
web/bundle updates https://SITE/arterial/updates/ release-key.pub.pem public CLIENT_CONF index.html
grep -a '^const releaseSite' index.html
```

The address must start with `https://` and end with `/`. It becomes part of the page’s policy, which allows no other new address. If the page and the folder are on different origins, the folder needs `Access-Control-Allow-Origin`.

**Sign a list** from a clean checkout of a reviewed commit on main. Start from the published folder, so that older releases stay and the script can compare revisions:

```sh
web/release scenes FOLDER/updates /secure/release-key.pem REVISION FLOOR 10 "What is new."
```

The default desktop reads `scenes.txt`. For the HTML compatibility fixture (`web/bundle legacy updates …`), sign `releases.txt` separately with its own revision and floor.

```sh
web/release FOLDER/updates /secure/release-key.pem REVISION FLOOR 3 "Show only files, polls or links."
```

It builds the releases, signs the list, and writes `releases.txt` or `scenes.txt` and one `view-SHA256.wasm` for each release. Name several releases, newest first, if some pages need one in between. Two clean builds of one commit on Linux x86-64 were the same byte for byte. Before publishing, build again on a second machine and compare the hashes in the list.

**Publish the folder.** The names of the releases contain their hashes, so they never change and can be cached forever. Do not cache `releases.txt` and `scenes.txt` for long. GitHub Pages may serve the old one for about ten minutes, which is harmless. Add new releases before or together with the list. Keep the files of earlier lists for some days.

**Check it.** Open the site with a test profile, then choose **Settings → Updates → Check for updates**.

| Later | Do this |
| --- | --- |
| A new release | Add it in `view/` with its own number and package, and a step from the last form. Publish a list with a higher revision |
| Withdraw a bad release | Publish a list without it. If nothing else is left, list release 1. Then publish a fixed one with a higher number. Pages never go back to a lower release |
| End support | Raise the floor in the next list. Keep a release in between at or above the floor while pages still need it |
| A change of the interface or the core | Publish a new page. Open pages do not notice that by themselves. A list with a release for the new interface, and a floor at that release, tells them |
| Replace or lose the key | Build the page with a new key and a **new folder**. Open pages keep asking the old folder until they are reloaded |

## Signed native desktop releases

A desktop signer has the privileges of the application itself, including access to keys and conversations. Use a dedicated offline Ed25519 key. Keep it separate from the conversation signer, the GitHub account and the build machine. Generate it as above with different filenames. Distribute only the public key to page builders. A page with only the conversation key cannot install a desktop release.

Use the existing GitHub Pages feed for desktop files alongside conversation updates. Build the page from reviewed sources. This first example has no Tor configuration.

```sh
feed=https://sustanza.github.io/arterial/updates/
web/bundle native updates "$feed" scene.pub.pem desktop desktop.pub.pem
```

To use the latest stable GitHub Release in `sustanza/arterial` instead, replace `"$feed"` with `github` throughout the build and handoff commands. Each page uses only its selected source. Switching sources changes the host script and requires distributing a new page.

A Standard profile checks four seconds after opening and then every six hours when automatic updates are on. **Settings → Updates → Check for updates** also checks the conversation scene. With automatic updates off, choose **Update desktop** to apply the offer. GitHub Releases discovery is limited to once a minute and backs off on rate limits. A Standard check can reveal the IP address, time, browser origin and requested public filenames to the server. It sends no profile data, cookie, token or referrer.

### Desktop delivery for Tor profiles

**Settings → Updates → Check for updates** uses HTTPS through the active community’s embedded Tor client. The client verifies TLS certificates, the desktop signature, revision, sizes and hashes. No separate service is needed.

- **GitHub Pages** uses exactly `https://sustanza.github.io/arterial/updates/` with `desktop.txt`, `desktop.wasm` and `desktop.assets`. A redirect fails the check.
- **GitHub Releases** uses the fixed repository API. An asset redirect selects the matching filename under the release’s raw tag. The client ignores the redirect destination.
- Other HTTPS folders support only local desktop files for Tor profiles.

GitHub sees a Tor exit address, request times and filenames. The exit can observe the destination and traffic patterns. A failed network check never switches feeds, uses browser networking or installs a cached release.

Automatic checks run four seconds after opening and every six hours. If Tor is still connecting, the page retries when that connection is usable. Turning off automatic updates cancels the pending check. With automatic updates off, check manually, then choose **Update desktop**. If the signed offer changes, review it and press again. A disconnect invalidates the offer. Conversation updates remain disabled for Tor.

#### Offline import

Use the same offline signing command below. Copy the three files from its output directory together to removable storage or another trusted offline channel. Keep the exact filenames and never transfer the signing key. No GitHub release is required for this path. Give recipients a page with the matching desktop pin and Tor configuration.

In **Settings → Updates → Import desktop files**, select `desktop.txt`, `desktop.wasm` and `desktop.assets` together. The page verifies the signature, revision and both files before saving the public release in IndexedDB. **Update desktop** installs the offered release. Turn automatic updates off before importing if you want to approve each installation yourself.

Choose **Update desktop** immediately after importing to install those files. Subsequent checks on GitHub builds use Tor again. Each installation verifies the files again.

The cache is shared by pages with the same browser storage origin and desktop pin. Other profiles there can learn which public release was imported. No profile identifier is stored with the files. Clearing site data removes both the cache and the rollback history.

### Verification and activation

The signed text starts with `arterial desktop release 1`. It binds a monotonically increasing release number, host interface, and the byte count and SHA-256 of each required file. The envelope uses the same Ed25519 verification as scenes. The page accepts only the desktop pin for this domain. It remembers the highest authenticated manifest in local storage per origin and pin, even after a failed transfer. Web Locks serialize changes to the highest authenticated manifest and the final activation. Tabs download in parallel and recheck the manifest before activation. Missing locks or unavailable storage stop the update. Clearing site data, moving to a different origin or changing pins removes that history. A fresh page trusts its built-in minimum. Raise `DESKTOP_BUILTIN` when shipping a new baseline.

| Part | What happens during activation |
| --- | --- |
| `desktop.wasm` | Body-only changes can reuse memory after structural checks. A new layout, function table or static data uses a fresh instance and the Blood state handoff. |
| `desktop.assets` | The stylesheet and provider change together. Fresh evaluator and Tor instances use the new modules. Existing work can finish on the previous generation. |
| Host script, security policy, network configuration | These stay with the page. Script or network mismatches require a new page. Downloaded JavaScript is never evaluated. |
| Conversation scene | Its own signer, revision and recovery rules still apply independently. |

**Desktop state handoff.** Version 1 transfers one typed Blood value per live page id. Both images must support the same version. The page waits until the current call finishes, so an edit made while the update compiles goes with the rest of the session. The new instance reads and re-encodes each value. A mismatch, an unknown root or an unavailable browser import stops the swap. A file being written cannot move between instances. The running desktop keeps the write and can accept the update after the write finishes or is cancelled.

The handoff includes unlocked keys, open communities, connections, windows, drafts and outstanding browser replies. The page lends the bytes directly between Wasm instances in memory and clears the transfer buffers. They never enter the update cache, profile storage or network. A disposable instance draws the migrated workspace with browser effects blocked. The selected instance rebuilds the drawing surface. Keyboard focus, scroll offsets and transient gestures can reset. On rollback the original memory and drawing buffers stay active. After commit the page clears the retired memory.

The native build embeds [integration.json](../web/native/integration.json) as inert data. The desktop publisher includes it in version 2 of `desktop.assets`, so the desktop signature covers the adapter along with the providers. Adapter version 1 accepts `{"version":1,"features":[]}` or `{"version":1,"features":["circuits"]}`. The latter lets Blood request current hops while the active community’s Tor panel is open and its line is usable. A release can enable this feature on an already open page that has the matching host and a compatible Tor provider.

The browser compares the signed script digest with SHA-256 of the entire running module. Changing even one byte requires a new page. A new browser API needs a host build that implements it before a signed adapter can select it. Unknown features, extra fields and unsupported adapter versions stop activation.

If a file write is active, the page retries activation for up to 30 seconds without holding the update lock or fetching the files again. Turning off automatic updates cancels a pending automatic installation. A profile change or a newer authenticated release in another tab also stops the pending installation. If Settings reports an active file write, let it finish and choose **Check for updates** again. If another window is holding the update lock, retry after that window finishes.

The host verifies both files before staging either. It commits both changes in one browser turn and reverses a partial activation before returning control. A failed check leaves the running generation in place. If Settings asks for a newer copy, open a verified new page and unlock normally. No forced restart or persistent installation occurs. A bug after a successful desktop activation needs a corrected release with a higher number or a fresh page. An older manifest cannot undo it. Turn automatic updates off before reopening if necessary.

### Prepare and publish

For a Tor-enabled page use the same network file and signing pins for the distributed page and the page you sign for updates. A page built for the older onion service needs a fresh build to switch transports.

```sh
feed=https://sustanza.github.io/arterial/updates/
web/native/preview updates "$feed" scene.pub.pem desktop desktop.pub.pem client.conf desktop.html
web/native/check-handoff desktop.html client.conf public updates "$feed" scene.pub.pem desktop desktop.pub.pem
```

The equivalent bundle command is `web/bundle native updates "$feed" scene.pub.pem desktop desktop.pub.pem public client.conf desktop.html`. For a private test network, use `web/native/preview test` and omit `public` from the handoff check or bundle. When signing the example preview below, substitute `desktop.html` for `build/native.html`.

Before building, set `DESKTOP_BUILTIN` in `web/desktop_release.blood` to the number that you will publish, in a reviewed commit. A page with an older number downloads and installs its own files again on opening, and tells every new visitor so. Sign the update with that same number.

1. Reproduce the reviewed native build on a second machine. Check the page, its embedded public network settings and its hashes. Transfer the reviewed page to the offline signer with a trusted copy of this checkout and the matching `build/embed` executable built from `arterial.embed.main`. No signing key belongs on GitHub or in CI.
2. On the offline machine run the following command. It creates a new directory. Use the page’s own `DESKTOP_BUILTIN`, greater than all previous offers. The optional last argument is the host interface, currently 1.

```sh
web/release-desktop build/native.html /secure/desktop.pem NUMBER public-files
```

3. Transfer only `desktop.txt`, `desktop.wasm` and `desktop.assets` to the publishing machine. Keep signing keys, build directories and private test configurations offline.

#### Publish to the existing GitHub Pages feed

Add the three files together under `updates/` on the `gh-pages` branch. Keep `updates/releases.txt` and the existing `view-*.wasm` files. For native scene updates, include the separately signed `scenes.txt` and its referenced view files. Deploy the folder together and verify the served bytes before announcing the update. This path needs no release tag or GitHub Release.

#### Publish to GitHub Releases instead

For builds using `github`, attach the individual files to a draft release. Include the independently signed scene files if needed. Use the draft’s **numeric release ID** to create a local, parentless tag in the publishing checkout. For example, run `web/release-mirror 123456 public-files`. Inspect the tree with `git ls-tree arterial-assets-123456`. Push just that tag to the release repository, compare the raw bytes at `raw.githubusercontent.com/sustanza/arterial/refs/tags/arterial-assets-123456/` with the draft assets and then publish the stable release. Neither tool pushes or publishes anything. Use a fresh release ID and tag for each release.

## Run the proof

After `web/native/check-preview build/native-test.html`, run `CHROME=/path/to/chrome node web/native/check-desktop.cjs build/native.html` for the offline publisher, real signature and Wasm checks, simulated activation failures and a Chrome profile that updates automatically from a simulated GitHub Release. Run `node web/updates_check.mjs` for transport checks. The Blood models cover concurrent downloads, serialized activation, failed transfers, incompatible offers and recovery after reload. The checks reject broken receivers that forget their history, hold the lock during a download or leave a writer open after a failed copy.

```sh
.toolchain/blood-0.0.28/blood test --release web view
CHROME=/path/to/chrome web/check peers
FIREFOX=/path/to/firefox web/check firefox
```

To run only this part, build the pieces once with `e2e/updates-fixture` and the three `blood build` lines in [`checks.yml`](../.github/workflows/checks.yml), then use `web/check peers --prepared updates`. With `EARLIER=page.html` naming a page built from an earlier commit, the second member uses that page, and one of its profiles is opened here and there. [testing.md](testing.md) says what is covered.

Run `CHROME=/path/to/chrome node web/native/check-local-desktop.cjs build/native-test.html` against the synthetic Tor preview from `web/native/check-preview` to exercise file import, cache corruption, rollback refusal and both installation modes with the network blocked.
