# Members' tabs host the Tor meeting point

Status: agreed on 2026-12-27. The Tor client can host an address and call one. The desktop does not use this yet. Until then, Tor communities use the [exchange](../tor/pipe/exchange.blood) behind one onion address on the network's host.

## Decision

Each member's tab gets its own onion address and accepts connections from the other members. There is no shared address and no exchange.

A shared address would need every member to hold its private key, and tabs would have to agree on which one answers as people come and go. With one address per member, a tab that closes takes only its own address away. The others are not affected.

## How it works

1. The address comes from the member's public key in the signed roster and the community's shared secret. Any member can work out any other member's address. Only the owner can prove it.
2. An open tab picks introduction relays, publishes its signed descriptor, and renews both.
3. The tab dials the other members' addresses. If two tabs dial each other, they keep one connection.
4. Packets keep today's seal and signatures. Delivery does not change.

If no other member is online, messages wait, as they do today.

## What is built, and what is not

| Part | Module | State |
| --- | --- | --- |
| Blinded signing keys, the descriptor writer, the service side of the handshake | `tor/onion_key.blood`, `tor/descriptor.blood`, `tor/answer.blood` | Built |
| When to publish, which points to hold, whom to admit | `tor/host.blood` | Built |
| Introduction points, meeting a caller, accepting a stream | `tor/service.blood`, on the circuits of `tor/client.blood` | Built |
| One connection for each pair of members, and dialing again | The community link's Tor adapter | Not built |

## Promises to model

- Two members who are both online and connected to Tor end up with exactly one working connection, whoever dials first and whoever leaves and returns.
- A caller who lacks the community's secret gets no packet and learns nothing about the members.
- A tab that closes never stops two other members from reaching each other.

## Checks

Done, see [the testing guide](testing.md#hosting-an-onion-address):

- The standard Tor program reaches a service hosted by this code, and this code's client does too.
- The descriptor and handshake match recorded values from the standard program.
- Broken copies are caught: a wrong blinded key, a descriptor that is not renewed, and a repeated introduction.

Still to do:

- A broken copy in which both sides drop their duplicate connection.
- `web/check tor` passes with the exchange switched off.

## Open questions

- Reaching a member who just left can take a while, because their old descriptor remains for up to three hours. Dialing must back off without delaying the others.
- Every tab holds more circuits than now. Measure the load with eight members, and on a phone.
- Existing Tor communities pin the exchange's address. They need a signed move to the new way, or they keep the old one.
- A member who opens one profile in two browsers would have two tabs with one address.
