# Desktop asset cutover

Only the desktop coordinator may call `stageDesktopAssets`, after verifying the
dedicated desktop signature and both parts. The publisher writes compact UTF-8
JSON in the field order used by `web/release-desktop`. Version 1 pins the exact
inline module script by SHA-256 and keeps the embedded network bytes unchanged.
The style is the page’s main stylesheet. The evaluator, optional Tor module and
provider are the page’s gzip data in base64.

The script and network must match. Changing either, adding or removing Tor, or
changing Wasm imports, exports or their numeric signatures requires reopening a
compatible page. The host checks types and instantiation. The desktop signer is
trusted for behavior, including protocol compatibility, resource use and CSS.
The browser parses CSS with its normal error recovery. A successful parse with
rules does not establish visual correctness.

Activation and any reversal happen synchronously in one turn before more
work can start. A reversal restores the same provider, module cache entries
and CSS text. No key material or worker memory is migrated. The provider serves
the next synchronous call. A community keeps its worker through an outstanding
job and gets the new evaluator on its next run. A live Tor attempt keeps its
client and carrier until it ends. The next client starts with the new module.
Changes last for this page session.

## Checks

Run `.toolchain/blood-0.0.24/blood test arterial.native -k 'desktop assets' --engine vm`.
The finite model covers two generations, one job and one connection, including
a reversal that deliberately leaves the new provider installed.

`web/native/check-pieces` runs `node web/native/check-assets.cjs PAGE.html`
with the native Chrome driver on bundles with and without Tor. Set `CHROME`
to the browser executable if it is outside the driver’s default locations.
The isolated page uses the production loaders and distinct Wasm builds marked
by a custom section. It exercises an evaluator worker, real provider calls,
computed style, rollback, stale activation and incompatible packages. With Tor
it also starts two clients against in-memory carriers. No relay traffic leaves
the fixture. This check starts after authentication and does not exercise the
release transport or a complete Tor circuit.
