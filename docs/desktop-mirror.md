# Run an optional desktop update mirror

A Tor profile can fetch the three public desktop files from a v3 onion service pinned in its page. See [the page build and offline signing steps](updates.md#prepare-and-publish). A mirror is a separate operator process. The page still checks the desktop signature, history, compatibility and both files.

## Trust and setup

Obtain the Ed25519 desktop **public** key in SPKI PEM format through the same trusted channel as the page. Compare the pin independently. Keep the desktop signing key offline. The mirror needs no GitHub token, signing key, Tor control port or client data.

Run one process per cache as an unprivileged account with Node.js 24. Give it a private writable state directory on a filesystem with atomic rename. For example, with an existing directory owned by the service account, run from this checkout:

```sh
web/desktop-mirror /etc/arterial/desktop.pub.pem 8080 --cache /var/lib/arterial/desktop.cache
```

In the Tor daemon’s configuration, use a dedicated service directory owned by Tor. Keep its onion identity keys private and separate from the mirror.

```
HiddenServiceDir /var/lib/tor/arterial-updates/
HiddenServicePort 80 127.0.0.1:8080
```

After Tor creates the service, use the hostname from that directory as the page’s mirror pin. Verify that the host and public key match the intended operator and signer before distributing the page. The mirror binds only IPv4 loopback. Other local processes can also request these public files.

## Refresh and recovery

On startup, every six hours and on `kill -HUP "$mirror_pid"`, the process checks GitHub’s latest stable release for `moxiebytescode/arterial`. Overlapping checks share one refresh. Only numeric IDs from the fixed API are used. Each asset may redirect once to GitHub’s HTTPS release asset host. Requests time out after 90 seconds each. Metadata is limited to 1 MiB, the signed envelope to 2048 bytes and each part to 64 MiB. An unchanged authenticated manifest skips both downloads.

The process checks the signature, canonical manifest, increasing release number and each file’s signed length and SHA-256 before replacing the cache. An interrupted download or failed write leaves the previous set available. Startup rechecks the cache and refuses corrupt or wrongly pinned bytes. Restore a trusted current backup if necessary. Deleting or rolling back the cache loses the mirror’s rollback history. The first successful fetch establishes its baseline.

Only HTTP/1.0 GET for `/desktop.txt`, `/desktop.wasm` and `/desktop.assets` returns files. The service sends a length and closes each connection. Before the first verified release it returns 503. Each request reads a single snapshot. If publication occurs between requests the client can detect a mismatch and retry later. Requests never trigger GitHub access.

GitHub can see the operator’s IP and refresh times. The operator can observe request timing, filenames and transfer sizes, withhold updates or serve stale data. Choose an operator you trust for availability and privacy. Neither a mirror nor GitHub can authorize new desktop bytes without the signing key.

## Local trial

Use a separate test pin and a directory containing a locally signed test release from `web/release-desktop`. Copy only the public files. Leave Tor unconfigured for a loopback trial.

```sh
web/desktop-mirror test.pub.pem 8080 --fixture public-files
curl --http1.0 http://127.0.0.1:8080/desktop.txt
```

Fixture mode never contacts GitHub. It validates the directory before listening and rechecks on SIGHUP. History lasts for this process only.

Run `node --test web/check-desktop-mirror.cjs` for simulated GitHub, local HTTP and disk tests. Run `.toolchain/blood-0.0.24/blood test --release web -k 'desktop mirror'` for the finite publication model and its deliberately premature manifest. The model assumes a single writer and atomic rename. It abstracts authentication and transfer outcomes and makes no availability guarantee.
