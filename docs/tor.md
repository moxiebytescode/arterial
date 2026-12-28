# Tor in the tab

`tor/` is a Tor client written in Blood. It compiles to Wasm and runs inside a browser tab, with no Tor program on the visitor's computer. The desktop uses it with a private Tor network only. The native build has also passed a first test on the public network.

> **Warning:** This client gives no anonymity assurance. Nobody has reviewed it, and it lacks protections that the standard Tor client has. Use it with test data only.

## How it connects

```
tab: page + tor.wasm  --WebSocket-->  forwarder  --TCP-->  entry relay  -->  Tor  -->  onion service
```

A browser tab cannot open a raw TCP connection, so the tab needs a forwarder that copies bytes to one entry relay. The forwarder has no keys.

| Party | What it can see |
| --- | --- |
| Forwarder | The visitor's IP address, the entry relay, and the size and timing of encrypted traffic |
| Entry relay | The forwarder's address, and the size and timing of traffic |
| Whoever serves the page | Everything, if it serves a changed page. See [Trust](#trust). |

The client checks these things itself, so a forwarder that alters traffic only breaks the connection:

- The entry relay must hold the Ed25519 key in the client's configuration.
- More than half of the configured directory authorities must have signed the relay list, and the list must be current.
- Each relay on a path must prove that it holds its published key.
- The onion service's descriptor must be signed for its address, and the service must complete the handshake with that key.

If a check fails, the client closes the connection and refuses all further work. It has no direct route to fall back to.

## Run the test

You need Chrome, and the standard `tor` and `tor-gencert` programs. They run the private test network only.

```sh
CHROME=/path/to/chrome TOR=/path/to/tor TOR_GENCERT=/path/to/tor-gencert tor/check
```

`TESTNET_BASE` moves the relay ports, so `tor/live` can run beside a test.

The network takes about a minute to agree on its first relay list. It uses ports 17001 to 17008, 17101 to 17103, 17800, and 17900 on `127.0.0.1`. `blood test tor` runs the unit tests without a network.

## Keep a private network running

`tor/live DIR` runs the test network, its message exchange and its forwarder until you stop it. `tor/service install DIR` runs the same programs as a systemd service that starts with the computer and restarts after a failure. It needs `sudo`. `DIR` holds the network's keys and onion address, so keep it: communities cannot connect again without them. A resumed network starts from new relay lists. With the saved ones, an outage longer than eight minutes left the onion address unreachable for up to eight minutes more. `tor/check-resume` checks this against the standard Tor program. The service uses its own copy of the programs. Run `install` again after a rebuild. `tor/service remove` stops the service and leaves `DIR` alone.

## What the test covers

- **Native client.** It loads the directory, gets a page from an onion service, and moves 3 MB down and 1.5 MB up at the same time without damage. It gives a reason when an address is not served.
- **Refusals.** It refuses an entry relay with the wrong key, and a relay list that one of three authorities signed.
- **A network that is not ready.** The client keeps asking for up to a minute when the entry relay is busy or lists too few relays. A forged list still ends the connection at once.
- **Lost relays.** Two of the eight relays are killed while a client keeps connecting. The client builds new paths. Every connection must be answered. One that meets a dead relay can take 15 seconds longer, or more if it meets several.
- **One local file in Chrome.** The whole client is one HTML file opened from disk. It reaches the onion service. The forwarder's record of the traffic contains no onion address, request, or answer. The page contacts nothing else.
- **Failures in Chrome.** Without the forwarder, the page stops. When the forwarder changes one bit, the page notices and stops.
- **Hostile input.** Unit tests feed random and damaged bytes to every parser. The client must refuse them without crashing.

## Hosting an onion address

The same client can host one onion address on the circuits it already has. `Client.host` starts it, and the events `Incoming`, `Data` and `Closed` report its callers.

- It keeps three introduction points, each at a different relay from its directory and never at its first relay. It replaces a point that is lost or worn out.
- It publishes two signed descriptors, for the present time period and its neighbour, and publishes again when a point, the period or a responsible relay changes. The revision number is the time in seconds, so a tab that starts again replaces its old descriptor at once.
- It accepts one connection for each call, and only on its own port. Anything else ends the circuit.
- A caller can prove a member key inside the sealed part of the introduction, where relays cannot see it. If only listed keys may call, a call without a proved key gets no answer. A key that is proved but not listed shares two places with all others like it, and the event names that key. The program must decide whether to talk to it. Each member has three places for unfinished calls, so nobody can fill another member's.
- It meets callers only at relays from its own directory, and never at its own bridge.

A caller uses only introduction points that its own directory lists. It keeps one key for each attempt, so a call still connects if the relay passed it on and the acknowledgment got lost. It starts up to eight attempts within 45 seconds, with growing pauses. A relay that takes a request and stays silent is given up after five seconds, and new paths avoid it for five minutes. A later attempt tries other introduction points first.

A host cannot tell when a relay on a finished introduction circuit goes silent without closing it. Callers use the other two points, and the circuit is replaced after 18 to 24 hours.

`tor/check-host` checks this on private networks against the standard Tor program:

```sh
TOR=/path/to/tor TOR_GENCERT=/path/to/tor-gencert tor/check-host network
TOR=/path/to/tor TOR_GENCERT=/path/to/tor-gencert tor/check-host host
TOR=/path/to/tor TOR_GENCERT=/path/to/tor-gencert tor/check-host long
```

`network` checks the test networks without our client. `host` checks our host, and `long` watches it while the time period changes. [What each one covers](testing.md#hosting-an-onion-address) is in the testing guide.

## Check against the public directory

`tor.archive` runs the client's directory code on public Tor documents saved from [CollecTor](https://collector.torproject.org). It opens no connection.

```sh
.toolchain/blood-0.0.24/blood build tor.archive.main -o build/tor-archive
build/tor-archive AUTHORITIES CERTS CONSENSUS MICRODESCS "$(date +%s)"
```

`AUTHORITIES` lists the `v3ident` values from Tor's `auth_dirs.inc`, one per line. Remove the `@type` lines from the saved documents first. On 27 December 2026 it accepted a list of 9,969 relays signed by nine authorities. It refused the same list with one changed byte, with four signatures, and a day later. This is a manual check, not part of the test suite.

## First test on the public network

On 27 December 2026 the native client passed `tor/probe` twice over the public Tor network, each time through a different entry relay. Standard Tor hosted a temporary onion service with generated data. The client loaded the directory in about 8 seconds, moved 3 MB down and 1.5 MB up without damage, and refused an entry relay with the wrong key and a directory that too few authorities signed. The browser build has not used the public network, and `web/bundle` still refuses to include it.

The first attempt failed. Public relays close a circuit that sends more than 60 directory requests at once, and the client sent 113. It now asks for 500 relays in each request. `tor/directory_limit_tests.blood` checks that limit against a model.

## What a local file can do in Chrome

Chrome lets the file run Wasm, open WebSockets, and keep data after a restart. There is one serious limit: **any other HTML file on the same computer can read what the page saved.** Chrome gives all local files the same storage. Both the probe and the workspace now require a passphrase and store authenticated ciphertext. Other local files may still copy, delete or roll back those records.

## Trust

These release properties remain goals.

- Builds are reproducible. Anyone can build a release from the GitHub source and compare the checksum.
- An offline key signs a manifest that lists the checksum of the system and of each app. A checksum alone is not enough, because whoever can replace a file can also replace the checksum next to it.
- The system checks an app against the manifest before it runs the app. It refuses changed, revoked, and older builds.
- A public log lists every release, so a secret special build is visible.

One gap remains. On a website visit, the server supplies the code that would do the checking, so a dishonest server can leave the check out. A downloaded file whose checksum the visitor has compared does not have this gap.

## Post-quantum encryption

Arterial seals messages and files with ML-KEM-768 and X25519 before Tor carries them. Tor is only the outer layer, and its circuits and onion handshake still use X25519. Someone who records Tor traffic now and has a quantum computer later could learn who connected to whom. They could not read the messages. Tor has [no agreed post-quantum circuit handshake](https://spec.torproject.org/proposals/355-revisiting-pq.html) yet. There is no option to fall back to classical message encryption or to a direct connection.

## Known limits

- **Anonymity.** The client weighs relays by bandwidth only. It ignores the position weights and has no guard rotation and no protection against guard discovery. Its TLS traffic does not look like that of the standard client.
- **Protocol.** It does not support IPv6, negotiated adaptive congestion control, the newest circuit handshake, or onion services that admit only known clients.
- **Slow readers.** An app cannot ask the client to slow down incoming data.
- **Forwarder.** `tor/pipe` serves up to 64 browsers and connects only to the one relay in its configuration. It has no limits per person.
- **Apps.** The desktop can create [Tor communities](baseline.md#tor-communities) on a private network.
- **Hosting.** The client can host one onion address, but the desktop does not use this yet. A descriptor's revision number shows the relays that store it this computer's clock. An introduction relay that stops answering without closing its circuit is not noticed until the point is replaced after 18 to 24 hours. The other two still take calls.

## Private Snowflake interoperability experiment

Run from the tor-client checkout with Blood 0.0.24 (`./setup` installs it), Tor and tor-gencert on PATH, and the upstream Snowflake **server** binary.
The test used Tor 0.4.9.11 and Snowflake v2.15.5. To build that external test
peer from its tagged source if needed, use a temporary directory outside the repo:

```sh
tools=$(mktemp -d)
GOBIN="$tools" go install gitlab.torproject.org/tpo/anti-censorship/pluggable-transports/snowflake/v2/server@v2.15.5
SNOWFLAKE_SERVER="$tools/server" CHROME=/path/to/chrome tor/check-snow
```

Omit CHROME for the native test alone. The external reference server is a test
dependency only. Arterial implements the protocol in Blood. The shell harness
starts the same private network as tor/check plus a separate unpublished Tor
bridge on 127.0.0.1:17009. The reference server accepts plain WebSockets only
on 127.0.0.1:17801 and connects only to that bridge. Use synthetic data.
The harness leaves the configuration, logs and optional HTML in its printed
temporary directory, and stops the peers on exit. The file needs those live
peers and their matching keys to work.

The native probe and the Wasm page use the same client. A `bridge` line in
the fixture opts into Snowflake framing and pins the bridge's RSA fingerprint
in addition to the Ed25519 key on the `entry` line. The client requests the
bridge's own descriptor over the authenticated link, checks both identity
fields, and uses its ntor key for the first hop. This test relies on the
pinned link and does not independently verify the descriptor signature.
The bridge has zero selection weight and cannot serve as a directory for
onion descriptors. The rest of the path still requires the signed consensus.
The test also substitutes a wrong fingerprint and requires a specific refusal.

This exercises the WebSocket side of the Snowflake server directly. There is
no broker, WebRTC volunteer, public bridge or public Tor traffic. The transport
implements a bounded subset of Turbo Tunnel, KCP and smux v2 for a single short
stream on a reliable ordered socket. It caps each direction at 128 KiB, accepts
duplicate segments, stops on gaps, and does not implement retransmission,
window negotiation, proxy replacement or sustained transfers. A public Tor
directory would exceed this budget. This is an interoperability check, not
evidence of anonymity, a server-free network, or permission to use shared
infrastructure. The page is an onion fetch probe. Use `web/check tor` for Chat over Tor.

## Connection lifetime and recovery

The native and Wasm clients check the signed directory lifetime before
activation, on timer ticks, on relay input and before starting an onion
connection. Activation requires `valid-after <= now < valid-until`. The
parser's allowance for clock skew does not widen this window. A replacement
must have a later start time than the active directory. If a refresh stalls
until expiry, or the clock moves before the active directory's start, the
client refuses further I/O. Returning the clock to the old window cannot
revive the link. The host must bootstrap a fresh client. A wrong system
clock can therefore prevent a connection.

The workspace onion bundle allows ten seconds for the loopback WebSocket
to open, then 65 seconds for Wasm initialization and directory readiness.
The Tor client also has its own 60-second startup deadline. On failure the
browser retires that attempt once, detaches its handlers and reports every
pending job lost to the core. The existing sealed queue controls resends.
A delayed close or error from a retired attempt cannot replace the new
socket. Only the loopback endpoint is retried. Browser timer throttling
can delay recovery in a suspended tab.

[`web/reconnect.blood`](../web/reconnect.blood) decides this for the connection to Tor. The page's side is a carrier,
`carrier({opened, bytes, lost}) -> {send, close}`: bytes arrive complete and in order, or it ends once.
[`web/static/carrier.js`](../web/static/carrier.js) has the only one so far, a WebSocket to the forwarder.

After consecutive failures Blood chooses a retry window of 1, 2, 4, 8, 16
and then 30 seconds. Each delay is jittered between half and all of its
window using browser randomness. A connection must have stayed ready for at
least 30 seconds for the next failure to reset the window. This policy
applies to the integrated workspace. The standalone probe still stops
after failure so that the test can inspect the outcome.

Joining the message exchange over a working Tor connection is separate. Small and large packets have a
connection each. When one ends or cannot open, [`web/static/exchange.js`](../web/static/exchange.js) tries again after 2 to 4
seconds, for as long as Tor is up. These pauses do not grow. There is no time limit on the exchange's welcome after
the connection opens. This part is not in Blood and has no model.

Run `./check` for the directory boundary and retry models. Their negative
controls ignore exact expiry and reset the delay on every failure.
`./web/check tor` gives one profile a first socket that never opens and a second that sends damaged data,
then stops and restarts the forwarder while a message is queued.
`./tor/check` exercises refresh under relay loss. `./tor/check-snow` uses the private reference bridge.
Run these network suites one at a time. See the baseline guide for tools
and environment variables. These tests do not establish anonymity,
clock integrity or compatibility with the public network.

## Certificate checks, pinning and flow control

The onion workspace pins the SHA-256 of the embedded network configuration
inside the encrypted vault, in the same snapshot as the initial invite.
Reopening requires the original bytes, including the guard identity,
address, authorities and onion address. A different entry, a missing pin
or even reformatting the configuration blocks the connection. Reuse the
original bundle. Older unpinned private test vaults need fresh disposable
profiles and invites. There is no silent migration or guard replacement.
The first bundle is still a trust decision. A malicious replacement can
also replace the verifier. This fixture has one configured guard and one
fixed loopback forwarder. It does not implement Tor's multi-guard
selection, guard rotation or a recovery procedure for a retired guard.

The client verifies both per-introduction certificates against the
descriptor signing key, requires the signing-key extensions and binds
the type 11 subject to the advertised ntor encryption key. It rejects
incomplete or duplicate supported fields. The link parser also checks
certificate key types, duplicate signing extensions, conflicting issuer
keys and trailing data. Type 1 is supported for legacy TLS subjects.
See the [descriptor format](https://spec.torproject.org/rend-spec/hsdesc-encrypt.html)
and [certificate specification](https://spec.torproject.org/cert-spec).
This work does not constitute an audit of all TLS and directory validation.

For [fixed-window flow control](https://spec.torproject.org/tor-spec/flow-control.html),
circuit updates must carry version 1, a consistent payload length and
the expected digest. An early stream update cannot replenish a partially
spent 50-cell increment. Pending payload is capped at 5 MiB per stream.
A write exceeding the remaining capacity returns false without accepting
a prefix. This bounds queued payload, not aggregate memory, incoming
traffic or the browser's WebSocket buffer. The peer does not negotiate
adaptive congestion control.

Run `./check` for the evidence and bounded queue models in
`tor/admission_tests.blood` and pin checks in `web/vault_tests.blood`.
The negative controls admit a mismatched encryption key, accept an
inconsistent update length, partially accept a refused write or silently
substitute another guard. Run `./web/check tor` to exercise a changed
entry in a second bundle against the original Chrome profile, then
reopen the original for delivery. Run `./tor/check` and
`./tor/check-snow` separately for reference interoperability.
