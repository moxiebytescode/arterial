# Introductions in Standard communities

Devices in a Standard community connect directly. Before that, two pages have to find each other. An **introducer** carries their first messages. It is part of the build, and nobody chooses it for each invite.

| Build | Introducer |
| --- | --- |
| `web/bundle CLIENT_CONF`, `web/bundle public CLIENT_CONF` | Tor: a temporary onion service |
| `web/bundle online` without a network file | The public EMQX test broker |
| `web/bundle` | None. People exchange codes by hand |

A page with a Tor network uses Tor even if it was also built with `online`. If its introducer fails, a page keeps trying the same one until the time is up. It never uses another. Exchanging codes under **Connections → Pair trusted devices** always works without one. Build the deployed page without `online`, so that it holds no broker address and its policy allows none.

This is separate from a Tor community, where every packet goes through Tor and no direct connection is ever made. Tor profiles do not use introductions.

## What happens

1. Each person agrees to look for the other. Before that a page starts no Tor client and makes no WebRTC connection. The text beside the button says who will see an IP address.
2. Both pages derive the same keys from a secret they already share: the link, the QR code, or the key that the two members have from their invites. With Tor the first page hosts a temporary onion address that only the second page's key can call.
3. For a friend invite people compare three words, and for a new device the code. Then each of them presses **Words match · Approve** or **Codes match · Approve**, in any order. Asking to join is not an approval. Until both have approved, neither page makes a direct connection or sends an address. So someone who only has a leaked link learns no address, neither the inviter's nor a guest's.
4. The pages exchange WebRTC descriptions. After a comparison these are also sealed with the key that the comparison vouches for, so that another holder of the link cannot read them.
5. The devices connect directly. The introducer ends on both sides, and with it the onion service and the Tor client. The invite or device profile goes over the direct connection. The inviter adds the new member only once it is up.

Two members who connect later agree by ticking both boxes in Connections, or with **Connect to guest** and **Join and connect to the creator**. Their pages already share a key, so there is nothing to compare. If one of them reloads and connects again, the other page, which still waits, lets the new page in and closes the unfinished connection. With a link or code, whoever came first stays the only one.

| Ends when | This page | The other page |
| --- | --- | --- |
| Someone cancels, declines or disconnects, or time is up | Closes at once and says goodbye for up to three seconds. No address leaves in that time | Is told, and ends |
| The devices find no direct way | Says so, and says goodbye | Is told the reason, and ends |
| A page is closed or locked, or loses its network | Is gone | Cannot know. It looks on until its own limit |

The limit is 15 minutes for a friend link and 5 for a device. Two members have 5 minutes with Tor and 2 with the broker. Each page has its own clock.

An address that already arrived cannot be taken back.

## Who sees what

- **The other person** sees your IP address once you both agreed, and you see theirs. The direct connection does not use Tor.
- **The STUN server** sees your address. A page with a Tor network uses the `stun` servers in its network file. Other pages use Cloudflare.
- **With Tor,** the Snowflake broker, the volunteer and possibly the bridge see your address, as [tor.md](tor.md#how-it-connects) says. Relays that hold the temporary descriptor see that some address exists.
- **With EMQX,** the broker sees both addresses, the times and the topic.

Neither can read the messages. Two members have the same onion address each time they connect, because it comes from their shared key. The page saves the time of its last descriptor under a hashed name, as for other addresses. The address of a friend, device or live link is used once, and nothing about it is saved.

## Where it is decided

| Part | Blood | Browser |
| --- | --- | --- |
| Which introducer, agreement, order of messages, limits, end | [`web/introduction.blood`](../web/introduction.blood) | |
| What people read | [`web/introduction_words.blood`](../web/introduction_words.blood) | |
| When to host, call and send on the onion service | [`web/onion_line.blood`](../web/onion_line.blood) | |
| Tor itself, and the volunteer connection | `tor/`, [`web/volunteer.blood`](../web/volunteer.blood) | Snowflake's `fetch` in `carrier.js` |
| Direct connections: how many, splitting, limits, relaying | [`web/direct.blood`](../web/direct.blood) | [`web/static/direct.js`](../web/static/direct.js) |
| The browser's peer connections | [`pkg/webrtc`](../pkg/webrtc/README.md) | `webrtc.js` beside it |
| Sealing: algorithms, labels and nonces | [`web/ciphers.blood`](../web/ciphers.blood), on [`pkg/webcrypto`](../pkg/webcrypto/README.md) | `webcrypto.js` beside it, through [`web/static/ciphers.js`](../web/static/ciphers.js) |
| The MQTT client, and which bytes are sealed | | [`web/static/introduction.js`](../web/static/introduction.js) |

JavaScript remains where only the browser has the function: `RTCPeerConnection`, `WebSocket`, Web Crypto, workers and the page's elements.

`Introduction.state` and `IntroState.words` give any screen the current state. `introduction_words` has every consent text.

## Add an introducer

There is no self-hosted server today. To add one later:

1. Add a case to `Introducer` with its `name` and `wait_ms`, and let `introducer` choose it. It must stay the only one of a page.
2. Say in `introduction_words` and `help_page` who sees an IP address.
3. Add a function under that name to `rendezvous` in `web/static/introduction.js`: `(derive, side, signal, hear, failed, {again, reach}) → Promise of send(bytes)`. The promise waits until the other side can come, because a live link is shown only then. `reach(on)` may tell later changes, and `again` says that two members will use this secret another time. `derive(name)` gives 32 secret bytes that both pages know, for an address or a password. `side` is 1 or 2. Call `hear(bytes)` for what the other side sent and `failed()` if it is gone for good. Release everything when `signal` aborts.
4. Let `web/bundle` put its address in the page and in `connect-src`.
5. Add it to `Between` in `web/introduction_tests.blood`, and to the browser checks.

It may lose, repeat or reorder messages, and it only ever gets sealed bytes of up to 256 KiB. It needs no accounts and must not keep anything.

## Checks

`web/introduction_tests.blood` has an independent model of two people: who is here, who compared, who agreed, whose address left, and how it ended. It runs once for people who compare and once for two members, who can start over. The same real code runs on both sides over three introducers: the onion line in small pieces, one that loses two of three messages and repeats and reorders the rest, and a board that exists only in the test. Broken versions must be caught that send an address early, keep the introducer, never end, change to another introducer, leave silently, take a closed page for a refusal, say things only once, agree for their person, take an agreement before a comparison, wait on when there is no way, or keep a member out who starts over. `web/onion_line_tests.blood` models the hosting side, and catches one that lets a stranger in and one that says a link works before callers can find its address. `tor/handoff_tests.blood` checks a temporary address on a client with and without a community, and that it leaves no stamp.

The model assumes that any introducer in use delivers some of the messages of each side. It does not cover the sealing or Tor. The browser checks do, and sealing and direct connections also have models of their own. See [testing.md](testing.md).
