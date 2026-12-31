# Tor in the tab

`tor/` is a Tor client written in Blood. It compiles to Wasm and runs inside a browser tab, with no Tor program on the visitor's computer. The offline build omits the network configuration. A configured desktop can use a private test network or the public Tor network.

A [Standard introduction](introductions.md) ends when the devices connect directly. In a [Tor community](tor-hosting.md), tabs keep using Tor for delivery. [Desktop update checks](updates.md#desktop-delivery-for-tor-profiles) use HTTPS through Tor to the configured GitHub source.

> **Warning:** This client gives no anonymity assurance. Nobody has reviewed it, and it lacks protections that the standard Tor client has. Use it with test data only.

## How it connects

```
tab → WebRTC volunteer → Snowflake server → private Tor bridge → relays → member’s onion service
```

The tab posts an offer to the configured broker and uses STUN to set up WebRTC. It opens one data channel to the assigned volunteer. No public broker, STUN address or bridge is built in. Only a copy made with the word `public` can have one. One such copy has been [tested](#first-tests-on-the-public-network). See [Real volunteers](#real-volunteers). A Tor profile has no direct member connections and no WebSocket fallback.

| Party | What it can see |
| --- | --- |
| Broker | The caller's address, when they ask, bridge fingerprint, WebRTC offer and answer, and which volunteer answers |
| STUN server | The address and port asking for a binding and when |
| Volunteer | The address that reaches it, the bridge server, the tunnel identifier, and sizes and times of encrypted traffic |
| Snowflake server and bridge | The volunteer, traffic patterns, the same identifier across volunteer changes, and potentially the client address. The reference proxy can pass an address to the server in `client_ip` |
| Other Tor relays | Their adjacent hops, sizes and times. The operator of this whole test network can link both ends |
| Whoever serves the page | Everything, if it serves a changed page. See [Trust](#trust) |

The offer names the browser's public address and nothing else. Most volunteers sit behind a home router and can send only to an address they were told, so without it an ordinary visitor would reach only the few that are open to everybody. The volunteer and the STUN server see that address in any case. New with it: the broker reads it even if a proxy carried the request to the broker, and the bridge learns it, because the volunteer passes it on. A VPN or proxy that does not carry WebRTC does not hide it. Addresses in the person's own network, `.local` names and the address behind the router stay out. A broker decides which volunteer a person gets, so it is trusted for that. A private one uses plain HTTP on this computer, a public one HTTPS. Nobody should rely on this setup for anonymity.

The client checks the route itself.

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

## Keep a forwarder test running

For the standalone probe only, `tor/live DIR` runs the test network and its forwarder until you stop it. `tor/service install DIR` runs the same programs as a systemd service that starts with the computer and restarts after a failure. It needs `sudo`. `DIR` holds the network's keys and onion address, so keep it: communities cannot connect again without them. A resumed network starts from new relay lists. With the saved ones, an outage longer than eight minutes left the onion address unreachable for up to eight minutes more. `tor/check-resume` checks this against the standard Tor program. The service uses its own copy of the programs. Run `install` again after a rebuild. `tor/service remove` stops the service and leaves `DIR` alone.

## What the test covers

- **Native client.** It loads the directory, gets a page from an onion service, and moves 3 MB down and 1.5 MB up at the same time without damage. It gives a reason when an address is not served.
- **Refusals.** It refuses an entry relay with the wrong key, and a relay list that one of three authorities signed.
- **A network that is not ready.** The client keeps asking for up to a minute when the entry relay is busy or lists too few relays. A list that is still arriving may take longer. A forged list still ends the connection at once.
- **Lost relays.** Two of the eight relays are killed while a client keeps connecting. The client builds new paths. Every connection must be answered. One that meets a dead relay can take 15 seconds longer, or more if it meets several.
- **One local file in Chrome.** The whole client is one HTML file opened from disk. It reaches the onion service. The forwarder's record of the traffic contains no onion address, request, or answer. The page contacts nothing else.
- **Failures in Chrome.** Without the forwarder, the page stops. When the forwarder changes one bit, the page notices and stops.
- **Hostile input.** Unit tests feed random and damaged bytes to every parser. The client must refuse them without crashing.

## Which relays a path uses

`tor/path.blood` chooses them as [path-spec](https://spec.torproject.org/path-spec/path-selection-constraints.html) says.

- The first relay is the configured entry. A path is entry, middle and target. A target that is also the entry gets a second middle.
- A relay in the middle, an introduction point and a meeting point are drawn by bandwidth times the signed weight for the middle position. If one of the four weights is missing or wrong, bandwidth alone counts.
- No two relays of a path are the same, in one family, or in the same /16 network. Family means that both list each other, or that they share a family id. The relay list can switch off either way of naming a family. Relays on `127.0.0.0/8` are exempt from the network rule, because a private network has only those.
- A chosen relay needs the Fast flag, and the Stable flag for introductions and meetings. If no such relay is left, one without the flags has to do. An introduction or meeting point is never a relay with the MiddleOnly flag.
- If the rules leave no path to a relay that holds a descriptor, or to an introduction point, the client goes to the next one.

What still differs from standard Tor:

- **Guards.** The browser's bridge is fixed. There is no list of guards, and no replacement if the bridge is down.
- **Length.** Standard Tor puts [layers of longer-lived relays](https://spec.torproject.org/vanguards-spec/) in onion paths, so that a hostile relay cannot find the guard by causing many circuits. Every onion service should at least have the light form. Arterial does not, and its paths to introduction and meeting points are one relay shorter.
- **Family and network rules.** With those layers, standard Tor drops these rules for onion paths, because a missing relay hints at the guard. Arterial keeps them. A relay that shares a network with the bridge is therefore never used, and someone who watches for long could notice.
- **Bridge.** The rules use the bridge's address from the configuration. Its own family is not known.
- **Timeouts.** A relay has five seconds to join a circuit. Standard Tor learns the limit from the network it is on.
- **Padding.** There is none, so a relay can tell from its cells what a circuit is for.
- **Other addresses.** IPv6 rules are missing, as is IPv6 itself.

## Hosting an onion address

The same client can host several onion addresses on the circuits it already has. `Client.host` starts it, and the events `Incoming`, `Data` and `Closed` report its callers.

- It keeps three introduction points, each at a different relay from its directory and never at its first relay. It replaces a point that is lost or worn out.
- It publishes two signed descriptors, for the present time period and its neighbour, and publishes again when a point, the period or a responsible relay changes. The revision number rises with the time and [hides it](#the-revision-number), so a tab that starts again replaces its old descriptor at once.
- It accepts one connection for each call, and only on its own port. Anything else ends the circuit.
- A caller can prove a member key inside the sealed part of the introduction, where relays cannot see it. With a roster, a call without a proved key gets no answer. A key that is proved but not listed shares two places with all others like it, and the event names that key. The program must decide whether to talk to it. Each member has three places for unfinished calls, so nobody can fill another member's.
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

### The revision number

A relay keeps only the descriptor with the highest revision number. `tor/revision.blood` makes the number as [rend-spec, Appendix F.2](https://spec.torproject.org/rend-spec/encrypted-time-in-period.html) describes: a key that only this address has turns each second of the period into a random step, and the number is the sum of the steps so far.

- **It never goes down.** The page saves the time of the last upload in the browser's storage under a hashed name. A new client continues after it, even if the clock was set back. A saved time more than a day ahead is ignored as damaged. A device's temporary address is new for every run, so nothing is saved for it.
- **It hides the exact clock.** It does not hide the time altogether. A relay that knows how large the steps are on average can estimate the seconds since the period began, to about three minutes after one day. It already knows when the upload arrived, so it learns only whether the clock is wrong by much more than that.
- **Two devices with one meeting address.** They do not share a saved time. A device whose clock is behind is refused until its clock passes the other's last upload. If the other device is gone by then, nobody finds the address meanwhile. That can last as long as the clocks differ, at most about three hours, because no client works with a clock outside the life of the relay list.

## Looking up onion services

The client builds a sorted index of the relays that hold onion descriptors
the first time it needs a period. This index belongs to the current verified
relay list. It contains public relay positions and offsets into that list.
The client keeps at most two periods in memory and drops both on a directory
change, even if the period number stays the same. A binary search locates
the first eligible relay. Each address still has its own lookup, descriptor
verification and circuit choices. Path selection keeps offsets for the best
eligible group in directory order, with the same weights and family rules.

Run `CHROME=/path/to/chrome tor/check-rings` with the pinned toolchain and
commit `8a000e87d6c0` in local history. This builds two test-only Wasm modules
and compares five runs in a disposable Chrome profile. Each batch creates
6,000 synthetic directory relays and places distinct descriptor names in
one period. The first lookup pays for the index. The script checks the
relay totals. The separate placement model checks exact order and coverage.
This measures CPU work only. It excludes fetching the directory, finding a
volunteer, building circuits and exchanging messages.

In a five-run Chrome sample, 1, 4, 32 and 128 lookups took median times of
5.2, 17.5, 141.9 and 570.0 ms before indexing and 4.5, 4.1, 4.0 and 4.4 ms
afterwards. The larger batches benefit from reusing the index. A first
lookup still has to place every eligible relay. The independent tests in
`tor/places_tests.blood` cover 432 placement cases including a deliberately
stale index. `tor/calls_tests.blood` replaces a directory within a period
and checks that neither old index survives.

## The full relay list

A saved list of the real network shows what the client does with one of full size. By hand, and once:

```sh
tor/fetch-archive ~/tor-list
```

It downloads about 30 MB from the Tor Project's websites: the relay list of 13 December 2026, 12:00, the authorities' certificates, the microdescriptors of that month and the one before from [CollecTor](https://collector.torproject.org), and the authorities' identities from Tor's source. It contacts no relay. The directory must be outside the repository. No check downloads anything.

`tor.archive` runs the client's directory code on it, natively and without a network:

```sh
.toolchain/blood-0.0.28/blood build tor.archive.main -o build/tor-archive
cd ~/tor-list && build/tor-archive authorities certs consensus microdescs "$(cat time)"
```

It accepts the list of 9,953 relays, finds the keys of all 9,938 that can be used, and refuses the same list a day later.

`tor/check-list` loads the list in the real page, in Chrome and Firefox, through the reference Snowflake broker, volunteer and server:

```sh
tor/check-list ~/tor-list
RATE=100000 DELAY=300 CPU=6 ENGINES=chrome LIMIT_MS=100000 tor/check-list ~/tor-list
```

Behind the server is `tor/stand`, a stand-in for the bridge. It has the bridge's half of the link and serves the saved documents. A real bridge with this list would try to reach the public relays in it. The page's clock is set to the time of the list. `RATE` is in bytes for each second, `DELAY` in milliseconds, and `CPU` makes Chrome's processor slower. Measured on 28 December 2026, one run each:

| Connection | Before compression | Now |
| --- | --- | --- |
| Chrome, no limit | 1.2 s, 9.4 MB | 0.5 s, 2.2 MB |
| Firefox, no limit | 1.2 s, 9.4 MB | 0.7 s, 2.2 MB |
| Chrome, 200 kB/s and 200 ms | 47 s | 14 s |
| Chrome, 500 kB/s and 100 ms, processor six times slower | | 6 s |
| Chrome, 100 kB/s and 300 ms, processor six times slower | never: it stopped after 60 s | 26 s |

The Tor client's memory grows to 19 MB. The tab's process needs up to 60 MB more than before. The longest pause of the page is 0.14 s, or 0.9 s with the slower processor, while it checks the list. How fast real volunteers are is not known.

- The client requests the bridge description (when applicable), authority certificates and consensus on separate streams of the same directory circuit. If the consensus arrives first, only that circuit holds it. The client checks it after the other replies succeed and before requesting microdescriptors. A retry starts with an empty batch. `tor/loading_tests.blood` checks both orders of the certificate and consensus replies, a failed bridge and a deliberately dropped early reply.
- The client asks for compressed documents. It gives up after a minute in which no document grows, and after ten minutes in any case.
- An open tab replaces its list once, at a random time as dir-spec says, but in the first half of the time standard Tor allows, because a volunteer can be slow or leave. For a list from 1:00 that is between 2:45 and 3:22. If the bridge has no newer one yet, the client asks again after one to three minutes, then after up to ten. `tor/refresh_tests.blood` checks this.
- Each visit still fetches and checks the signed consensus, authority certificates and bridge. The browser retains up to 16 MiB of accepted public relay microdescriptors in one encrypted IndexedDB record per profile. It binds the record to the profile and network. No private circuit state, relay choices or member addresses are saved in it. A returning client rehashes the documents and skips the microdescriptor download only if every digest in the new signed list is present. Otherwise the same requests go out as on a cold start. This avoids sending a list of missing relays specific to the previous session. A bridge can still distinguish a full download from a hit.
- Reading starts alongside volunteer discovery. An unlocked profile supplies the record even when the volunteer connects first. Once the client has decided which relay details to request, it ignores late reads. Storage failures and damaged records leave the normal network path available. `tor/directory_limit_tests.blood` models complete and partial sets in both orders. It catches selective downloads and a client that discards the record on connection.

`tor/check-list` reopens the same profile against the same signed directory and holds decryption until the client has started. On 29 December 2026, a local replay of the December 13 archive passed in Chrome and Firefox. Chrome received 2,287,647 bytes on first use and 1,246,670 on return. Firefox received 2,174,585 and 1,251,658 bytes. Both supplied 4,736,094 decrypted bytes from the profile. The test uses a local bridge and volunteer and measures transfer through the client. Public network latency and the chance of a match across directory updates remain unmeasured.

### Returning profile experiment

On 29 December 2026 two synthetic Chrome profiles on one computer exchanged messages over public Tor. After closing the guest page and unlocking the same profile again, the sender delivered a new message. Counts are bytes passed to the Tor client up to the ready screen, excluding browser transport overhead.

| Guest operation | Tor bytes | Tor ready | First delivery |
| --- | ---: | ---: | ---: |
| Join | 3,076,727 | 29.17 s | 40.45 s |
| Unlock | 1,202,082 | 4.42 s | 16.67 s |

The return parsed 4,810,593 saved bytes in 103 ms. These two operations differ in volunteer availability and membership setup, so the times cannot establish a causal speedup. A separate three-open test downloaded 3.08, 3.49 and 1.27 MB. Only the last opening reused the saved set. In another Chrome run, changing one byte of the encrypted record before decryption caused a complete download and a successful connection.

## Measuring startup

With the private Snowflake fixture configured below, run `web/check tor change`. Its two-profile test records time from the Join click to the first broker offer, the first open volunteer channel, the verified directory and the first received chat message. The last time includes browser automation and the sender opening the conversation. The test logs the number of broker requests so a retry is visible. Measurements stay in the test harness.

On 29 December 2026, two fresh Chrome profiles exchanged synthetic messages in each of four public Snowflake runs. The creator was online before Join. Times are seconds from each click. The candidate combines the early offer, overlapping directory requests and interleaved publication. The baseline was the hosted build from `8cfeddb`. A temporary browser driver timed the clicks, the disappearance of the connection screen and the recipient seeing the message. No WebSockets opened during these runs.

| Run order | Create to Tor ready | Join to Tor ready | Join to first delivery | Creator / guest broker attempts |
| --- | ---: | ---: | ---: | ---: |
| Candidate | 33.11 | 6.42 | 12.65 | 1 / 1 |
| Baseline | 20.68 | 26.70 | 68.65 | 2 / 2 |
| Baseline | 18.69 | 30.23 | 36.77 | 1 / 1 |
| Candidate | 50.19 | 20.84 | 41.89 | 3 / 1 |

The two comparisons disagree on first delivery, and creator startup took longer in both candidate runs. Different volunteers, retries and relay paths make these observations unsuitable for claiming an end-to-end speedup.

## First tests on the public network

On 27 December 2026 the native client passed `tor/probe` twice over the public Tor network, each time through a different entry relay. Standard Tor hosted a temporary onion service with generated data. The client loaded the directory in about 8 seconds, moved 3 MB down and 1.5 MB up without damage, and refused an entry relay with the wrong key and a directory that too few authorities signed.
The first attempt failed. Public relays close a circuit that sends more than 60 directory requests at once, and the client sent 113. It now asks for 500 relays in each request. `tor/directory_limit_tests.blood` checks that limit against a model.

On 28 December 2026 the page did the same through public Snowflake volunteers, with two made-up members on one computer behind a home router. Ada used Chrome and Grace used Firefox, and nothing but Tor connected them. One run:

| What | Result |
| --- | --- |
| Ada opens the page, connects and creates a community | 27 s. The first volunteer failed and the second worked |
| Grace opens the page, joins and reaches Ada | 60 s. Also the second volunteer |
| Chat, six messages | 0.9 to 1.7 s, 1.1 s in the middle |
| Chat during the file | 1.1 s |
| A 4 MB file | 52 s, about 77 kB/s, whole |
| Ada reloads, unlocks and is back | 25 s. She had Grace's next message 12 s later |

The public broker accepted requests from a page opened as a local file. The bridge's Ed25519 key came from its own descriptor, which standard Tor fetched through Snowflake. The page contacted the broker directly, not hidden behind another name. One run shows that it can work. It does not show how often it does, how it behaves over hours, or whether two people behind different routers fare the same.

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

- **Anonymity.** No guards, no protection against guard discovery, fixed timeouts and no padding. [Which relays a path uses](#which-relays-a-path-uses) lists what differs from the specifications. The TLS and WebRTC traffic does not look like that of the standard client.
- **Protocol.** It does not support IPv6, negotiated adaptive congestion control, the newest circuit handshake, or onion services that admit only known clients.
- **Slow readers.** An app can pause a stream. Up to 500 cells already allowed by the receive window can still arrive.
- **Forwarder.** `tor/pipe` serves up to 64 browsers and connects only to the one relay in its configuration. It has no limits per person.
- **Apps.** The desktop can create [Tor communities](baseline.md#tor-communities) on a private network.
- **Hosting.** In a Tor community every open tab hosts [its member's onion address](tor-hosting.md). An introduction relay that stops answering without closing its circuit is not noticed until the point is replaced after 18 to 24 hours. The other two still take calls.

## Private Snowflake

Build all three reference peers outside the checkout with Go. Set `TOR`, `TOR_GENCERT`, `CHROME` and `FIREFOX` to the local programs. The checks use Python 3 for a loopback STUN binding responder and the same encrypted mount as the other browser checks.

```sh
export SNOWFLAKE_TOOLS="$(mktemp -d)"
for peer in broker proxy server; do
  GOBIN="$SNOWFLAKE_TOOLS" go install "gitlab.torproject.org/tpo/anti-censorship/pluggable-transports/snowflake/v2/$peer@v2.15.5"
done
SNOWFLAKE_SERVER="$SNOWFLAKE_TOOLS/server" tor/check-snow
web/check tor
web/check tor hidden
```

`web/check tor` builds the page for a private network on the same computer. The authorities vote every 30 seconds, so the signed relay list lasts 90 seconds. Each scenario has its own broker and volunteer. The broker has one bridge and a one-second proxy poll interval. The proxy's NAT probe goes to the local broker, where the missing probe service gives it unknown NAT. Both peers can initiate checks on this host. The proxy's non-TLS and local address options are for this test alone. The proxy connects to the reference server, which connects to the unpublished Tor bridge.

`web/bundle CLIENT_CONF OUT.html` needs the test network's `authority` and `entry` lines, `bridge` with the bridge's RSA fingerprint, and `broker` and `stun`, all on 127.0.0.1. `web/bundle public FILE OUT.html` makes a page for the public network: there `broker` is `https://HOST/`, every address is public, and there may be several `stun` lines. Without the word a public file is refused, and with it a build is refused when `CI`, `GITHUB_ACTIONS` or `ARTERIAL_MOUNT` is set. `web/network.blood` decides and `web/check-build` shows it. The repository has no public file. See `web/snow-net` and `tor/snow-server`. The page pins the file. The bridge's entry key must match the TLS link and its own descriptor must have both pinned identities. The descriptor signature is not checked separately. The bridge cannot hold onion descriptors. Other relays still need the signed directory.

The wire references are Snowflake [v2.15.5](https://gitlab.torproject.org/tpo/anti-censorship/pluggable-transports/snowflake/-/tree/v2.15.5) (`common/messages/client.go`, `common/encapsulation`, `client/lib/snowflake.go`, `server/lib/http.go`, `server/lib/snowflake.go` and `proxy/lib/snowflake.go`), [kcp-go v5.6.72](https://github.com/xtaci/kcp-go/blob/v5.6.72/kcp.go) and [smux v1.5.57](https://github.com/xtaci/smux/tree/v1.5.57) (`frame.go`, `session.go`, `stream.go`).

- `web/snow.blood` makes the version 1.0 poll, checks the nested answer, replaces a failed volunteer and ignores retired callbacks. `web/volunteer.blood` obeys it through [`pkg/webrtc`](../pkg/webrtc/README.md). JavaScript calls fetch, moves bytes and supplies time and jitter. In a Tor profile nothing else can use WebRTC: the page closes what was made before, and removes the browser's constructor for good. The package keeps it for the volunteer connection alone. `e2e/gate-check` tries both names of the constructor, putting it back, the page's own direct connections and the package with a wrong pass on the current desktop. The limit: a new frame would bring a constructor of its own. The page makes none. `web/native/check-build` refuses a page script with another `new RTCPeerConnection`, an `<iframe` or a `createElement` for one, but it reads the text and would not notice a frame made in some other way.
- If the first poll explicitly reports an empty pool, the client can start its second attempt after a random 1–2 s instead of waiting out the usual 10 s interval. This only applies to an HTTP 200 reply with the reference broker's empty-pool error, no answer and no visible `Retry-After`. Malformed replies, timeouts, failed connections and replacement volunteers keep the normal pace. Only one attempt runs at a time. The third attempt cannot start before 20 s from the first. This moves one request earlier. A volunteer arriving between the early retry and the old 10 s mark can therefore be missed until the third attempt.
- `tor/snowflake.blood` opens one smux v2 stream for the tab. It starts with 256 KiB of credit, reports consumption every 64 KiB and sends a keepalive every ten seconds. KCP uses a 128-packet window, selective and cumulative acknowledgments, a zero-window probe, and repeats data after a wait that follows the measured round trip as in RFC 6298 and doubles each time. The tab checks deadlines on I/O and on its one-second tick. The first wait of 3 s and the least of 500 ms are its own. It has no congestion control, like both reference peers: the data channel and the volunteer's link to the bridge pace the bytes themselves. Bytes get lost when the volunteer changes, and those are sent again at once. A crowded bridge drops packets, and an answer to a later one shows that. It refuses more than 8 MiB of queued link data.
- A replacement starts with the same Turbo Tunnel token and client ID. It discards an incomplete outer chunk, keeps the KCP conversation and partial smux frames and repeats outstanding segments. It does not restart TLS or Tor. A prolonged outage can still end the session, for example when the signed relay list expires.
- `tor/check-snow` tests the server directly over its WebSocket with losses, repeats and reordered outbound datagrams. It also tests a wrong bridge fingerprint and a Chrome fetch. The desktop uses the volunteer. Neither check contacts public infrastructure.

The browser check watches fetch destinations, STUN settings, data channels and remote descriptions. Each answer must come from the broker. It checks that offers name no address of this computer, records uses of other transports and checks page requests. It does not capture packets from the operating system or audit browser background services. The rooms check opens another community while offline. The handoff check kills a real volunteer and checks that both clients keep their Tor session. It also makes a data channel throw on a write before the browser reports closure.

### Real volunteers

What a tab behind a home router needs, from the reference client, broker and proxy v2.15.5:

| Need | What the page does | Checked by |
| --- | --- | --- |
| An address the volunteer can send to | On the first attempt sends the offer as soon as STUN finds a public UDP mapping. Retries gather all candidates for up to 5 s. | `web/check-offer` in Chrome and Firefox, `web/snow_tests.blood` |
| A volunteer that suits the router | Claims an open router first. After a volunteer that could not be reached it says `unknown` and gets one that everybody can reach. If there is none, it takes any again. Only the last step differs from the reference | Both |
| Time | 15 s for the broker, 10 s to connect, normally 10 s between tries with one early retry for an empty pool, 90 s for the first volunteer | `web/snow_tests.blood`, `web/reconnect_tests.blood` |
| Slow lines | Repeats follow the round trip, which is measured afresh for each volunteer. While there is none, no relay is blamed for silence (`tor/refresh_tests.blood`). On a simulated line of 100 kB/s and 300 ms each way, 600 kB took 6.5 s and 615 kB on the wire. With the earlier fixed 500 ms it took 51 s and 9.8 MB, and at 30 kB/s it did not finish in 200 s | `tor/patience_tests.blood` |
| More than one STUN server | Asks two for each try and others for the next | `web/network_tests.blood` |

`web/check-offer` replaces the broker inside the page and answers STUN with a made-up public address, to which nothing is sent. It needs no Tor. `web/check tor` runs it first.

On 29 December 2026, in five fresh Chrome profiles per build with one local STUN server answering and one silent, median time from peer creation to the first broker request fell from 5,011 ms to 22 ms. From clicking Create to that request it fell from 5,167 ms to 181 ms. This fixture measures offer preparation only. A broker match, the Tor directory, publication and delivery still take additional time.

Only a real connection can show:

- whether the public broker accepts a page's requests, and how long volunteers take to find and to connect
- whether a volunteer behind a router can reach a browser behind another one, and how often `unknown` is needed. The reference client also asks STUN servers what kind of router it is behind. A page cannot
- how fast real volunteers are, how often they leave, and whether the bridge's speed is enough for the relay list
- whether networks that block the broker's name can be crossed. The reference client hides it behind other names, which a page cannot

### Local measurements

Two Chrome profiles, a private network and synthetic data. One warm-up followed by five messages took a median 1,002 ms with Snowflake and 996 ms with the test forwarder. This measures typing through display, including mailbox polling. The two runs used the same browser driver, network and page with the carrier and network settings changed for the forwarder. Five samples cannot establish a speed difference.

One Chrome run created a community and connected in 1.44 s. A 4 MB file including volunteer loss took 15.34 s (261 kB/s). Tor Wasm memory after delivery was 2,176 KiB. The tab exchanged 221,101 data-channel bytes during ten idle seconds. In Firefox those figures were 1.00 s, 18.40 s (217 kB/s), 2,496 KiB and 235,230 bytes. These are individual samples. Memory is allocated linear memory, not total browser usage. Idle traffic includes directory refresh and peer polling.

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

The workspace onion bundle allows 90 seconds for the first volunteer
to open, then 605 seconds for Wasm initialization and directory readiness.
The Tor client itself gives up sooner, after a minute without progress. On failure the
browser retires that attempt once, detaches its handlers and reports every
pending job lost to the core. The existing sealed queue controls resends.
A delayed close or error from a retired attempt cannot replace the new
socket. Only the configured broker is retried. Browser timer throttling
can delay recovery in a suspended tab.

[`web/reconnect.blood`](../web/reconnect.blood) decides this for the connection to Tor. The page's side is a carrier,
`carrier({opened, bytes, lost}) -> {send, close}`: bytes arrive complete and in order, or it ends once.
[`web/static/carrier.js`](../web/static/carrier.js) has the only one so far, a Snowflake volunteer.

After consecutive failures Blood chooses a retry window of 1, 2, 4, 8, 16
and then 30 seconds. Each delay is jittered between half and all of its
window using browser randomness. A connection must have stayed ready for at
least 30 seconds for the next failure to reset the window. This policy
applies to the integrated workspace. The standalone probe still stops
after failure so that the test can inspect the outcome.

The connections to other members' tabs over a working Tor connection are separate.
[`web/peers.blood`](../web/peers.blood) decides them. See [members' tabs](tor-hosting.md).

Run `./check` for the directory boundary and retry models. Their negative
controls ignore exact expiry and reset the delay on every failure.
`./web/check tor` stops and restarts volunteers during a file and while mail is queued.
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
pinned bridge. It does not implement Tor's multi-guard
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
