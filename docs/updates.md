# Live updates

An open page can replace the part that shows conversations with a later release. There is no reload and no unlock. The profile, keys, connections, drafts and open conversation stay as they are.

Only a page built with a website and a public key does this. Every other page asks nobody.

## What can be replaced

| Part | In an open page |
| --- | --- |
| The conversation view: messages, polls, files, filters and what a screen reader hears | Replaced live |
| The core: identity, encryption, storage, delivery, rooms, connections, and the other windows | Needs a new page |
| The Tor client, the post-quantum provider, the evaluator for Blood apps, the page’s script and styles | Needs a new page |

A new page means opening Arterial again and unlocking it. Formats, invites, profiles and the protocol between members do not depend on the release of the view. Members with different releases, or with pages from before live updates, talk to each other as before.

A tab opened before this feature existed has nothing that could load a release. It needs one ordinary reload to get it.

## How a release takes over

A release is a Wasm module built from [`view/`](../view). It imports nothing. The page gives it a description of the open conversation and gets HTML back, or a scene for a page that draws by itself. So it holds no key, profile or connection. As in Erlang, the old and the new code are loaded together, and calls move over.

1. The page fetches the list for its kind, `releases.txt` or `scenes.txt`, and checks its Ed25519 signature against the key it was built with.
2. It picks the newest release that fits, fetches it and compares its size and SHA-256 with the list.
3. The release starts beside the running one. It takes a copy of the running one’s state, migrates it, reads back what it would save, and draws the open conversation.
4. Only then do new calls go to it. The release before stays loaded with its own state.

If any step fails, the running release goes on and nothing was changed. If the new release stops later, the one before it takes over again. Choices made in between, such as a filter, are lost. Messages and drafts are not affected, because the view never holds them.

A page checks four seconds after a profile opens and then every six hours. **Settings → Updates** shows the release, checks now, updates now, and switches automatic updates off or on. That switch is saved in the profile.

After a reload the page starts with the release built into it and loads the later ones again.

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

- **Tor profiles never ask.** The website would see the person’s network address. A page with a Tor network and a website asks only for a Standard profile.
- A check tells the website the network address and the time. It sends no cookie, account or referrer. A browser may add the address of the page’s own site.
- The signer decides what conversations look like. A bad release can show wrong text or buttons. It cannot read keys or connect, and the page’s policy stops images, forms and requests in what it draws. In HTML it could still draw a link or a redirect that carries the open conversation to another site. A scene cannot. Protect the key like the page itself.
- A release that loops forever freezes the page, because it runs in the page’s main thread. Opening the page again starts with the built-in release. The page may then load the bad one again, so publish a list without it at once.
- The website can hold back a new list. A page cannot tell that from having no news.
- Ed25519 is not post-quantum.

## Publish a release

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
web/release FOLDER/updates /secure/release-key.pem REVISION FLOOR 3 "Show only files, polls or links."
```

For pages that draw scenes, put the word `scenes` first. The revision and floor are those of `scenes.txt`, and `releases.txt` stays as it is:

```sh
web/release scenes FOLDER/updates /secure/release-key.pem REVISION FLOOR 10 "What is new."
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

## Run the proof

```sh
.toolchain/blood-0.0.24/blood test --release web view
CHROME=/path/to/chrome web/check peers
FIREFOX=/path/to/firefox web/check firefox
```

To run only this part, build the pieces once with `e2e/updates-fixture` and the three `blood build` lines in [`checks.yml`](../.github/workflows/checks.yml), then use `web/check peers --prepared updates`. With `EARLIER=page.html` naming a page built from an earlier commit, the second member uses that page, and one of its profiles is opened here and there. [testing.md](testing.md) says what is covered.
