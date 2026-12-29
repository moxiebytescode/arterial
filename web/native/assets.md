# Desktop asset cutover

Only the desktop coordinator may call `stageDesktopAssets`, after verifying the
dedicated desktop signature and both parts. The publisher writes compact UTF-8
JSON in the field order used by `web/release-desktop`. Both versions pin the exact
inline module script by SHA-256 and keep the embedded network bytes unchanged.
The style is the page’s main stylesheet. The evaluator, optional Tor module and
provider are the page’s gzip data in base64.

The script and network must match. Changing either, adding or removing Tor, or
changing Wasm imports, exports or their numeric signatures requires reopening a
compatible page, with one explicit exception. Version 2 appends an adapter
descriptor after the network. Adapter version 1 with the circuits feature can
add the Tor export `tor_circuits(i64) -> ()`. On a Tor page this feature
requires that export. Later packages cannot remove it. Version 1 packages
keep the current adapter. The host checks types and instantiation. The desktop signer is
trusted for behavior, including protocol compatibility, resource use and CSS.
The browser parses CSS with its normal error recovery. A successful parse with
rules does not establish visual correctness.

Activation and any reversal happen synchronously in one turn before more
work can start. A reversal restores the same adapter, provider, module cache
entries and CSS text. Only changed Wasm bytes replace a runtime, comparing
SHA-256 of the decompressed builds against the last committed generation.

After both participants commit, `finalize()` retires idle evaluator workers.
Admitted jobs keep their worker through completion or the normal timeout.
The next run uses the new evaluator. A changed Tor module reports loss through
the existing dialer, preserving peer memberships and pending delivery through
the normal retry path. A carrier still opening can start directly with the new
module. Pairing keeps its transport until completion or cancellation. The
profile clock checks for a deferred upgrade on the next tick. Changes last for
this page session. No worker memory or Tor keys move between Wasm instances.

## Checks

Run `.toolchain/blood-0.0.24/blood test arterial.native -k 'desktop assets' --engine vm`.
The finite safety model covers two generations, one job, one route and one
pending send. Broken variants leave the wrong provider, overwrite host styles,
keep an obsolete route or discard delivery. Reconnection and acknowledgement
depend on carrier and peer availability. The model makes no timing guarantee.

`web/native/check-pieces` runs `node web/native/check-assets.cjs PAGE.html`
with the native Chrome driver on bundles with and without Tor. Set `CHROME`
to the browser executable if it is outside the driver’s default locations.
The isolated page uses the production loaders and distinct Wasm builds marked
by a custom section. It exercises an evaluator worker, real provider calls,
computed style, rollback, stale activation and incompatible packages. With Tor
it exercises the same profile and pending peer send across two real Tor first
flights on in-memory carriers. It simulates readiness, dialer orders and the
peer acknowledgement. On a circuits build it removes the diagnostic from
the starting module to exercise the additive ABI. No relay traffic leaves
the fixture. This check starts after authentication and does not exercise the
release transport or a complete Tor circuit.

Run `web/native/check-tor-generation` for the private-network regression.
It needs the Chrome driver, Tor, tor-gencert and Snowflake tools described in
[the Tor guide](../../docs/tor.md). Set `TESTNET_BASE` to avoid other local
networks. The check builds a page without the optional diagnostic, a changed
desktop layout and a disposable signed release. Two separate Chrome profiles
exchange chat over a private Snowflake bridge. The test seeds the local release
cache, runs the automatic coordinator and checks fresh desktop memory, stable
handle IDs and kinds, circuit replies, a draft sent during reconnect and chat
in both directions afterwards. It exercises neither the file picker nor a
public release service. The test needs a working local network and makes no
claim about reconnect time outside the fixture.

With `web/native/check-tor-generation --pages` or `--github`, a private Tor exit can reach
only a loopback HTTPS fixture. Only the starting provider in the disposable
checkout uses the test CA, loopback destination and private exit selection.
The fixture checks GitHub hostnames. Pages serves only the three desktop files.
Releases serves the latest release listing and
manifest, and redirects binary requests to an unused host. The client must
read the signed parts from the corresponding raw tag. Both browsers block
direct HTTPS and secure WebSockets. One profile approves the release manually
and the other installs automatically. The check compares browser reads with
the server log and exercises reconnection, queued chat and retained state.
It does not test public exit selection or the public certificate chain.
Run `node web/native/check-github-reader.cjs build/tor.wasm` for isolated reader checks.
