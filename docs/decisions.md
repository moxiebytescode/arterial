# Open decisions

These decisions remain open for the experimental desktop.

| Decision | What it does today | What must be settled |
| --- | --- | --- |
| Production end-to-end protocol | `Sealer.Experimental`, behind the `port.Sealer` service | Adopt an established, reviewed protocol and implementation, such as MLS or the Signal protocol. Both keep state for each conversation, so expect `Sealer` to change shape. |
| Identity and key recovery | One seed for each profile. Clearing the profile loses it. A profile that opens with a passkey or security key can have a backup key. | Device keys, backup of the data, and recovery |
| Key discovery | The creator or an admin vouches for each card | How strangers verify each other's keys |
| Gateway and mailbox migration | Every member’s tab, and optional volunteers | How a member moves without a new identity. The member id does not depend on the node, so it can stay. |
| Mailbox quotas and expiry | 256 messages wait for each recipient. After one device confirms, the others have a week. | Expiry periods, limits for each sender, and how long to keep delivery records |
| Mobile transports | None | Background delivery and Tor on phones |
| Saved keys in a downloaded file | Passphrase-encrypted IndexedDB | Review rollback, backup, local file isolation and key derivation. See [tor.md](tor.md). |
| Forwarding to Tor | A test forwarder with one fixed relay | Which relays a node may reach, limits for each member, and how to prevent abuse |
| Package approval | None on screen. The core and mailbox can limit a signed build to one room | Who approves a build, who revokes it, and how nodes learn about it |

## Transport policy

An invite fixes the policy to `Standard` or `TorOnly`. `Policy.route` gates mailbox calls in `Client.send`. The signed transport record fixes the community link when it opens. Both mailbox calls and direct file requests use that link. A page advertises the Tor route only for a community whose signed record names the network the page was built with. A build without a network has no Tor route and cannot send a TorOnly frame directly.

## Live updates

- **Conversation and desktop updates have separate authority.** A conversation signer can change the view. A desktop signer can replace compatible Wasm code and assets, including the core. The [state handoff](updates.md#verification-and-activation) preserves live sessions. Changes to the browser script, security policy or network configuration require a new page.
- **Updates are a choice of the build.** An ordinary page has no website and its policy allows none. The key in the page decides, not the website.
- **Tor profiles never use browser networking for updates.** GitHub desktop checks use HTTPS through the active community’s Tor client with no direct fallback. Offline import is also available. Conversation updates stay disabled.
- **End of support is signed by a person.** It informs and never locks a page. [updates.md](updates.md) has the rules.
- **Not decided:** a second signer, a way to notice a website that holds back lists, and replacing the core.

## Several communities in one profile

- **Tor and Standard never share a profile.** All communities of a profile are connected at once in one window. An open direct connection would show the network address of someone who uses Tor beside it. So a profile takes only communities of the kind it started with. [`profile.blood`](../mailbox/profile.blood) refuses the other kind and says to make a separate profile in a new tab.
- **A Standard profile may start Tor for a moment.** It only [introduces two devices](introductions.md) that then connect directly. The profile still takes no Tor community, and a Tor profile still makes no direct connection.
- **Not decided:** a self-hosted introducer. [How to add one](introductions.md#add-an-introducer) is written down.
- **A community is named by its key.** A profile takes each one once. A volunteer’s profile holds one mailbox and takes no community.
- **Not decided:** leaving a community, their order, muting, and search across them.

## Notifications

- **Worked out from saved items.** The drawer keeps no copy of a message, file name or poll. [`alerts.blood`](../web/alerts.blood) derives its rows from what the open profile holds, so an answered, withdrawn or removed item leaves by itself, and a lock leaves nothing behind. Only the names of dismissed questions are saved, in the encrypted profile.
- **A row only opens a place.** Accepting a file or voting takes a press on the item itself.
- **Browser notifications are off by default,** with one choice for each community. The browser is asked only when someone turns them on. The text is fixed and names nobody, because the operating system may keep or show it outside the profile. The page makes them itself while it is open and unlocked. There is no push service or service worker, so nothing new connects to a server and a closed tab stays silent.

## Encryption policy

Everything the desktop encrypts end to end uses post-quantum keys, with no classical mode. Tor is an outer layer and stays classical until Tor itself changes. The older native node demo and onion fixture had no post-quantum keys and were removed on 27 December 2026.

## Several devices

A member, admin or creator can use up to three devices at once. The original creator device remains the only charter writer in the app.
A linked profile carries the selected membership with a distinct local prefix. Reopening and following a revision preserve this flag.
The app refuses edits, invites, admin appointments, automatic charter consolidation and further linking on that profile.
Older builds reject its stored ticket. The creator’s authority entry, other communities, saved guest invites, history and unlock credentials stay behind.

Live linking uses one QR containing disposable connection credentials. Standard uses encrypted signaling and direct WebRTC.
Tor uses a temporary onion service. The phone generates a fresh RSA-OAEP key pair and both devices display
the first 12 hex digits of the public key’s SHA-256 digest. The user must compare both screens before approving.
The desktop then encrypts the membership with a new AES-256-GCM key and wraps that key for the phone.
The five-minute limit applies to the session. Keep the QR private and reject any unexpected request.

The offline code carries an AES-GCM ciphertext with a fresh 128-bit key and 96-bit IV from Web Crypto.
The sender reveals the key separately after hiding the encrypted code. A captured pair remains reusable.
The membership includes the same signing and decryption secrets. A modified client with those secrets can act as the original identity,
including signing changes. The local single-writer rule prevents accidental conflict only. Independent device keys and revocation remain open work.
Each device keeps a random number for this community and proves it with the invite seed. When devices check
the same mailbox, it passes those proofs between them. No new member or public key appears. Helpers can
count devices and link their visits, including which is active. Even with one device each check carries
a 32-byte token and a list length, and each mailbox remembers the token. There is no extra request or seal.

Once the devices learn of each other, each confirms for itself. A mailbox drops a letter when all known
devices have saved it or on the first request a week after the first confirmation. Repeats do not buy
another week. Waiting copies count against the same limits. With one device the first confirmation finishes delivery.
A receipt repeats the original save time so a helper that learns of it later does not start a fresh week.
An isolated helper cannot expire mail until it learns of a save. The warning uses the last successful check,
rounded down by up to an hour.

Each mailbox admits three devices per member. When full, it records activity at most once every ten
seconds per device. A fourth can replace one whose last recorded check was forty seconds ago, so a
device has at least thirty seconds to check again. Each helper knows only the devices it has heard of.

A writer with several devices seals one extra entry to their own key, even in a full room (eight seals in all).
The signed upload counts as the writer’s confirmation. The devices make the same ML-KEM secret from the
private invite. Only the entry travels this way, without file data. The original recipients still get their
own uploads. A new device can collect entries still waiting, but cannot retrieve earlier history.

File data stays on the device it was added on. A request goes to every connected device of the owner, and any that
has the whole file answers. So if two have it, both send each part and the reader keeps the first. The owner’s
other devices see the entry in Chat and can download it too. Every device asks and stores for itself, and a choice to
accept or decline stays on that device. A Shared folder lives on the device that shared the file. The page says so.
Only that device sends its entry to people who join later, so nobody gets two.
A device that is busy keeps only a reader’s newest request for a part. The slower of two owner devices then never
works through parts the reader already has.

## Admins

Only the creator can give or take back the role, in a charter signed with the ML-DSA key each member already pins.
An admin uses their own ML-DSA key to invite people, make rooms and change private rooms they belong to.
The inviter makes and keeps the guest’s keys. They could read the guest’s messages and write in their name.
Removing the role cannot take those keys back.

The creator incorporates the changes they hear into the next charter. A later charter must extend the earlier one.
We assume one writer for the creator’s profile. Each admin’s signed changes form a chain from the point named in
the charter. Keep the longer chain if one extends the other. At a fork keep the smaller hash at the first difference.
Apply changes after those the author saw, breaking ties by the admin’s place in the member list. An invite needs
the same member list, and a private room edit needs the same room history and people. So two simultaneous invites
can claim one place, but only one counts. The other author sees a saved notice to invite again. A guest who already
used that invite sees a warning if they receive the signed change. On Tor, tabs that have already
learned it close that guest’s connections, so the guest may never receive the change.

When a role ends, only changes already in the creator’s charter stay. The author hears about any others on
reconnecting. A new appointment starts a fresh chain at a random value. No date or counter can revive an old change.
Only steps signed by current admins travel with the charter, up to 16 steps and 98,304 bytes per admin.
The record limit is 1,200,000 bytes.

The first appointment switches the community permanently to `arterial-admins-1`. Before then the old format stays
unchanged.
