# Protocol and trust

This page describes what Arterial does today. Here, **the node** is a mailbox. [Every member’s tab keeps one](baseline.md#every-tab-helps), and a member trusts only their own. [decisions.md](decisions.md) lists what is still open. The [baseline guide](baseline.md) covers rooms and post-quantum keys.

## Identity and membership

The creator’s browser makes a workspace signing key. The inviter’s browser makes a random 32-byte seed for each member. The member's Ed25519 signing key and X25519 encryption key both come from that seed. Each member also has ML-KEM-768 and ML-DSA-65 keys.

- **Member id.** The id is the first 16 bytes of SHA-256 over the two public keys. Changing a key changes the id.
- **Card.** A card holds the id, the name, and the two public keys. The workspace key signs it until the first [admin appointment](decisions.md#admins). After that, the signed membership record vouches for new cards. The creator keeps that key in their encrypted profile to add members later.
- **Roster.** The mailbox reads a roster of the cards. It holds public keys only.

## How an invite binds to membership

An invite is text that contains the workspace public key, the workspace name, the transport policy, the member's name, and the member's **seed**. An invite is therefore a private key. Anyone who has it is that member. Send it privately, and remember that the clipboard may keep it.

Joining is a request signed with the member's key. The node accepts it only when the id is in the roster, the signature matches the roster's key, the id is not revoked, and the timestamp is within five minutes of the node's clock. Every later request passes the same checks.

## How a sender gets the recipient's public key

1. The recipient chooses to be listed. Nobody is listed by default.
2. The sender's client asks its own mailbox for the Directory and receives signed cards.
3. The client checks each card against the installed board or the workspace public key from its own invite, and discards any card that fails both checks.
4. The sender encrypts to the X25519 key in the card.

The node cannot swap a key, because it cannot sign a card. Members trust whoever made their invite. **It does not solve key discovery between people who have never met.**

A delivered message carries its sender's card, so a recipient can read and answer someone who is not listed.

## Delivery

The network may lose or repeat any request. Each message still appears once:

1. The sender's client encrypts the message once and saves the ciphertext before it sends. Every retry sends the same bytes.
2. The node stores the item under its sender and id. A repeat of the same bytes succeeds and stores nothing new. Different bytes under a used id are refused.
3. The recipient's client saves the item, then confirms it. It ignores an id that it already has.
4. For [several devices](decisions.md#several-devices) the node waits for every known device to confirm or for a week after the first confirmation. It records completion, then deletes the ciphertext. A late repeat meets that record and is not stored again.

## Files

A sealed message carries the name, size, random share id, fingerprint and offer type. A Shared folder sends one such entry to each member. Mailboxes never hold parts. Only after Accept or Download does a reader ask the owner for the hash list, then one part at a time. The owner checks both request signatures, community, reader and the original entry. Room access must hold both at the recorded epoch and now. The request goes to all of the owner’s connected devices, and the owner’s other devices may ask for anything the owner sent. In a Tor community nobody else gets the request. A Standard community shows the sealed request to every connected tab, as it does with other requests, but only the asking device gets data. The reply uses the community sealer for that reader, bound to the exact request. A Standard tab answers on the requesting connection or a separate reply channel whose random name travels inside the sealed request. A Tor tab answers on the requesting Tor connection.

A part is 262,144 bytes except for a shorter last part. Its SHA-256 input is the ASCII string `arterial file part v1`, the owner id, the share id, the zero-based part number and the bytes. The fingerprint uses `arterial file v1`, the same ids, the total byte count and the ordered part hashes. Both numbers are unsigned 64-bit little-endian. The reader verifies the list against the fingerprint and every part against its hash and length. Each local copy has a fresh key and random storage id. The page commits each encrypted part before advancing the saved count.

## Polls and votes

A sealed room message starts with `ARTROOM1`. A poll or vote starts with `ARTROOM2` and holds the room, the membership version and one act. A poll carries an id, a question and its answers. A vote carries the poll's author and id, a choice and a turn number. The recipient applies the same membership checks to both kinds. It rejects a second poll under an id that the same author already used. The mailbox sees another sealed item and cannot tell a vote from a message, except by its size and timing.

Each client counts the highest turn from each voter. Equal turns, possible when two devices vote at once, fall back to the higher choice so that every client that holds both votes agrees.

## Payload compression

Before sealing, the Blood client tries one Zstandard frame per serialized
message body of at least 128 bytes. It keeps the
frame only when the frame plus the eight-byte ASCII prefix `ARTZSTD1`
is smaller than the original. The prefix precedes the sealed box and
is appended to the authenticated sealing context. Retries reuse the
stored box, including its prefix. Raw boxes retain the original format.

On receipt the client authenticates the marked box before decompressing.
If authentication fails it tries the original raw format in case an old
ephemeral key starts with the marker. Invalid authenticated frames fail
closed. Expansion is bounded by 64 KiB minus 48 bytes for a message. The sender applies the original limits before compression.

Both participants need updated clients to read compressed items. There
is no version negotiation. Mailboxes see the marker and sizes. Compression
can reveal information through lengths, including relationships between
text and file metadata in one message. Never mix attacker-controlled
text with secrets. Frames share no history across items. Vault snapshots,
key material, protocol control frames and already sealed traffic do not
go through this compressor.

## Encryption

`Sealer.Experimental` in `core/seal.blood` combines an ephemeral and a static X25519 exchange with the ML-KEM-768 secret the two members share, derives a key with HKDF-SHA256, and encrypts with ChaCha20-Poly1305. The workspace, sender, recipient, id, and kind are authenticated with each item.

> **Warning:** Nobody has reviewed this construction, and Blood's cryptography is unaudited. Use it only with the disposable identities and synthetic data. A stolen recipient key opens every past message that an attacker recorded.

## What each party can see

| Party | Sees | Does not see |
| --- | --- | --- |
| Another member’s tab, as a helper | Both members' names and public keys, who writes to whom, when and sizes, including private rooms | Message text, file names, file bytes |
| Other member | Listed cards and items addressed to them | The other's IP address |
| Anyone with a profile's files | That member's key, messages, and attachments, unencrypted | |

Whoever serves the page could serve one that leaks keys, and a browser tab cannot detect that. A verified installed client is the planned answer.
