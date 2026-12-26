# What was tested in milestone 1

These results come from one Linux x86-64 virtual machine with 8 cores, Blood 0.0.24, and Chrome for Testing 159.0.8154.112 in headless mode.

## The delivery model

`replay/model.blood` is a finite model of one item. It covers the transport policy, lost and late requests, retries without a limit, restarts of both apps, and revoked members. It calls no core or mailbox code. `blood test replay` does the following:

- **Explores every state.** The model has 4,116 states and 25,058 transitions, and its rules hold in all of them.
- **Takes every transition on the real code.** Two real clients and the real mailbox run on a fake clock, network, and disk. After each step, the test compares them with the model.
- **Runs 100 seeded histories of 400 steps.** Each history has 12 messages, 6 of them with files. Requests overlap, get lost, arrive late, and repeat.
- **Breaks the rules on purpose.** Each break must fail the check:

| Break | Where it was tried |
| --- | --- |
| The stores forget what was received and finished | Model and real code |
| Each retry uses a new id | Model and real code |
| A Tor-only workspace falls back to the gateway | Model and real code |
| The recipient confirms before it saves | Model |
| The sender treats silence as success | Model |
| The node serves a revoked sender | Model |

The replay found one bug in the mailbox. After a lost answer and a revoked recipient, a retry was told that an item the node already had was refused. The bug is fixed and has a regression test.

## Real Chrome

`./check` runs `e2e/acceptance.blood` against the real node with two Chrome profiles. The test covers these points:

- Grace lists herself and closes Chrome. Ada finds her and sends a message with a 300,000-byte file.
- The test discards the node's answers for several seconds. Ada's page keeps showing **Queued** while the node already holds the file, and then the retries succeed. The node holds one copy of each item.
- The node and both browsers stop and start again.
- Grace gets the message once, before and after a reload. The saved file is identical.
- No file in the node's data contains the message text, the file name, or the file's marker, before or after delivery. The same search does find Grace's public name.
- Chrome's network log shows requests to the node only.

## Measurements

`e2e/measure.blood` produced these numbers with release builds over loopback. They describe Standard transport only. The Tor client is tested separately. See [tor.md](tor.md).

| Measurement | Result |
| --- | --- |
| Open an invite in a new profile until someone can be messaged | Median 314 ms, range 310 to 322 ms, 7 profiles |
| Text delivery with nothing else running | Median 865 ms, p95 869 ms, 40 texts |
| Text delivery during 104 MB of uploads | Median 902 ms, p95 1,405 ms, 40 texts |
| Node memory | 4 MB idle, 25 MB peak after the uploads |
| `app.wasm` | 865 KB, 277 KB with gzip. The node does not compress it yet. |

The recipient asks for new messages about once a second, and that interval sets the delivery time. The opening time does not include starting Chrome. The upload is 25 files of 4 MB, because the demo limits a file to 4 MB.

To repeat the measurements, run:

```sh
.toolchain/blood-0.0.24/blood build arterial.e2e.measure.main -o build/arterial-measure
build/arterial-measure "$CHROME" build /tmp/arterial-measure 8801 127.0.0.1
```

## Not covered

- A second physical computer. The Chrome test also passed on this machine's Tailscale address, which Chrome treats as insecure HTTP, but both browsers ran on the same machine.
- Chrome with a visible window, and any browser other than Chrome.
- macOS and Linux arm64. The launcher pins their compilers, but nobody has run them.
- A single 100 MB file, sustained load for hours, many members, and slow or lossy real networks.
- Failing disks, and a power loss while IndexedDB writes.
- The screens for a removed member and for a workspace with no route, in Chrome.
- Screen readers.
- Real network egress outside the page. Chrome's log shows the page's requests, not the browser's own.
