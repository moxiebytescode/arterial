# Open decisions

Milestone 1 does not settle these. Each one needs an explicit design decision.

| Decision | What it does today | What must be settled |
| --- | --- | --- |
| Production end-to-end protocol | `Sealer.Experimental`, behind the `port.Sealer` service | Adopt an established, reviewed protocol and implementation, such as MLS or the Signal protocol. Both keep state for each conversation, so expect `Sealer` to change shape. |
| Identity and key recovery | One seed for each profile. Clearing the profile loses it. A profile that opens with a passkey or security key can have a backup key. | Device keys, several devices for one person, backup of the data, and recovery |
| Key discovery | The community’s creator signs every card | How strangers verify each other's keys |
| Gateway and mailbox migration | Every member’s tab, and optional volunteers | How a member moves without a new identity. The member id does not depend on the node, so it can stay. |
| Mailbox quotas and expiry | 256 messages and 16 attachments wait for each recipient. Nothing expires. | Expiry periods, limits for each sender, and how long to keep delivery records |
| Mobile transports | None | Background delivery and Tor on phones |
| Saved keys in a downloaded file | Passphrase-encrypted IndexedDB | Review rollback, backup, local file isolation and key derivation. See [tor.md](tor.md). |
| Forwarding to Tor | A test forwarder with one fixed relay | Which relays a node may reach, limits for each member, and how to prevent abuse |
| Package approval | None on screen. The core and mailbox can limit a signed build to one room | Who approves a build, who revokes it, and how nodes learn about it |

## Transport policy

An invite fixes the policy to `Standard` or `TorOnly`. `Policy.route` is the only code that chooses a route, and `Client.send` is the only code that uses it. A page advertises the Tor route only for a community whose signed record names the network the page was built with. A build without a network has no Tor route and cannot send a TorOnly frame directly.

## Several communities in one profile

- **Tor and Standard never share a profile.** All communities of a profile are connected at once in one window. An open direct connection would show the network address of someone who uses Tor beside it. So a profile takes only communities of the kind it started with. [`profile.blood`](../mailbox/profile.blood) refuses the other kind and says to make a separate profile in a new tab.
- **A community is named by its key.** A profile takes each one once. A volunteer’s profile holds one mailbox and takes no community.
- **Not decided:** leaving a community, their order, muting, search across them, and notifications.

## Encryption policy

Everything the desktop encrypts end to end uses post-quantum keys, with no classical mode. Tor is an outer layer and stays classical until Tor itself changes. The older native node demo and onion fixture had no post-quantum keys and were removed on 27 December 2026.
