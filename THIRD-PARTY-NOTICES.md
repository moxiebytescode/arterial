# Third-party notices

`tor/edwards.blood` contains field arithmetic copied from the Blood 0.0.24 standard library (`std/crypto/ed25519.blood`), under this license:

```
MIT License

Copyright (c) 2026 Anomaly

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## QR codecs

The desktop embeds [qrcode-generator 1.4.4](https://github.com/kazuhikoarase/qrcode-generator) (MIT, Kazuhiko Arase) and [jsQR 1.4.0](https://github.com/cozmo/jsQR) (Apache-2.0). The build verifies both archives and includes the licenses in the page.

The optional online build embeds Eclipse Paho MQTT JavaScript 1.1.0 under the Eclipse Distribution License 1.0. The page includes the license and copyright notice.

## Blood compiler

The desktop embeds an evaluator built from the compiler and standard library of [Blood 0.0.28](https://github.com/anomalyco/blood) (MIT, the license above). `runtime/build` fetches that source at a pinned commit. Its Unicode tables are © Unicode, Inc., under the Unicode License V3. Its `THIRD-PARTY-NOTICES.md` lists the other works in it. The page includes both licenses and that list.
