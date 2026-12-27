<img src="assets/icon.svg" width="64" height="64" alt="">

# Arterial

Arterial is an open-source workspace that you join from an ordinary Chrome tab. The browser app, the node, and the tests are written in [Blood](https://github.com/anomalyco/blood).

This is milestone 1: one local node, two test members, Chat, and Directory. Messages and files are encrypted in the browser, and the node stores only ciphertext.

> **Experimental. Do not use it with real data.** The encryption and the Tor client are new, nobody has audited them, and they promise no security or anonymity. Use throwaway identities and made-up messages, and do not put it on the public internet.

## Run the demo

You need Clang 16 or newer, `wasm-ld`, `curl`, and desktop Chrome. On Ubuntu, run `sudo apt install clang lld curl`. The first run downloads the pinned Blood 0.0.24 compiler (about 140 MB) into `.toolchain/` and checks its SHA-256.

```sh
./demo
```

The command prints one link for Ada and one for Grace. Each link contains that member's private key. Press Ctrl-C to stop the node. Your data stays in `data/`. To start again with new identities, run `./demo --reset`, and use new Chrome profiles.

### Use another computer

Pass one private address that the other computer can reach. For example, use this machine's Tailscale address:

```sh
./demo --host "$(tailscale ip -4)"
```

The node listens only on that address and refuses `0.0.0.0`. The page itself travels over plain HTTP, so use a network that encrypts traffic, such as Tailscale. An SSH tunnel to `127.0.0.1:8787` also works.

## Try offline delivery with two profiles

1. In Chrome, open the profile menu and add two profiles.
2. In the first profile, open Ada's link. Wait for **Online**.
3. In the second profile, open Grace's link. In **Directory**, select **List me**.
4. Close every window of Grace's profile.
5. In Ada's profile, open **Directory** and select **Message** next to Grace. Send a message with a small file. It shows **Sent**.
6. To check what the node saved, run `grep -r "some words from your message" data/node`. It finds nothing.
7. Open Grace's profile again and go to `http://127.0.0.1:8787/`. The message is in **Chat**, once.
8. Save the file and compare it with the original, for example with `sha256sum`.

To see a retry, stop the node with Ctrl-C just before you send the message in step 5. It shows **Queued**. Run `./demo` again, and it changes to **Sent**.

## Run the tests

```sh
CHROME=/path/to/chrome ./check
```

To test the address that another computer would use, add `ADDRESS="$(tailscale ip -4)"`.

This command runs the type checker, the linter, all Blood tests, and then the two-profile scenario in real Chrome. The Chrome test throws away the node's answers to force retries. It also restarts the node, compares the file bytes, and searches everything the node saved for the test plaintext.

[docs/testing.md](docs/testing.md) says what ran, what was measured, and what is not covered.

## Layout

| Path | Contents |
| --- | --- |
| `core/` | Identity, wire format, transport policy, sealing, and the client. It reaches its host only through the services in `core/port.blood`. |
| `mailbox/` | What a node decides: membership, directory, and mailboxes |
| `node/` | The native node, its file store, and the demo provisioner |
| `web/` | The interface in Blood, the Wasm exports, and one small JavaScript host |
| `replay/` | An independent model of delivery, replayed against the real core and mailbox |
| `tor/` | An experimental Tor client that runs in the tab, and its private test network. Chat does not use it yet. |
| `e2e/` | The Chrome tests and the measurements |

[docs/protocol.md](docs/protocol.md) explains how an invite binds to membership, how a sender gets the recipient's key, and what the node can see. [docs/decisions.md](docs/decisions.md) lists the open decisions. [docs/tor.md](docs/tor.md) covers the Tor client and its limits.

## License

[MIT](LICENSE). [Third-party notices](THIRD-PARTY-NOTICES.md) covers copied code.
