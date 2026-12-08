# Self-hosted libraries

Not loaded from a CDN. A third party who can change a script on this origin can change what a signing
page does, so the bytes are pinned here and checked in.

`.gitattributes` marks this directory `-text`. That is load-bearing, not tidiness: in the Stellar
project autocrlf provably rewrote a byte inside a vendored SDK on checkout, changing its hash after
its provenance had been verified.

| file | version | sha256 | verified |
|---|---|---|---|
| `xumm-oauth2-pkce-2.8.7.min.js` | 2.8.7 | `f16d921a9d1ab9245e20b3aedd5883fd0dca601049c4ff00162f0073720ff707` | 2026-09-06 |
| `jsqr-1.4.0.js` | 1.4.0 | `bc40c8a15196236b2314db0856f72ca0b49980cd5413b8c852a7349f5fee0859` | 2026-09-15 |

Verified by fetching the same version from **two independent CDNs** (unpkg and jsdelivr) and
confirming they agree byte for byte — 89,559 bytes, identical sha256. One CDN agreeing with itself
proves nothing.

To re-check:

```bash
curl -sL https://cdn.jsdelivr.net/npm/xumm-oauth2-pkce@2.8.7/dist/browser.min.js | sha256sum
```

`jsqr-1.4.0.js` is upstream's own `dist/jsQR.js`, unminified: jsdelivr and unpkg agree byte for byte
(256,885 bytes, the sha256 above). The Stellar project's `jsqr-1.4.0.min.js` was NOT copied — it is a
minified build no CDN serves identically, so its bytes cannot be checked against anything. It is the
Send dialog's QR scanner, loaded only when someone taps Scan on a phone; it reads camera frames and
never signs anything.

```bash
curl -sL https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js | sha256sum
curl -sL https://unpkg.com/jsqr@1.4.0/dist/jsQR.js | sha256sum
```

`xumm-oauth2-pkce` is the browser-only OAuth2 PKCE client for Xaman sign-in. It exposes the global
`XummPkce` and takes a **public** API key only — the API secret is never used in front-end code.

## qrcode-generator-arase.js

**Not downloaded from anywhere, and that is the point.** It is a byte-identical copy of this repo's
own `_tools/_qrlib.js` — the QR Code Generator for JavaScript by Kazuhiko Arase (MIT,
http://www.d-project.com/), which `_walletdata.js` and `_accountpage.js` already inline as
`<script id="lx-qrlib">` on 34 built pages. Nothing new entered the supply chain; the same code is
simply reachable as a file now.

```
sha256  18ae399f81182bc9de916e9c77b195df20cc58d6f2d55a62b085a299f1bf1780   (56,694 bytes)
```

To re-check that it has not drifted from the inlined copy:

```bash
sha256sum _tools/_qrlib.js dist/assets/vendor/qrcode-generator-arase.js   # must match
```

**Why a file and not another inline copy.** It draws the WalletConnect QR for Joey on desktop. The
inlined `lx-qrlib` is NOT present on Trade, Pools or the dashboard — exactly the pages where a
wallet gets connected — and adding ~57 KB of library to every one of them to serve the minority who
connect from a desktop is the wrong trade. `connect.js` loads this lazily, only when someone picks
Joey on a machine that is not a handset, so it costs every other visitor nothing.

Unminified on purpose: a minified build is bytes nothing can be checked against, which is the same
reason `jsqr-1.4.0.min.js` above was left out. It defines the global `qrcode`, renders to markup we
build ourselves, performs no network access and touches no key material.
