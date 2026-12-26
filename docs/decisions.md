# Open decisions

Milestone 1 does not settle these. Each one needs an explicit design decision.

| Decision | What the demo does | What must be settled |
| --- | --- | --- |
| Production end-to-end protocol | `Sealer.Experimental`, behind the `port.Sealer` service | Adopt an established, reviewed protocol and implementation, such as MLS or the Signal protocol. Both keep state for each conversation, so expect `Sealer` to change shape. |
| Identity and key recovery | One seed for each profile. Clearing the profile loses it. | Device keys, several devices for one person, backup, and recovery |
| Key discovery | One provisioner signs both cards | How strangers verify each other's keys |
| Gateway and mailbox migration | One fixed node | How a member moves without a new identity. The member id does not depend on the node, so it can stay. |
| Mailbox quotas and expiry | 256 messages and 16 attachments wait for each recipient. Nothing expires. | Expiry periods, limits for each sender, and how long to keep delivery records |
| Mobile transports | None | Background delivery and Tor on phones |
| Saved keys in a downloaded file | Not built | Chrome lets any local HTML file read them. Choose a passphrase, or save nothing. See [tor.md](tor.md). |
| Forwarding to Tor | A test forwarder with one fixed relay | Which relays a node may reach, limits for each member, and how to prevent abuse |
| Package approval | None | Who approves a build, who revokes it, and how nodes learn about it |

## Transport policy

An invite fixes the policy to `Standard` or `TorOnly`. `Policy.route` is the only code that chooses a route, and `Client.send` is the only code that uses it. An ordinary Chrome tab has no Tor route, so a `TorOnly` workspace there keeps its work queued and sends nothing. The demo creates only `Standard` workspaces. The Tor client in `tor/` is not connected to it yet.
