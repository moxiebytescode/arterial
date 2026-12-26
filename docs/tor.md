# Tor in the tab

`tor/` is a Tor client written in Blood. It compiles to Wasm and runs inside a browser tab, with no Tor program on the visitor's computer. It has only been tested against a private Tor network.

> **Warning:** This client gives no anonymity assurance. Nobody has reviewed it, and it has never contacted the public Tor network. Use it with test data only.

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

The network takes about a minute to agree on its first relay list. It uses ports 17001 to 17008, 17101 to 17103, 17800, and 17900 on `127.0.0.1`. `blood test tor` runs the unit tests without a network.

## What the test covers

- **Native client.** It loads the directory, gets a page from an onion service, and moves 3 MB down and 1.5 MB up at the same time without damage. It gives a reason when an address is not served.
- **Refusals.** It refuses an entry relay with the wrong key, and a relay list that one of three authorities signed.
- **A network that is not ready.** The client keeps asking for up to a minute when the entry relay is busy or lists too few relays. A forged list still ends the connection at once.
- **Lost relays.** Two of the eight relays are killed while a client keeps connecting. The client builds new paths. A connection that meets a dead relay can take 15 seconds longer.
- **One local file in Chrome.** The whole client is one HTML file opened from disk. It reaches the onion service. The forwarder's record of the traffic contains no onion address, request, or answer. The page contacts nothing else.
- **Failures in Chrome.** Without the forwarder, the page stops. When the forwarder changes one bit, the page notices and stops.
- **Hostile input.** Unit tests feed random and damaged bytes to every parser. The client must refuse them without crashing.

## What a local file can do in Chrome

Chrome lets the file run Wasm, open WebSockets, and keep data after a restart. There is one serious limit: **any other HTML file on the same computer can read what the page saved.** Chrome gives all local files the same storage. A downloaded version must therefore encrypt its saved keys with a passphrase, or not save them.

## Trust

This is the agreed direction. None of it is built yet.

- Builds are reproducible. Anyone can build a release from the GitHub source and compare the checksum.
- An offline key signs a manifest that lists the checksum of the system and of each app. A checksum alone is not enough, because whoever can replace a file can also replace the checksum next to it.
- The system checks an app against the manifest before it runs the app. It refuses changed, revoked, and older builds.
- A public log lists every release, so a secret special build is visible.

One gap remains. On a website visit, the server supplies the code that would do the checking, so a dishonest server can leave the check out. A downloaded file whose checksum the visitor has compared does not have this gap.

## Known limits

- **Anonymity.** The client weighs relays by bandwidth only. It ignores the position weights and has no guard rotation and no protection against guard discovery. Its TLS traffic does not look like that of the standard client.
- **Protocol.** It does not support IPv6, congestion control, the newest circuit handshake, or onion services that admit only known clients. It does not check the certificate on an introduction point's encryption key.
- **Slow readers.** An app cannot ask the client to slow down incoming data.
- **Forwarder.** `tor/pipe` is a test stand-in that serves one browser at a time. The real node does not forward yet.
- **Apps.** Chat and Directory do not use this client yet.
- **Direction.** The client opens connections to onion services. It cannot host one.
