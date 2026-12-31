<a id="arterial-experimental-baseline"></a>

# Community guide

Use synthetic data only. The default build is the [native Blood desktop](../web/native/README.md). A build with a [Tor network configuration](#tor-communities) also supports Tor communities. Standard communities exchange mail without an Arterial-operated server, and their members can see each other’s network addresses. Tor communities test IP separation between members through the Blood Tor client.

[Invite someone](#one-html-file-and-browser-mailboxes) · [Share files](#files-and-chat-attachments) · [Unlock a profile](#local-storage) · [Connect devices](introductions.md) · [Update the desktop](updates.md#check-for-updates)

## One HTML file and browser mailboxes

Run `./web/bundle` from the project root. Open `build/arterial.html` in recent desktop Chrome or Firefox. The printed SHA-256 describes that file. Verify it through a separately trusted channel before sharing. The default build includes no update source or Tor configuration. For compatibility tests, `./web/bundle legacy` writes the earlier HTML interface to `build/legacy.html`.

1. Select **Create**. Enter a community name such as The Lab and your display name, for example Ada. Choose a password of at least 12 characters or select **Generate password**. Save the generated value before continuing. Each click uses 32 fresh random bytes. The clipboard may retain copied text. On a compatible HTTPS hostname or localhost you can also choose **Use a passkey or security key**. See [local storage](#local-storage) for requirements.
2. Select **Create community**. You can start alone. Every member’s tab keeps a [mailbox](#every-tab-helps) in its encrypted profile. Locking or closing the tab stops it from helping. The question mark in the system bar opens the desktop guide. Each app’s question mark opens its own guide. Close Help with Escape.
3. Choose **+ Invite** in Chat or Directory, enter a guest display name such as Grace and select **Create private invite**. This adds a member. If another invite takes the same place, the page tells you to invite again. Arterial does no name lookup and sends no notification. Share privately using **Link**, **Code** or **QR Code**. Anyone with it can join as Grace. The inviter makes and keeps that guest’s keys.
   - **Link** opens Join for confirmation on a secure hosted page for both Standard and Tor. Opening a hosted Tor invite loads the site before Tor starts. The private code follows `#join=` and is removed from the address bar on load. Anyone who sees the full link can use it. If Messages splits the link, choose **Code**. Use **Copy Join page** and send that address first. Use **Copy code** and send the code privately in a separate message. The guest opens the page and pastes the code.
   - **Code** works in every build. Paste it into Join. If needed, send the whole code privately as a text file.
   - **QR Code** cycles through the invite in parts. On a nearby device open Join → Scan QR Code and allow camera access. Hold steady until the preview appears. Missed frames repeat. Camera images stay on the device.
   - To try both sides locally, keep the creator tab unlocked and choose **join in a new tab** after copying. Paste the invite, check the community and name, and choose a separate password or key. Select **Join community**. On later visits use **Unlock** at the same address in the same browser profile.
   - For a different guest use **Invite someone else**. For the same guest, open **Saved invites** in Chat or Directory on the profile that made the invite. Choose their name and select **Copy code**. This uses their existing membership. At capacity **Invites** opens the saved invites directly. Each of the seven guests has a separate invite.
4. From the desktop, open **Chat** and choose **#general**. Send a room message or choose a person under **Direct messages**. Directory listings are optional. Try closing Grace’s tab and sending a small attachment from Ada. Keep Ada open. In a new tab choose **Unlock** and enter Grace’s password. If several profiles match, choose by display name and community. Open the room, choose **Download**, save the encrypted attachment and compare its digest via **Files → Open encrypted → File details**. Tabs in one browser profile at the same origin use BroadcastChannel. Sharing a static HTML address by itself gives another device no connection to the mailbox.
5. To connect another device in a Standard community, both members open **Pair trusted devices**. Both accept IP exposure. Exchange the offer and answer privately, and repeat after reload. By default WebRTC uses no external discovery service. For separate networks, both members can check **Try across the internet** before creating or applying the offer. This contacts a STUN server over UDP: the one in the page’s Tor network file, or else Cloudflare’s at `stun.cloudflare.com:3478`. It may include a public address in the codes. Share them only through a trusted private channel. Chat and files use the resulting direct channel. There is no relay fallback for restrictive NAT or blocked UDP. Disconnecting clears both permissions. A volunteer from outside the community can also hold mail: give them the roster ticket from **Connections → Add a backup mailbox**. They paste it in **Join** and choose **Host mailbox**.
6. Open an app from the labeled dock. Hover or use keyboard focus to see its purpose. Each app has its own window, and several can stand open. Click one, or its icon in the dock, to bring it to the front. Drag its title bar to move it and an edge or corner to resize it. With the title bar focused, the arrow keys move it, and with Shift they resize it. The size and place are saved in the profile. The monitor button in the dock clears the desktop. Minimize keeps the contents ready, and Close clears them. On a phone the app in front fills the screen. Press the heartbeat in the system bar to open **Pulse** and again to put it away. It shows the connection and the sent, received and queued messages for the selected chat or all conversations. The heart responds to mailbox replies. **Pause** stops animation while counts continue. **Settings** controls the same preference. Pulse also respects reduced motion.
7. Use **Connections → Community directories → Copy listing** to share a public community name and key. **Show listing** reveals the signed text without changing the import field. Anyone can assemble a plain text directory of these signed lines, including on a static site. Paste one line per entry and choose **Add listings**. Verified entries appear by name. Only rejected lines stay in the input. Use **Copy key** or **Show key** to compare a saved workspace key. If copying is blocked, the value opens selected for manual copying. **Forget** removes the listing from this profile. No memberships, private tickets or contact data are in this format. A listing does not grant access. Compare keys independently and request a private ticket. Automatic federation and recovery are open design questions.

### Invite a friend while you’re both online

Use throwaway profiles. The inviter creates and retains the guest’s keys and can read and send messages as the guest. Members cannot be removed. The 15-minute limit applies to the link only. A saved membership survives expiry and disconnects.

1. In Chat or Directory choose **+ Invite → Invite a friend**. Send the short link privately or let your friend scan the single QR code through **Join → Scan QR Code**. A local HTML file offers only the QR. Keep your tab open and unlocked. **Wait in background** hides the code. Reopen it through **+ Invite → Resume friend invite**.
2. Your friend opens the link, enters their display name and chooses **Request to join**. Both screens show three words. Have your friend read them back on a call or chat you already trust. The display name alone proves nothing.
3. Approve only if all three words match in order. Otherwise choose **Decline** and start again. Approval creates the membership immediately. If delivery fails after approval, check **Saved invites** before creating another one.
4. Your friend checks the community and name in Join and saves a separate profile. When the creator invites someone in Standard, choose **Connect to guest** and have the guest check **Join and connect to the creator**. The invitation channel closes after delivery.

In Standard the page needs an [introducer](introductions.md): Tor in a page with a Tor network, or EMQX in an `online` one. Both people compare and approve. Only then do the two devices connect directly and see each other’s IP address. If they cannot connect, nobody is added. That can happen on restrictive networks. Tor communities use a temporary onion service on the configured Tor network. Both sides need compatible builds. Use the saved invite flow above if you cannot be online together.

### Resend a Tor invite to its original recipient

On the hosted site open **Chat → Saved invites**, select the person and choose **Make 15-minute link**. The button is above the format choices, even when Code is selected. A local file offers a 15-minute QR code. Only a profile that holds the saved invite and still manages the community can share it.

Send the link privately. The recipient opens it and chooses **Request invite**. Compare all three words with the original recipient over a separate trusted channel. Approve only if they match. This sends the same membership and keys. It adds no new member and cannot revoke a previous copy. Use **Invite a friend** for someone new.

Keep both tabs open and unlocked. The website loads from its host before Tor connects. The 15-minute transfer uses Tor and never uses the Standard invitation broker. If time runs out, make another link for the same person.

### Using several devices

Use up to three devices for the same identity, including the creator. A member or admin can still reuse a personal invite.

1. Open the community on the original device and choose **Connections → Link a device → Link with one QR code**.
2. On the phone open the same site, choose **Join → Scan QR Code**, scan once and tap **Connect to desktop**. You can choose **Wait in background** on the desktop. Leave its tab open and unlocked in this community. **Pairing · Show QR** brings back the same code.
3. When the desktop approval window appears, compare the codes on the two screens. Only choose **Codes match · Approve** on the original device if they match exactly. Otherwise close the link and start again.
4. On **Finish linking this device**, check the community and your name. Choose **Use an existing passkey** if the phone can use your Arterial passkey. Otherwise choose a password or create a new passkey and select **Save profile and open**. Use **Unlock** on later visits.

The phone saves its own profile. A passkey must support PRF and cannot already belong to a local profile. Pairing does not transfer a passkey.

Live links expire after five minutes. Tor communities need both devices connected through Tor.
Standard uses a direct WebRTC connection after you approve, and shares your IP with the other device. [Introductions](introductions.md) says who else sees it.
If the connection fails, reopen **Link a device → Use offline transfer**. Paste the encrypted code into Join on the phone.
Choose **Show link key** on the original device and type the key into the phone.
Never send the key alongside the encrypted code.

This makes a separate profile for this one community. Manage rooms, invitations and admins on the original device.
Only link a fully trusted device. Anyone who gets the encrypted code and link key can reuse your identity.
Closing the screen after five minutes does not invalidate a saved copy. There is no remote revocation.

Tor devices look for each other automatically. In Standard, pair the devices through Connections.
Connect each to the same community and wait for the notice on each. In Standard, pair each with
the same helper. From then on they show new messages, including your own. Each keeps its earlier
history, drafts and read marks to itself. Reconnect each within a week to catch up.
A file you sent can be downloaded on your other devices while one that has it is online.
In Standard, pair your devices with each other for that. A helper does not pass file data on.
[Helpers can tell which device is active.](decisions.md#several-devices)

### Every tab helps

Every open, unlocked tab keeps a mailbox and serves the others. There is no setting. A member's screen reads only from its own mailbox, so that is the only one it believes.

- **Sending.** An upload goes to everyone who is online. **Sent** means that another tab stored it. The creator's own mailbox is enough for the creator, who can be alone.
- **Reading.** Each poll asks the other tabs for mail. They hand over each item as its sender signed it, with both signatures. A helper cannot change or invent one. A helper's refusal only means "try later".
- **Limits.** A helper holds at most 512 messages for other people. The creator and volunteers hold what the mailbox allows. After one device confirms, the others have a week.
- **What helpers see.** Who sends to whom, when and how much, for every room and direct message, including private rooms they are not in.
- **What it does not do.** Helpers do not copy mail to each other later. A message arrives when its reader is online with someone who was there when it was sent. A dishonest helper can say it stored a message and drop it. The sender's own copy still arrives when both are online. A member who missed someone's directory choice learns it when both are online, within a minute.
- **Cost.** Every online member receives sealed messages, including file entries. Only the person who asks receives the file data.

[`mailbox/delivery.blood`](../mailbox/delivery.blood) holds the rules. The page gives it each request, each packet that arrives and the end of each wait. Its `tell` passes the outcome to the client. [`replay/helpers_tests.blood`](../replay/helpers_tests.blood) runs both with the real client.

Create, Join and Unlock each connect the entire desktop. After the initial
connection, transient outages still allow queued work. Reopening requires
a new response. The model in `web/web_tests.blood` checks seven transitions
and catches a deliberately broken implementation that trusts the previous
connection. The peer Chrome test checks the disabled launcher and all four
enabled apps together.

The model of the app in front checks 32 transitions between home and the apps,
including reopening. Broken variants that ignore Home, or where the heartbeat
opens Pulse but never hides it, must be caught as conformance drift. [Polls](#polls) have their own models. Browser tests cover the connection
gate, solo state, dock launchers and delivery. Two more models cover [which windows are open and where](testing.md#exhaustive-checks).
The models do not cover pixel layout or browser focus.

## Files and Chat attachments

1. Open **Files → My Files**. Choose **New folder**, open it and use **Import** to copy a small test file from your device. You can do this alone. Keep the original. The limit is 256 MiB (268,435,456 bytes). The profile holds the name, folder, key and progress. A separate IndexedDB store holds encrypted parts. While **Preparing** is visible, you can switch windows or communities. The file keeps its original destination. If you delete that folder, the file goes to My Files. Locking stops preparation and removes unfinished parts.
2. Use the folder path to go up a level. Search matches names in the current location and its subfolders, ignoring ASCII case. Switch between grid and list. For files up to 4 MiB, select one to preview up to 8 KiB of UTF-8 text or a PNG, JPEG, GIF or WebP image. Expand **File details** to copy or show the fingerprint, even before downloading. For a previewed file you can also check its byte count and copy or show its SHA-256 digest.
3. Select a personal file or use the menu on a folder to rename, move or delete it. Empty a folder before deleting it. Removing a local copy leaves sent messages and other people's copies intact.
4. **Open** beside a downloaded attachment in Chat shows it in Files. **From Chat** lists incoming attachments. **Rooms** groups attachments by room. **Recent** combines imports and Chat attachments by date. Choose **Copy to My Files** to organize a separate copy of an attachment.
5. In **Chat**, open a conversation and choose **Attach a file**. Pick a file or import one and confirm the destination. Cancel returns to the draft. From Files, **Share in Chat** lets you choose a conversation. Both paths wait for **Send** in Chat.
6. A direct message asks the reader to **Accept** or **Decline**. **For all** asks each room member separately. A decline stays on that device and the reader can accept later. In a room the default is **Download**.
7. Select a file in **My Files** and choose **Add to Shared**. Members can open **Shared**, choose your folder and select **Download**. Your tab must be open and unlocked for any transfer. Locking pauses it. After unlocking, reconnect to continue.
8. **Save an unencrypted copy** asks before writing a copy anyone can read. **Save encrypted** downloads a .arterial file. Use **Open encrypted** with the same unlocked profile to import it as a new local copy.

Browser storage is shared with other data at the same origin. The browser sets the quota and can change it. In the headless checks, `navigator.storage.estimate()` reported about 10 GiB in Chrome and 1.17 GiB in Firefox. Neither is guaranteed. Allow room for the encrypted parts, the profile and temporary writes. A failed part write says “Could not save this file. Free some browser storage and try again.” Choose **Try again** to continue from the last saved part.

## Rooms in the standalone peer build

Each new default community starts with **#general**, **#development** and
**#random**. In Chat the creator or an admin can choose **+ New** to add a community
room or check **Private room** and select members. Select **Members** in a
private room to change that list. The creator always belongs. A room needs
at least two members to send. The demo allows eight people in total, 24
rooms and 256 membership versions per room. Community membership itself
is append-only. Removing someone from a private room leaves their other
rooms and direct messages intact.

The room header shows the intended recipients, including the sender.
Files links an attachment to its conversation. Pulse counts messages for
the selected conversation. Its mailbox trace covers all conversations,
including automatic checks. Each peak represents the number of replies in
one clock second, scaled to the busiest second in view. Only counts for
the current second and 59 previous seconds stay in memory. The session
total survives a clock jump. Neither measure indicates read receipts.

In **Directory → Admins**, the creator can choose **Make admin** or **Remove admin**. Everyone can see
who the admins are. An admin can invite people and manage private rooms they belong to. Ask everyone to reload
the latest page before making the first admin. Older open pages can silently fall behind until reloaded.
[How changes are settled](decisions.md#admins) explains which invitations and room changes count.

Standard invitations use `arterial-rooms-1` until the first appointment, then `arterial-admins-1`. Previous two-member post-quantum
communities keep their conversations and invitation rules. Create a new
community for rooms.

### Membership and delivery

The encrypted creator profile holds the workspace signing authority,
membership tickets and disposable member credentials. Treat this person
as trusted with the keys of everyone they invited. Distribute each full ticket privately and
authenticate it out of band. A ticket pins the creator’s ML-DSA key and
an identity vouched for by a certificate or the signed membership record. The creator signs a versioned record containing
the volunteer roster, ordered verification keys, KEM ciphertexts and
room history. Members and volunteers exchange this record on updates
and version mismatches. A peer verifies the pinned signature and checks
that old identities, keys and room history have not changed. An offline
replica can have an outdated record. There is no global agreement on
freshness or defense against a malicious creator.

**Private room contents go to selected members.** The room names, roster,
membership history and delivery metadata are visible to workspace peers
and mailbox hosts. They are absent from the public directory listing.
A volunteer ticket carries no member seed or pair secret. Each pair gets
an independent ML-KEM-768 exchange as the later member joins. The Blood
sealer mixes that secret with the ephemeral and static X25519 exchanges.
Each message and file part gets a fresh encryption key for each
recipient. There is no persistent shared room key to redistribute.
No earlier messages are automatically sent to new members.

The sender queues one sealed message per recipient and keeps one local timeline item. The signed upload names the
room and membership version. The mailbox checks both endpoints against
the current version. Recipients
check the room and version inside the encrypted body against historical
membership. Retries reuse the saved ciphertext and ID. **Sent** on a room
item means each recipient’s copy was accepted by at least one mailbox.
A refusal can leave a partially delivered post. After a membership change
is learned, stale queued uploads are canceled. Previously delivered data
cannot be recalled. Disconnected devices and replicas can act on old
membership until they synchronize. This design multiplies bandwidth and
temporary memory by the number of recipients. Keep files small.

## Experimental browser cryptography

The standalone peer build includes ML-KEM-768 and ML-DSA-65. It keeps the
original Web Crypto seed, public key, ciphertext and signature encodings.
There is no classical mode. The page refuses profiles and invites without
ML-KEM and ML-DSA keys, and leaves saved ones unchanged. Each message key
combines ML-KEM-768 with X25519, so breaking one is not enough. The core
refuses to seal or open anything for a member without an ML-KEM secret.
`core/seal_tests.blood` checks that against a model and catches a version that
falls back to X25519. A provider error stops the operation.
A page that has lost a profile's ML-KEM key stops before it opens anything.
`web/check peers` tests that, and tests that a page without the guard opens.

Some parts are still classical: Tor's circuits and onion handshake, the TLS or
WebRTC link around already sealed messages, and the Ed25519 certificates that
ML-DSA signatures cover from outside. Nothing in
this repository seals with X25519 alone any more. The core takes an ML-KEM
secret as a required argument, so such code does not compile.

Blood 0.0.24 has no bundled implementation of either algorithm. To check,
run `.toolchain/blood-0.0.28/blood map 'std.crypto.*'` and look for ML-KEM,
Kyber, ML-DSA or Dilithium. The [Blood exports](../web/pq/provider.blood)
check the buffers and call a small [C adapter](../web/pq/adapter.c) through
an explicit service. The [builder](../web/pq/build) checks the SHA-256 of
the upstream [mlkem-native](https://github.com/pq-code-package/mlkem-native/tree/v2.1.0)
and [mldsa-native](https://github.com/pq-code-package/mldsa-native/tree/v2.1.0)
v2.1.0 archives on every build. It uses Clang and wasm-ld to link their
portable C implementations into the Blood provider. The first build needs
access to GitHub. The resulting HTML contains that Wasm module and the
upstream MIT notices. There is no runtime download or native installation.

The provider has no imports. The browser passes fresh random bytes and
copies ticket fields and frames across the module boundary. Temporary
Wasm slices and expanded private keys are cleared after use. This does
not guarantee erasure of browser memory. The browser still needs a secure
context, Web Crypto for vault encryption and hashing, current typed-array
base64 and hex support, gzip decompression, WebAssembly, IndexedDB and
Web Locks. Test over HTTPS or localhost for consistent profile storage.

Each request carries an ML-DSA-65 signature on the original signed
Blood call. The mailbox checks the pinned key and Blood verifies that
its slot matches the caller. Public listings, app builds, classical
membership certificates and mailbox replies have no such signature upgrade. This experiment has no
independent identity verification, ratchet, forward secrecy or audit.
An inviter can impersonate their guest. Use synthetic data only.

Run `./check` for the independent hosting, signer and password models,
including deliberate guest hosting, downgrade and truncation faults.
The [provider model](../web/pq/provider_tests.blood) explores 80 transitions
across two states, eight buffer types and five boundary sizes. It checks
the real Blood length guard and requires conformance drift when a test
implementation accepts a truncated signature. Its scope is buffer admission.
It makes no claim about the security of the cryptographic implementation.

`web/check` exercises the embedded provider, including initial creation
with native post-quantum methods disabled. `web/check interop` needs a
reference Chrome build with both native algorithms. A test-only page
compares public keys, verifies signatures and decapsulates secrets in
both directions. It also rejects a truncated signature and a changed
message. The test code stays out of the distributed HTML.

## Compression and verification

Both HTML builders use a native Blood helper to gzip the app and, when
present, the Tor or post-quantum Wasm module before base64 encoding. The build checks
that each module shrinks and decodes byte for byte. Chrome streams the
embedded gzip into the Wasm compiler and reuses the compiled module on
reconnect. The network configuration keeps its original encoding.

Every page also carries the [evaluator](../runtime/ABI.md) for [Blood apps](blood-apps.md), packed the same way.
`web/bundle` builds it with `runtime/build`. A page unpacks and compiles it only when the first app runs, so opening Arterial costs no more than reading a longer
file. It is most of the file, as measured on 29 December 2026 at commit `c8a06f4`:

| Part | Bytes |
| --- | --- |
| Legacy `arterial.html` before the evaluator | 1,927,918 |
| Legacy `arterial.html` | 8,528,301 |
| The evaluator in it, as gzip and base64 | 6,541,628 |
| The evaluator, unpacked | 14,279,850 |
| A page that asks a website for updates | 8,528,581 |

[`guest.js`](../web/static/guest.js) runs it in a worker, one for each community that uses it. The page's policy
allows `worker-src blob:` for the worker's script, which is a constant in the page. The worker inherits the rest of the
policy: `connect-src` and the ban on other scripts and on `eval`. The source of an app reaches it as bytes and never as a
script.

Two separate things keep an app from the network. The evaluator imports nothing, so no app can ask for anything, whatever
the page may do. The worker around it is a script of ours, and it is as strong as its page: a page with Tor, a broker or
updates has addresses in `connect-src`, and a worker may use those too. So the worker deletes `fetch`, the other ways to
connect, storage, `navigator`, further scripts and further workers before it takes the evaluator. It does not start in a
browser that keeps one of them.

Each run gets a new instance. The page ends the worker after 5 seconds of one
run or 60 seconds of starting, on Stop, on a newer run during a run, on Lock, when the page stops and when it is left.
A page that the browser keeps after leaving is frozen with its worker, which goes on if the page returns.

See [payload compression](protocol.md#payload-compression) for the Zstandard
wire format and compatibility limits. Run `./check` for the finite models in
`core/compression_tests.blood` and `web/embed/embed_tests.blood`. They compare
27 payload transitions and six bundle transitions against real codecs.
The tests require conformance failures for ignoring a decoded size limit
and truncating a gzip member. They cover representative inputs, not all
possible frames or malicious decoders.

`web/check` sends 671 bytes of repeated text and a file containing 8,192
pseudorandom bytes followed by 26,809 identical bytes, then checks the text
and the recovered file digest.

## Polls

A poll is part of Chat. In a room with at least one other member, select **Poll** next to **Attach a file**. Write a question of up to 240 bytes and two to six different answers of up to 80 bytes each, then select **Send poll**. Direct messages have no polls.

Each member has one vote and can change it. Votes travel as ordinary encrypted room items, with the same retries and confirmations as messages, and do not appear in the thread. No service keeps the tally. Each browser counts the newest vote from each voter by the voter’s own turn number, so the order of arrival does not matter. A vote counts only if its signed sender was in the room, it arrived through the same room as the poll, and its choice exists.

Votes are not anonymous. The card names each voter. A member with a modified client could send different votes to different people, and nothing detects that. People who join the room later do not receive earlier polls. Pages older than this version show a poll as an item that could not be opened.

The [poll tests](../replay/polls_tests.blood) check every order of arrival for two voters against an independent count, and catch a count that adds every vote and one that trusts the last arrival. The Chat model in `web/web_tests.blood` checks where the form is offered and catches a form that posts to another room.

## App permissions

The core and mailbox can still limit a signed package to one build and one room, and withdraw that permission. The former Polls app used this. No screen uses it now, and the page bundles no package. `replay/apps_tests.blood` and `mailbox/` keep its tests. A repeated grant cannot undo a withdrawal on a node that received it. The no-import Wasm sandbox has no CPU watchdog. Do not load arbitrary modules.

## Several communities

One profile can hold several communities. In the member menu, choose **Add a community** and paste an invite or create one. There is no second password. Every community stays connected while the tab is unlocked, so messages arrive in the ones that are not on screen. The list on the left switches between them and counts what is unread. After an unlock, the first community is on screen. As before, unread counts start at zero then.

The bell in the system bar lists new messages, file offers, polls and ended downloads of the community on screen. Settings can turn on [browser notifications](decisions.md#notifications) for it.

- **Saved apart.** The first community keeps its entries under the names that every profile used before. Each later one has the same names under `community/<its public key>/`. All of them are in one encrypted snapshot, so a change is saved whole or not at all. [`mailbox/profile.blood`](../mailbox/profile.blood) holds these rules.
- **Connected apart.** Each has its own keys, roster, mailbox, link and channel name. The core marks every frame with its community, and the page gives it to that community’s link only.
- **Adding Tor communities.** Each has [its own address in the tab](tor-hosting.md#several-communities-in-one-tab). At eight you cannot add another. An older profile keeps all its communities.
- **One kind.** [Tor and Standard communities do not share a profile](decisions.md#several-communities-in-one-profile).
- **Older pages.** A profile with one community needs no conversion. An older page that opens a profile with several shows the first one and writes the others back unchanged.
- **Shared by the profile:** the password or keys, and files made with **Save encrypted**. Such a file can be imported into any community of the profile.

## Local storage

Each new password profile gets an independent random UUID. The display name and
community are stored inside the encrypted snapshot. The profile ID is local
to the browser and separate from the member ID used by peers. Password unlock checks
each password snapshot in turn. A single authenticated match opens directly.
Several matches require an explicit choice. The app rereads and verifies
the selected snapshot under an exclusive lock. Unlock time grows with the
number and size of stored profiles.

Keep using the same browser profile and origin, including the same localhost port.

The Blood selection model in `web/vault_tests.blood` explores 18 transitions
and rejects a version that opens the first of several matches. The Chrome
peer test covers password selection, incorrect passwords and writer locks.

The browser stores one AES-GCM snapshot per profile, using WebCrypto through [`pkg/webcrypto`](../pkg/webcrypto/README.md) with a new 96-bit IV per write and a 128-bit random salt. The IV starts at a random value each time a key is made or opened, and then counts up. Passwords use PBKDF2-HMAC-SHA-256 with 600,000 iterations. The vault slot is authenticated. Keys, invitations, private cards, queued jobs, contents, grants, listings and layout are inside the ciphertext. No passphrase or vault key is persisted by the app. A Web Lock serializes writers. Requests and volunteer replies wait for the preceding transaction. A bad password, changed snapshot or failed write cannot silently select plaintext persistence.

Encrypted downloads use a fresh IV, separate authenticated context and a generic filename. They require the original unlocked vault. Keep an independent original. There is no key recovery. The whole snapshot is rewritten on changes, so stay with small files. Salt, IV, size, timing, storage ID and unlock method are observable. Older records expose the hash of their original vault name. Local files may share browser storage, so other pages may copy, delete or roll back ciphertext. A compromised page or machine can access unlocked data.

Automated tests keep their profiles in temporary encrypted mounts and discard the mount keys. The test scripts require FUSE 3, gocryptfs and a working user mount. The desktop does not. None of this encrypts earlier profiles, terminal scrollback, browser history, clipboard, swap, crash reports, OS caches or files selected from disk. Invites carry private seeds.

### Passkeys and hardware security keys

Use a private HTTPS hostname or localhost. The page offers **Use a passkey or security key** when the browser can request WebAuthn. A hardware security key works as well as a passkey. Either must support discoverable credentials, user verification and the [WebAuthn PRF extension](https://www.w3.org/TR/webauthn-3/#prf-extension), which security keys call `hmac-secret`. A key without it is refused, and the page says that it may be too old and to try a newer one. The app requests a random, anonymous Arterial label, so the provider does not need the community or display name.

The browser returns the PRF output during creation or a second verification. The Blood admission rule requires user presence, verification, an ID of 1–1023 bytes and a 32-byte result. The PRF input includes the exact origin. The app neither saves the PRF output nor sends it to the mailbox. This makes no server authentication or post-quantum claim for the key.

**One key.** The record is `peer-pk1/<SHA-256 of the credential ID>` with `salt`, `iv` and `data`. WebCrypto derives the profile key from the PRF output with HKDF-SHA-256, the salt and a context that names the record. This format has not changed, so earlier profiles open as they are.

**A backup key.** Open the person icon and choose **Unlock keys → Add backup key**. A profile has at most two keys, and either opens it. The record keeps its name, so both keys take the same Web Lock. It now holds `keys`, `iv` and `data`. `keys` has the credential ID, `salt`, `iv` and `data` of each key, where `data` is the profile key encrypted for that hardware key. The profile key is random.

**Every change of keys draws a new profile key** and replaces the whole record in one IndexedDB write. Before that write commits the old record opens, and afterwards the new one does. If the write fails, the page says that nothing changed.

**Removing a key.** Only the key that is not in use can be removed, so the last key stays, and the one that stays has just been shown to work. The removed key opens nothing that is stored afterwards. **A copy of the browser data made before the removal still opens with the removed key.** Nothing can prevent this. The browser may also keep old blocks on the disk for a while.

**Encrypted exports** use the profile key. Earlier profile keys are kept inside the encrypted profile, so an export made before a key was added or removed still opens there. Someone with a removed key and an old copy of the record can also open exports that were made before the removal.

**A key that already opens a profile in this browser is refused.** The browser asks the authenticator, and [`add_key`](../web/vault.blood) checks the saved records. A record with one key holds only a hash of its credential ID. So `localStorage` lists the IDs that the page has seen under `arterial-keys`. They are public. Without that list, or for an earlier profile not opened since, the page cannot tell that a new credential is on the same hardware key.

The page cannot delete the entry on a hardware key. After a failed attempt or a removal the key may offer more than one Arterial entry, and only one opens the profile.

Return to the same browser profile, address and port, and use **Unlock with your key**. Losing every key or the local data loses access. A synced credential alone cannot restore messages. Password profiles stay as they are. A profile cannot mix a password and keys, or change from one to the other.

## Tor communities

The page never picks a network. The creator chooses Standard or Tor, and the
question mark beside each explains its privacy risks. Selecting Tor or previewing a Tor invite
does not start a connection. **Create** saves the community locally. **Join**
saves the invite and profile locally. The page then shows **Connecting to Tor**
with elapsed time. **Continue while connecting** opens the workspace while Tor
keeps trying. The onion at the top then says how that goes. Press it for more: whether
Tor was reached, how many attempts failed, how many other members are connected, or
that the connection was lost. Reopen the saved profile with **Unlock** if you close the tab.
Both screens distinguish finding a Snowflake volunteer, starting Tor and waiting between attempts.
**Retry Tor** ends an in-progress attempt and uses the normal retry delay. It cannot disconnect a working route.
Reaching other members still requires Tor. There is no Standard fallback.

`web/web_tests.blood` models both actions and catches a preselected network
and a gate that blocks local setup until Tor connects.

A desktop built with `web/bundle CLIENT_CONF` offers **Tor (experimental)** when creating a community. `CLIENT_CONF` comes from a private network on the same host. Any other needs the word `public` first, which checks, releases and CI refuse. Without it, the page says Tor is not included, and refuses Tor invites.

Every open tab has its own onion address, and the members' tabs call each other there. [Members' tabs host the community](tor-hosting.md) explains how. No server passes packets between them. Members need no pairing. [Every open tab](#every-tab-helps) can hold mail. The page needs the [private Snowflake fixture](tor.md#private-snowflake).

- **Fixed at creation.** The creator signs the transport into the community record. [`plan`](../core/policy.blood) refuses any later change, a damaged record, or a network this copy was not built with. Tor tokens start with `arterial-tor-1`, so copies that predate Tor refuse them.
- **One route.** A Tor community uses HTTP for the broker and WebRTC for its volunteer only. It opens no BroadcastChannel. [`web/link.blood`](../web/link.blood) picks the way once, from the signed record, when the community opens. [Its model](../web/link_tests.blood) catches a Tor community that opens another way. If Tor stops, the core keeps the work queued. The link holds a request only until the next report about the route, and for at most a minute.
- **What others see.** The relays and the volunteer see sizes and times. Someone without the community's secret cannot work out a member's address. Whoever calls it without a member's key and the secret gets no answer. Members see which of the others are online. The mailbox rejects requests older than five minutes and ignores repeated items.
- **What it does not give.** The relays and the volunteer run on one host under one operator, who can link members. The page itself loads over the tailnet, outside Tor. There is no anonymity.
- **Not supported.** Volunteer mailboxes. Members’ own tabs do that work.

[Build the local broker, volunteer and server](tor.md#private-snowflake) before running the Tor checks.

## Verification

Use the pinned Blood 0.0.28 compiler through the scripts. Set CHROME to a desktop Chrome executable. The network tests share ports and must run separately.

| Command | Evidence |
| --- | --- |
| `./check` | Type check, lint, Blood tests, the encrypted test mount and `./web/check` |
| `./web/check` | Three-member rooms, membership changes, room file digest, guest DMs, four profiles, manual direct channels, listing verification, a room poll with changed and offline votes, offline recovery after loss of first replica, two members paired without a volunteer, saved layout, wrong password, a damaged profile, a page that lost its post-quantum key, answers that wait for the save, a changed post-quantum signature, the revision on a held file, and a profile with two communities: both receive in one tab, unread counts, files, a reload, saved entries that stay apart, a 360-pixel page, and Tor and Standard refusing each other |
| `./web/check passkeys` | Chrome virtual authenticator on localhost port 17912, missing PRF refusal, successful enrollment and decryption after lock, snapshot fields. A backup key: adding, unlocking with each, one lock for both, a used key, an old key and a full disk, removal, the removed key with its old wrap, exports from before each change. Also part of `./web/check` |
| `./web/check firefox` | The checks of `./web/check` in Firefox, without passkeys and the 360-pixel page |
| `./web/check interop` | Embedded provider compatibility with Chrome Web Crypto |
| `./web/check tor` | Chrome and Firefox profiles on a private network through Snowflake. Rooms, a file, members and creator away, volunteer loss during a transfer, queued mail, network pins, up to three devices for one member, files between them, reloads during a file, two communities in one tab and an admin invite |
| `./web/check tor hidden` | A tab hidden for six minutes keeps its clock, is found at its address and gets messages. About eight minutes |
| `./tor/check-crowd` | [Members' tabs](testing.md#members-tabs-over-tor) without a browser: a stranger, a newcomer, overload, a frozen tab and eight members |
| `./tor/check` | Native and Wasm private Tor probes, relay loss, altered traffic and passphrase-protected restart |
| `./tor/check-host network`, `host` and `long` | The client as an onion service: [what each mode covers](testing.md#hosting-an-onion-address) |
| `./tor/check-resume` | The onion service of a restarted private network starts from a new relay list. A copy that keeps the saved lists is caught |
| `SNOWFLAKE_SERVER=/path/to/snowflake-server ./tor/check-snow` | Isolated reference Snowflake v2.15.5 endpoint, wrong bridge pin, native and Chrome fetch |

The finite models in `web/web_tests.blood`, `web/vault_tests.blood`, `web/keys_tests.blood`, `replay/membership_tests.blood`, `replay/communities_tests.blood`, `replay/community_tests.blood`, `replay/apps_tests.blood` and `replay/replicas_tests.blood` explore layout, vault admission, ticket roles, authority and two connected or disconnected stores. Each compares implementation transitions and requires a deliberately broken implementation to produce conformance drift. The replica model assumes delivery to each available store. Real transport is exercised separately. See [testing](testing.md) for delivery liveness, fairness, retry and revocation checks. These models do not verify cryptographic strength, browser internals, physical disk erasure or anonymity. Chrome checks are sampled flows on one Linux machine. No packet-level system egress audit, second physical device or production load test has run.

### Local verification record

On 28 December 2026 a profile could hold several communities. All Blood tests passed, and so did `web/check` in its `peers`,
`firefox`, `interop` and `tor` forms. `peers` and `firefox` ran with `EARLIER` set to the page before this change: a profile made
there opened, got a second community, went back to that page and returned with both. Two Tor communities in one tab were tried
once, by hand, on a private network in Chrome: both received, and both reconnected after an unlock. A profile that opens with a
key was not given a second community.

On 28 December 2026 the page's rules for invites, records, room updates, profiles and the gate moved from JavaScript to
Blood, and profiles got a backup key. [`membership_tests.blood`](../replay/membership_tests.blood) holds 43 values that
the previous JavaScript made and 88 that it accepted or refused, recorded before the move. All Blood tests passed, and so did
`web/check` in its `peers`, `firefox`, `interop` and `tor` forms. A profile made by the previous page with a simulated key
opened in this one, got a second key and lost the first. To repeat that, set `EARLIER` to a page built from an earlier
version and run `web/check passkeys`. No real security key was tried.

Some entries below describe the native node and the onion fixture. Both were removed on 27 December 2026, and their commands no longer exist.

After that removal, `./check` passed, and `blood test` passed 139 tests. `web/check interop`,
`web/check tor` and `tor/check` also passed. `tor/check-snow` was not run, because the reference
Snowflake server was not at hand.

A private network stopped for 10 minutes could not be reached for three and a half minutes after it
was ready again. Tor's log showed why: relays had served a relay list saved before the stop, so the
onion service prepared for periods 3746650, 3746651 and 3746653, and clients asked for 3746652.
`tor/testnet resume` now deletes the saved lists. The [outage model](../tor/resume_tests.blood)
reproduces the logged numbers and catches a service that starts from a saved list. A reboot of the
whole machine was not tried.

On 27 December 2026 the connection code became three modules: [delivery](../mailbox/delivery.blood),
the [community link](../web/link.blood) and the [Tor carrier](../web/reconnect.blood). `blood check`,
`blood lint`, `e2e/check-mount` and `blood test` with 152 tests passed. The Chrome checks also passed:
peers, passkeys, keyless, interop, and a Tor community on a private network. The models catch four
mistakes about who holds mail, three about a request's one result, four about the link and four about
connection attempts. Separately, 22
faults were put into copies of the three Blood files. One survived at first: mail that came with the
first answer was left out of it. A test now requires it, and all 22 were caught. That run is not part of the suite.
Opening a profile saved by the previous build was not tried. `tor/check` was not run, because the Tor
client itself did not change.

A review of that change found one regression: a packet that waited for a route carried the community
revision from when it was queued. If the community changed meanwhile, everyone ignored the packet and a
file could wait two minutes. It now carries the revision from when it leaves. The link also reads the
signed transport record itself, so its model starts before the choice of route. New
[page checks](testing.md#real-browsers) use a stand-in for Tor and catch every page with a rule taken out.

The review also moved the step that tells the client its news from the page's Wasm code into
[`mailbox/delivery.blood`](../mailbox/delivery.blood). The delivery models now run it with the real
client, and also with rooms. They visit 104 states and 380 steps for a direct message, 160 and 648 for
each of the two room versions, and 88 and 312 for mail without signatures. Before the two parts were
joined, 22 faults were put into copies of the delivery code, among them all five about rooms that the
review found nothing noticed. All 22 were caught. Seven of them, and one that sends a Tor community
another way, were tried again on the joined code and caught. These fault runs are not part of the suite.

A last round of faults found four things that nothing noticed: a helper's packet with a wrong Ed25519
signature, one from the future, one from a removed member, and a helper that reports success when its
disk refuses the write. The code was right, and two tests in
[`replay/helpers_tests.blood`](../replay/helpers_tests.blood) now cover them. Each fault was put back in
a copy and caught. A repeated community check in `keep` was removed, since `admits_request` makes it first.

With that, all 160 Blood tests passed, and so did the encrypted test mount, the peers, passkeys, keyless
and interop Chrome checks, and the community check on a private Tor network. A profile, message and
invite made by the previous build opened in this one.

The rules for hosting an onion service were then added under `tor/`: keys, time periods, the answer to a
caller, the host's own rules and the descriptor. No page uses them yet, and they have not hosted anything
on a Tor network. All 214 Blood tests passed with them, and `tor/check`, `tor/check-host network` and the
community check still passed. Known gaps:

- `web/check tor` does not repeat the late revision, because it drops both connections together.
- No Blood test covers the thin Wasm wrapper around `tell`. The Chrome checks run it, but an earlier
  review showed that they can miss a lost confirmation, new mail or directory choice.
- The model tests take up to 12 seconds each against Blood's limit of 30. A heavily loaded machine can
  time out.
- With one rule taken out of the page at a time, the Chrome checks did not notice a receiver that
  ignores the revision, a link error that is ignored, or the once-a-minute repeat never running.

For mailboxes in every tab, `blood test` passed 144 tests at the time. The helper model of that time
had three people coming and going while one wrote to another. It caught four mistakes: only the
creator holds mail, the sender's own copy counts as sent, helpers lose the signed original, and
helpers refuse everything. [Testing](testing.md#exhaustive-checks) lists what the current model
catches. Another test changed every byte of a held packet and expected a refusal.
In Chrome over the private Tor network, a message and a 400,000-byte file arrived with the creator's
tab closed. The creator later got both from a third member after the sender had left. A message that
waited in a creator's mailbox from the previous build still reached its reader. More than three
members at once, long uptime and a full helper were not tried in a browser.

For the first Tor communities, `blood test` passed 129 tests at the time. A server passed their packets
then, and it has been removed since. The [transport record model](../replay/plan_tests.blood) covers five records on
three builds. It catches a reader that forgets the first record and one that
falls back to Standard. The existing [delivery model](../replay/model.blood)
covers a Tor-only send without a route. A page changed to open a
BroadcastChannel failed the Chrome test at its route check. Chrome and Firefox
delivered eight messages each through the hosted HTTPS page in about one second
apiece, which is the polling interval. Restarting the network under two
connected members took 70 seconds to recover, with one copy delivered.
These are sampled runs on one host. Passkey profiles, more than
three members, files near the size limit and long uptime were not tried over Tor.

For Pulse and public listings, [the Blood models](../web/web_tests.blood)
compare individual reply ages against [the history buckets](../web/pulse.blood)
and exercise [the public code controls](../web/public_codes.blood).
The history model covers up to two replies, simultaneous arrival, waits of
15, 44, 59, 60 or 121 seconds and a clock rewind. It catches a missed expiry
on a full rotation. The disclosure model checks six transitions over hidden
and visible states. It catches a variant that reveals a key on successful copy.
The existing layout model covers motion preferences.

`./check` passed 125 Blood tests (38 cached) and reported lint advice.
`web/check` exercised the room counters, pause and resume, and revealing a
verified listing key in Chrome. Additional Linux Chrome and Firefox runs
covered two-way room traffic, desktop and narrow layouts, reduced motion,
mixed valid and invalid listings, Forget and successful and denied clipboard
writes. The clipboard outcomes were simulated. These checks used synthetic
profiles and did not measure animation speed on physical phones.

The [community access model](../web/web_tests.blood) compares the actual
landing screen and invitation page with 66 transitions over six states.
It catches a variant that sends a guest to Unlock when other profiles exist.
The [passkey model](../pkg/passkey/passkey_tests.blood) covers registering, a second
request, user presence and verification, another key, taking back and late answers. It
catches nine variants, such as one accepting an unverified key. These are
exhaustive within their finite input classes. The existing [ticket model](../replay/community_tests.blood)
covers volunteer and member authority. Help page tests check topic selection
and the absence of app actions. Neither model verifies the browser or provider.

For onboarding and passkeys, `./check` passed 123 Blood tests (38 cached),
reported lint advice and passed the two-profile Chrome acceptance test.
`./web/check` passed with a loopback-only Blood page fixture and a virtual
Chrome authenticator. A profile created with the previous password build
reopened under the updated HTML with its saved file and guest invite intact. Additional Chrome and Firefox smoke tests covered mobile-sized
and desktop windows, six contextual help pages, keyboard actions, a canceled
copy permission, invite preview, guest join and return after locking.
A separate Chrome passkey run exercised the second-prompt path, incorrect
key material, two passkey profiles and a password profile. These are sampled
flows using test data. No hardware authenticator, physical phone, synced
passkey, recovery or cross-device usability test was performed.

For Files, `./check` passed 120 Blood tests (38 cached), with lint advice,
and the two-profile Chrome test. The [file models](../web/web_tests.blood)
checked all 58 transitions for one optional folder and one optional file,
and 30 transitions for a picker with one conversation and one file.
Both compared the real shell with independent models. They caught a
discarded index on reload and staging a file on selection without confirmation.
The desktop model above covers app switching. Browser checks separately
exercise the dock, which app is visible, draft preservation and encrypted
file recovery. A visual check caught Chat appearing above Files. The Chrome
test now checks that Chat stays hidden in Files.

`./web/check` passed the three-member room, offline delivery and paired mailbox scenarios.
Chrome and Firefox smoke tests used disposable local profiles to exercise
folders, rename, move, delete, preview, picker cancellation, room delivery
and sharing a received copy in a direct message. `./web/check onion` passed
the private direct-message and file regression with a forced disconnect.
The smoke tests sampled desktop and narrow windows on Linux. They do not
cover physical phones, exhausted storage, arbitrary folder trees or sharing
across physical devices.

For rooms, `./check` passed on Linux with Blood 0.0.24 and Chrome for
Testing 159.0.8154.112. It reported 114 passing Blood tests (31 cached),
lint advice and a successful two-profile direct-message regression.
The [room model](../replay/rooms_tests.blood) checked 32 transitions against
the Blood membership rules and real mailbox and caught a guest self-invite
mutant. Separate tests exercised eight distinct member slots, revoked
Polls access, an unacknowledged room upload across restart and confirmation
after both recipients’ copies were accepted. Existing delivery and
permission models continue to cover mailbox deduplication and build scope.

`./web/check` passed with a three-tab Chrome room scenario, an offline
12,047-byte attachment checked by digest, a room poll, Pulse counts,
guest-to-guest DMs and a private-room membership change. The separate
volunteer and direct-message scenarios also passed. `./web/check interop`
passed against Chrome Web Crypto. A same-browser Firefox 162.0.1 smoke
test exercised a private room and changed its audience. A separate run
provisioned eight identities, joined from an older invite, sent to seven
recipients, verified delivery to the last guest and reopened the owner.
Firefox also reopened both sides of a previous two-person community,
retained its history and delivered a new direct message. `./web/check onion`
passed the separate private Tor direct-message regression, including
a forced disconnect and recovery. Rooms have no Tor coverage.
These samples do not cover every browser, multi-device room replication,
concurrent owner edits or a malicious mailbox.

For the embedded provider, `./check` passed on Linux x86-64 with 110
Blood tests (37 cached), lint advice and the native mailbox Chrome test.
The provider model also passed in isolation. `./web/check` and
`./web/check interop` passed with Chrome for Testing 159.0.8154.112.
A separately retained Web Crypto build created a named profile that the
updated page reopened. The new HTML was 601,541 bytes, up 31,846 bytes
from the previous build.

A separate headless Firefox 162.0.1 smoke test served the same HTML via
a Playwright localhost route in a temporary encrypted profile. The browser
had no `crypto.subtle.encapsulateBits`. Creation, private invitation,
guest join and unlock, offline message recovery and the SHA-256 of a
34,901-byte exported and reopened file passed. This was a same-browser
two-tab test. Firefox WebRTC, Safari, mobile browsers and the separate
onion build were outside this provider test.

Before the embedded provider change, the five original checks passed on Linux x86-64 with Blood 0.0.24 and headless Chrome for Testing 159.0.8154.112. The Blood run reported 91 passing tests including cached tests. Lint reported advice. The two-profile test reopened a 300,000-byte encrypted export, compared SHA-256, rejected a wrong passphrase and rejected an altered vault. Both baseline Chrome tests compared a 35,001-byte file after reopening. The onion test closed the active WebSocket before sending, observed a queued state and recorded a second connection to the same loopback URL. The separate relay-loss probe completed 12 of 12 connections in its minute-long run. The Snowflake fixture also rejected the wrong bridge fingerprint.

During launcher testing, an interrupt left a decrypted mount accessible. Explicit INT, TERM and HUP traps now lead through cleanup. Two successive interactive starts and Ctrl-C stops over the same synthetic store passed after the fix. The regression command `e2e/check-mount` interrupts the wrapper, requires removal of the mount point and checks for the plaintext marker and filename in the backing store. This is part of `./check`. Forced process death, power loss and disk forensics remain outside this test. Inspect active mounts after an abnormal exit.

## Experimental automatic pairing

A page with a Tor network introduces devices through [a temporary onion service](introductions.md) and never uses a broker. The rest of this section says what is different with the optional broker.

Without a Tor network, build with `web/bundle online` to allow a temporary WebSocket to [EMQX's public test broker](https://www.emqx.com/en/mqtt/public-mqtt5-broker). Use synthetic data only. The ordinary offline bundle and standalone Tor builds exclude the broker. For a page with Standard and Tor communities, use `web/bundle public CLIENT_CONF index.html`, without `online`. To let it update while it is open, see [updates.md](updates.md). Only Standard can use introductions. Selecting Tor cancels an outstanding live invite retrieval. The site itself is served over HTTPS by GitHub. Neither the operator nor the network promises availability. The broker can correlate IP addresses, timing and repeated pair topics. Cloudflare STUN sees each address, and each peer learns the other's address.

The creator chooses **Connect to guest** and keeps the tab open. Within five minutes with Tor, or two with the broker, the guest checks **Join and connect to the creator** before joining. Already joined or invited by an admin? Both people open **Pair trusted devices**, check both permissions, select each other, then choose **Connect automatically**. The waiting screen links to this panel. Disconnect clears permission and cancels pending introductions.

Each pair derives a separate signaling key from its existing shared key. Each side authenticates encrypted, direction-bound setup messages, requiring its fresh random challenge before accepting SDP. The broker subscription ends on connection, timeout or cancellation. Chat and file packets never use the introducer. If discovery fails, retry or exchange codes manually.

**Make 15-minute link** is available under Link for Standard communities on a hosted page with an introducer. Keep the invitation open while the guest opens the short URL and chooses **Retrieve private invite**. Both browsers use the introducer. A community with admins works the same way. An invite above 200,000 characters gets no live link. The random secret stays in the fragment and the response is encrypted for its holder. Closing the dialog, switching formats or expiry stops new replies. The limit also counts time while the computer sleeps. Anyone with the link during that time can take the invite. Expiry cannot revoke a code already received. Use the full link or code for asynchronous delivery.

### Remember a Standard connection

After a successful automatic pairing, both people select each other in **Pair trusted devices** and choose **Remember selected member**. Each encrypted profile remembers one peer per community and checks a pairing fingerprint before reconnecting. Unlocking that community starts a new introduction. A lost channel retries after 2, 8 and 30 seconds, with up to two minutes per attempt, or five with Tor. Keep both tabs open. **Forget automatic reconnect** cancels future attempts. **Disconnect devices** also closes live connections and clears consent. A person who never chooses Remember still needs to opt in after reload.

### Experimental relay for Standard chat

If two devices cannot pair directly but each can pair with a trusted third browser, use **Pair trusted devices → Browser relay**. The helper can use the community’s volunteer mailbox profile. Pair each endpoint with just the helper. Each endpoint chooses **Use helper** and the helper chooses **Forward between two devices**. Keep all three tabs open. The helper sees both network addresses, message sizes, timing and routing metadata. A member acting as helper retains their normal access to rooms.

This is one hop. The helper forwards up to 256 packets and 8 MiB of payload per minute in fixed windows, with a 256 KiB packet limit. Use chat for testing. Large transfers may stall. **Stop relay**, a change in direct links, switching communities or locking stops forwarding. No automatic helper discovery or guarantee of connectivity across arbitrary NATs.
