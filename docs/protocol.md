# Protocol and trust in the milestone 1 demo

This page describes what the demo does today. [decisions.md](decisions.md) lists what is still open.

## Identity and membership

The provisioner creates a workspace signing key and two disposable members, Ada and Grace. For each member it picks a random 32-byte seed. The member's Ed25519 signing key and X25519 encryption key both come from that seed.

- **Member id.** The id is the first 16 bytes of SHA-256 over the two public keys. Changing a key changes the id.
- **Card.** A card holds the id, the name, and the two public keys. The workspace key signs it. The provisioner then discards the workspace private key, so nobody can add a member later.
- **Roster.** The node reads a roster of the two cards. It holds public keys only.

## How an invite binds to membership

An invite link is `http://HOST:PORT/#invite=...`. The part after `#` contains the workspace public key, the workspace name, the transport policy, the member's name, and the member's **seed**. An invite is therefore a private key. Anyone who has the link is that member.

Browsers do not send the part after `#` to a server. The page saves the invite in the profile's IndexedDB and removes it from the address bar.

Joining is a request signed with the member's key. The node accepts it only when the id is in the roster, the signature matches the roster's key, the id is not revoked, and the timestamp is within five minutes of the node's clock. Every later request passes the same checks.

## How a sender gets the recipient's public key

1. The recipient chooses to be listed. Nobody is listed by default.
2. The sender's client asks the node for the Directory and receives signed cards.
3. The client checks each card against the workspace public key from its own invite, and discards any card that fails.
4. The sender encrypts to the X25519 key in the card.

The node cannot swap a key, because it cannot sign a card. This fixture works only because one provisioner made both identities. **It does not solve key discovery between people who have never met.**

A delivered message carries its sender's card, so a recipient can read and answer someone who is not listed.

## Delivery

The network may lose or repeat any request. Each message still appears once:

1. The sender's client encrypts the message once and saves the ciphertext before it sends. Every retry sends the same bytes.
2. The node stores the item under its sender and id. A repeat of the same bytes succeeds and stores nothing new. Different bytes under a used id are refused.
3. The recipient's client saves the item, then confirms it. It ignores an id that it already has.
4. The node records the confirmation, then deletes the ciphertext. A late repeat meets that record and is not stored again.

An attachment is a separate encrypted item. It uploads in its own lane, so other messages do not wait for it. The message that refers to it follows once the node has the attachment.

## Encryption

`Sealer.Experimental` in `core/seal.blood` combines an ephemeral and a static X25519 exchange, derives a key with HKDF-SHA256, and encrypts with ChaCha20-Poly1305. The workspace, sender, recipient, id, and kind are authenticated with each item.

> **Warning:** Nobody has reviewed this construction, and Blood's cryptography is unaudited. Use it only with the disposable demo identities and synthetic data. A stolen recipient key opens every past message that an attacker recorded.

## What each party can see

| Party | Sees | Does not see |
| --- | --- | --- |
| Node operator | Both members' names and public keys, who writes to whom, when, sizes, and IP addresses | Message text, file names, file bytes |
| Other member | Listed cards and items addressed to them | The other's IP address |
| Anyone with a profile's files | That member's key, messages, and attachments, unencrypted | |

The node also serves the page. A dishonest node could serve a page that leaks keys, and a browser tab cannot detect that. A verified installed client is the planned answer.
