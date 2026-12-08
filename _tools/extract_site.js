const fs = require('fs');
const path = require('path');
// The combined site's XRPL paths. They are not in the ROUTES table below -- they are the other
// repo's build, served by _redirects rewrites that _mergexrpl.js writes -- but the middleware has to
// recognise them or they never reach the SEO head. Shared with that tool, not copied.
const { PATTERNS: XRPL_PATTERNS } = require('./_xrplroutes.js');
// What WE show as an asset's home domain where the on-chain value is stale. Defined once in lib.js
// and embedded into the generated middleware below -- see the note at its use in assetFacts().
const { DOMAIN_DISPLAY } = require('./lib.js');

function read(f){ return fs.readFileSync(f, 'utf8'); }
function getContents(data){
  const i = data.indexOf('id="designContents"');
  const s = data.indexOf('>', i) + 1;
  const e = data.indexOf('</script>', s);
  return JSON.parse(data.slice(s, e));
}

const BS = String.fromCharCode(92); // backslash

// Standalone runtime injected into every extracted page:
//  - real window.lxNavigate (picks the candidate matching this page's desktop/mobile variant)
//  - inert guard: links to pages not shipped in this folder, or bare "#", do nothing (no 404, no jump)
// old build filename -> clean url. Derived from ROUTES so there is one source of truth.
// Used at RUNTIME (lxNavigate + click) because most navigation here is built dynamically in JS;
// the static hrefs are additionally rewritten at build time so crawlers follow clean urls too.
function cleanMapJson(){
  const m = {}, hub = {};
  for(const [url, file, flag] of ROUTES){
    if(flag === 'alias') continue;                  // an alias is never where a link should point
    if(/:/.test(url)) continue;                     // dynamic routes are handled by query conversion
    // key on the BASE name: /rewards is served by lumoscore-rewards-dark.html, but links to it appear
    // as -dark, -light and -mobile, and every one of them is the same page.
    const base = file.replace(/\.html$/, '').replace(/-(dark|light|mobile)$/, '');
    if (flag === 'hub') hub[base] = url;
    else if (!(base in m)) m[base] = url;
  }
  // A HUB WINS. Clicking "Cross-chain" in the menu while signed out must open the chooser, not drop
  // the visitor onto the Stellar bridge -- picking the network for them is the whole thing the
  // chooser exists to stop. Pointing these at /<hub>/stellar meant the menu bypassed every chooser on
  // the site, which is how they were unreachable from inside the app.
  //
  // Someone who IS connected does not want the question, and the head gate on the hub forwards them.
  // That costs a second document load, so runtime() ALSO upgrades the click to /<hub>/stellar when a
  // wallet is present -- the gate stays as the safety net for a typed url or an external link.
  for (const b in hub) m[b] = hub[b];
  m['lumoscore-landing'] = '/';
  // dynamic routes with no identifier in the link fall back to the list page
  m['lumoscore-dex-asset'] = '/trade/stellar';
  m['lumoscore-account']   = '/account/stellar';
  // asset-overview was REMOVED — it duplicated Trade-asset without the ability to act on what it
  // showed. Anything still pointing at it resolves to the Trade page instead.
  m['lumoscore-asset-overview'] = '/trade/stellar';
  return JSON.stringify(m);
}

function runtime(validArray){
  const VALID = JSON.stringify(validArray);
  return '<script>(function(){if(window.__lxSite)return;window.__lxSite=1;'
    + 'var CLEAN=' + cleanMapJson() + ';'
    // Turn "lumoscore-x[-dark|-light|-mobile].html?query" into its clean url. Theme and device are no
    // longer part of a url, so those suffixes are dropped. An unmapped file is returned untouched
    // rather than guessed at, so nothing can navigate somewhere that does not exist.
    + 'function lxClean(u){ if(typeof u!=="string"||u.indexOf("lumoscore-")!==0)return u;'
    + '  var q="",h="",i=u.indexOf("#"); if(i>=0){h=u.slice(i);u=u.slice(0,i);}'
    + '  i=u.indexOf("?"); if(i>=0){q=u.slice(i+1);u=u.slice(0,i);}'
    + '  var base=u.replace(/'+BS+'.html$/,"").replace(/-(dark|light|mobile)$/,"");'
    + '  var p=new URLSearchParams(q), a=p.get("asset");'
    // the two dynamic routes: an ?asset= becomes a path segment
    + '  if(base==="lumoscore-account")        return a?("/account/stellar/"+a+h):("/account/stellar"+h);'
    + '  if(base==="lumoscore-dex-asset")      return a?("/trade/stellar/"+a+h):("/trade/stellar"+h);'
    + '  if(base==="lumoscore-asset-overview") return a?("/trade/stellar/"+a+h):("/trade/stellar"+h);'
    // a pool is addressed by its two assets, which a ?pool=<id> link does not carry — leave it alone
    + '  if(base==="lumoscore-amm-pool")       return u+(q?("?"+q):"")+h;'
    + '  var c=CLEAN[base]; if(!c)return u+(q?("?"+q):"")+h;'
    + '  return c+(q?("?"+q):"")+h; }'
    + 'window.lxCleanUrl=lxClean;'
    + 'var self=(location.pathname.split("/").pop()||"");'
    // Cloudflare Pages 308-redirects /foo.html -> /foo, so the extension is NOT present at runtime on
    // a hosted deploy (it is on localhost). Matching only "-mobile.html" made every mobile visitor look
    // like a desktop one and sent them to desktop pages. Accept both forms.
    + 'var MOB=/-mobile('+BS+'.html)?$/.test(self);'
    + 'var VALID=' + VALID + ';'
    // the network choosers, straight off the route table so this list cannot drift from it
    + 'var HUBS=' + JSON.stringify(ROUTES.filter((r) => r[2] === 'hub').map((r) => r[0])) + ';'
    + 'window.lxNavigate=function(c){if(typeof c==="string")c=[c];var p=null;'
    // 1) candidate matching this device (desktop/mobile) AND that actually exists
    + 'for(var i=0;i<c.length;i++){var f=c[i];if(MOB===/-mobile'+BS+'.html$/.test(f)&&VALID.indexOf(f)>=0){p=f;break;}}'
    // 2) any candidate that exists
    + 'if(!p)for(var j=0;j<c.length;j++){if(VALID.indexOf(c[j])>=0){p=c[j];break;}}'
    // 3) device-matching even if not in VALID, else first
    + 'for(var k=0;!p&&k<c.length;k++){var g=c[k];if(MOB===/-mobile'+BS+'.html$/.test(g)){p=g;break;}}'
    // candidate selection above works on FILENAMES (that is what VALID holds); only the final
    // destination is converted to its clean url
    + 'if(!p)p=c[0];if(p){location.href=lxClean(p);}return true;};'
    + 'document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a");if(!a)return;'
    + 'var h=a.getAttribute("href")||"";'
    + 'if(h==="#"||h==="#!"){e.preventDefault();return;}'
    // strip query/hash before the existence check — without this, "…dex-asset.html?asset=X" never
    // matched the guard at all, so a link to a page not shipped here would 404 instead of going inert
    + 'var hb=h.split("?")[0].split("#")[0];'
    // NO "CONNECTED -> SKIP THE HUB" SHORTCUT HERE ANY MORE (removed 2026-11-18). It sent any stored
    // wallet straight to the STELLAR page of a feature whenever lumos.chain was empty or "stellar" --
    // lumos.chain is a VIEW preference, not the wallet's network, so an XRPL or NEAR wallet tapping
    // Launch on a Stellar page landed on the Stellar launchpad. RAZA 2026-11-18: feature navigation must
    // always go to the hub; the hub's head gate (_lumosparent.js) is the ONE place that decides, from
    // lumos.network and the address shape, where a connected wallet belongs. One extra hop for a
    // connected user is the price of there being a single rule.
    + 'if(/^lumoscore-['+BS+'w-]+'+BS+'.html$/.test(hb)&&VALID.indexOf(hb)<0){e.preventDefault();return;}'
    // anything still pointing at a build filename navigates to the clean url instead
    + 'if(/^lumoscore-['+BS+'w-]+'+BS+'.html/.test(h)){var cl=lxClean(h);'
    + 'if(cl!==h){e.preventDefault();location.href=cl;}}'
    + '},true);'
    // __lxNav is a SECOND navigation helper used by onclick="" handlers across many transforms, and
    // it was never mapped — that is why clicking Dashboard still landed on lumoscore-home.html.
    // Wrapped lazily on an interval because the transforms that define it run after this runtime.
    + 'var wrapped=0,tries=0;var iv=setInterval(function(){tries++;'
    + 'if(typeof window.__lxNav==="function"&&!window.__lxNav.__lxc){'
    + 'var o=window.__lxNav;var w=function(u){return o.call(this,lxClean(u));};w.__lxc=1;'
    + 'window.__lxNav=w;wrapped=1;}'
    + 'if(wrapped||tries>40)clearInterval(iv);},50);'
    + '})();</scr' + 'ipt>'
    // light-theme was missing --surface-3 (elevated surface), leaving the account-widget wallet chip dark in light mode
    + '<style id="lx-themefix">html[data-theme="light"]{--surface-3:#ffffff}</style>'
    // The site tooltip renders ABOVE its trigger (bottom:calc(100% + 8px)). #themeToggle sits in the
    // header, so above is off the top of the viewport and all the reader sees is the arrow. The design
    // already ships a below variant as [data-tooltip-pos="below"], but setting that attribute means
    // editing the toggle's markup in every container; one rule here reaches all 30 pages that have it.
    // The arrow flips with it -- border-top drew it pointing down at a tooltip now underneath.
    + '<style id="lx-tiptheme">'
    + '#themeToggle[data-tooltip]::before{bottom:auto;top:calc(100% + 8px);transform:translateX(-50%) translateY(-2px)}'
    + '#themeToggle[data-tooltip]::after{bottom:auto;top:calc(100% + 2px);transform:translateX(-50%) translateY(-2px);'
    + 'border-top:0;border-bottom:5px solid var(--text)}'
    + '#themeToggle[data-tooltip]:hover::before,#themeToggle[data-tooltip]:hover::after,'
    + '#themeToggle[data-tooltip]:focus-visible::before,#themeToggle[data-tooltip]:focus-visible::after'
    + '{transform:translateX(-50%) translateY(0)}'
    + '</style>';
}

// Clean URLs put pages at depth (/trade/stellar/<ASSET>), where a relative "assets/x.png" resolves to
// /trade/stellar/assets/x.png and 404s. Every asset reference is therefore rooted at build time.
// A <base href="/"> would be one line, but it also rewrites every bare "#" anchor into a navigation
// to "/", and this design uses href="#" widely — so rewriting the references is the safe fix.
function rootRelative(html){
  return html
    .replace(/(\s(?:src|href|poster|data-src)=")assets\//g, '$1/assets/')
    .replace(/(\ssrcset=")assets\//g, '$1/assets/')
    .replace(/url\((['"]?)assets\//g, 'url($1/assets/');
}

// Rewrite literal href="lumoscore-x.html" to the clean url at build time. The runtime mapper already
// handles clicks, but a crawler never clicks — it reads hrefs. Only exact matches (quote immediately
// after .html) are touched, so the JS string concatenations that build "…?asset='+code" are left alone
// and handled at runtime instead.
function cleanLinks(html){
  const map = JSON.parse(cleanMapJson());
  return html.replace(/href="(lumoscore-[a-z0-9-]+)\.html"/g, (full, base) => {
    const key = base.replace(/-(dark|light|mobile)$/, '');
    const clean = map[key];
    return clean ? 'href="' + clean + '"' : full;
  });
}

// THE TOKEN REGISTRY, BAKED IN AT BUILD TIME.
//
// Every page resolved a LumosCore token's logo by FETCHING this same file at runtime, which meant the
// first paint had no URL yet and drew the letter avatar, then swapped it for the real logo a moment
// later. Two paints is one visible flash, on every page and every asset. Fetching earlier does not fix
// that -- only knowing the answer synchronously does.
//
// So it is emitted into <head>, before any data layer runs, exactly like window.__lxRoute. The runtime
// lookup becomes a property read and the avatar is never painted for a token we have.
//
// Read from assets/tokens/ (the source the build copies into dist/), so it is always whatever
// _tools/_launchicons.js last wrote. A missing or unreadable file yields {} and every page falls back to
// the behaviour it had before, rather than failing the build.
function tokenRegistry(){
  try{
    const raw = fs.readFileSync(path.join(__dirname, '..', 'assets', 'tokens', 'launchpad-icons.json'), 'utf8');
    const m = JSON.parse(raw);
    if(!m || typeof m !== 'object' || Array.isArray(m)) return {};
    const out = {};
    for(const k of Object.keys(m)){
      const v = m[k];
      const img = (v && typeof v === 'object') ? v.image : v;
      const name = (v && typeof v === 'object' && typeof v.name === 'string') ? v.name : '';
      // same-origin absolute path only -- the page interpolates this into url(), so a value naming
      // another host would let one bad write repoint every icon on the site
      if(typeof img === 'string' && img.charAt(0) === '/' && img.indexOf('//') !== 0) out[k] = { image: img, name: name };
      else if(name) out[k] = { image: '', name: name };
    }
    addCurated(out);
    return out;
  }catch(e){ const out = {}; try{ addCurated(out); }catch(_){} return out; }
}
// THE CURATED LOGOS WE ALREADY SHIP (assets/tokens/curated/CODE-ISSUER.png, written by _bridgelogos.js).
//
// RAZA 2026-09-20: "Where's VELO logo on Trade-Asset page". It was there -- about half a second late. Nothing in the
// page knew the asset, so it drew the initials avatar and asked the edge (/lxapi/assetlogo, ~500ms on that asset),
// then repainted. Measured on production: the letter first, the real logo after. Every curated asset has a logo file
// sitting in this build, so the page can know it on the FIRST paint instead, with no request at all -- which is what
// this registry is for. Only fills keys the launchpad file has not already claimed.
// A few curated assets ship their logo under their own name rather than as CODE-ISSUER.png, so the scan below never
// sees them (BLND was the one left drawing a letter). The map now lives in _namedlogos.js, SHARED with _ogcards.js,
// which needs the same answer when it picks a logo for the share card.
const { NAMED_LOGOS } = require('./_namedlogos.js');
function addCurated(out){
  for(const k of Object.keys(NAMED_LOGOS)){
    const p = NAMED_LOGOS[k];
    if(out[k] && out[k].image) continue;
    if(!fs.existsSync(path.join(__dirname, '..', p.replace(/^\//, '')))) continue;   // never name a file this build lacks
    out[k] = { image: p, name: (out[k] && out[k].name) || '' };
  }
  const dir = path.join(__dirname, '..', 'assets', 'tokens', 'curated');
  let files = []; try{ files = fs.readdirSync(dir); }catch(e){ return; }
  for(const f of files){
    const m = /^([A-Za-z0-9]{1,12})-(G[A-Z2-7]{55})\.png$/.exec(f);
    if(!m) continue;
    const k = m[1] + '-' + m[2];
    if(out[k] && out[k].image) continue;
    out[k] = { image: '/assets/tokens/curated/' + f, name: (out[k] && out[k].name) || '' };
  }
}
const TOKEN_REG_JSON = JSON.stringify(tokenRegistry());

function injectTokenRegistry(html){
  // Guard on the ASSIGNMENT, not the bare name: the data layers mention __lxTokenRegistry in their
  // comments, so a name test matched every page and silently skipped the injection entirely.
  if(html.indexOf('window.__lxTokenRegistry=') >= 0) return html;
  // Also seed window.__lxLogos, the shared cache every wallet icon path reads (lpIco, ilogo, actBg,
  // selectSendAsset, the harvesters). It lives in ITS OWN head script, deliberately: the first attempt
  // spliced this into _walletdata.js's own script string, and when the wallet then reported broken row
  // clicks and a dead kebab menu I could not clear my own change -- the My Assets table only renders for
  // a real account, so there was nothing local to click. Here it cannot interact with that script at all.
  // Seeds only empty slots, so a harvested per-issuer result still wins, and the wallet's own
  // "window.__lxLogos=window.__lxLogos||{}" preserves whatever is already here.
  const tag = '<script>window.__lxTokenRegistry=' + TOKEN_REG_JSON + ';'
    + '(function(){try{var R=window.__lxTokenRegistry,L=(window.__lxLogos=window.__lxLogos||{});'
    + 'for(var k in R){if(!Object.prototype.hasOwnProperty.call(R,k))continue;'
    + 'var d=k.indexOf("-");if(d<1)continue;var c=k.slice(0,d),u=R[k]&&R[k].image;'
    + 'if(typeof u==="string"&&u.charAt(0)==="/"&&u.indexOf("//")!==0&&!L[c])L[c]=u;}}catch(e){}})();'
    // Wallet: clicking a My Assets row, or View asset in its row menu, opens Trade-Asset.
    //
    // This lives in <head> rather than in _walletdata.js for a reason found the hard way: that script
    // returns early when no account is connected, so an IIFE placed inside it never executed and the
    // handler was silently absent. Function declarations hoist past that; statements do not. From here
    // it is attached before anything else runs and cannot be gated.
    //
    // Delegated, so it survives the table being re-rendered, and scoped to #assetsTable and .row-menu,
    // which exist only on the wallet page -- so it is inert everywhere else.
    + '(function(){if(document.__lxRowNav)return;document.__lxRowNav=1;'
    + 'function go(c,i){if(!c)return;window.location.href=(c==="XLM")?"lumoscore-dex.html":("lumoscore-dex-asset.html?asset="+encodeURIComponent(c)+(i?("-"+i):""));}'
    + 'document.addEventListener("click",function(e){'
    + 'if(!e.target||!e.target.closest)return;'
    + 'var mb=e.target.closest(".row-menu button");'
    + 'if(mb&&/view/i.test(mb.textContent||"")){var a=window.__lxActiveAsset||{};if(a.code){e.preventDefault();e.stopPropagation();go(a.code,a.iss);}return;}'
    // everything interactive keeps its own behaviour: Trade, Send, Trustline, the kebab, the issuer copy
    + 'if(e.target.closest("button,a,input,select,[class*=copy],[data-copy]"))return;'
    + 'var row=e.target.closest("#assetsTable tbody tr");if(!row)return;'
    + 'var ico=row.querySelector(".lx-aico");if(!ico)return;'
    + 'go(ico.getAttribute("data-lxc")||"",ico.getAttribute("data-lxi")||"");'
    + '},true);})();'
    + '</scr'+'ipt>'
    + '<style>#assetsTable tbody tr{cursor:pointer}</style>';
  const hi = html.indexOf('<head>');
  if(hi >= 0) return html.slice(0, hi + 6) + tag + html.slice(hi + 6);
  const he = html.indexOf('</head>');
  if(he >= 0) return html.slice(0, he) + tag + html.slice(he);
  return html;   // no head at all -> leave the page exactly as it was
}

// Resource hints, injected FIRST in <head> so the handshakes overlap the 234 KB of inline CSS that
// follows them rather than queueing behind it.
//
// MEASURED on production before adding these, not assumed. Handshake cost (DNS+TCP+TLS) to each
// origin, against when the page first actually contacts it on /trade/stellar/:asset:
//     horizon.stellar.org   592 ms handshake, first contacted at 1729 ms
//     api.stellar.expert     95 ms            first contacted at 1714 ms
//     api.coingecko.com      59 ms            first contacted at 1727 ms
// Horizon is the whole prize: 185 ms of TCP and 394 ms of TLS, paid serially at the exact moment the
// page is trying to fill in prices. Nothing touches it for the first 1.7 s, so a hint issued here has
// the socket open and idle long before it is needed.
//
// Checked against the build rather than guessed: horizon and stellar.expert are referenced by 96 of 96
// pages, coingecko by 92 -- so no page is warming an origin it never calls except four, which pay one
// idle socket. Only three preconnects: each holds a connection open, so warming everything is
// counterproductive. coingecko gets dns-prefetch, which is nearly free.
//
// ⚠ crossorigin ON THE FONT PRELOAD IS NOT OPTIONAL, even though the file is same-origin. Fonts are
// fetched in CORS mode, so a preload without it is treated as a DIFFERENT request than the one the
// stylesheet makes and the browser downloads the file TWICE -- slower than adding nothing at all.
// Verified after the change by counting font requests, not by reading the tag.
//
// The font is hankengrotesk-latin: used on 96 of 96 pages, currently requested at 1212 ms and landing
// at 1881 ms because it cannot start until the CSS that references it has parsed. font-display is
// swap, so text is never invisible -- what this removes is a second of fallback-font flash.
const HINTS =
    '<link rel="preconnect" href="https://horizon.stellar.org" crossorigin>'
  + '<link rel="preconnect" href="https://api.stellar.expert" crossorigin>'
// esm.sh is deliberately NOT preconnected despite being the third-busiest origin in the build. It is
// only contacted when someone connects a wallet, which is why it does not appear in the page-load
// timing above at all -- and a preconnected socket is dropped after ~10 s idle, so the hint would
// expire long before the click that needs it. Warming it would cost a connection and buy nothing.
  + '<link rel="dns-prefetch" href="https://api.coingecko.com">'
  + '<link rel="preload" as="font" type="font/woff2" crossorigin'
  + ' href="/assets/fonts/hankengrotesk-latin.woff2">';

function injectHints(html){
  if(html.indexOf('rel="preconnect"')>=0) return html;      // idempotent across rebuilds
  const hi = html.indexOf('<head>');
  if(hi >= 0) return html.slice(0, hi + 6) + HINTS + html.slice(hi + 6);
  const he = html.indexOf('</head>');
  if(he >= 0) return html.slice(0, he) + HINTS + html.slice(he);
  return html;   // no head at all -> leave the page exactly as it was
}

function injectRuntime(html, validArray){
  if(html.indexOf('window.__lxSite')>=0) return html;
  const rt = runtime(validArray);
  const bi = html.lastIndexOf('</body>');
  return bi>=0 ? html.slice(0,bi)+rt+html.slice(bi) : html+rt;
}

// "/" must BE the landing page, not a shim that bounces to /lumoscore-landing — otherwise the site's
// front door is a redirect, the clean url is pointless, and search engines index the wrong address.
// So index.html is a copy of the landing page itself, with one small script that swaps to the mobile
// build. That swap is still a redirect on phones; it goes away once device is resolved at the edge.
// No client-side device swap here any more: the edge picks desktop vs mobile from the User-Agent and
// serves both at the same url. A width-based redirect would undo that — a desktop window narrower than
// 760px would bounce to /lumoscore-landing-mobile, recreating the second url the whole design avoids.
function indexHtml(landingHtml){
  return landingHtml;
}

// The admin panel must never land in the public build.
//
// This is a static site: the server hands any file it holds to anyone who asks, and every admin page
// carries its logic in readable JavaScript. A password checked in that JavaScript is not a gate, and
// an unlinked URL is not a secret (history, referrers, crawlers). The only reliable protection for a
// static site is to NOT SHIP THE FILE. So the public build simply omits every lumoscore-admin-* page,
// and `--admin` writes them to a separate folder that is never the public root.
//
// Note this hides the PANEL, not the numbers: the fee collector's payment history is public on-chain
// and readable on stellar.expert by anyone. What is protected is the admin UI and its write actions.
const ADMIN_RE = /^lumoscore-admin-/;

// _authgate.js puts a "no wallet connected -> location.replace('lumoscore-landing.html')" guard in the
// head of every in-app page. That is correct for the public site and fatal for the admin one: the admin
// origin is a separate Pages project that contains ONLY admin pages, so there is no landing page to
// land on and every route 404s unless a wallet happens to be in that origin's localStorage. The admin
// panel is gated by Cloudflare Access instead, which authenticates before any HTML is served.
// _authgate.js no longer gates admin pages; this strips any guard already baked into the containers.
// Pages that are built by the design but must NOT ship. asset-overview duplicated Trade-asset — same
// price, holders, pools and trustlines, but read-only — so it was removed rather than maintained
// twice. Dropping the FILE (not just the route) is what makes that real: a stray link to
// lumoscore-asset-overview.html cannot quietly keep working. Everything pointing at it is redirected:
// the clean map and lxClean send it to /trade/stellar, legacyClean 301s the raw filename, and the
// middleware 301s /asset/stellar/<ASSET> for urls already published in the sitemap.
// admin-create-pool came with the design and was never wired: no submit handler, and nothing behind
// its Validate or Save-draft buttons. There is also nothing for it to do. Pools are not imported --
// lxapi/pools reads the network live from Horizon, so a pool appears because it exists on-chain --
// and creating one is an on-chain operation signed by a wallet, which is the public Pools section,
// not a panel with no signing key. Its fields were token fields anyway, duplicating the Assets page.
const DROPPED = new Set(['lumoscore-asset-overview', 'lumoscore-admin-create-pool']);
function isDropped(name){
  let b = name.replace(/\.html$/, '');
  let prev;
  do { prev = b; b = b.replace(/-(dark|light|mobile)$/, ''); } while (b !== prev);
  return DROPPED.has(b);
}

function stripAuthGate(h){
  return h.replace(/<script id="lx-authgate">[\s\S]*?<\/script>/g, '');
}

// Cloudflare Pages reads _headers from the deployed directory. Emitted by the build so a rebuild
// never silently drops them.
//
// X-Frame-Options DENY matters more than usual here: this app asks a wallet to sign transactions, and
// a framed signing prompt is a clickjacking target. Verified nothing in the build frames its own pages.
//
// THE CSP IS DELIBERATELY PARTIAL, and the earlier note here — "any useful policy would need
// 'unsafe-inline' and buy nothing" — was half right. It is true of script-src and style-src: the design
// carries hundreds of inline <script> and style attributes, and a script-src that has to allow
// 'unsafe-inline' protects almost nothing. It is NOT true of the four directives below, none of which
// has anything to do with inline code, so they are set and the rest are left off until that inline code
// is moved out.
//
//   base-uri 'self'     the one that actually matters. <base href="https://evil/"> re-points every
//                       root-relative URL on the page at another origin — including
//                       /assets/vendor/stellar-sdk-*.min.js, the library that builds transactions for
//                       signing. Self-hosting that file is only worth anything if the browser resolves
//                       it against OUR origin, and this is what guarantees that.
//   object-src 'none'   nothing in the build uses <object>, <embed> or a plugin. Checked.
//   frame-ancestors     backs X-Frame-Options DENY with the header modern browsers actually prefer.
//   form-action 'self'  the build contains no <form action> and creates none at runtime. Checked. So
//                       any form that appears is not ours, and cannot post anywhere.
//
// Each was verified against the built output before being added rather than assumed safe: zero forms,
// zero <object>/<embed>, zero real <base> elements (the three matches are inside a comment), and
// nothing framing our own pages.
const CSP = "base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'";

function headersFile(isAdmin){
  const common =
      '  X-Content-Type-Options: nosniff\n'
    + '  X-Frame-Options: DENY\n'
    + '  Content-Security-Policy: ' + CSP + '\n'
    + '  Referrer-Policy: strict-origin-when-cross-origin\n'
    // camera=(self), NOT camera=(). The empty allowlist disables the camera for every origin INCLUDING this one,
    // so the QR scanners on the bridge and the wallet could never open one: getUserMedia was rejected with
    // NotAllowedError however the reader answered the prompt, which is why RAZA saw "Camera permission was
    // declined" on a tablet where he had just accepted it (2026-09-21). (self) grants it to this origin only --
    // no third party and no iframe, which is what the empty list was protecting. Everything else stays off.
    + '  Permissions-Policy: camera=(self), microphone=(), geolocation=(), interest-cohort=()\n';
  if(isAdmin){
    // belt and braces: the admin site is behind Cloudflare Access, but if a policy is ever
    // misconfigured this at least keeps it out of search results.
    //
    // The public build tells browsers to revalidate HTML; the admin build said nothing, so pages were
    // cached at the browser's discretion. A rebuilt admin screen then kept showing the OLD one after a
    // deploy, which is indistinguishable from the deploy having failed and cost a round of debugging.
    // no-store rather than must-revalidate: this is a single-operator internal tool where being one
    // deploy behind is far more expensive than a re-fetch, and the pages carry account data anyway.
    return '/*\n' + common + '  X-Robots-Tag: noindex, nofollow, noarchive\n'
      + '\n/*.html\n  Cache-Control: no-store\n'
      + '\n/\n  Cache-Control: no-store\n';
  }
  return '/*\n' + common
    + '\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n'
    // The token-icon manifest lives under /assets/ but is the one file there that CHANGES: every new
    // launchpad logo rewrites it. Left immutable, a visitor who loaded it once keeps that copy for a
    // YEAR and never sees a logo added afterwards -- which is exactly what happened: four logos went
    // live, served 200, and still rendered as letter tiles because the browser never re-asked for the
    // index naming them. Cloudflare applies every matching rule and the LAST one wins, so this must
    // stay below /assets/*.
    + '\n/assets/tokens/launchpad-icons.json\n  Cache-Control: public, max-age=60, must-revalidate\n'
    + '\n/*.html\n  Cache-Control: public, max-age=0, must-revalidate\n';
}

// Without this, Cloudflare Pages falls back to index.html with a 200 for ANY unmatched path — so a
// mistyped or probed URL silently returns the landing page and looks like a hit. A real 404.html makes
// Pages answer with an actual 404, which is both correct and stops a prober from inferring anything.
// ---- clean URLs -------------------------------------------------------------------------------
// The public URL scheme. Left side is what visitors and search engines see; right side is the file
// that actually answers. Cloudflare Pages reads _redirects from the deployed directory; status 200
// means REWRITE (serve that file at this URL, address bar unchanged) rather than redirect.
//
// Ordering matters: Pages applies the FIRST matching rule, so more specific paths must come first.
// Placeholders (:name) match a single segment. Theme never appears in a URL — light and dark are the
// same page — and device is resolved server-side, not by a separate URL.
//
// THE THIRD FIELD marks a url that is not the page's primary address. Two values:
//
//   'alias' — a SECOND URL FOR THE SAME PAGE. It still serves (that is the entire point: a link
//             posted somewhere must keep working), but it stays out of the clean-URL map, out of the
//             sitemap, and its canonical points at the real one.
//   'hub'   — a NETWORK CHOOSER. Same file, genuinely different page: the bare path asks which chain
//             and /<thing>/stellar answers (see _tools/_lumosparent.js). It keeps its own canonical
//             and its own sitemap row, AND it is what the menu links to -- a signed-out visitor
//             picking "Cross-chain" must get the question, not be dropped onto the Stellar bridge.
//             runtime() upgrades the click to /<thing>/stellar when a wallet is already connected.
//
// An alias stays out of the clean map, the sitemap and legacyClean, and its canonical points at the
// real url. A hub is the opposite on every count except that it is still not an alias of anything.
//
// Without that flag the two derivations of "the url for this file" DISAGREED, which is what produced
// the duplicates. cleanMapJson takes the LAST matching route and legacyClean the FIRST, so
// lumoscore-bridge was /bridge to lxNavigate and /bridge/stellar to a location.href — and both urls
// shipped in the sitemap self-canonicalising, which is precisely the split the /docs comment further
// down describes. Four pages were in that state (bridge, rewards, lumos, faq) and adding bare /trade
// and /pools would have made six. One flag now decides it for every consumer.
//
// WHICH ONE IS THE ALIAS: the one the site does NOT already link. Every canonical below is the url
// that internal links and existing canonicals use today, so this consolidates the duplicates without
// moving a single page that search engines have already indexed.
const ROUTES = [
  // dynamic first: these carry an asset or pool identifier in the path
  ['/trade/stellar/:asset',            'lumoscore-dex-asset.html'],
  ['/trade/stellar',                   'lumoscore-dex.html'],
  ['/account/stellar/:address',        'lumoscore-account.html'],
  ['/pools/stellar/id/:pool',          'lumoscore-amm-pool.html'],   // fallback: id-only links
  ['/pools/stellar/:a/:b',             'lumoscore-amm-pool.html'],
  ['/pools/stellar',                   'lumoscore-amm.html'],
  // The bare paths are NETWORK CHOOSERS, the same pattern /lumos already uses: Stellar live, XRP
  // Ledger shown as Upcoming and not clickable, so the chooser never promotes a chain that is not
  // public. /trade and /pools 404d entirely until now.
  ['/trade',                           'lumoscore-dex.html',  'hub'],
  ['/pools',                           'lumoscore-amm.html',  'hub'],
  // NO /asset/stellar route. The asset-overview page was removed — it showed the same facts as
  // Trade-asset with no way to act on them. /asset/stellar/<ASSET> is now a permanent 301 to
  // /trade/stellar/<ASSET>, handled in the middleware so already-indexed urls keep their value.
  // launchpad flow: /launchpad/review must precede /launchpad
  ['/launchpad/review',                'lumoscore-launch-review.html'],
  ['/launchpad/confirm',               'lumoscore-launch-confirm.html'],
  ['/launchpad/stellar',               'lumoscore-launch-token.html'],
  // A CHOOSER, like /trade and /pools. It was the one product on the landing page whose card had
  // nowhere safe to point: the bare path served the Stellar launchpad behind the wallet gate, so a
  // signed-out visitor clicking it was bounced straight to "/".
  ['/launchpad',                       'lumoscore-launch-token.html', 'hub'],
  // flat pages
  ['/dashboard',                       'lumoscore-home.html'],
  // CHAIN-SCOPED ALIASES. The same page addressed by chain, so a promoted link names the network it is
  // about -- the scheme /trade/stellar already proved. The bare path stays as the chain-neutral form.
  ['/bridge/stellar',                  'lumoscore-bridge.html'],
  ['/bridge',                          'lumoscore-bridge.html', 'hub'],
  ['/wallet',                          'lumoscore-wallet.html'],
  ['/earnings',                        'lumoscore-wallet.html'],   // My Earnings (minters only): lx-earnings.js replaces the content
  ['/rewards/stellar',                 'lumoscore-rewards-dark.html'],   // only variant that exists
  ['/rewards',                         'lumoscore-rewards-dark.html', 'hub'],
  ['/lumos/stellar',                   'lumoscore-lumos-token.html'],
  ['/lumos',                           'lumoscore-lumos-token.html', 'hub'],
  ['/signin',                          'lumoscore-signin.html'],
  ['/mcp',                             'lumoscore-mcp.html'],
  ['/blog/:slug',                      'lumoscore-blog-post.html'],
  ['/blog',                            'lumoscore-blog.html'],
  ['/privacy',                         'lumoscore-privacy.html'],
  ['/terms',                           'lumoscore-terms.html'],
  ['/support',                         'lumoscore-support.html'],
  ['/whitepaper',                      'lumoscore-whitepaper.html'],
  ['/about',                           'lumoscore-about.html'],
  ['/list-your-token',                 'lumoscore-list-token.html'],
  // docs: each slug before the bare /docs, which serves the introduction
  ['/docs/introduction',                'lumoscore-docs-introduction.html'],
  ['/docs/connect-a-wallet',            'lumoscore-docs-connect-a-wallet.html'],
  ['/docs/fees',                        'lumoscore-docs-fees.html'],
  ['/docs/swaps',                       'lumoscore-docs-swaps.html'],
  ['/docs/limit-orders',                'lumoscore-docs-limit-orders.html'],
  ['/docs/liquidity-pools',             'lumoscore-docs-liquidity-pools.html'],
  ['/docs/cross-chain',                 'lumoscore-docs-cross-chain.html'],
  ['/docs/wallet',                      'lumoscore-docs-wallet.html'],
  ['/docs/trustlines',                  'lumoscore-docs-trustlines.html'],
  ['/docs/rewards',                     'lumoscore-docs-rewards.html'],
  ['/docs/launch-a-token',              'lumoscore-docs-launch-a-token.html'],
  ['/docs/asset-metadata',              'lumoscore-docs-asset-metadata.html'],
  ['/docs/verification',                'lumoscore-docs-verification.html'],
  ['/docs/curated-listing',             'lumoscore-docs-curated-listing.html'],
  ['/docs/security',                    'lumoscore-docs-security.html'],
  ['/docs/troubleshooting',             'lumoscore-docs-troubleshooting.html'],
  // /docs/faq is the ALIAS: the footer has always called it FAQs and every link the build rewrites
  // points at /faq, so /faq is the address and the docs-tree spelling defers to it.
  ['/docs/faq',                        'lumoscore-docs-faq.html', 'alias'],
  ['/docs',                            'lumoscore-docs-introduction.html', 'alias'],
  ['/faq',                             'lumoscore-docs-faq.html'],
];

// Case: fixed segments are lowercase, but an asset segment must keep its case — yUSDC and YUSDC are
// genuinely different assets on Stellar. Pages matches paths case-sensitively, so these redirects
// only forgive the fixed part.
// Wrong-but-published urls that must keep working. A link written once and posted somewhere
// cannot be edited later, so the site forgives the spelling rather than 404ing.
//   /blogs/... -- the plural. The Rewards page links this way, and the site only serves /blog/...
const ALIASES = [
  ['/blogs/*', '/blog/:splat'],
  ['/blogs',   '/blog'],

  // THE MCP SERVER HAS ONE URL, AND EVERY CHAIN-QUALIFIED FORM 301s TO IT.
  //
  // /mcp/xrpl, /mcp/near, /mcp/arc and /mcp/hedera were real pages from 2026-09-15 until 2026-11-15:
  // each fork served its own copy, from the days when a fork was deployed on its own and a bare /mcp
  // did not resolve there. RAZA 2026-11-15: "We never had network based page for mcp. its supposed to
  // be just one link for all networks. lumoscore.com/mcp (valid for all 3 networks and beyond)".
  //
  // IT LIVES HERE, NOT IN THE FORKS. Each fork has the same 301 in its own ALIASES, which is what a
  // fork deployed standalone needs — but the COMBINED site serves one root _redirects built from this
  // table, and the forks' alias tables are not merged into it. With the page routes removed and the
  // 301 only in the forks, all four urls went straight from 200 to 404 on the combined build.
  //
  // A splat, not four entries: it covers the three live networks "and beyond" without this line
  // needing an edit per chain, and it cannot shadow /mcp itself, which has no trailing segment.
  ['/mcp/*', '/mcp'],
];

// A WILDCARD DOES NOT MATCH THE BARE PATH, which is why /Trade and /Pools 404'd while /Trade/stellar
// redirected correctly. '/Trade/*' matches /Trade/<something> and nothing else, so the two shortest
// and most likely hand-typed forms of each were the only ones not forgiven. Both spellings are listed
// now; Pages applies the first match, and the bare entry cannot shadow the splat because the paths
// differ.
//
// The rest were simply never here. Measured against production on 2026-10-10: /About, /Blog, /Support,
// /Terms, /Privacy, /Docs and /FAQ all returned 404. These are exactly the urls a person capitalises
// by hand when writing a link in an email, a tweet or a directory listing -- the links nobody can go
// back and edit, which is the entire reason this table exists.
//
// Only the FIXED segments are forgiven. An asset segment keeps its case, because yUSDC and YUSDC are
// genuinely different assets on Stellar and folding them would resolve one to the other.
// PATHS THIS DOMAIN REALLY SERVED, UNDER NAMES THE SITE NO LONGER USES. Found 2026-11-04 by listing
// the Wayback CDX index for lumoscore.com and checking each archived path against production: 199
// were once live, 28 now 404. These five are the ones with a successor that genuinely covers the same
// thing, so they take a 301 and keep whatever authority they earned.
//
// Evidence, not guesswork -- that distinction matters here. A first pass GUESSED old shapes (/swap,
// /dex, /earn, /stake), found them all 404, and proved nothing: none had ever been published. Only
// the archive says what was actually live.
//
// /amm and /liquidity-farming/stellar are from this site; /privacy-policy, /terms-and-conditions and
// the whitepaper PDF are the older marketing site's names for pages that still exist. Each successor
// was confirmed 200 before being listed, because a 301 to a 404 is worse than the 404 it replaces.
//
// NOT here, deliberately: the four /launchpad/<asset> urls with truncated or corrupted issuers
// (…B6S-, …FHGMGo, POTATO-G…). The /launchpad/<ASSET-ISSUER> handler validates the asset shape, and
// a malformed id has no page to send anyone to.
const RETIRED_PATHS = [
  ['/privacy-policy',            '/privacy'],
  ['/terms-and-conditions',      '/terms'],
  ['/amm',                       '/pools'],
  ['/LumosDAOWhitepaper.pdf',    '/whitepaper'],
  ['/liquidity-farming/stellar', '/rewards/stellar'],
];

const CASE_FIXES = [
  ['/Trade/*', '/trade/:splat'], ['/Pools/*', '/pools/:splat'],
  ['/Trade',   '/trade'],   ['/Pools',   '/pools'],
  ['/Bridge',  '/bridge'], ['/Wallet', '/wallet'], ['/Rewards', '/rewards'],
  ['/MCP',     '/mcp'],    ['/Dashboard', '/dashboard'], ['/Launchpad', '/launchpad'],
  ['/About',   '/about'],  ['/Blog', '/blog'], ['/Blog/*', '/blog/:splat'],
  ['/Support', '/support'], ['/Terms', '/terms'], ['/Privacy', '/privacy'],
  ['/Docs',    '/docs'],   ['/Docs/*', '/docs/:splat'], ['/FAQ', '/faq'],
  ['/Whitepaper', '/whitepaper'], ['/Lumos', '/lumos'],
];

// PATHS THAT MOVED, AND MUST BEAT THE ROUTE TABLE.
//
// ORDER IS LOAD-BEARING. Pages reads _redirects top to bottom and takes the FIRST rule that matches,
// so a 301 for a path that ALSO matches a 200 rewrite only fires if it is emitted before it. These
// cannot live in ALIASES: that list is written after ROUTES, where `/blog/:slug -> /lumoscore-blog-post
// 200` would swallow the url first and the 301 would be dead text.
//
// /blog/new-to-wallets-a-beginner-s-guide-to-stellar-wallets was the wallets guide until 2026-11-15,
// when it was rewritten to cover every network and the slug stopped being true. RAZA: "also change the
// blog post url. it mentions stellar wallet". The old url is linked from the Connect Wallet modal in
// BOTH forks (_walletdocslink.js on Stellar, WALLET_GUIDE_URL in XRPL's connect.js), so it has to keep
// resolving — as a redirect, not as a second copy of the post.
const MOVED_PATHS = [
  ['/blog/new-to-wallets-a-beginner-s-guide-to-stellar-wallets',
   '/blog/new-to-wallets-a-beginner-s-guide-to-crypto-wallets'],
  // The NEAR launch post published with a slug that had been cut off mid-word at eighty characters
  // ("…defi-in-one-p"), because slugify() sliced the hyphenated title by character count. Both copies
  // of slugify now cut at a word instead, and the post was renamed to a short readable slug.
  //
  // The rename was done in KV BEFORE this redirect existed, and the old key was deliberately left in
  // place serving the same corrected article until it shipped: an article page reads blog:post:<slug>
  // directly without consulting the index, so the already-published url never 404'd. The old key was
  // deleted once this 301 was live on production -- leaving it would have served one article at two
  // urls forever.
  ['/blog/near-protocol-is-now-live-on-lumoscore-trade-bridge-launch-explore-defi-in-one-p',
   '/blog/near-protocol-is-now-live-on-lumoscore'],
];

function redirectsFile(){
  const L = [];
  L.push('# Clean URLs. 200 = rewrite (url stays put); 301 = permanent redirect.');
  L.push('# Generated by _tools/extract_site.js — edit the ROUTES table there, not this file.');
  L.push('');
  L.push('# moved urls — FIRST, so the route rewrites below cannot swallow them');
  for(const [from, to] of MOVED_PATHS) L.push(pad(from) + to + '  301');
  L.push('');
  // Target the EXTENSIONLESS path. Pages 308-redirects /foo.html -> /foo automatically, so rewriting
  // to "/x.html" makes it answer with that 308 instead of the page — every clean url returned 308
  // until this was changed.
  for(const [from, to] of ROUTES) L.push(pad(from) + '/' + to.replace(/\.html$/, '') + '  200');
  L.push('');
  L.push('# forgive capitalised entry points');
  for(const [from, to] of ALIASES) L.push(pad(from) + to + '  301');
  for(const [from, to] of CASE_FIXES) L.push(pad(from) + to + '  301');
  L.push('');
  L.push('# names this domain served before, pointed at what replaced them');
  for(const [from, to] of RETIRED_PATHS) L.push(pad(from) + to + '  301');
  L.push('');
  L.push('# the landing page IS the site root, so its old path must not be a second copy of it');
  L.push(pad('/lumoscore-landing') + '/  301');
  // Deliberately NO "legacy filename -> clean url" rules: nothing has ever been deployed, so there are
  // no old links in the wild, and such a rule collides with the rewrite above and loops.
  return L.join('\n') + '\n';
}
function pad(s){ return s + ' '.repeat(Math.max(1, 42 - s.length)); }

// ---- one URL per page, device resolved at the edge -----------------------------------------------
// Desktop and mobile are genuinely different markup here, but they must NOT be different urls: a link
// copied from a phone would carry the phone layout to a desktop, and search engines would see two
// urls serving one page. So the edge picks the variant from the User-Agent and the address bar never
// changes.
//
// Vary: User-Agent is mandatory, not optional. Without it Cloudflare caches whichever variant it saw
// first and serves it to everyone — the classic way this technique breaks.
//
// _routes.json keeps the cost at zero: only these paths invoke a Function. /assets/* and every other
// static file is served directly and never counts against the Functions quota.
// Static, indexable routes for sitemap.xml, derived from the SAME table the middleware routes on.
//
// EXCLUDED, and why:
//   * anything with a :param -- those urls are enumerated from live data instead (assets, pools and
//     blog posts), because a placeholder is not a url;
//   * /signin, and the launchpad's mid-flow steps, which are states rather than pages and would be
//     thin, duplicated entries;
//   * admin, which is not part of the public site at all.
// THE WALLET-GATED SURFACES MUST NOT BE LISTED, and until 2026-10-10 two of them were.
//
// /dashboard and /wallet carry lx-authgate, which is a CLIENT-SIDE guard: it reads localStorage and
// calls location.replace("/"). Googlebot has no localStorage and does not run that redirect, so it
// received HTTP 200 and the whole app shell -- 383KB of dashboard, 427KB of wallet -- while _seo.js
// stamped them "index, follow" and this list put them in the sitemap. We were actively submitting them.
//
// Nothing private leaked: every real balance is fetched at runtime from a connected wallet and a
// crawler has none, so what got indexed was app chrome plus placeholder figures. That is still wrong
// twice over. A gated app surface has no business in a search result, and a page titled "Dashboard --
// Your Stellar Portfolio" showing somebody else's placeholder dollar amounts is precisely the
// thin-content signal that costs a domain its quality score.
//
// _mc_engine.js:166 asserts the dashboard "is authgated, so it is never indexed or shared". That was
// the assumption; it was false in production. Three defences now, because one of them is a <meta> tag
// in a 400KB document and the other is a file nobody reads twice: this list, noindex in _seo.js, and
// an X-Robots-Tag response header in the middleware. The header is the one that holds if the markup
// changes shape.
//
// /launchpad is deliberately NOT here -- see PUBLIC_BASES in _authgate.js. It is a hub, it is now
// public, and ranking for "launch a token on Stellar" is the entire point of it.
const SITEMAP_SKIP = new Set([
  '/signin', '/launchpad/review', '/launchpad/confirm',
  '/dashboard', '/wallet', '/earnings',
]);

// RETIRED, INDEXED, AND WITH NOTHING TO REDIRECT TO. From the site:lumoscore.com results RAZA sent on
// 2026-10-10. /activity predates this codebase entirely -- it has never appeared in ROUTES and no
// container page has ever been named for it -- and what it showed now lives inside the dashboard and
// the wallet, both wallet-gated and noindexed. A 301 there would deliver a searcher to a page that
// bounces them to the home page.
//
// The other twenty urls in that message are NOT here: ten are the old /launchpad/<ASSET> scheme and
// get a 301 to the Trade-asset page that replaced them, and ten are deleted blog posts that the blog
// handler already answers 410 from the index. This list is only for pages with no answer at all.
// /nft joined on 2026-11-04 from the Wayback audit described at RETIRED_PATHS: it was live, and this
// build has no NFT surface at all, so there is nothing to point it at.
const GONE_PATHS = ['/activity', '/nft'];

// THE SAME ANSWER, FOR WHOLE FAMILIES OF URL. The audit turned up sixteen /user/profile/<mongo id>
// pages and the /_next/image optimizer -- proof this domain ran a DIFFERENT platform (Next.js, with
// user accounts) before this codebase. Enumerating sixteen ids would be pointless: the old site
// minted one per account and the archive only captured the ones it happened to crawl.
//
// Prefixes, and kept TIGHT on purpose. '/user/' would read as more thorough and would be a trap: a
// GONE prefix is checked before route matching, so it would silently shadow any real /user/... route
// added later. '/user/profile/' is what the evidence shows and cannot collide with anything.
// Nothing in this build serves '/_next/'.
const GONE_PREFIXES = ['/user/profile/', '/_next/'];

// RETIRED POSTS THAT A LIVE POST REPLACED. A 301 keeps whatever authority these earned; the 410 they
// answered before discarded it. Only where the successor genuinely covers the same subject — Google
// treats a redirect to something unrelated as a soft 404, which is worse than the honest 410.
//
// The three introducing-* slugs are the same table _rewardslinks.js uses for the Rewards page's "Read
// the announcement" links, so a programme's announcement and its link resolve to one post. Two of them
// were in the site:lumoscore.com list RAZA sent; the third is the same retired scheme and is included
// because Google holds what it crawled, not what gets reported.
//
// WHAT IS DELIBERATELY NOT HERE, and stays 410: the Stellar burn statement, the April distribution and
// "big reward for LUMOS holders on XRPL" are dated announcements with no standing replacement, and
// "private mode" describes a feature that does not exist in the build at all — checked, the string
// appears nowhere. Pointing any of those at today's rewards or trading pages would be inventing a
// successor.
//
// One leaves the blog on purpose: the fragmentation post argued the thesis the whitepaper argues, and
// /whitepaper is the page that still makes it.
const LEGACY_POSTS = {
  '/blog/ecosystem-lp-rewards-faqs': '/blog/lumoscore-ecosystem-liquidity-rewards',
  '/blog/introducing-ecosystem-lp-rewards-for-lumos': '/blog/lumoscore-ecosystem-liquidity-rewards',
  '/blog/introducing-whale-holder-rewards-for-lumos': '/blog/lumos-whale-holder-rewards-programme',
  '/blog/introducing-native-lp-rewards-for-lumos': '/blog/earn-lumos-every-15-days-how-lumoscore-lp-rewards-work',
  '/blog/how-the-lumoscore-cross-chain-bridge-works-xrpl-stellar': '/blog/cross-chain-swaps-on-lumoscore-connect-stellar-across-52-networks',
  '/blog/lumoscore-cuts-trading-fees-to-05-0-fee-option-for-holders': '/blog/lumoscore-trading-fees-trade-at-0-2-or-unlock-0-1-with-250k-lumos',
  '/blog/the-biggest-problem-in-blockchain-fragmentation-and-how-lumoscore-plans-to-solve-it': '/whitepaper',
};
// A few pages deserve a stronger signal than the default.
const SITEMAP_WEIGHT = {
  '/': ['1.0', 'daily'],
  '/trade/stellar': ['0.9', 'daily'],
  '/pools/stellar': ['0.9', 'daily'],
  '/blog': ['0.9', 'daily'],
  '/docs': ['0.8', 'weekly'],
  '/whitepaper': ['0.8', 'monthly'],
  '/faq': ['0.7', 'monthly'],
  '/about': ['0.6', 'monthly'],
  // An issuer looking for "list token on Stellar" is exactly who this page is for, so it is not a
  // default-weight page.
  '/list-your-token': ['0.7', 'monthly'],
  '/lumos': ['0.8', 'weekly'],
  '/bridge': ['0.8', 'weekly'],
  '/launchpad': ['0.8', 'weekly'],
  '/privacy': ['0.3', 'yearly'],
  '/terms': ['0.3', 'yearly'],
};
function sitemapRoutesJs(routePairs){
  const seen = new Set();
  const rows = [];
  for (const [urlPattern, , , alias] of routePairs){
    if (urlPattern.indexOf(':') >= 0) continue;          // dynamic: listed from live data instead
    if (SITEMAP_SKIP.has(urlPattern)) continue;
    // An alias is the SAME PAGE at a second url. Listing both submitted two identical documents and
    // asked Google to pick -- the dedupe here was keyed on the url, which is unique by construction,
    // so it never removed anything and /docs and /docs/faq shipped as pairs. The flag is what
    // actually makes "one page, one row" true.
    //
    // A HUB IS NOT AN ALIAS and stays listed: /trade asks which network and /trade/stellar answers,
    // so they are two pages that happen to share a file, and both are worth finding.
    if (alias === 'alias') continue;
    if (seen.has(urlPattern)) continue;
    seen.add(urlPattern);
    const w = SITEMAP_WEIGHT[urlPattern] || ['0.6', 'weekly'];
    rows.push([urlPattern, w[0], w[1]]);
  }
  return '// GENERATED by extract_site.js — do not edit.\n'
    + '// Static indexable routes, derived from the route table so a new page cannot be forgotten.\n'
    + 'export const SITEMAP_ROUTES = ' + JSON.stringify(rows, null, 2) + ';\n';
}

// A TABLET THAT ASKED FOR THE DESKTOP SITE STILL WANTS THE MOBILE BUILD ("I want to keep it like on mobile
// on tablet too", RAZA 2026-09-21). The edge decides from the user agent and client hints, but Chrome's
// "Desktop site" rewrites the first and a browser may strip the second -- and then a tablet lands on the
// desktop build, where the recent-transactions table and the landing page are laid out for a screen it does
// not have. The PAGE can tell what the edge could not: a coarse pointer that cannot hover is a touch screen,
// not a laptop with a touchscreen (those keep a fine pointer and hover through their trackpad). It records
// that in a cookie the middleware reads and reloads once. The url never changes, so this does not bring back
// the second address for the same page that the design removed on purpose.
// Only desktop pages carry it, so the reload lands on a page without it and cannot loop; the cookie is also
// checked first, so a route with no mobile build settles after one pass. lxdev=d is the way back to desktop.
// THE WAY BACK OUT, and it has to be on EVERY page including the mobile build.
//
// RAZA, on a desktop: "WTF is my desktop showing the like this. also when i check on my other google
// profile, its showing fine." A cookie is per-profile, which is exactly the shape of that report -- and
// the cookie below lasts a YEAR. Once it is set wrongly there was nothing on the site that could unset
// it: the only script that touched it lived on desktop pages, and a stuck visitor never sees one. The
// answer was "clear your cookies", which is not an answer.
//
// ?lxdev=d pins the desktop build, ?lxdev=m pins mobile, ?lxdev=0 forgets the preference and lets
// detection run again. The parameter is stripped with replaceState so it never enters history and
// cannot be shared by accident.
function deviceEscapeJs(){
  return '<script id="lx-devesc">(function(){try{'
    + 'var m=/[?&]lxdev=(d|m|0)(?:&|$)/.exec(location.search||"");if(!m)return;'
    + 'if(m[1]==="0")document.cookie="lxdev=;path=/;max-age=0;samesite=lax";'
    + 'else document.cookie="lxdev="+m[1]+";path=/;max-age=31536000;samesite=lax";'
    + 'var q=(location.search||"").replace(/([?&])lxdev=(?:d|m|0)(&|$)/,"$1").replace(/[?&]$/,"");'
    + 'location.replace(location.pathname+(q&&q!=="?"?q:"")+location.hash);'
    + '}catch(_){}})();<' + '/script>';
}
function deviceSwapJs(){
  return '<script id="lx-devswap">(function(){try{'
    + 'if(/(?:^|; )lxdev=/.test(document.cookie||""))return;'
    + 'var coarse=false,hover=true;'
    + 'try{coarse=window.matchMedia("(pointer:coarse)").matches;}catch(_){}'
    + 'try{hover=window.matchMedia("(hover:hover)").matches;}catch(_){}'
    + 'if(!coarse||hover)return;'
    // A TOUCH SCREEN, not a touch-capable laptop: some Windows machines report a coarse pointer with no
    // hover while a mouse is idle, and that is not a reason to hand them a phone layout for a year.
    + 'if(!(navigator.maxTouchPoints>1))return;'
    // SCREEN WIDTH, NOT WINDOW WIDTH. This read min(innerWidth, screen.width), so a desktop browser
    // snapped to half a wide monitor measured under 1280 and pinned itself to the mobile build -- for a
    // year, on that profile, with no way back. The window can be any size; the SCREEN is what says
    // whether this is a tablet.
    + 'var w=(window.screen&&window.screen.width)||9999;'
    + 'if(w>1280)return;'
    + 'document.cookie="lxdev=m;path=/;max-age=31536000;samesite=lax";'
    + 'location.reload();'
    + '}catch(_){}})();<' + '/script>';
}
function injectDeviceSwap(html, name){
  const i = html.indexOf('</head>');
  if (i < 0) return html;
  // The escape goes on every build. A visitor pinned to mobile only ever loads mobile pages, so an
  // escape that lives on desktop pages is an escape they can never reach.
  if (html.indexOf('id="lx-devesc"') < 0) html = html.slice(0, i) + deviceEscapeJs() + html.slice(i);
  if (/-mobile\.html$/.test(name)) return html;          // already the build it would switch to
  if (html.indexOf('id="lx-devswap"') >= 0) return html; // idempotent
  const j = html.indexOf('</head>');
  return j < 0 ? html : html.slice(0, j) + deviceSwapJs() + html.slice(j);
}

// alias url -> the url that page actually lives at, derived from the route table's alias flag so a new
// alias cannot be added without its canonical following. Keyed on the file (theme suffix stripped),
// because that is what makes two urls the same page.
function canonOfJson(routePairs){
  const home = {};                                        // file -> the page's real url
  for (const [u, f, , flag] of routePairs){
    if (flag || u.indexOf(':') >= 0) continue;
    const b = f.replace(/-(dark|light|mobile)$/, '');
    if (!(b in home)) home[b] = u;
  }
  const m = {};
  // ONLY an alias gets a canonical pointing elsewhere. A hub is its own page -- pointing /trade at
  // /trade/stellar would ask search engines to drop the chooser, which is the page we want strangers
  // to land on.
  for (const [u, f, , flag] of routePairs){
    if (flag !== 'alias' || u.indexOf(':') >= 0) continue;
    const c = home[f.replace(/-(dark|light|mobile)$/, '')];
    if (c && c !== u) m[u] = c;
  }
  return JSON.stringify(m);
}

function middlewareJs(routePairs, mobileFiles, chainAlt, poolPairs){
  return `// GENERATED by _tools/extract_site.js — edit the ROUTES table there, not this file.
// Our own xrp-ledger.toml, read for an XRPL token's name and description — see the call site.
import { xrplAssetMeta } from './.well-known/xrp-ledger.toml.js';
// Our own stellar.toml, for the assets it describes — see the call site.
import { stellarAssetMeta } from './.well-known/stellar.toml.js';
// Blog bodies carry links whose href is a pool ADDRESS rather than a url — see _lib/bloglinks.js.
// The same repair runs in /lxapi/blog, because this page is rendered TWICE: here for a crawler, and
// again by the client from that endpoint. Repairing only one of them would be undone by the other.
import { repairBlogLinks } from '../_lib/bloglinks.js';
const MOBILE = /Android|iPhone|iPod|IEMobile|BlackBerry|Opera Mini|Mobile Safari|Windows Phone/i;
// [urlPattern, desktopFile, mobileFile|null] — "/" names both explicitly because its desktop file is
// index (fetching /lumoscore-landing would hit the 301 back to "/" and loop).
const ROUTES = ${JSON.stringify(routePairs, null, 2)};
const HAS_MOBILE = new Set(${JSON.stringify(mobileFiles)});
// What WE show as an asset's home domain, keyed CODE|ISSUER. Embedded from lib.js so this middleware
// and the six client layers that already carry the same map cannot drift apart. See assetFacts().
const DDOM = ${JSON.stringify(DOMAIN_DISPLAY)};
// Paths that existed once, are indexed, and have no successor to redirect to. Answered 410 so Google
// retires them instead of re-asking — see the note at the use site. Keep this short: anything with a
// real successor belongs in a 301, not here.
const GONE_PATHS = ${JSON.stringify(GONE_PATHS)};
// Whole families that are gone: the previous platform's /user/profile/<id> pages and its Next.js
// image optimizer. Checked as prefixes because the ids were minted per account and cannot be listed.
const GONE_PREFIXES = ${JSON.stringify(GONE_PREFIXES)};
// Retired post slug -> the live page that replaced it. 301, so the authority survives the rename.
const LEGACY_POSTS = ${JSON.stringify(LEGACY_POSTS)};
// CHAIN-AWARE PAGES: a Stellar page file -> the same page in another chain's build.
//
// The authgated surfaces (dashboard, wallet, launchpad) are ONE url each on a multi-chain deployment,
// serving whichever network the reader is connected to. They are never indexed -- the gate bounces
// anyone without a wallet -- so a second url per chain would only ever be a second private link to the
// same screen, and RAZA's point stands: there is nothing for /dashboard/xrpl to be good for.
//
// Empty on a single-chain build, which is what this generator produces; the combine step fills it in
// when it assembles a deployment that actually has a second chain.
const CHAIN_ALT = ${JSON.stringify(chainAlt || {})};
// AMM ACCOUNT -> THE PAIR IT HOLDS, for the /pools/<chain>/id/<account> title. See poolIdSeo below
// for why this is a baked table and not a lookup: an AMM's pair never changes, so a table can be
// incomplete but not wrong, while a lookup would cost a subrequest on every render.
//
// Empty on a single-chain build, exactly like CHAIN_ALT above; the combine step fills it from the
// XRPL build's _tools/poolpairs.generated.json when it assembles a deployment that has a second
// chain. An account that is not in here keeps the account-named title, which is what every pool had
// before this existed.
const POOL_PAIRS = ${JSON.stringify(poolPairs || {})};

// The combined site's XRPL paths, which match() cannot answer for: they are the other repo's build,
// reached through _redirects rewrites rather than through the ROUTES table above. Generated from the
// same table _mergexrpl.js writes those rewrites from (_tools/_xrplroutes.js), so the two cannot
// drift. Compiled ONCE here rather than per request -- there is a 10ms CPU budget on this plan.
const XRPL_PAGE = ${JSON.stringify(XRPL_PATTERNS)}.map(function (s) { return new RegExp(s); });
function isXrplPage(pathname){
  const p = pathname.length > 1 ? pathname.replace(/\\/+$/, '') : pathname;
  for (const r of XRPL_PAGE) if (r.test(p)) return true;
  return false;
}

function match(pathname){
  const segs = pathname.replace(/^\\/+|\\/+$/g, '').split('/').filter(Boolean);
  for (const r of ROUTES){
    const p = r[0].replace(/^\\/+|\\/+$/g, '').split('/').filter(Boolean);
    if (p.length !== segs.length) continue;
    let ok = true;
    for (let i = 0; i < p.length; i++){
      if (p[i].startsWith(':')) continue;
      if (p[i] !== segs[i]) { ok = false; break; }
    }
    // strip a theme suffix before deriving the mobile name: /rewards is served by
    // lumoscore-rewards-dark, whose mobile build is lumoscore-rewards-mobile — NOT
    // lumoscore-rewards-dark-mobile, which does not exist.
    if (ok) return { desktop: r[1], mobile: r[2] || (r[1].replace(/-(dark|light)$/, '') + '-mobile') };
  }
  return null;
}

// ---- per-page SEO, injected at the edge ---------------------------------------------------------
// /trade/stellar/<ASSET> is ONE file serving hundreds of assets, so without this every asset page
// ships an identical title and description — duplicate content on exactly the pages that could rank.
// Crawlers that do not run JavaScript (GPTBot, ClaudeBot, PerplexityBot) see only what arrives in the
// HTML, so the runtime title the page sets for itself is invisible to them. Injecting here fixes both.
//
// The host comes from the request, so no domain is hardcoded anywhere.
const SEO_CACHE_TTL = 300;

// The site's ONE canonical origin. Every canonical/og:url points here regardless of which host served
// the request, so the *.pages.dev preview url cannot compete with the real domain in search results.
const PRIMARY_ORIGIN = 'https://lumoscore.com';

function esc(s){return (String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')).split(String.fromCharCode(39)).join("&#39;");}
function fmtUsd(n){
  if (n == null || !isFinite(n)) return null;
  if (n >= 1000) return '$' + Math.round(n).toLocaleString('en-US');
  // toPrecision(3) goes exponential below about 1e-6, so a genuinely cheap token shipped its price
  // into the search result as "$7.72e-7" -- which reads as a bug to a person and is not a number a
  // language model restates cleanly. Plenty of Stellar assets sit down there.
  //
  // Zero and negative are guarded before the log, which would otherwise be -Infinity and ask toFixed
  // for 100 decimals -- that trimmed back to a bare "$0." once the zeros were stripped.
  if (!(n > 0)) return null;
  if (n < 0.0001) {
    const places = Math.min(100, Math.max(4, 2 - Math.floor(Math.log10(n))));
    return '$' + Number(n).toFixed(places).replace(/0+$/, '').replace(/\\.$/, '');
  }
  return '$' + Number(n).toFixed(n < 1 ? 4 : 2);
}

async function assetFacts(assetId){
  try {
    const r = await fetch(
      'https://api.stellar.expert/explorer/public/asset?search=' + encodeURIComponent(assetId) + '&limit=5',
      { cf: { cacheTtlByStatus: { '200-299': SEO_CACHE_TTL, '300-399': 0, '400-599': 0 }, cacheEverything: true } });
    if (!r.ok) return null;
    const d = await r.json();
    const recs = (d && d._embedded && d._embedded.records) || [];
    const m = recs.filter(x => String(x.asset || '').indexOf(assetId) === 0)[0];
    if (!m) return null;
    const toml = m.tomlInfo || m.toml_info || {};
    return {
      code: assetId.split('-')[0],
      price: +m.price || null,
      // stellar.expert returns {total, authorized, funded}; this read [0], which is undefined on an
      // object, so it reported 0 for every asset. Both shapes read — see _searchassets.js, fixed earlier
      // for the same upstream change.
      trustlines: (function (t) { return !t ? 0 : (t.total != null ? +t.total || 0 : +t[0] || 0); })(m.trustlines),
      // THE DISPLAY DOMAIN WINS OVER THE CHAIN'S (RAZA 2026-10-20, on the LUMOS trade page: "in
      // actuality the homedomain is lumosdao.io but we're showing lumoscore.com" -- "just rewrite the
      // text").
      //
      // stellar.expert reports the issuer's on-chain home_domain, and for LUMOS that is lumosdao.io:
      // confirmed against Horizon, so it is not an upstream error and nothing here is being corrected.
      // It is the pre-rename domain, and changing it on chain would mean re-issuing the asset. lib.js
      // has carried a DOMAIN_DISPLAY override for exactly this since the rename, and the six client
      // layers all apply it -- which is why the issuer chip in the page header already reads
      // lumoscore.com.
      //
      // THIS middleware was the one surface that did not, and it is the one that writes the body facts
      // sentence ("It is issued by ...") and the a.website anchor. So a reader saw lumoscore.com beside
      // the issuer and lumosdao.io one line below it, on the same page. Same asset, same page, two
      // domains. The override belongs at the source, here, so every consumer downstream agrees.
      //
      // Display only. Nothing is written to the ledger and neither stellar.toml is touched: both
      // lumoscore.com and lumosdao.io publish a [[CURRENCIES]] block for this exact issuer, so the
      // domain shown is one that genuinely documents the asset, and an explorer still reports the
      // chain's own value.
      domain: DDOM[assetId.indexOf('-') < 0 ? assetId
        : assetId.slice(0, assetId.indexOf('-')) + '|' + assetId.slice(assetId.indexOf('-') + 1)]
        || m.domain || '',
      image: toml.image || '',
      name: toml.name || '',
      desc: String(toml.desc || toml.description || '').slice(0, 400),
    };
  } catch (e) { return null; }
}

// THE CHAIN IS PART OF THE ANSWER (RAZA 2026-10-06: "sweep the wrong-chain titles across all XRPL
// pages"). On the combined deployment this one middleware serves both builds, and every title it
// composed said "on Stellar" — so /trade/xrpl/PHNIX-… arrived titled "PHNIX price, pools and holders
// on Stellar", in the browser tab and, worse, in the HTML a crawler reads.
//
// Named rather than guessed: 'stellar' is the default, so every existing Stellar url produces the same
// bytes it did before and this is additive for that build.
const NET_NAME = { stellar: 'Stellar', xrpl: 'the XRP Ledger' };
// THE SAME NAME WITHOUT THE ARTICLE, for titles only. A <title> is cut around 60 characters and
// "the XRP Ledger" spends four of them on a word that carries no search value; a sentence in a meta
// description has room for it and reads badly without it, so both forms exist rather than one
// compromise. Measured: every XRPL asset title ran 61-62 characters with the article and fits without.
const NET_NAME_SHORT = { stellar: 'Stellar', xrpl: 'XRP Ledger' };
const NET_NATIVE = { stellar: 'XLM', xrpl: 'XRP' };
function netName(c){ return NET_NAME[c] || NET_NAME.stellar; }
function netNameShort(c){ return NET_NAME_SHORT[c] || NET_NAME_SHORT.stellar; }
function netNative(c){ return NET_NATIVE[c] || NET_NATIVE.stellar; }

function assetSeo(f, assetId, chain){
  // NO BACKTICKS IN THIS COMMENT. This function is emitted through a template literal, so one here
  // closes the string and the build dies with "SyntaxError: Unexpected identifier" pointing at the
  // comment rather than at the cause. Writing this note cost exactly that.
  //
  // THE TERNARY TRUSTED f TO CARRY A CODE, AND ONLY STELLAR'S DOES. "f ? f.code : ..." reads its
  // fallback as "no facts at all", but the two facts sources have different shapes: assetFacts()
  // sets code, while xrplAssetMeta() returns {name, desc, image} and never did. So for an XRPL
  // asset f was truthy with f.code undefined, the fallback was skipped, and the page published
  // "undefined price, pools and holders on XRP Ledger" -- in the title, the description, og:title,
  // og:description, twitter:title, twitter:description, og:image:alt and lx-seo-desc. Eight places,
  // one missing property.
  //
  // IT HIT ONLY THE ASSETS WE DOCUMENT, which is why it survived: xrplAssetMeta() returns null for
  // an issuer that is not in our toml, so every uncurated XRPL token took the fallback and looked
  // right. Measured on the live build -- SOLO and CSC correct, LUMOS "undefined". The better we
  // describe a token, the worse its title was.
  //
  // "||" rather than a longer ternary because an empty code is as useless as a missing one, and this
  // is byte-identical for Stellar: assetFacts() always sets code to assetId.split("-")[0], the very
  // value on the right.
  const code = (f && f.code) || assetId.split('-')[0];
  const net = netName(chain);
  const bits = [];
  const px = f && fmtUsd(f.price);
  if (px) bits.push('Price ' + px);
  if (f && f.trustlines) bits.push(f.trustlines.toLocaleString('en-US') + ' trustlines');
  if (f && f.domain) bits.push('issued by ' + f.domain);
  const facts = bits.length ? bits.join(' · ') + '. ' : '';
  return {
    title: code + ' price, pools and holders on ' + netNameShort(chain) + ' | LumosCore',
    // Search results truncate around 160 characters and the FACTS are the half worth showing, so
    // the boilerplate tail is trimmed rather than the price and trustline count.
    //
    // THE TAIL IS ALSO THE FLOOR. The facts prefix is empty whenever stellar.expert has no price or trustline
    // count for an asset, and the old boilerplate then left the whole description at 82-105
    // characters -- measured on a live Stellar asset and a live XRPL one. Naming what the page
    // actually holds costs nothing when the facts ARE present (the slice trims this end anyway) and
    // lifts the no-facts case over 120.
    desc: (facts + code + ' price, liquidity pools, top holders and recent trades on ' + net
      + '. Buy and sell non-custodially from your own wallet.').slice(0, 158),
    image: (f && f.image) || '',
  };
}

function poolSeo(a, b, img, chain){
  const nat = netNative(chain);
  const A = a === 'native' ? nat : a.split('-')[0];
  const B = b === 'native' ? nat : b.split('-')[0];
  const net = netName(chain);
  return {
    title: A + ' / ' + B + ' liquidity pool on ' + net + ' | LumosCore',
    desc: 'Reserves, total value locked, 24h volume and fees for the ' + A + ' / ' + B
      + ' liquidity pool on ' + net + '. Add or withdraw liquidity from your own wallet.',
    image: img || '',
  };
}

// A POOL NAMED BY ITS OWN ID IS NOT A PAIR. /pools/<chain>/id/<account> was being read by the pair
// rule — segs[2] and segs[3] are "id" and the account — so it published, literally, "id /
// rPivZEebGS9XSLKZbrR4Yqc8t97A4GR3wH liquidity pool on Stellar". Both chains serve this url shape and
// both had it.
//
// The id is shortened the way the page itself prints it, which also keeps each pool's title distinct:
// one shared title across every pool url is the duplicate-content problem this whole layer exists to
// avoid.
//
// THE PAIR IS NAMED WHEN WE KNOW IT, AND THE ACCOUNT WHEN WE DO NOT. This used to read "the pair is
// not named because the edge does not know it without a lookup, and a title that guesses is worse
// than one that is merely general" -- which is right about guessing and is answered by knowing in
// advance rather than by looking up. POOL_PAIRS is built at build time, and it is safe to bake for
// one specific reason: AN AMM ACCOUNT'S PAIR NEVER CHANGES. An AMM is created for one asset pair and
// its pseudo-account exists to hold that pair; nothing repoints an existing AMM at other assets. So
// the table can be incomplete, and an account missing from it falls through to exactly the title it
// had before -- but an entry in it cannot have gone stale.
//
// The format matches poolSeo() above character for character, so the two url shapes for the same
// pool do not describe it differently.
function poolIdSeo(id, chain){
  const net = netName(chain);
  const short = id.length > 12 ? id.slice(0, 6) + '…' + id.slice(-4) : id;
  const pair = POOL_PAIRS[id];
  if (pair) {
    return {
      title: pair + ' liquidity pool on ' + net + ' | LumosCore',
      desc: 'Reserves, total value locked, 24h volume and fees for the ' + pair
        + ' liquidity pool on ' + net + '. Add or withdraw liquidity from your own wallet.',
      image: '',
    };
  }
  return {
    title: 'Liquidity pool ' + short + ' on ' + net + ' | LumosCore',
    desc: 'Reserves, total value locked, 24h volume and fees for ' + net + ' liquidity pool '
      + short + '. Add or withdraw liquidity from your own wallet.',
    image: '',
  };
}

// A purpose-built card is landscape; an asset's toml logo is a small square (SHX's is 128x128).
// Declaring a square as a large-image card is why scrapers dropped it and used the favicon instead.
// ---- og:image dimensions -------------------------------------------------------------------------
// Read from the image's own header, cached in KV, and emitted only when both values are real. See the
// note in the commit: none is always preferable to wrong.
const DIM_KEY = 'imgdim:';
const DIM_TTL = 60 * 60 * 24 * 365;

// Only our own uploaded media. A foreign URL is never fetched and never measured.
function mediaIdOf(u){
  try {
    // Our origin and our media endpoint, or nothing. The id pattern alone also matches a cover
    // pointing at another host, and learnImgDims would then go and fetch it.
    if (String(u || '').indexOf(PRIMARY_ORIGIN + '/lxapi/media?') !== 0) return '';
    const m = /[?&]id=([0-9a-f]{32}\\.[a-z0-9]{2,5})/i.exec(String(u || ''));
    return m ? m[1].toLowerCase() : '';
  } catch (e) { return ''; }
}

// Header-only parsers. Anything unrecognised returns null rather than a guess.
function parseImgDims(b){
  try {
    if (!b || b.length < 24) return null;
    const be16 = (i) => (b[i] << 8) | b[i + 1];
    const be32 = (i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
    const le16 = (i) => b[i] | (b[i + 1] << 8);
    // PNG: IHDR is always the first chunk
    if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
      return { w: be32(16), h: be32(20) };
    }
    // GIF87a / GIF89a
    if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) {
      return { w: le16(6), h: le16(8) };
    }
    // WebP: RIFF....WEBP
    if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
        b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) {
      const c = String.fromCharCode(b[12], b[13], b[14], b[15]);
      if (c === 'VP8X') return { w: (b[24] | (b[25] << 8) | (b[26] << 16)) + 1,
                                 h: (b[27] | (b[28] << 8) | (b[29] << 16)) + 1 };
      if (c === 'VP8 ') return { w: le16(26) & 0x3fff, h: le16(28) & 0x3fff };
      return null;                                   // VP8L and friends: not worth a fragile parser
    }
    // JPEG: walk the segments to the first start-of-frame
    if (b[0] === 0xff && b[1] === 0xd8) {
      let i = 2;
      while (i + 9 < b.length) {
        if (b[i] !== 0xff) { i++; continue; }
        const m = b[i + 1];
        if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
        const len = be16(i + 2);
        if (len < 2) return null;
        const isSOF = (m >= 0xc0 && m <= 0xcf) && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;
        if (isSOF) return { h: be16(i + 5), w: be16(i + 7) };
        i += 2 + len;
      }
      return null;                                    // header not inside the range we fetched
    }
    return null;
  } catch (e) { return null; }
}

// What we already know. One cheap get; never fetches, never blocks on anything.
async function imgDims(env, url){
  try {
    const kv = env && env.CONTENT_KV; if (!kv) return null;
    const id = mediaIdOf(url); if (!id) return null;
    const d = await kv.get(DIM_KEY + id, 'json');
    if (!d) return null;
    const w = +d.w, h = +d.h;
    return (w > 0 && h > 0 && w < 100000 && h < 100000) ? { w, h } : null;
  } catch (e) { return null; }
}

// Learn them for next time. waitUntil only -- this must never be awaited on the response path.
async function learnImgDims(env, url){
  try {
    const kv = env && env.CONTENT_KV; if (!kv) return;
    const id = mediaIdOf(url); if (!id) return;
    if (await kv.get(DIM_KEY + id, 'json')) return;   // already known
    const r = await fetch(url, { headers: { range: 'bytes=0-65535' }, cf: { cacheTtlByStatus: { '200-299': 300, '300-399': 0, '400-599': 0 } } });
    if (!r.ok && r.status !== 206) return;
    const d = parseImgDims(new Uint8Array(await r.arrayBuffer()));
    if (!d || !(d.w > 0) || !(d.h > 0)) return;
    await kv.put(DIM_KEY + id, JSON.stringify({ w: d.w, h: d.h }), { expirationTtl: DIM_TTL });
  } catch (e) { /* a missing dimension costs nothing; a thrown one would cost the page */ }
}
// Both of our own 1200x630 cards: the per-asset one built on demand by /lxapi/ogcard, and the
// per-section ones _tools/_ogsection.js draws into assets/og/s/ at build time. Recognising a card
// is what earns it the large Twitter layout and lets the dimensions be stated as the constants they
// are, rather than measured.
function isCardImage(u){
  const s = String(u || '');
  return s.indexOf('/lxapi/ogcard') >= 0 || s.indexOf('/lxapi/ogpool') >= 0
    || s.indexOf('/lxapi/ogxrpl') >= 0 || s.indexOf('/assets/og/s/') >= 0;
}

// One pool's card. Every pool is pointed at the endpoint, which serves the drawn card for the top
// hundred on that chain and the chain's pools card for the rest -- so the list of which hundred were
// drawn stays a property of the build instead of something to keep in step here too.
function poolCardFor(chain, id){
  if (!id) return '';
  return PRIMARY_ORIGIN + '/lxapi/ogpool?p=' + (chain === 'xrpl' ? 'xrpl' : 'stellar') + '-' + encodeURIComponent(id);
}

// The one XRPL asset with a card of its own; see the asset branch for why it is the only one.
const XRPL_LUMOS = 'LUMOS-rsPqeamjpr3Bxu4LhtCgvJEAQusYRRg6Ha';

// Section routes that have a card drawn for them. Keyed on the canonical path. Only the image is
// taken from here: the title and description are already correct in the built page, and copying
// them into the edge would be two places to keep in step for no gain.
const SECTION_CARD = {
  '/trade': 'trade',
  '/trade/stellar': 'trade-stellar',
  '/trade/xrpl': 'trade-xrpl',
  '/pools': 'pools',
  '/pools/stellar': 'pools-stellar',
  '/pools/xrpl': 'pools-xrpl',
  '/bridge': 'bridge',
  '/bridge/stellar': 'bridge-stellar',
  '/bridge/xrpl': 'bridge-xrpl',
  '/lumos': 'lumos',
  '/lumos/stellar': 'lumos-stellar',
  '/lumos/xrpl': 'lumos-xrpl',
  '/rewards': 'rewards',
  '/rewards/stellar': 'rewards-stellar',
  '/rewards/xrpl': 'rewards-xrpl',
  '/whitepaper': 'whitepaper',
  '/list-your-token': 'list-your-token',
  // 2026-11-26: new cards -- these used to fall back to the general one.
  '/launchpad': 'launchpad',
  '/launchpad/stellar': 'launchpad-stellar',
  '/launchpad/xrpl': 'launchpad-xrpl',
  '/about': 'about',
  '/mcp': 'mcp',
  // 2026-11-27 card audit
  '/support': 'support',
  '/privacy': 'privacy',
  '/terms': 'terms',
  '/list-your-token/xrpl': 'list-your-token-xrpl',
  '/list-your-token/near': 'list-your-token-near',
};

// The card for everything with no better answer: the docs, the legal pages, the footer links, a
// blog post published without a cover. It names the product and the two chains and claims nothing
// else, because it has to stay true of every page that falls back to it.
const GENERAL_CARD = '/assets/og/s/general.png';

// Two whole sections share a card rather than each page being listed: all 17 docs pages are docs,
// and a blog post published without a cover is still the blog. Matched on the prefix so a page added
// to either tomorrow inherits the right card instead of dropping to the general one.
function fallbackCard(p){
  // /faq is here because it is a docs page that does not look like one from its path: CANON_OF
  // rewrites /docs/faq to /faq, so the prefix alone misses it. ("/docs" canonicalises to
  // "/docs/introduction", which the prefix still catches.) Caught by checking the built output
  // rather than the rule -- it was the one page of seventeen serving the general card.
  if (p === '/faq') return '/assets/og/s/docs.png';
  if (p === '/docs' || p.indexOf('/docs/') === 0) return '/assets/og/s/docs.png';
  if (p === '/blog' || p.indexOf('/blog/') === 0) return '/assets/og/s/blog.png';
  // A public wallet page: one card per network, never the address (2026-11-27 card audit).
  if (p.indexOf('/account/stellar/') === 0) return '/assets/og/s/account-stellar.png';
  if (p.indexOf('/account/xrpl/') === 0) return '/assets/og/s/account-xrpl.png';
  if (p.indexOf('/account/near/') === 0) return '/assets/og/s/account-near.png';
  return GENERAL_CARD;
}

// A 1200x630 card: the asset's logo padded onto the brand background. Built through Cloudflare's
// resizing, whose source must be on this zone -- hence /lxapi/logoimg re-serving foreign logos.
// One plain URL. The 1200x630 padding happens inside the endpoint, so nothing is nested here.
function cardFor(assetId){
  if (!assetId) return '';
  return PRIMARY_ORIGIN + '/lxapi/ogcard?asset=' + encodeURIComponent(assetId);
}

// The logo an admin uploaded for an asset, which the issuer's toml knows nothing about.
async function adminImage(env, assetId){
  try {
    const kv = env && env.CONTENT_KV;
    if (!kv || !assetId) return '';
    const ov = await kv.get('asset:' + assetId, 'json');
    return (ov && ov.image) || '';
  } catch (e) { return ''; }
}
// og:image is fetched by a scraper with no page context, so a relative path is useless to it.
function absUrl(u){
  const v = String(u || '');
  if (!v) return '';
  if (v.indexOf('//') === 0) return 'https:' + v;
  if (v.indexOf('/') === 0) return PRIMARY_ORIGIN + v;
  return v;
}

// A published post, read from the same KV the blog itself reads. Unpublished or missing returns null
// so the page keeps its template SEO rather than advertising something that is not there.
async function blogPost(env, slug){
  try {
    const kv = env && env.CONTENT_KV;
    if (!kv || !slug) return null;
    const p = await kv.get('blog:post:' + slug, 'json');
    if (!p || p.published === false) return null;
    return p;
  } catch (e) { return null; }
}

// THE SAME READ, BUT ABLE TO SAY WHY IT FOUND NOTHING -- which blogPost above cannot, and that is the
// whole reason this exists.
//
// /blog/<any-slug-at-all> answered HTTP 200. Measured on production: a deleted-looking slug returned a
// 420KB page titled "LumosCore Blog", stamped index/follow, CANONICALISING TO ITSELF, carrying a
// description left over from an unrelated post about liquidity pools. That is a soft 404, and a soft
// 404 is the one thing Google will never drop, because 200 means the page is fine. Every deleted post,
// every renamed slug (editing a title rewrites it) and every typo became a permanent indexable page
// in an unbounded url space. This is the likeliest source of the stale results RAZA found with
// site:lumoscore.com, and unlike a real 404 it could not expire.
//
// blogPost returns null for FIVE different situations: no KV binding, no slug, no record, an
// unpublished record, and a thrown error. Refusing the page on null would therefore mean that one KV
// wobble 404s all twelve real posts -- strictly worse than the bug being fixed, and the same trap the
// asset-id note further down refuses to walk into. So this reports the DECISION separately:
//
//   decided:true  the read came back and there is genuinely no record at this slug -> safe to refuse
//   decided:false we could not tell (no binding, or the read threw) -> serve the page, as before
//
// Only the no-record case is decided. A record that exists but is not yet live is NOT decided: it is
// early, not dead, and 410 GONE would be a lie about a post that is going to appear.
//
// LIVENESS IS published AND publishAt, the same test blogIndex() below and the public endpoint in
// lxapi/blog.js both apply. It used to be published alone here, and that asymmetry was the bug: a
// post scheduled for next week was correctly withheld from the index and from the API, and then had
// its title, description and cover injected into the page at its own direct url the moment somebody
// guessed or was told the slug. An embargoed announcement is usually embargoed because of its
// HEADLINE, which is exactly the part this leaked. The body was never injected server-side, so that
// much was never exposed.
//
// The old comment justified leaving scheduled posts open by saying refusing them "could break an
// admin preview". There is no admin preview: the editor loads posts through /lxapi/blog?all=1 on the
// admin origin and never visits the public url. The justification was hypothetical and the hole was
// real. If a preview is ever built, it belongs on an authenticated path, not on the public page.
async function blogLookup(env, slug){
  const kv = env && env.CONTENT_KV;
  if (!kv || !slug) return { post: null, decided: false };
  try {
    const p = await kv.get('blog:post:' + slug, 'json');
    if (p) {
      const live = p.published && (!p.publishAt || p.publishAt <= Date.now());
      return { post: live ? p : null, decided: false };
    }
    return { post: null, decided: true };
  } catch (e) { return { post: null, decided: false }; }
}
// The index, for the same reason the post body is read: /blog ships an empty grid that the browser
// fills, so a crawler saw an index of nothing -- 24 links, not one of them to a post. The four posts
// are in sitemap.xml so they are discoverable, but a sitemap conveys existence and nothing else: no
// internal links means no authority flowing to them and no topical context, on exactly the pages the
// backlink campaign is meant to lift.
//
// Same filter the public endpoint applies, so a scheduled post is not linked before it is live.
async function blogIndex(env){
  try {
    const kv = env && env.CONTENT_KV;
    if (!kv) return [];
    const idx = (await kv.get('blog:index', 'json')) || [];
    const now = Date.now();
    return idx.filter((p) => p && p.published && (!p.publishAt || p.publishAt <= now));
  } catch (e) { return []; }
}
// Whitespace, built without a backslash: this whole function lives inside a template literal, where a
// backslash is eaten on the way out. Writing /BACKSLASH-s+/g here produced /s+/g, which matched the
// letter s and quietly deleted every one of them from the description.
const WS_RE = new RegExp('[' + String.fromCharCode(32, 9, 10, 13) + ']+', 'g');

// The excerpt if the author wrote one, otherwise the opening of the body with its markup removed.
function blogDesc(p){
  const ex = String((p && p.excerpt) || '').trim();
  if (ex) return ex.slice(0, 300);
  const body = String((p && p.body) || '')
    .replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/gi, ' ').replace(WS_RE, ' ').trim();
  return body.slice(0, 155) + (body.length > 155 ? '…' : '');
}
function blogSeo(p, origin){
  // The stored title already ends in "| LumosCore" on existing posts, so it is not appended twice.
  const t = String((p && p.title) || '').trim();
  // THE BRAND IS DROPPED WHEN IT WOULD PUSH THE TITLE PAST GOOGLE'S CUT, rather than appended
  // unconditionally. Measured 2026-10-10: eight of the twelve posts served titles of 65-89
  // characters, every one of them an authored title that was already long plus these twelve.
  //
  // The suffix is the part worth losing. A truncated title loses its END, so appending the brand to a
  // 66-character headline does not add the brand -- it spends the ellipsis on it and cuts the
  // headline instead. Google also shows the site name beside a result on its own now, so the suffix
  // earns little even when it does fit.
  //
  // POST TITLES THEMSELVES ARE NOT TOUCHED. They are editorial copy written in the admin panel, and
  // four of them exceed 60 characters on their own; shortening those is RAZA's call, not a build
  // step's. This only stops the build making them longer.
  const suffixed = t + ' | LumosCore';
  const title = t.toLowerCase().replace(WS_RE, ' ').trim().endsWith('lumoscore')
    ? t : (suffixed.length <= 60 ? suffixed : t);
  const cover = String((p && p.cover) || '');
  return {
    title,
    desc: blogDesc(p),
    image: cover ? (cover.indexOf('/') === 0 ? origin + cover : cover) : '',
    // A post cover is a wide editorial image, so it earns the large card. isCardImage() only
    // recognises our generated /lxapi/ogcard, which a cover is not.
    largeCard: !!cover,
    post: p,
  };
}

// The network choosers. A hub and its Stellar page SHARE A FILE and differ only by what the head
// gate shows, so to a crawler that does not run JavaScript they would otherwise be the same document
// down to the title -- the duplicate-pair problem the alias flag exists to prevent, reintroduced at
// five new urls. These give each hub its own title and description at the edge.
// A HUB AND ITS NETWORK PAGES WERE THE SAME DOCUMENT, measured 2026-10-27 on production: the served
// text of /trade and /trade/stellar was 97.9% identical and the ONLY difference in the whole page was
// the <title>. /launchpad vs /launchpad/stellar, 97.2%, same story.
//
// One file serves both, and the switch is a CSS class (lx-lp-on) that JavaScript adds to <html> after
// load -- so a crawler fetching either url receives the same bytes. Google keeps one of a duplicate
// pair and drops the other, which is exactly what RAZA was looking at: /trade indexed,
// /trade/stellar and /trade/xrpl not.
//
// The same lesson as [[lumoscore-flash-pattern]]: a JS switch cannot separate two urls that ship the
// same markup. It has to be done in the bytes, which is what the hub/net branches below do.
//
// h1 and intro ride in this table beside title and desc on purpose. The four of them are one piece of
// copy about one page, and splitting them across _seo.js, _lumosparent.js and the page's own markup is
// how /pools/xrpl ended up telling readers about "Stellar's on-chain AMM pools".
const HUB_SEO = {
  '/trade': {
    // NEAR added 2026-11-14. The hub had offered a NEAR card since NEAR trading went live, while its
    // own title, description and intro still named two networks -- and the description closed by
    // counting them, which made it a literal miscount of the cards directly beneath it.
    //
    // The old phrasing is deliberately NOT quoted here. A verification pass grepping the built
    // middleware for it found a hit and reported the change unshipped: the generated file inlines
    // this block, comments included, so a comment that quotes the string it removed is a gate
    // matching its own text ([[walletdata-is-frozen-on-46-pages]]).
    title: 'Trade Crypto from 0.1% Fees — Swap and Limit Orders',
    desc: 'Swap any asset and place limit orders for as low as 0.1% per trade on a non-custodial, multi-network DEX. Choose a network to see its markets.',
    h1: 'Trade on LumosCore',
    intro: 'Swap assets and place limit orders for as low as 0.1% per trade. Choose a network to see its markets.',
  },
  '/pools': {
    title: 'Liquidity Pools — Manage Your Liquidity',
    desc: 'Add, remove and manage your liquidity positions. Choose a network to see its pools, total value locked, 24h volume and your own positions.',
    h1: 'Liquidity Pools',
    intro: 'Add, remove and manage your liquidity. Choose a network to see its pools.',
  },
  '/bridge': {
    title: 'Bridge assets with LumosCore — Choose a network',
    desc: 'Move assets from one network to another, from your own wallet. Choose the network you are bridging from to see its routes.',
    h1: 'Bridge Assets',
    intro: 'Move assets from one network to another. Choose the network you are bridging from.',
  },
  '/rewards': {
    title: 'LUMOS Rewards — Choose a network',
    desc: 'Liquidity and holder rewards, paid out each round. Choose a network to see its reward pools, the current round and what your position has earned.',
    h1: 'LUMOS Rewards',
    intro: 'Liquidity and holder rewards, paid out each round. Choose a network to see its reward pools and what your position has earned.',
  },
  '/lumos': {
    title: 'LUMOS token — Price, Pools and Holders',
    desc: 'LumosCore’s native token. Holding 250,000 LUMOS lowers your trading fee to 0.1%. Choose a network to see its price, pools and holders.',
    h1: 'LUMOS',
    intro: 'LumosCore’s native token. Holding 250,000 LUMOS lowers your trading fee to 0.1%. Choose a network to see its price, pools and holders.',
  },
  // MISSING UNTIL 2026-10-10, WHICH MADE TWO URLS SHARE ONE TITLE. /launchpad became a chooser the
  // same day but never got an entry here, so seoFor() did not recognise it as a hub and it fell
  // through to the launchpad FORM's baked title -- byte-identical to /launchpad/stellar's. Two urls
  // we want ranking separately were telling Google they were the same page.
  //
  // It looked right in a browser, which is how it survived: the chooser script sets document.title
  // client-side from the HUBS table in _lumosparent.js. A crawler reading the served HTML saw the
  // duplicate, and that is the copy that counts. Found by auditing titles with Googlebot's user agent
  // rather than by looking at the tab.
  '/launchpad': {
    // NEAR added 2026-11-14. The flat $25 is the same on NEAR — RAZA, asked directly: "its $25 on
    // NEAR too". Worth having asked rather than extended by symmetry: a price in a <title> that the
    // checkout does not honour is the one copy error a reader can act on.
    title: 'Launch a Token for $25 — No Code, Pool Included',
    desc: 'Launch a token for a flat $25, first liquidity pool included. Set the name, supply and logo, then mint from your own wallet. Choose a network to start.',
    h1: 'Launch a Token',
    intro: 'Issue your own token and open its first liquidity pool for a flat $25. No code, and no contract to deploy.',
  },
};

// ---- the network pages under each hub ----------------------------------------------------------
//
// Twelve urls that have never been indexed. Before this they inherited whatever the shared file
// happened to bake, which is how BOTH /pools urls came to carry the h1 "Automated Market Maker" and
// BOTH /rewards urls "LUMOS Rewards" -- a duplicate title and a duplicate heading on the pair of
// pages we most want told apart.
//
// Every number here was read off the live page or the code that computes it, not remembered:
//   0.2% / 0.1% at 250,000 LUMOS   _feerate.js (0.002 / 0.001), and the live copy on both chains
//   $25 flat                       the cost panel on BOTH launchpads: $5 token + $10 liquidity
//                                  + $10 pool and network, paid in XLM on Stellar and XRP on XRPL
//   0.30% Stellar AMM pool fee     protocol-fixed, see the SEO note in memory
// No figure goes in the Rewards copy: the two chains show different per-round numbers and none of
// them is a stable claim.
//
// h1 is HTML, because the design accents one word of it -- <em> in the DEX hero, <span class="hl">
// on the launchpad. Writing it as plain text here would quietly strip the accent colour.
const NET_SEO = {
  '/trade/stellar': {
    title: 'Trade Stellar Assets — from 0.1% fees',
    desc: 'Trade Stellar assets for as low as 0.1% per trade. Discover every asset on the Stellar network, swap at the best available rate, or place a limit order. Non-custodial.',
    h1: 'Trade <em>Stellar</em> Assets',
    intro: 'Trade any Stellar asset for as low as 0.1% per trade. Market swaps and limit orders, routed across the Stellar DEX order book and its AMM pools.',
  },
  '/trade/xrpl': {
    title: 'Trade XRP Ledger Assets — from 0.1% fees',
    desc: 'Trade XRP Ledger assets for as low as 0.1% per trade. Discover every token on the XRP Ledger, swap at the best available rate, or place a limit order. Non-custodial.',
    h1: 'Trade <em>XRP Ledger</em> Assets',
    intro: 'Trade any XRP Ledger asset for as low as 0.1% per trade. Market swaps and limit orders, placed straight on the ledger’s own order book.',
  },
  '/pools/stellar': {
    title: 'Stellar Liquidity Pools — TVL, Volume and Fees',
    desc: 'Add, remove and manage your liquidity in Stellar AMM pools. See each pool’s value locked, 24h volume and your own positions.',
    h1: '<em>Stellar</em> Liquidity Pools',
    intro: 'Add, remove and manage your liquidity in Stellar’s on-chain AMM pools.',
  },
  '/pools/xrpl': {
    title: 'XRP Ledger Liquidity Pools — TVL, Volume, Fees',
    desc: 'Add, remove and manage your liquidity in XRP Ledger AMM pools. See each pool’s value locked, 24h volume and your own positions.',
    h1: '<em>XRP Ledger</em> Liquidity Pools',
    // The line this replaces read "Stellar's on-chain AMM pools" ON THE XRPL PAGE -- wrong-chain copy
    // inherited with the markup, exactly the shape [[lumoscore-xrpl-wrong-chain-copy]] records.
    intro: 'Add, remove and manage your liquidity in the XRP Ledger’s native AMM pools.',
  },
  '/launchpad/stellar': {
    title: 'Launch a Token on Stellar for $25',
    desc: 'Launch a token on Stellar for a flat $25 in XLM, first liquidity pool included. Set the name, ticker, supply and logo, then mint straight from your wallet.',
    h1: 'Launch a Token on <span class="hl">Stellar</span>',
    // Keeps the How it works link: it is the only way into that dialog from this header. The dialog
    // it refers to did not exist until 2026-11-01 (_launchhiw.js) -- the link shipped as href="#" and
    // did nothing on either chain, which is what RAZA reported. data-lxlhiw is what that layer binds
    // to; the layer also falls back to matching the link's text, so a stale edge cannot kill it again.
    intro: 'Issue a Stellar asset for a flat $25 in XLM, with its first liquidity pool included. <a class="ui-link" href="#" data-lxlhiw>How it works</a>.',
  },
  '/launchpad/xrpl': {
    title: 'Launch a Token on the XRP Ledger for $25',
    desc: 'Launch a token on the XRP Ledger for a flat $25 in XRP, first liquidity pool included. Set the name, supply and metadata, then mint straight from your wallet.',
    h1: 'Launch a Token on <span class="hl">XRP Ledger</span>',
    // Same hook as the Stellar line above. BOTH launchpad urls are served by THIS middleware on the
    // combined deploy, so this one table is the only place either link is injected -- but the DIALOG
    // behind it is per-chain: the fork's _xrplaunchhiw.js puts its own lx-lhiw on its own launch-token
    // pages (injected, not inherited -- its frozen Stellar base predates _launchhiw.js), so an XRP
    // Ledger launcher is told about twelve transactions and two blackholed accounts rather than about
    // XLM, trustlines and Stellar's protocol-fixed 0.30%.
    intro: 'Issue a token on the XRP Ledger for a flat $25 in XRP, with its first liquidity pool included. <a class="ui-link" href="#" data-lxlhiw>How it works</a>.',
  },
  '/bridge/stellar': {
    title: 'Bridge Assets to 52 Chains from Stellar',
    desc: 'Bridge USDC with Circle CCTP, USDT0 with LayerZero, or swap into XRP, Bitcoin, Solana and other major assets with NEAR Intents — all from a Stellar wallet.',
    h1: 'Bridge from Stellar',
    intro: 'Bridge USDC with Circle CCTP, USDT0 with LayerZero, or swap into XRP, Bitcoin, Solana and other major assets with NEAR Intents.',
  },
  '/bridge/xrpl': {
    title: 'Bridge XRP to 39 Networks from the XRP Ledger',
    desc: 'Bridge XRP to thirty-nine networks with NEAR Intents or THORChain, or move an Axelar ITS token to its home chain — all from an XRP Ledger wallet.',
    h1: 'Bridge from the XRP Ledger',
    intro: 'Bridge XRP to thirty-nine networks with NEAR Intents or THORChain, or move an Axelar ITS token to its home chain.',
  },
  '/rewards/stellar': {
    title: 'LUMOS Rewards on Stellar — LP and Holders',
    desc: 'Three reward programs on Stellar, paid out automatically on the 1st and 15th of every month. Provide liquidity or hold LUMOS to take a share of each round.',
    h1: 'LUMOS Rewards on Stellar',
    intro: 'Three reward programs on Stellar, paid out automatically on the 1st and 15th of every month.',
  },
  '/rewards/xrpl': {
    title: 'LUMOS Rewards on the XRP Ledger',
    desc: 'Three reward programs on the XRP Ledger, paid out automatically on the 1st and 15th of every month. Provide liquidity or hold LUMOS to take a share of each round.',
    h1: 'LUMOS Rewards on the XRP Ledger',
    intro: 'Three reward programs on the XRP Ledger, paid out automatically on the 1st and 15th of every month.',
  },
  // The LUMOS pages keep their own h1: it is a token identity block carrying the ticker pill, not a
  // page heading, and rewriting it would read as a mistake rather than a fix. The line under it is
  // already chain-specific, so only the fee tier is added.
  '/lumos/stellar': {
    title: 'LUMOS on Stellar — Price, Supply and Utility',
    desc: 'LUMOS is LumosCore’s native token on Stellar. Holding 250,000 LUMOS lowers your trading fee to 0.1%. See its price, liquidity pools, holders and supply.',
    h1: '',
    intro: 'Native utility token · live on Stellar · 250,000 LUMOS lowers your trading fee to 0.1%',
  },
  '/lumos/xrpl': {
    title: 'LUMOS on the XRP Ledger — Price and Pools',
    desc: 'LUMOS is LumosCore’s native token on the XRP Ledger. Holding 250,000 LUMOS lowers your trading fee to 0.1%. See its price, liquidity pools, holders and supply.',
    h1: '',
    intro: 'Native utility token · live on the XRP Ledger · 250,000 LUMOS lowers your trading fee to 0.1%',
  },
};

// Where each section keeps its heading and the line under it. Keyed by SECTION, because the two
// CHAINS share the markup -- but the two DEVICES do not, which is the part that nearly shipped
// half-done.
//
// THE PHONE IS A DIFFERENT FILE. Desktop and mobile are separate builds and the middleware picks one
// by user agent, so a selector that matches on a laptop can quietly match nothing on a phone. Checked
// by fetching all eighteen urls a second time with an iPhone agent, which is the only way to see it:
// the first pass left /trade/stellar reading "Explore the Stellar DEX" and BOTH /pools urls reading
// "Automated Market Maker" on phones, while every desktop page was already correct.
//
// Both sets are registered for every section. HTMLRewriter simply never fires a selector that does
// not match, so the desktop pair is inert on a phone and the phone pair inert on a laptop; no page
// has both, which was checked rather than assumed.
const NET_SEL = {
  '/trade':     { h1: ['section.dex-hero h1', 'h1.page-title'],    sub: ['.dex-hero-sub', 'p.page-subtitle'] },
  '/pools':     { h1: ['section.dex-hero h1', 'h1.page-title'],    sub: ['.dex-hero-sub', 'p.page-subtitle'] },
  '/launchpad': { h1: ['section.page-header h1', 'h1.page-title'], sub: ['section.page-header p', 'p.page-sub'] },
  // These three use one structure on both devices, confirmed on the phone fetch.
  '/bridge':    { h1: ['section.br-hero h1'],                      sub: ['section.br-hero .sub'] },
  '/rewards':   { h1: ['.rwpage .head h1'],                        sub: ['.rwpage .head .sub'] },
  // .lh-desc on its own for the phone, which has no .lumos-id wrapper. One match per page on both
  // devices, counted -- so the bare class cannot reach anything else.
  '/lumos':     { h1: ['.lumos-id h1'],                            sub: ['.lh-desc'] },
};

// A PATH SEGMENT IS ENCODED; AN ASSET ID IS NOT. A ticker may contain characters a url has to
// escape, and nine of the XRPL assets in the sitemap start with a dollar sign. Taking segs[2] raw
// published a title reading "%24FLIPPY price, pools and holders on the XRP Ledger", and sent
// "/lxapi/ogxrpl?a=%2524FLIPPY-..." for the card, because encodeURIComponent ran over an already
// encoded string. Decoding once here fixes both, and is the point where every id enters.
//
// Malformed input keeps its original form rather than throwing, which is the same choice
// malformedId() makes just below for the same reason: a bad percent sequence is a 404 to answer, not
// an exception to raise inside the SEO layer.
function decSeg(x){
  try { return decodeURIComponent(x); } catch (e) { return x; }
}

function seoFor(pathname){
  const segs = pathname.split('/').filter(Boolean);
  // segs[1] names the chain on every parameterised route — /trade/<chain>/<asset>,
  // /pools/<chain>/<a>/<b>, /pools/<chain>/id/<account>. Anything that is not 'xrpl' is Stellar, so
  // every url this build already served keeps its exact wording.
  const chain = segs[1] === 'xrpl' ? 'xrpl' : 'stellar';
  if ((segs[0] === 'trade' || segs[0] === 'asset') && segs[2]) return { kind: 'asset', id: decSeg(segs[2]), chain };
  // Before the pair rule, or "id" becomes the first asset of the pair.
  if (segs[0] === 'pools' && segs[2] === 'id' && segs[3]) return { kind: 'poolid', id: decSeg(segs[3]), chain };
  if (segs[0] === 'pools' && segs[2] && segs[3]) return { kind: 'pool', a: decSeg(segs[2]), b: decSeg(segs[3]), chain };
  if (segs[0] === 'blog' && segs[1]) return { kind: 'blog', slug: decSeg(segs[1]) };
  // exactly one segment, so /trade is the hub and /trade/stellar is not
  if (segs.length === 1 && HUB_SEO['/' + segs[0]]) return { kind: 'hub', id: '/' + segs[0] };
  // ...and exactly two, which is the network page under it. Below the asset and pool rules above, so
  // /trade/stellar/<ASSET> and /pools/stellar/<a>/<b> still reach their own branches first -- those
  // need a third segment, so they cannot collide, but the order says so rather than relying on it.
  if (segs.length === 2 && NET_SEO['/' + segs[0] + '/' + segs[1]]) {
    return { kind: 'net', id: '/' + segs[0] + '/' + segs[1], section: '/' + segs[0] };
  }
  return null;
}

// Replaces an element's text. Used on the asset identity block, whose shipped markup is the design's
// USDC sample: without this, every asset page tells a non-rendering crawler it is USD Coin.
// NOTE the property is v, not text: naming it "text" shadows the text() handler HTMLRewriter calls
// on this same object, which is exactly how this threw Error 1101 on every asset page.
//
// mode 'inner' replaces the element's contents outright — correct where the element holds only text.
// mode 'text' rewrites text nodes only, leaving child elements alone; a.website holds an SVG icon
// beside the domain and would lose it otherwise.
class TextSetter {
  constructor(v, mode, mark){
    this.v = String(v == null ? '' : v);
    this.mode = mode === 'text' ? 'text' : 'inner';
    this.first = true;
    // An attribute stamped alongside the text, so a later layer can tell where the text came from.
    // Used for the asset description: see the note at the .asset-description handler.
    this.mark = mark || null;
  }
  element(el){
    this.first = true;
    if (this.mark) { try { el.setAttribute(this.mark, '1'); } catch (e) {} }
    if (this.mode === 'inner') el.setInnerContent(this.v);
  }
  text(chunk){
    if (this.mode === 'inner') return;
    const t = chunk.text;
    if (!t || !t.trim()) return;              // whitespace between the icon and the label
    chunk.replace(this.first ? this.v : '', { html: false });
    this.first = false;
  }
}

// Writes stored HTML into an element. Only the blog body uses this, and only with markup that came
// back through the sanitiser in lxapi/blog.js -- setInnerContent with html:true is parsed as real
// markup, so a <script> in there would RUN, where the client's innerHTML would not have executed it.
// That difference is the whole reason the allowlist moved server-side.
class HtmlSetter {
  constructor(html){ this.html = String(html == null ? '' : html); }
  element(el){ if (this.html) el.setInnerContent(this.html, { html: true }); }
}

// PREPENDED, NOT APPENDED, AND THAT IS THE WHOLE BUG. NO BACKTICKS IN THIS COMMENT.
//
// RAZA 2026-10-20, a WhatsApp share of /trade/xrpl: "Pending page share preview sucks. Make it like
// the rest of the previews that we got." The card was fine, the tags were fine, and both were
// delivered correctly to every preview crawler when asked for directly — og:image 200, image/png,
// 1200x630, twitter:card summary_large_image. What was wrong was WHERE the tags sat.
//
// el.append puts them at the END of head, behind every inline stylesheet and script this build
// emits. Measured on production, byte offset of og:image:
//
//     /                194 KB     preview works
//     /pools/xrpl      282 KB
//     /trade/xrpl      324 KB     the broken one
//     /trade/stellar   347 KB
//
// Link-preview fetchers read a prefix of the document, not the whole thing — a few hundred KB — so
// a page whose social tags live past that line unfurls as a bare icon no matter how correct they
// are. It also explains why only SOME pages were wrong, which is what made it look like an XRPL
// problem rather than a page-weight one: the landing page sits inside the window and Trade does not.
//
// Prepending costs nothing and puts every social tag in the first kilobyte. The right long-term fix
// is the 1.2MB of inline script (see the page-weight notes), but no crawler needs to wait for that.
//
// Charset leads the block deliberately. The spec wants it in the first 1024 bytes; this document had
// it at byte 2840 already and got away with it only because Cloudflare sends the charset in the
// content-type header — verified. Emitting it first makes the document correct on its own, and a
// later duplicate is ignored by every parser: the first declaration wins.
//
// And the irony, recorded because it is the third time this file has done it: the comment above
// originally wrote el.append and the content-type in backticks, inside a region that IS a template
// literal, and broke the build on the spot.
class HeadInjector {
  constructor(html){ this.html = html; this.done = false; }
  element(el){
    if (this.done) return;
    this.done = true;
    el.prepend('<meta charset="utf-8">' + this.html, { html: true });
  }
}
class TitleSetter {
  constructor(t){ this.t = t; }
  element(el){ el.setInnerContent(this.t); }
}

// ---- making a hub and its network pages two different documents --------------------------------
//
// Adds a class without losing the ones already there. Used to set lx-lp-on at the edge, which the
// page's own script would otherwise set a moment after load -- doing it here also removes the flick
// of the network page that a reader saw before the chooser took over.
class ClassAdder {
  constructor(c){ this.c = c; }
  element(el){
    const v = el.getAttribute('class') || '';
    if ((' ' + v + ' ').indexOf(' ' + this.c + ' ') < 0) el.setAttribute('class', (v + ' ' + this.c).trim());
  }
}
class Dropper {
  element(el){ el.remove(); }
}
// Removes every direct child of main.page except the ones named, which is the SAME set the stylesheet
// already hides on a hub (.lx-lp and .crumb) -- so the bytes come to match what a reader has been
// looking at all along, and nothing on screen changes.
//
// NEVER a script, a style or a footer, and that is the one place this is deliberately stricter than
// the CSS. display:none does not stop a script running, so hiding one and deleting one are different
// acts; and the footer is kept because on the phone builds of /pools and /lumos the content host is
// a div.container whose extent I could not establish from the bytes -- my own parse mis-nested the
// footer and the FAQ into main.page on desktop /lumos, and the live DOM said otherwise. A footer
// left in the markup costs nothing here: it is boilerplate every page on the site already shares, so
// it cannot be what makes two of them look like duplicates.
class KeepOnly {
  constructor(keep){ this.keep = keep; }
  element(el){
    const t = String(el.tagName || '').toLowerCase();
    if (t === 'script' || t === 'style' || t === 'footer') return;
    const v = ' ' + (el.getAttribute('class') || '') + ' ';
    for (let i = 0; i < this.keep.length; i++) if (v.indexOf(' ' + this.keep[i] + ' ') >= 0) return;
    el.remove();
  }
}

// X WILL NOT DRAW A CARD WITHOUT A TITLE, and that is why most pages unfurled as a bare link
// (RAZA 2026-10-17: "Social media preview is missing on most pages").
//
// A route with no seo entry gets a synthetic one carrying only an image, flagged imageOnly, and the
// head builder then skips og:title, og:description, twitter:title and twitter:description for it.
// The comment there explains the reasoning: "a crawler falls back to <title> and
// <meta name="description"> for the card's text". Google does. X does not -- its card spec requires
// twitter:title or og:title, and with neither present it renders no card at all. Measured on
// production: every page on both chains served og:image, og:url, og:type and twitter:card, and ZERO
// og:title. The tags, the 1200x630 images and robots.txt were all correct; the card still could not
// be built.
//
// So the page's own title and description are read out of the stream and emitted as the social tags
// they already should have been. Safe precisely here: TitleSetter only runs when seo.title is
// non-empty, which for an imageOnly route it never is, so what is captured is the page's real title
// and nothing is rewriting it underneath.
//
// Inserted before </head> rather than appended to <head>, because by then the title has streamed
// past -- an append would have to know the text before it had been read.
class OgTextFill {
  constructor(){ this.t = ''; this.d = ''; }
  static esc(s){
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').trim();
  }
  // HTMLRewriter hands back a text chunk's RAW SOURCE: entities are NOT decoded. So a title holding
  // the numeric entity for an em dash arrived as those seven literal characters, esc() turned its
  // ampersand into "&amp;", and the page shipped og:title="Stellar Account &amp;#8212; Balances..."
  // -- the escape code visible as text in every share preview. The account pages were the only titles
  // on the site carrying an entity (checked across the whole built output) and their source is now
  // fixed, so this is a GUARD, not the repair: it stops the next title that happens to contain one
  // from breaking the same way silently.
  //
  // Numeric entities only, because they are unambiguous. Decoding named ones would be a guess: a
  // title meaning a literal "&amp;" cannot be told from one meaning "&". Verified inert against the
  // current build -- no title or description contains a numeric entity, so nothing matches.
  //
  // TWO TRAPS LIVE HERE, both already paid for once. This class is SOURCE TEXT inside the generated
  // middleware's template literal (see line ~817), so (1) a backtick anywhere in this block, comments
  // included, closes that literal and the build dies, and (2) a backslash escape is EATEN on the way
  // out -- a regex written with the \d shorthand would ship matching the letter d and quietly match
  // nothing. Hence the explicit [0-9] character classes below. See LUMOSCORE_DEV.md note 8.
  static decodeNum(s){
    return String(s || '')
      .replace(/&#([0-9]{1,7});/g, (m, n) => { try { return String.fromCodePoint(+n); } catch (_) { return m; } })
      .replace(/&#x([0-9a-fA-F]{1,6});/g, (m, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch (_) { return m; } });
  }
  titleHandler(){ const self = this; return { text(c){ self.t += c.text; } }; }
  descHandler(){ const self = this; return { element(e){ if (!self.d) self.d = e.getAttribute('content') || ''; } }; }
  headHandler(){
    const self = this;
    return { element(e){
      try {
        e.onEndTag((end) => {
          const t = OgTextFill.esc(OgTextFill.decodeNum(self.t));
          const d = OgTextFill.esc(OgTextFill.decodeNum(self.d));
          let out = '';
          if (t) out += '<meta property="og:title" content="' + t + '">'
                      + '<meta name="twitter:title" content="' + t + '">';
          if (d) out += '<meta property="og:description" content="' + d + '">'
                      + '<meta name="twitter:description" content="' + d + '">';
          if (out) end.before(out, { html: true });
        });
      } catch (_) { /* older runtime without onEndTag: the page keeps today's behaviour */ }
    } };
  }
}

// Legacy build filename -> clean url, as a REAL redirect.
//
// The build rewrites static hrefs and the runtime maps lxNavigate/clicks, but the app also navigates
// by assigning location.href="lumoscore-x.html?..." directly in a dozen places (_dexdata, _trending,
// _walletdata, _feemodal, …) and through a second helper, __lxNav. Chasing every call site is
// whack-a-mole; redirecting at the edge catches all of them, including any added later.
//
// Done HERE rather than in _redirects on purpose: a 301 there can collide with the 200-rewrite for
// the same page and loop. Here the order is explicit and the rewrite path uses env.ASSETS/next(),
// which never re-enters this check.

// The fork half of legacyClean: a raw build filename reached under a chain directory resolves to
// THAT chain's clean url. Mirrors the Stellar branches exactly -- an id in the query is promoted
// into the path, and a dynamic route with no id falls back to the chain's hub -- so the two halves
// cannot answer differently for the same shape.
//
// Returns null rather than guessing when the only route for the page is dynamic and we hold no id
// (/account/<chain>/:address). Inventing /account/xrpl would 301 into a 404, and an address is not
// ours to make up. The Stellar half declines the same case by skipping dynamic routes in its loops.
function forkClean(chain, base, params){
  // The front door is chain-neutral -- it IS the chooser -- and the combine drops "/" from every
  // fork's route table, so no fork row can answer this. Without the guard the chain branch returned
  // null here and a url that used to reach the landing page started 404ing.
  if (base === 'lumoscore-landing') return '/';
  const want = chain + '/' + base;
  const asset = params && params.get('asset');
  const pool = params && params.get('pool');
  for (const r of ROUTES){
    if ((r[1] || '').replace(/-(dark|light|mobile)$/, '') !== want) continue;
    const p = r[0];
    const ai = p.indexOf('/:asset');
    if (ai >= 0) return asset ? (p.slice(0, ai) + '/' + asset) : p.slice(0, ai);
    const pi = p.indexOf('/:pool');
    if (pi >= 0) return pool ? (p.slice(0, pi) + '/' + pool) : chainHub(p, chain);
    if (p.indexOf('/:') >= 0) continue;
    return p;
  }
  return null;
}

// The chain-qualified hub a dynamic fork route hangs off: /pools/xrpl/id/:pool -> /pools/xrpl.
// Cutting after the chain segment, not before the first ":", because /pools/<chain>/id/:pool would
// otherwise answer /pools/xrpl/id, which is not a route.
function chainHub(p, chain){
  const s = p.split('/');
  const i = s.indexOf(chain);
  return i > 0 ? s.slice(0, i + 1).join('/') : p;
}

function legacyClean(pathname, params){
  // Take the LAST path segment, not the whole path. The app navigates with RELATIVE urls
  // (location.href="lumoscore-dex-asset.html?asset=…"), which used to resolve at the site root but
  // now resolve against a nested clean url — /trade/stellar + "lumoscore-dex-asset.html" becomes
  // /trade/lumoscore-dex-asset.html and 404s. Matching the last segment redirects it from any depth.
  //
  // plain string ops, not regex: this file is emitted from a template literal, where a lone
  // backslash does not survive and silently corrupts the pattern.
  const segs = pathname.split('/');
  let base = segs[segs.length - 1] || '';
  if (base.slice(-5) === '.html') base = base.slice(0, -5);
  if (!base.startsWith('lumoscore-')) return null;
  base = base.replace(/-(dark|light|mobile)$/, '');

  // A CHAIN NAMED IN THE PATH IS PART OF THE ANSWER (RAZA 2026-11-04).
  //
  // Taking only the last segment also threw away the chain, and every branch below names
  // /stellar outright — so /xrpl/lumoscore-dex-asset.html 301'd to /trade/stellar. A url that
  // says xrpl and lands on the Stellar hub is the failure the pathChain note further down calls
  // worse than either answer on its own; it is the same class as serving one chain's file under
  // the other chain's route.
  //
  // Resolved from ROUTES rather than from a list of chains, because the forks' rows are appended
  // there by the combine and a hardcoded list would go stale the moment a fork is added. A fork
  // row is recognisable on its own: its FILE carries the chain as a directory ("xrpl/lumoscore-dex"),
  // which no Stellar row does.
  let chain = '';
  for (let i = 1; i < segs.length - 1 && !chain; i++){
    if (!segs[i]) continue;
    for (const r of ROUTES){
      const f = r[1] || '';
      const c = f.indexOf('/');
      if (c > 0 && f.slice(0, c) === segs[i]){ chain = segs[i]; break; }
    }
  }
  if (chain) return forkClean(chain, base, params);

  // the two dynamic routes carry their identifier in the query — promote it into the path
  const asset = params && params.get('asset');
  if (base === 'lumoscore-dex-asset')      return asset ? '/trade/stellar/' + asset : '/trade/stellar';
  if (base === 'lumoscore-asset-overview') return asset ? '/trade/stellar/' + asset : '/trade/stellar';
  // a pool is addressed by its two assets, which ?pool=<id> does not carry — leave it alone
  const pool = params && params.get('pool');
  if (base === 'lumoscore-amm-pool') return pool ? '/pools/stellar/id/' + pool : '/pools/stellar';

  // "/" is registered in ROUTES against "index" (the landing page is copied to index.html so the
  // front door is not a redirect), so the ROUTES loop below never matches "lumoscore-landing" and
  // returned null. That mattered because the wallet gate used to redirect with the bare filename:
  // from /asset/stellar/<ASSET> the browser asked for /asset/stellar/lumoscore-landing.html, no 301
  // fired, and "/asset/stellar/:asset" then matched with the asset literally being
  // "lumoscore-landing.html" — rendering an asset page for an asset that does not exist, i.e. blank.
  if (base === 'lumoscore-landing') return '/';

  // Two passes, so this agrees with the clean-url map rather than depending on route order: a hub is
  // preferred, and an alias is never a destination. The app assigns location.href="lumoscore-bridge.html"
  // in a dozen places, and that is a menu navigation like any other -- it should reach the chooser.
  for (const r of ROUTES){
    if (r[0].indexOf('/:') >= 0 || r[3] !== 'hub') continue;
    if (r[1].replace(/-(dark|light|mobile)$/, '') === base) return r[0];
  }
  for (const r of ROUTES){
    if (r[0].indexOf('/:') >= 0 || r[3]) continue;
    if (r[1].replace(/-(dark|light|mobile)$/, '') === base) return r[0];
  }
  return null;
}

// Shapes, not existence. A Stellar public key is 56 characters of base32 starting with G; an asset id
// is CODE-ISSUER; a pool id is 64 hex. Built with String.fromCharCode where a character class would
// otherwise need a backslash, because this whole file is emitted from a template literal and a lone
// backslash does not survive the trip.
const G_RE = new RegExp('^G[A-Z2-7]{55}$');
const ASSET_RE = new RegExp('^[A-Za-z0-9]{1,12}-G[A-Z2-7]{55}$');
const POOLID_RE = new RegExp('^[0-9a-fA-F]{64}$');

// THE XRPL SHAPES, which this guard did not have. It only ever tested s[1] === 'stellar', so every
// /trade/xrpl, /pools/xrpl and /account/xrpl url reached the SEO layer whatever was in it:
// /trade/xrpl/totaljunk answered 200 titled "totaljunk price, pools and holders on the XRP Ledger",
// and /pools/xrpl/id/totaljunk answered 200 as a liquidity pool. Both are measured, not supposed.
// That is the same fabrication the Stellar half exists to prevent, and it is how a crafted segment
// reached the ld+json emitter.
//
// An account is 'r' and 24-34 base58 characters -- base58 being why 0, O, I and l are absent.
// An asset is CODE-ISSUER with the issuer an account, which is what the asset page itself requires:
// it splits on the LAST dash, so a dash inside a ticker is fine and the greedy class below finds the
// right one by backtracking.
//
// THE CODE CLASS IS DELIBERATELY WIDE. XRPL tickers are not alphanumeric the way Stellar's are: a
// currency is either three characters or forty hex digits decoded back to as many as twenty, and
// across the 398 assets currently in the sitemap the codes already use $, = and . besides letters and
// digits. Constraining it to what today's roster happens to contain would 404 a legitimate token
// tomorrow, so the rule is only what the url and the page actually require -- no slash, nothing that
// can end a string, at most twenty characters.
//
// IT WAS PRINTABLE ASCII, AND THAT 404ed REAL TOKENS. The sentence above already says a currency can
// be "forty hex digits decoded back to as many as twenty" -- and those twenty are BYTES, decoded as
// UTF-8. So a code is routinely not ASCII at all. Measured on staging 2026-10-14, from a link our own
// /trade/xrpl page emits:
//     /trade/xrpl/VOX(statue-of-liberty emoji)-rBnJ...   404
//     /trade/xrpl/CAF(E-acute)-rBnJ...                   404
//     /trade/xrpl/A B-rBnJ...                            404      (a space: code 32, just under "!")
//     /trade/xrpl/VOX-rBnJ...                            200
// The health bot found it as a dead internal link, which is what it is: we link to a token and then
// refuse to serve it.
//
// WIDENING THIS DOES NOT WEAKEN THE BOUNDARY, and it is worth being precise about why. The old class
// already admitted <, >, " and & -- every character that matters to an HTML or JSON-LD context is on
// the ASCII side of it. Nothing here has ever been what makes the ld+json emitter safe; escaping is,
// and that is where it belongs. What this check is for is SHAPE: refusing to serve a page for an id
// that is not an id, which is how /trade/xrpl/totaljunk once answered 200.
//
// So the rule is now a denylist of the characters that break the url or the document, rather than an
// allowlist of the ones a Latin keyboard happens to produce:
//   * control characters and DEL -- never in a ticker, and they corrupt a header or a log line
//   * "/" -- it would split the path and change which route this even is
//   * U+2028 / U+2029 -- line separators, and in JSON-LD they can terminate a string literal
// Length stays at twenty, counted in UTF-16 units, which cannot exceed twenty for a twenty-byte
// UTF-8 code (a 4-byte sequence costs 2 units, never more).
//
// Written as a loop over char codes rather than a regex class, for the reason the old one gave --
// a backslash does not survive the template literal this file is emitted from -- and because the two
// separators would otherwise have to appear literally in the emitted source, where U+2028 inside a
// string is exactly the hazard being guarded against.
const X_ACCT = 'r[1-9A-HJ-NP-Za-km-z]{24,34}';
const XACCT_RE = new RegExp('^' + X_ACCT + '$');
function xCodeOk(code){
  if (code.length < 1 || code.length > 20) return false;
  for (let i = 0; i < code.length; i++){
    const c = code.charCodeAt(i);
    if (c < 32 || c === 127) return false;        // control characters and DEL
    if (c === 47) return false;                   // "/"
    if (c === 8232 || c === 8233) return false;   // U+2028, U+2029
  }
  return true;
}
// The asset page splits on the LAST dash, so this does too. base58 has no dash, so the last one is
// always the boundary -- which is also what the old greedy regex arrived at by backtracking.
function xAssetOk(id){
  const i = id.lastIndexOf('-');
  if (i < 1) return false;
  return xCodeOk(id.slice(0, i)) && XACCT_RE.test(id.slice(i + 1));
}
function malformedId(pathname){
  const s = pathname.replace(/^\\/+|\\/+$/g, '').split('/').filter(Boolean);
  // A percent-encoded segment that will not decode is malformed by definition, so the original is
  // tested and fails the shape check rather than throwing.
  const dec = (x) => { try { return decodeURIComponent(x); } catch (e) { return x; } };
  if (s[0] === 'trade' && s[1] === 'stellar' && s.length === 3){
    return !ASSET_RE.test(dec(s[2]));
  }
  if (s[0] === 'account' && s[1] === 'stellar' && s.length === 3){
    return !G_RE.test(dec(s[2]));
  }
  if (s[0] === 'pools' && s[1] === 'stellar' && s[2] === 'id' && s.length === 4){
    return !POOLID_RE.test(dec(s[3]));
  }
  // The pair form. "native" is XLM and has no issuer, so it is the one value that is not an asset id.
  if (s[0] === 'pools' && s[1] === 'stellar' && s.length === 4){
    const okSide = (x) => x === 'native' || ASSET_RE.test(x);
    return !(okSide(dec(s[2])) && okSide(dec(s[3])));
  }

  // ---- the same four shapes on XRPL ----
  if (s[0] === 'trade' && s[1] === 'xrpl' && s.length === 3){
    return !xAssetOk(dec(s[2]));
  }
  if (s[0] === 'account' && s[1] === 'xrpl' && s.length === 3){
    return !XACCT_RE.test(dec(s[2]));
  }
  // An XRPL pool is named by its AMM ACCOUNT, not by a 64-hex id -- that is Stellar's shape and the
  // one above. Everything this build links to is this form.
  if (s[0] === 'pools' && s[1] === 'xrpl' && s[2] === 'id' && s.length === 4){
    return !XACCT_RE.test(dec(s[3]));
  }
  // The pair form, which the route table serves and nothing in the build currently links to. BOTH
  // native markers are accepted because both render: /pools/xrpl/XRP/RLUSD-rMxC… and
  // /pools/xrpl/native/RLUSD-rMxC… each answer 200 with "XRP / RLUSD liquidity pool" today, and a
  // guard that 404'd either would be breaking a working url to tidy up an unused one.
  if (s[0] === 'pools' && s[1] === 'xrpl' && s.length === 4){
    const okX = (x) => x === 'native' || x === 'XRP' || xAssetOk(x);
    return !(okX(dec(s[2])) && okX(dec(s[3])));
  }
  return false;
}

export async function onRequest(context){
  const { request, next } = context;
  const url = new URL(request.url);

  // 0) ONE ORIGIN. www.lumoscore.com was serving the whole app on a 200 with no redirect, so the site
  // answered on two hostnames — and a browser keeps localStorage PER ORIGIN. The wallet session lives
  // there (lumos.wallet / lumos.address), so connecting on one host and later arriving on the other
  // looked exactly like being logged out, with no way for the user to tell why. It also split every
  // SEO signal in spite of the canonical tag pointing at the apex. 301 so the browser stops asking.
  if (url.hostname.startsWith('www.')){
    const to = new URL(url.toString());
    to.hostname = url.hostname.slice(4);
    return Response.redirect(to.toString(), 301);
  }

  // 0b) A TRAILING SLASH IS THE SAME PAGE, so it must redirect rather than 404.
  //
  // Every path answered 404 with a slash on the end: /blog/, /about/, /docs/, /faq/, /lumos/,
  // /bridge/. People append them by habit, directory forms normalise to them, and forum software adds
  // them -- so each was a dead link carrying nothing, and a backlink placed on the wrong form of the
  // url was simply wasted.
  //
  // 301, because the canonical form is the one without. Query and hash ride along. The root is left
  // alone: "/" IS the canonical path and trimming it would loop.
  //
  // GET and HEAD only. A 301 on a POST is turned into a GET by most clients and the body is dropped,
  // so an api call that happened to carry a trailing slash would fail silently rather than loudly.
  const navMethod = request.method === 'GET' || request.method === 'HEAD';
  if (navMethod && url.pathname.length > 1 && url.pathname.endsWith('/')){
    const to = new URL(url.toString());
    to.pathname = url.pathname.replace(/\\/+$/, '');
    if (to.pathname === '') to.pathname = '/';
    return Response.redirect(to.toString(), 301);
  }

  // 1) someone navigated to a raw build filename -> send them to the canonical clean url
  const legacy = legacyClean(url.pathname, url.searchParams);
  if (legacy){
    const to = new URL(legacy, url.origin);
    // ?asset= / ?pool= became a path segment, so carrying THEM would duplicate the identifier — but
    // dropping the whole query took every OTHER param with it. That silently broke the Wallet's
    // "Remove" button on an LP position, which links to ...?pool=<id>&act=withdraw so the pool page
    // opens on the Withdraw tab: the redirect promoted the pool into the path and threw act= away, so
    // the user always landed on Deposit. Drop only the key that was promoted.
    // Named the chain, so XRPL kept the id in BOTH places: /xrpl/lumoscore-dex-asset.html?asset=SOLO-…
    // 301'd to /trade/xrpl/SOLO-…?asset=SOLO-…, two urls for one page, which is the duplication this
    // strip exists to stop (RAZA 2026-11-04, alongside forkClean above).
    //
    // Matched on the SHAPE of the destination plus the value, not on a chain name: the only two
    // routes anything can be promoted into are /<hub>/<chain>/<asset> and /pools/<chain>/id/<pool>.
    // Requiring the last segment to equal the query value keeps it off paths that merely happen to
    // end in the same word, so ?asset=bridge on /lumoscore-bridge.html still carries its query.
    const _ls = legacy.split('/');
    const _qa = url.searchParams.get('asset');
    const _qp = url.searchParams.get('pool');
    const promoted = (_ls.length === 4 && _ls[1] === 'trade' && _qa && _ls[3] === _qa)
      || (_ls.length === 5 && _ls[1] === 'pools' && _ls[3] === 'id' && _qp && _ls[4] === _qp);
    if (promoted){
      const keep = new URLSearchParams(url.search);
      keep.delete('asset'); keep.delete('pool');
      const qs = keep.toString();
      to.search = qs ? ('?' + qs) : '';
    } else to.search = url.search;
    to.hash = url.hash;
    return Response.redirect(to.toString(), 301);
  }

  // 1b) /asset/stellar/<ASSET> -> /trade/stellar/<ASSET>, permanently.
  // The asset-overview page was removed; Trade-asset shows the same facts and can act on them.
  // These urls were published in the sitemap and may already be indexed, so this is a 301 rather
  // than a 404: search engines transfer the ranking to the Trade page instead of dropping it.
  // Bare /asset/stellar (no asset) goes to the Trade list.
  if (url.pathname === '/asset/stellar' || url.pathname.indexOf('/asset/stellar/') === 0){
    const rest = url.pathname.slice('/asset/stellar'.length);
    const to = new URL('/trade/stellar' + rest, url.origin);
    to.search = url.search;
    to.hash = url.hash;
    return Response.redirect(to.toString(), 301);
  }

  // 1b) /launchpad/<ASSET-ISSUER> — AN OLDER URL SCHEME GOOGLE STILL HOLDS.
  //
  // RAZA 2026-10-10 sent the site:lumoscore.com results that still 404: eleven of the twenty-one were
  // this shape -- /launchpad/PIG-GACERHS…, /launchpad/AQUA-GBNZ…, /launchpad/MAG-rXmagw… The launchpad
  // once served a page per issued asset; those pages are now the Trade-asset pages, and the id in the
  // url is the SAME id the new route takes. So this is a rename with a one-to-one successor, and a 301
  // carries whatever authority those urls earned to the page that replaced them. A 404 or a 410 throws
  // it away, which is the wrong answer when the content still exists under another address.
  //
  // THE CHAIN COMES FROM THE ISSUER, because the old scheme did not name one: a Stellar issuer is 56
  // base32 characters starting with G, an XRPL issuer is base58 starting with r. MAG-rXmagw… in that
  // list is an XRP Ledger token, so a blanket redirect to /trade/stellar would have sent it to a
  // Stellar page for an asset that does not exist there. Same two shapes malformedId() already uses.
  //
  // A RULE, NOT A LIST OF TWENTY-ONE. Google surfaces what it has crawled recently; the eleven in that
  // message are a sample of the scheme, not the whole of it. Anything matching the shape is handled,
  // including urls nobody has reported.
  //
  // The live routes under /launchpad are left alone -- 'stellar', 'xrpl', 'review' and 'confirm' are
  // not asset ids and cannot match either pattern.
  if (url.pathname.indexOf('/launchpad/') === 0){
    const tail = url.pathname.slice('/launchpad/'.length);
    const G_RE = /^[^/]{1,24}-G[A-Z2-7]{55}$/;
    const R_RE = /^[^/]{1,24}-r[1-9A-HJ-NP-Za-km-z]{24,34}$/;
    const chain = G_RE.test(tail) ? 'stellar' : (R_RE.test(tail) ? 'xrpl' : '');
    if (chain){
      const to = new URL('/trade/' + chain + '/' + tail, url.origin);
      to.search = url.search;
      return Response.redirect(to.toString(), 301);
    }
  }

  // 1c) RETIRED PATHS WITH NO SUCCESSOR — answered 410 rather than 404, which is RAZA's rule for the
  // known-dead ("410 Gone for known-dead, 404 for the rest"). Google retires a 410 faster and stops
  // re-asking.
  //
  // /activity came from the site:lumoscore.com list and is older than this codebase -- it has never
  // been in the route table and no container page has ever been named for it. What it showed, a
  // reader's own transaction history, is now inside the dashboard and the wallet, and BOTH are
  // wallet-gated and noindexed. So there is nothing to 301 to: pointing a searcher at /dashboard sends
  // them to a page that bounces them to the home page, which is a worse answer than an honest "gone"
  // with a branded page and a way back.
  //
  // Deliberately a short list of exact paths. Anything with a real successor belongs in a redirect
  // above this, not here.
  // No regex for the trailing slash: a backslash inside this template literal does not survive into the
  // generated file, and the first version of this line emitted url.pathname.replace(//+$/, '') -- which
  // starts a COMMENT and made the whole middleware unparseable. The sibling line below uses the
  // double-backslash spelling; this one simply does not need one.
  let gonePath = url.pathname;
  while (gonePath.length > 1 && gonePath.charAt(gonePath.length - 1) === '/') gonePath = gonePath.slice(0, -1);

  // A RENAMED POST GOES TO THE ONE THAT REPLACED IT, before the blog handler can answer 410 for it.
  // Must sit here rather than in that handler: by the time blogLookup runs we have already decided the
  // slug is unknown, and "unknown" is exactly what these are — they are absent from the index, which is
  // why they were 410 in the first place.
  if (LEGACY_POSTS[gonePath]){
    const to = new URL(LEGACY_POSTS[gonePath], url.origin);
    to.search = url.search;
    return Response.redirect(to.toString(), 301);
  }

  let gonePrefixed = false;
  for (let gi = 0; gi < GONE_PREFIXES.length; gi++){
    if (gonePath.indexOf(GONE_PREFIXES[gi]) === 0){ gonePrefixed = true; break; }
  }
  if (GONE_PATHS.indexOf(gonePath) >= 0 || gonePrefixed){
    const branded = await context.env.ASSETS.fetch(new URL('/404.html', request.url).toString());
    const hdrs = {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=300',
      'x-robots-tag': 'noindex, nofollow, noarchive',
    };
    return branded && branded.ok
      ? new Response(branded.body, { status: 410, headers: hdrs })
      : new Response('Gone', { status: 410, headers: Object.assign({}, hdrs, {
          'content-type': 'text/plain; charset=utf-8' }) });
  }

  // 1c) THE THREE OPEN URL PATTERNS. /trade/stellar/:asset, /account/stellar/:address and the two
  // /pools/stellar forms accepted literally any string, returned 200, built a unique title out of the
  // junk and self-canonicalised to it -- an unbounded space of indexable pages that burns crawl budget
  // and dilutes the real asset pages.
  //
  // AFTER THE REDIRECTS ABOVE, NOT BEFORE THEM. Placed first, this 404ed every url the app itself
  // navigates to: the pool page is reached by assigning location.href="lumoscore-amm-pool.html?pool=..."
  // from a page already at /trade/stellar/..., so the browser asks for
  // /trade/stellar/lumoscore-amm-pool.html -- three segments under /trade/stellar, whose last one is a
  // filename and not an asset id. legacyClean exists precisely to redirect that, and it never got the
  // chance. Every Pools-pool page on production returned "Not found" until this moved down.
  //
  // FORMAT ONLY, deliberately. Checking that the asset actually EXISTS would need an upstream call on
  // every request, and that upstream is exactly the one already proven to fail intermittently -- a
  // wobble there would start 404ing real assets, which is far worse than serving a well-formed one
  // that happens to be empty. A Stellar issuer is 56 base32 characters; a crawler does not invent
  // those, so the space stops being unbounded.
  if (malformedId(url.pathname)){
    return new Response('Not found', {
      status: 404,
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'public, max-age=300',
        'x-robots-tag': 'noindex, nofollow',
      },
    });
  }

  // /mcp IS TWO THINGS ON ONE URL: the marketing page on GET, and the remote MCP server on POST
  // (functions/mcp.js). Without this line a POST falls into the page branch below, and a client whose
  // user agent happens to look like a phone is handed the mobile HTML page in reply to a JSON-RPC call.
  if (url.pathname === '/mcp' && !navMethod) return next();

  const hit = match(url.pathname);

  // AN XRPL PAGE IS A PAGE, even though match() cannot see it.
  //
  // match() is built from the ROUTES table, which is Stellar's. The XRPL urls are _redirects
  // 200-rewrites to /x/<file> that _mergexrpl.js prepends to dist/_redirects, so they are not in it
  // -- and the "if (!hit) return next()" below therefore returned before any of the SEO work for every
  // single one of them. Measured on staging 2026-10-09: /trade/xrpl, /trade/xrpl/<asset>,
  // /pools/xrpl, /bridge/xrpl, /rewards/xrpl and /lumos/xrpl served NO og:image and NO canonical,
  // while their Stellar twins served the full set. Every XRPL share card -- the hundred asset cards,
  // the section cards, the pool cards -- was unreachable by a crawler, and the endpoint serving them
  // worked perfectly the whole time, which is exactly why it went unnoticed.
  //
  // Everything downstream was already waiting for these paths: seoFor() reads the chain out of
  // segs[1], SECTION_CARD has all five XRPL hubs, and the asset branch builds /lxapi/ogxrpl. Nothing
  // there needed changing. Only this gate.
  //
  // NO FILE SWAP for them. Every line below that reads hit.desktop / hit.mobile picks WHICH file to
  // serve, and _redirects has already made that choice for an XRPL url. So xrplPage takes the
  // response from next() untouched and joins at the HTML rewrite, leaving Stellar's matching, its
  // mobile build and its chain swap byte-for-byte as they were.
  //
  // The substring test runs first so the nine regexes are never walked for a Stellar url, which is
  // every url but these. XRPL_PAGE itself is compiled once at module scope, not per request.
  const xrplPage = !hit && url.pathname.indexOf('/xrpl') > 0 && isXrplPage(url.pathname);

  // not a page route -> let Pages serve it as usual
  if (!hit && !xrplPage) return next();

  // WHICH BUILD A TABLET GETS. The user agent alone cannot answer this: Chrome's "Desktop site" is
  // remembered per site, and with it on an Android tablet sends a plain Linux UA -- indistinguishable
  // from a laptop here. That is why RAZA's tablet showed the side rail one minute and the bottom bar
  // the next, and why the desktop build's transaction table and landing page were being squeezed into
  // a tablet (2026-09-21). Two more signals answer it:
  //   - client hints. Chrome keeps sending the real platform, so Sec-CH-UA-Platform still says Android
  //     (and sec-ch-ua-mobile ?1 on a phone) even when the UA string has been rewritten.
  //   - the lxdev cookie, set by the page itself when it finds it is a touch device of tablet size
  //     looking at the desktop build. That covers any browser whose hints are stripped.
  const ua = request.headers.get('user-agent') || '';
  const chPlat = (request.headers.get('sec-ch-ua-platform') || '').replace(/"/g, '');
  const chMob = (request.headers.get('sec-ch-ua-mobile') || '');
  const cookie = request.headers.get('cookie') || '';
  const forcedMobile = /(?:^|;\\s*)lxdev=m(?:;|$)/.test(cookie);
  const forcedDesktop = /(?:^|;\\s*)lxdev=d(?:;|$)/.test(cookie);
  const isMobile = !forcedDesktop && (MOBILE.test(ua) || chPlat === 'Android' || chMob === '?1' || forcedMobile);
  // A "hit &&" guard on each of these: an XRPL page has no row in the ROUTES table, and the whole point of
  // this block is choosing between that row's desktop and mobile files. _redirects already chose for
  // it, so wantMobile stays false, baseFile stays empty, altFile stays null and fetchFile stays null
  // -- which lands on the await next() below, the response Pages was going to serve anyway.
  const wantMobile = !!hit && isMobile && HAS_MOBILE.has(hit.mobile);

  // WHICH CHAIN'S BUILD, for the pages that have one per chain.
  //
  // A COOKIE, because this decision is the server's and localStorage never reaches it. Both connect
  // layers write lx_chain when a wallet connects and clear it on disconnect, so the default — no
  // cookie, nobody connected — is the Stellar build, exactly as before.
  // A CHAIN NAMED IN THE PATH BEATS THE COOKIE. The cookie answers "which chain is connected", which
  // is the right question for a BARE authgated url (/dashboard, /wallet, /launchpad) and the wrong one
  // for a url that already says. /launchpad/stellar is the only route that is both chain-qualified and
  // mapped in CHAIN_ALT, and measured on the deployed build it served the XRPL launchpad -- seven
  // xrplcluster references, no Stellar one -- to anyone carrying lx_chain=xrpl. A url that names a
  // network and serves the other one is worse than either answer on its own.
  const pathChain = /\\/stellar(\\/|$)/.test(url.pathname) ? 'stellar'
    : (/\\/xrpl(\\/|$)/.test(url.pathname) ? 'xrpl' : '');
  const chain = pathChain || (/(?:^|;\\s*)lx_chain=xrpl(?:;|$)/.test(cookie) ? 'xrpl' : 'stellar');
  const baseFile = hit ? (wantMobile ? hit.mobile : hit.desktop) : '';
  const altFile = (!hit || chain === 'stellar') ? null : CHAIN_ALT[chain + ' ' + baseFile];

  // Desktop needs no rewrite — Pages already serves the right file for this url. Rewriting anyway
  // broke "/", whose desktop file is index: fetching /index just 308s back to /.
  // Vary is still set on BOTH branches, or a cache would hand a desktop page to a phone.
  const fetchFile = altFile || (wantMobile ? hit.mobile : null);
  const res = fetchFile
    ? await context.env.ASSETS.fetch(
        new Request(new URL('/' + fetchFile, request.url).toString(), request))
    : await next();

  let out = new Response(res.body, res);
  // COOKIE BELONGS IN Vary, and not only for the chain. lxdev already changed which build this returns
  // while Vary named User-Agent alone, so a shared cache could hand one reader's variant to another.
  // The chain split makes that far worse — it would be one network's private dashboard served to
  // somebody connected to the other.
  //
  // NOT FOR AN XRPL PAGE, at this writer or the one at the end, and the two conditions must stay
  // identical for the reason given there. _redirects maps each XRPL url to exactly one file, so the
  // response varies by neither the user agent nor the chain cookie; "Vary: User-Agent" would split
  // the edge cache for them by browser and buy nothing. They carried no Vary from us before this
  // change either, so their caching is left exactly as it was.
  if (!xrplPage) out.headers.set('Vary', 'User-Agent, Cookie');

  const ct = out.headers.get('content-type') || '';
  if (ct.indexOf('text/html') < 0) return out;

  // canonical is the clean url WITHOUT query or hash, on whatever host served this request
  //
  // EXCEPT for an alias. Two urls for one page -- identical title, description, h1 and body, each
  // canonicalising to itself -- means neither defers and Google has to pick. /docs vs
  // /docs/introduction was fixed by hand here; the same shape then reappeared four more times
  // (/bridge, /rewards, /lumos, /faq) because nothing stopped it. This map is now GENERATED from the
  // route table's alias flag, so every pair is covered and a new one cannot be added without it.
  // Both urls keep serving; only the signal changes.
  const CANON_OF = ${canonOfJson(routePairs)};
  const cleanPath = url.pathname === '/' ? '/' : url.pathname.replace(/\\/+$/, '');

  // THE UNLISTED PATHS, AS A RESPONSE HEADER. Generated from SITEMAP_SKIP, so "kept out of the
  // sitemap" and "told not to index" are ONE decision in ONE place and cannot drift apart. That they
  // had drifted is the whole reason this exists.
  //
  // /dashboard and /wallet were gated, listed in the sitemap, and stamped "index, follow". The gate on
  // them is CLIENT-SIDE -- lx-authgate reads localStorage and calls location.replace("/") -- so a
  // crawler, having neither, got HTTP 200 and the entire app shell: 383KB and 427KB measured against
  // production with Googlebot's user agent on 2026-10-10, carrying placeholder dollar figures under a
  // title promising the reader their own portfolio. _mc_engine.js asserted these were "never indexed".
  //
  // Nothing private was exposed -- real balances load at runtime from a wallet the crawler does not
  // have -- but a gated app surface does not belong in a search result, and that page is a
  // thin-content signal against the whole domain.
  //
  // THIS IS THE THIRD DEFENCE, and the only one that holds without the markup: _seo.js writes the
  // noindex meta and the sitemap omits the row, but a <meta> tag is one line inside a 400KB document
  // and this is a header. It is set HERE, in the middleware, rather than in _headers, because these
  // paths are rewrites answered by this function and Pages applies _headers to its own asset
  // responses -- a Function's Response is not guaranteed to inherit them.
  //
  // noarchive too: without it a cached copy can still be served from a result after the page drops out.
  //
  // Keyed on the CLEANED path, so a trailing slash cannot slip past. An ALIAS is also absent from the
  // sitemap but must stay indexable, which is why this reads SITEMAP_SKIP and not the alias flag.
  const NOINDEX_PATHS = ${JSON.stringify([...SITEMAP_SKIP].sort())};
  if (NOINDEX_PATHS.indexOf(cleanPath) >= 0) {
    out.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }
  // ACCOUNT PAGES, by PREFIX rather than by exact path -- the list above cannot hold them.
  //
  // RAZA 2026-10-31: "tell me if we should even have wallet pages indexed on Google and other search
  // engines." They should not: an account page shows somebody else's balances, pool positions and
  // recent activity, and being readable on the ledger is not the same as being the top search result
  // for an address. The reasoning in full is in _tools/_accountpage.js, which writes the meta tag.
  //
  // WHY NOT SITEMAP_SKIP. Every entry above is one literal url matched with indexOf on the cleaned
  // path, because those five are single static pages. /account/stellar/:address is one route with an
  // unbounded set of urls under it, so there is no string to put in that list -- it has to be a prefix
  // test. It is also why the route was never in the sitemap to begin with: the generator drops every
  // pattern containing a colon long before SITEMAP_SKIP is consulted.
  //
  // Both chains, hence the bare /account/ prefix: /account/stellar and /account/xrpl are the same page
  // on the combined deploy, and a crawler carries no lx_chain cookie to tell them apart.
  //
  // This is the defence that does not depend on the markup being read. A meta tag is one line inside a
  // 400KB document that a crawler has to parse and choose to honour; this is on the response itself.
  if (cleanPath.indexOf('/account/') === 0) {
    out.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }

  const canonPath = CANON_OF[cleanPath] || cleanPath;
  const canonical = PRIMARY_ORIGIN + canonPath;
  const want = seoFor(url.pathname);

  let seo = null;
  if (want && want.kind === 'asset') {
    // THE ENRICHMENT IS STELLAR'S, so it is not run for an XRPL asset. assetFacts asks stellar.expert
    // and reads a SEP-1 toml; adminImage and cardFor are keyed on a Stellar asset id. Against an XRPL
    // issuer they cost a round trip to learn nothing, and anything they did return would be a fact
    // about a different chain's token printed under this one's name. The title and description are
    // still the XRPL ones — see assetSeo — so the page is correctly described, just not enriched.
    const stellar = want.chain !== 'xrpl';
    // AN XRPL TOKEN NOW GETS ITS OWN DESCRIPTION, from the toml this origin publishes about it.
    // assetFacts() asks stellar.expert and is Stellar-only, so the facts were null for every XRPL page
    // and the description fell through to the generic "X is an asset on the XRP Ledger" -- true, and
    // the same sentence for all of them. xrplAssetMeta() reads .well-known/xrp-ledger.toml (KV
    // overrides first, then the static document), keyed on the ISSUER because the url carries LUMOS
    // while the ledger and the file carry 4C554D4F53…, the hex form.
    //
    // It fills only name/desc/image. Price and trustline counts stay absent for XRPL, exactly as
    // before: those come from a Stellar explorer and inventing them here would be worse than the
    // honest gap.
    let f = stellar
      ? await assetFacts(want.id)
      : await xrplAssetMeta(context.env, String(want.id || '').split('-').slice(1).join('-'));
    // OUR OWN WORDS FOR OUR OWN ASSETS. assetFacts reads stellar.expert, which resolves the asset's
    // home_domain and reads the toml there -- for LUMOS that is lumosdao.io, whose copy still carries
    // the old description. Our toml is the one we control, so on our pages it wins for the assets it
    // actually describes: the platform tokens and the mints in our own icon manifest. Everything else
    // is untouched, and the price and trustline facts from stellar.expert are kept either way.
    let mineDesc = '';
    if (stellar) {
      const mine = await stellarAssetMeta(request, want.id);
      if (mine && mine.desc) mineDesc = mine.desc;
      if (mine && (mine.desc || mine.name)) {   // eslint-disable-line
        f = Object.assign({ code: String(want.id).split('-')[0] }, f || {}, {
          desc: mine.desc || (f && f.desc) || '',
          name: mine.name || (f && f.name) || '',
          image: mine.image || (f && f.image) || '',
        });
      }
    }
    seo = assetSeo(f, want.id, want.chain);
    seo.facts = f;
    // Carried on seo because that is the one object the HTMLRewriter block further down can see; it
    // re-derives its own facts object from seo.facts and cannot reach anything else declared here.
    seo.ownDesc = !!(mineDesc && f && f.desc === mineDesc);
    // EVERY Stellar asset advertises a card now. The gate here used to require a logo, because the
    // only fallback was that logo padded onto a plain rectangle and a missing one left an empty
    // field of brand colour. /lxapi/ogcard now answers with the trade page's own card when an asset
    // has none of its own, so there is always something branded and legible to point at, and the
    // adminImage/toml lookup that decided it is no longer needed on this path.
    if (stellar) seo.image = cardFor(want.id);
    // XRPL HAS NO CURATED ROSTER, so no XRPL token gets a card drawn from its own metadata: the
    // name, description and icon all come from whoever issued it, and rendering those onto a
    // LumosCore-branded 1200x630 image would publish an endorsement nobody made. Every XRPL asset
    // therefore shows the chain's trade card -- the same rule an uncurated Stellar asset follows.
    // LUMOS is the exception, being ours, with a fixed and blackholed issuer.
    // XRPL ASSETS GET A CARD FOR THE TOP HUNDRED BY 24H VOLUME, and the chain's trade card for the
    // rest -- the endpoint decides, so which hundred were drawn stays a property of the build. The
    // bound is the point: XRPL has no curated roster and a token's name and icon are its issuer's to
    // choose, so the cards are limited to the one filter that costs something to pass. The card
    // carries the issuer ADDRESS and no issuer name for the same reason -- a name can be copied, an
    // address cannot, and it is what tells a reader which USDC they are looking at.
    //
    // LUMOS keeps the card its own token page uses: same token, described the same way, so two
    // near-identical files would only be two things to keep in step.
    else if (want.id === XRPL_LUMOS) seo.image = '/assets/og/s/lumos-xrpl.png';
    else seo.image = PRIMARY_ORIGIN + '/lxapi/ogxrpl?a=' + encodeURIComponent(want.id);
  }
  else if (want && want.kind === 'poolid') {
    seo = poolIdSeo(want.id, want.chain);
    // Every pool points at the endpoint; it decides between this pool's own card and the chain's.
    seo.image = poolCardFor(want.chain, want.id);
  }
  else if (want && want.kind === 'hub') {
    seo = {
      title: HUB_SEO[want.id].title + ' | LumosCore',
      desc: HUB_SEO[want.id].desc,
      image: SECTION_CARD[want.id] ? '/assets/og/s/' + SECTION_CARD[want.id] + '.png' : '',
    };
  }
  // The network page under a hub. Its title and description used to come from whatever the shared
  // file baked, which on /pools and /rewards was the SAME string on both chains.
  else if (want && want.kind === 'net') {
    seo = {
      title: NET_SEO[want.id].title + ' | LumosCore',
      desc: NET_SEO[want.id].desc,
      image: SECTION_CARD[want.id] ? '/assets/og/s/' + SECTION_CARD[want.id] + '.png' : '',
    };
  }
  else if (want && want.kind === 'blog') {
    const look = await blogLookup(context.env, want.slug);
    if (look.post) seo = blogSeo(look.post, PRIMARY_ORIGIN);
    else if (look.decided) {
      // 410 GONE, NOT 404, and that is RAZA's call: "410 Gone for known-dead, 404 for the rest". This
      // is the known-dead half -- the authoritative index was read successfully and holds no record at
      // this slug, so we are not guessing. Google retires a 410 faster than a 404 and does not keep
      // re-asking. The rest of the site keeps its 404 (see malformedId above), because an asset or
      // pool id cannot be checked without an upstream call that is allowed to wobble.
      //
      // Serves the real 404 page as the body so a reader who follows a dead link from Google gets the
      // branded page with a way back, not the word "Gone". The STATUS is what search engines read and
      // the body is what people read; they do not have to agree in tone.
      const branded = await context.env.ASSETS.fetch(
        new URL('/404.html', request.url).toString());
      const hdrs = {
        'content-type': 'text/html; charset=utf-8',
        // Short, not immutable: a slug can come back if the post is republished under its old name,
        // and nothing should cache "gone" for longer than it takes to notice.
        'cache-control': 'public, max-age=300',
        'x-robots-tag': 'noindex, nofollow, noarchive',
      };
      return branded && branded.ok
        ? new Response(branded.body, { status: 410, headers: hdrs })
        : new Response('Gone', { status: 410, headers: Object.assign({}, hdrs, {
            'content-type': 'text/plain; charset=utf-8' }) });
    }
  }
  // The index page has no seoFor entry of its own -- its title and description are baked -- so the
  // post list is fetched here purely to render the links.
  let blogList = null;
  if (url.pathname === '/blog') blogList = await blogIndex(context.env);
  else if (want && want.kind === 'pool') {
    // XLM has no logo of its own, so the pair's other side is the one worth showing.
    // THE PAIR FORM CARRIES NO POOL ID, so there is nothing to look a pool card up by: the cards are
    // keyed on the pool's id (Stellar) or its AMM account (XRPL), and resolving a pair to one of
    // those would mean a lookup on every page view. It takes the chain's pools card instead, which
    // is what the id form falls back to anyway for any pool outside the top hundred. The id form is
    // what the pools table links to, so this is the rarer of the two.
    //
    // The asset lookup that used to run here went solely to decide an image, and now decides
    // nothing, so it is gone rather than left to cost a round trip per request.
    // Stellar (2026-11-27): the pair resolves to its pool card through /lxapi/ogpool's pair map, no lookup here.
    seo = poolSeo(want.a, want.b, want.chain === 'xrpl' ? '/assets/og/s/pools-xrpl.png'
      : '/lxapi/ogpool?p=stellar-pair-' + encodeURIComponent([want.a, want.b].sort().join('~')), want.chain);
  }

  // A plain section route carries no seo object -- its title and description are baked into the page
  // -- but it does have a card. Only the image is added, so the page keeps its own wording and a
  // crawler falls back to <title> and <meta name="description"> for the card's text, exactly as it
  // does today.
  if (!seo && SECTION_CARD[canonPath]) {
    seo = { title: '', desc: '', image: '/assets/og/s/' + SECTION_CARD[canonPath] + '.png', imageOnly: true };
  }

  // NOTHING SHIPS WITHOUT A CARD. Every branch above that leaves the image empty -- a hub with no
  // card of its own, a blog post published without a cover, and every route that has no branch at
  // all -- falls back to the general one here, rather than each route having to be listed. A page
  // with no og:image unfurls as a bare line of text, which is the thing this whole exercise is
  // about; a correct, branded, generic picture beats that everywhere.
  if (!seo) seo = { title: '', desc: '', image: fallbackCard(canonPath), imageOnly: true };
  else if (!seo.image) seo.image = fallbackCard(canonPath);

  const head = [
    '<link rel="canonical" href="' + esc(canonical) + '">',
    '<meta property="og:url" content="' + esc(canonical) + '">',
    '<meta property="og:site_name" content="LumosCore">',
    '<meta property="og:type" content="website">',
  ];
  // Ask for the card type that matches the image we actually have.
  head.push('<meta name="twitter:card" content="'
    + ((seo && (isCardImage(seo.image) || seo.largeCard)) ? 'summary_large_image' : 'summary') + '">');
  if (seo){
    if (!seo.imageOnly) {
      head.push('<meta property="og:title" content="' + esc(seo.title) + '">');
      head.push('<meta property="og:description" content="' + esc(seo.desc) + '">');
      head.push('<meta name="twitter:title" content="' + esc(seo.title) + '">');
      head.push('<meta name="twitter:description" content="' + esc(seo.desc) + '">');
    }
    seo.image = absUrl(seo.image);
    // CARD VERSION ON THE URL (2026-11-26 redesign): crawlers cache a preview by url for days and /assets/ is
    // immutable, so our own cards carry ?cv=<design> -- bump it with the next redesign.
    // Plain indexOf, no regex: extract_site.js emits this file from a template that eats backslashes.
    if ((seo.image.indexOf('/assets/og/') >= 0 || seo.image.indexOf('/lxapi/ogcard') >= 0 || seo.image.indexOf('/lxapi/ogpool') >= 0
      || seo.image.indexOf('/lxapi/ogxrpl') >= 0) && seo.image.indexOf('cv=') < 0) seo.image += (seo.image.indexOf('?') < 0 ? '?' : '&') + 'cv=3';
    // A crawler reads the page first and fetches og:image a moment later. Building the card now,
    // without holding up this response, means that second request usually finds it already cached
    // instead of paying the cold 2-3s that made a link need pasting two or three times.
    //
    // Only the on-demand card is worth warming. A section card is a static file on the CDN, already
    // as fast as it will ever be, so prewarming it would buy a subrequest and nothing else.
    if (String(seo.image || '').indexOf('/lxapi/ogcard') >= 0) {
      try { context.waitUntil(fetch(seo.image, { headers: { accept: 'image/*' } })); } catch (e) {}
    }
    if (seo.image){
      head.push('<meta property="og:image" content="' + esc(seo.image) + '">');
      if (seo.title) head.push('<meta property="og:image:alt" content="' + esc(seo.title) + '">');
    // Only when both are known and real. Unknown emits nothing, which is the previous behaviour.
    // Our own cards are 1200x630 by construction, so their size is a known value needing neither a
    // KV read nor a fetch. The learn pass could never see them: mediaIdOf() only recognises
    // /lxapi/media?id=<hash>.<ext>, so every card url returned '' and BOTH imgDims and learnImgDims
    // bailed on the empty id. That is why no asset page ever carried og:image:width -- verified on
    // production, where blog covers (which do match that pattern) report real measured dimensions
    // and cards report none. Non-card images keep the measure-and-remember path, which works.
    const _dim = isCardImage(seo.image) ? { w: 1200, h: 630 }
                                        : await imgDims(context.env, seo.image);
    if (_dim) {
      head.push('<meta property="og:image:width" content="' + _dim.w + '">');
      head.push('<meta property="og:image:height" content="' + _dim.h + '">');
    } else if (context.waitUntil) {
      context.waitUntil(learnImgDims(context.env, seo.image));
    }
      head.push('<meta name="twitter:image" content="' + esc(seo.image) + '">');
    }
    // a description already exists from the build; replace rather than duplicate. Skipped for a
    // card-only seo, which has no wording of its own and would emit an empty one.
    if (seo.desc) head.push('<meta name="lx-seo-desc" content="' + esc(seo.desc) + '">');
  }

  // ---- structured data -------------------------------------------------------------------------
  // Organization and WebSite go on every page: they are what lets a search or answer engine attribute
  // a statement to a publisher rather than to an anonymous URL. The details are the registered ones.
  const ld = [{
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': PRIMARY_ORIGIN + '/#organization',
    name: 'LumosCore',
    legalName: 'LumosCore OÜ',
    url: PRIMARY_ORIGIN + '/',
    logo: PRIMARY_ORIGIN + '/assets/favicon.png',
    foundingLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressCountry: 'EE' } },
    identifier: '17336483',
    // A NAMED, CREDITED HUMAN IS THE E-E-A-T SIGNAL, and the site already states this one visibly:
    // /about and /whitepaper both carry a Team section reading "Raza Rizvi — Founder & Chief Executive
    // Officer". Structured data only repeats what a reader can see, which is the rule that decides
    // what goes in here and what deliberately does not (see the BlogPosting author below).
    founder: {
      '@type': 'Person',
      '@id': PRIMARY_ORIGIN + '/about#founder',
      name: 'Raza Rizvi',
      jobTitle: 'Founder & Chief Executive Officer',
      worksFor: { '@id': PRIMARY_ORIGIN + '/#organization' },
    },
    sameAs: [
      'https://x.com/LumosCore',
      'https://t.me/lumoscore',
      'https://www.linkedin.com/company/lumoscore/',
    ],
  }, {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': PRIMARY_ORIGIN + '/#website',
    url: PRIMARY_ORIGIN + '/',
    name: 'LumosCore',
    publisher: { '@id': PRIMARY_ORIGIN + '/#organization' },
    inLanguage: 'en',
  }];

  // WHAT THE PRODUCT IS, as a thing rather than as a website. Organization says who publishes, WebSite
  // says what the domain is; neither says "this is a non-custodial DeFi application on Stellar and the
  // XRP Ledger". That is the type an answer engine matches against "best Stellar DEX" or "non-custodial
  // XRPL exchange", and the site had none of it (audited 2026-10-10: Organization, WebSite,
  // BreadcrumbList, FAQPage and BlogPosting were the only types emitted anywhere).
  //
  // ON THE HOME PAGE ONLY, with an @id so other pages can point at it instead of restating it. One
  // authoritative node beats fifty copies disagreeing about the feature list.
  //
  // offers.price IS GENUINELY ZERO: the application costs nothing to use, and the trading fee is
  // charged per transaction, not for access. Saying 0 and then describing the fees in the same Offer
  // is the accurate shape — a price of "0.2" here would claim a $0.20 product. The fee numbers are the
  // ones in _feerate.js and llms.txt: 0.2%, 0.1% for holders of 250,000 LUMOS, limit orders free.
  //
  // NO aggregateRating. We have no ratings, and inventing them is review fraud, not optimisation.
  if (canonPath === '/') {
    ld.push({
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      '@id': PRIMARY_ORIGIN + '/#app',
      name: 'LumosCore',
      applicationCategory: 'FinanceApplication',
      applicationSubCategory: 'Decentralized Exchange',
      operatingSystem: 'Web',
      url: PRIMARY_ORIGIN + '/',
      publisher: { '@id': PRIMARY_ORIGIN + '/#organization' },
      inLanguage: 'en',
      featureList: [
        'Token swaps on the Stellar DEX and the XRP Ledger DEX',
        'Limit orders on both ledgers, with no platform fee',
        'AMM liquidity pools: provide, withdraw and create',
        'Cross-chain transfers via Circle CCTP, LayerZero and NEAR Intents',
        'Token issuance with no code, with the issuing account locked',
        'Non-custodial wallet: balances, send, receive and trustlines',
        'MCP server for AI agents',
      ],
      offers: {
        '@type': 'Offer',
        price: 0,
        priceCurrency: 'USD',
        description: 'Free to use. Trading and cross-chain transfers cost 0.2%, or 0.1% for holders of 250,000 LUMOS. Limit orders are free.',
      },
    });
  }

  // THE TWO THINGS THAT HAVE A FIXED PRICE, each on its own page. These are real amounts a person pays,
  // and they were stated only in prose — so an assistant asked "what does it cost to launch a token on
  // LumosCore" had to parse a sentence instead of reading a figure.
  //
  // /launchpad/stellar, NOT /launchpad: the hub is a chooser and prices nothing, and the XRPL launchpad
  // is on reduced test pricing (~3.18 XRP, not $25 — see _xrplaunchpad.js). Publishing $25 against the
  // XRPL page, or against a chooser that offers both, would state a price we do not charge. That is the
  // same trap the launchpad hub card was left out of.
  const PRICED = {
    '/launchpad/stellar': {
      name: 'Token issuance on Stellar',
      price: '25',
      description: 'Issue a Stellar asset with no code. A flat fee covering the issuing account, the starting liquidity and network setup.',
    },
    '/list-your-token': {
      name: 'Curated listing review',
      price: '250',
      description: 'Apply for a curated listing on LumosCore. Reviewed by a person, and refunded in full if the listing is declined.',
    },
  };
  if (PRICED[canonPath]) {
    const svc = PRICED[canonPath];
    ld.push({
      '@context': 'https://schema.org',
      '@type': 'Service',
      name: svc.name,
      description: svc.description,
      provider: { '@id': PRIMARY_ORIGIN + '/#organization' },
      areaServed: 'Worldwide',
      offers: {
        '@type': 'Offer',
        price: svc.price,
        priceCurrency: 'USD',
        url: PRIMARY_ORIGIN + canonPath,
        availability: 'https://schema.org/InStock',
      },
    });
  }

  // Breadcrumbs only where there is a real hierarchy to describe.
  //
  // Built from the CANONICAL path, not the requested one. On an alias the two differ, and using the
  // request path made /trade emit a breadcrumb naming /trade as its own node -- structured data
  // asserting the page exists at the very url the canonical beside it defers away from. Same page,
  // same trail, whichever of its urls was asked for.
  const crumbs = [];
  const segsC = canonPath.split('/').filter(Boolean);
  if (segsC.length){
    crumbs.push({ '@type': 'ListItem', position: 1, name: 'Home', item: PRIMARY_ORIGIN + '/' });
    let acc = '';
    segsC.forEach(function(sg, i){
      acc += '/' + sg;
      crumbs.push({
        '@type': 'ListItem',
        position: i + 2,
        name: decodeURIComponent(sg).replace(/-/g, ' ').slice(0, 60),
        item: PRIMARY_ORIGIN + acc,
      });
    });
    ld.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: crumbs,
    });
  }

  // An article is a distinct entity with its own dates and author.
  if (seo && seo.post){
    const p = seo.post;
    const iso = (v) => { try { return new Date(+v || v).toISOString(); } catch (e) { return undefined; } };
    ld.push({
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: String(p.title || '').slice(0, 110),
      description: seo.desc,
      image: seo.image || undefined,
      datePublished: iso(p.publishedAt || p.publishAt || p.createdAt),
      dateModified: iso(p.updatedAt || p.publishedAt || p.publishAt),
      // AUTHOR STAYS THE ORGANISATION, DELIBERATELY. A named Person author is a stronger E-E-A-T
      // signal and it was the obvious thing to add here — but structured data has to describe what is
      // on the page, and these posts carry NO byline and the post record in lxapi/blog.js has no
      // author field at all. Naming a person in the markup of a page that names nobody is a mismatch,
      // and the kind that earns a manual action rather than a rich result.
      //
      // The way to earn it properly is a visible byline plus an author field in the editor; then this
      // reads it. Until then the honest publisher is the company, and the named human is attached
      // where the site really does name him — Organization.founder above.
      author: { '@type': 'Organization', name: 'LumosCore', '@id': PRIMARY_ORIGIN + '/#organization' },
      publisher: { '@id': PRIMARY_ORIGIN + '/#organization' },
      mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
      keywords: Array.isArray(p.tags) ? p.tags.join(', ') : undefined,
      articleSection: p.category || undefined,
      inLanguage: 'en',
    });
  }

  // NO KEYBOARD ON THE WAY BACK FROM THE WALLET (RAZA 2026-11-23: "Whenever I confirm the order from my wallet and
  // return back to LumosCore, whys always the keypad open ... on phone on all networks"). Signing hands the page to the
  // wallet app; the phone keeps the Amount field focused and reopens its keyboard when the page comes back. When the
  // page goes to the background the focused text field is let go, so there is nothing to reopen. Every HTML page, every
  // network, from here; a field the reader taps again works as before.
  // HEADER SEARCH FOLLOWS THE CONNECTED WALLET (RAZA 2026-11-24): _tools/lx-xsearch.browser.js, emitted by the build
  // as /assets/js/lx-xsearch.js. Plain (not deferred) so it registers before the page's own search.
  // ?v= IS THE VERSION: /assets/ is served immutable for a year, so a changed file needs a new number here.
  head.push('<script id="lx-xsearch" src="/assets/js/lx-xsearch.js?v=4"></scr' + 'ipt>');
  // MY EARNINGS on Trade (RAZA 2026-11-24): _tools/lx-earnings.browser.js, emitted as /assets/js/lx-earnings.js.
  head.push('<script id="lx-earnings" src="/assets/js/lx-earnings.js?v=5" defer></scr' + 'ipt>');
  // MY EARNINGS PAGE: on /earnings the wallet content stays hidden from the first paint (lx-earnings.js replaces it).
  head.push('<script id="lx-earnpage">if(location.pathname==="/earnings"||location.pathname==="/earnings/")document.documentElement.classList.add("lx-earn-page")</scr' + 'ipt><style id="lx-earnpage-css">html.lx-earn-page main.page>*:not(.lx-earnv),html.lx-earn-page section.lx-faq{display:none!important}</style>');   // v2: redesigned panel
  // RECENT MINTS on the Trade main page (RAZA 2026-11-24): _tools/lx-recentmints.browser.js -> /assets/js/lx-recentmints.js.
  head.push('<script id="lx-recentmints" src="/assets/js/lx-recentmints.js?v=17" defer></scr' + 'ipt>');
  head.push('<style id="lx-mobmenu">html body .slide-menu{width:min(84vw,330px)!important;max-width:330px!important;border-left:0!important;border-radius:20px 0 0 20px;box-shadow:-18px 0 48px rgba(0,0,0,.28);padding:14px 14px calc(18px + env(safe-area-inset-bottom,0px))!important;transition:right .32s cubic-bezier(.2,.8,.2,1)!important}html body .menu-overlay.open{background:rgba(8,8,12,.42)!important;backdrop-filter:blur(6px)!important;-webkit-backdrop-filter:blur(6px)!important}html body .slide-menu .menu-head{border-bottom:0!important;padding:2px 2px 10px 6px!important;margin-bottom:4px!important}html body .slide-menu .menu-head .lbl{font-weight:700!important;font-size:17px!important;line-height:1!important;font-family:inherit!important;letter-spacing:-.01em!important;text-transform:none!important;color:var(--text)!important}html body .slide-menu .menu-close{width:32px!important;height:32px!important;border-radius:50%!important;border:0!important;background:var(--surface-2)!important;color:var(--text-muted)!important}html body .slide-menu .menu-close svg{width:15px;height:15px}html body .slide-menu .menu-user{padding:10px 10px 10px 12px!important;border-radius:14px!important;margin:4px 0 2px!important;gap:10px!important}html body .slide-menu .menu-user .mu-link{gap:11px!important}html body .slide-menu .menu-user .mu-av{width:36px!important;height:36px!important;flex:0 0 36px!important}html body .slide-menu .menu-user .mu-name{font-size:13.5px!important;line-height:1.25}html body .slide-menu .menu-user .mu-sub{font-weight:500!important;font-size:12px!important;line-height:1.3!important;font-family:inherit!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:flex!important;gap:6px!important}html body .slide-menu .menu-user .mu-sub::before{width:6px!important;height:6px!important;flex:0 0 6px!important;box-shadow:0 0 0 2px rgba(53,192,127,.18)!important}html body .slide-menu .menu-user .mu-gear{width:32px!important;height:32px!important;flex:0 0 32px!important;border:0!important;background:transparent!important;border-radius:50%!important}html body .slide-menu .menu-group{font-weight:600!important;font-size:11px!important;line-height:1!important;font-family:inherit!important;letter-spacing:.06em!important;color:var(--text-soft)!important;padding:16px 10px 6px!important}html body .slide-menu .menu-links{gap:1px!important}html body .slide-menu .menu-links a{min-height:44px!important;padding:6px 10px!important;gap:12px!important;border-radius:11px!important;font-size:15px!important;font-weight:550!important;letter-spacing:-.005em;color:var(--text)!important}html body .slide-menu .menu-links a::after{content:none!important}html body .slide-menu .menu-links a>svg{width:16px!important;height:16px!important;padding:7px!important;border-radius:9px!important;background:var(--surface-2)!important;color:var(--text-muted)!important}html body .slide-menu .menu-links a.lx-mm-on{background:var(--surface-2)!important}html body .slide-menu .menu-links a.lx-mm-on>svg{background:var(--accent,#ea6a2c)!important;color:#fff!important}html body .slide-menu .menu-foot{border-top:0!important;padding-top:12px!important}html body .slide-menu .menu-theme-row{padding:6px 6px 6px 14px!important;border-radius:12px!important;font-size:14px!important;font-weight:550!important;min-height:44px}html body .slide-menu .menu-theme-row button{width:32px!important;height:32px!important;border-radius:50%!important;border:0!important;background:var(--surface)!important}html body .slide-menu .menu-user:has(> .mu-link[style*="none"]){display:none!important}</style><script id="lx-mobmenu-js">(function(){if(window.__lxMM)return;window.__lxMM=1;function mark(){var seg="/"+(location.pathname.split("/")[1]||"");var as=document.querySelectorAll(".slide-menu nav.menu-links > a");for(var i=0;i<as.length;i++){var h=as[i].getAttribute("href")||"";as[i].classList.toggle("lx-mm-on",h.length>1&&h===seg);}}document.addEventListener("DOMContentLoaded",mark);window.addEventListener("load",mark);document.addEventListener("click",function(){setTimeout(mark,0);},true);})();</scr' + 'ipt>');   // phone menu v1 (RAZA 2026-11-25)
  head.push('<script id="lx-lpform">(function(){var s=location.pathname.split("/").filter(Boolean);if(s[0]==="launchpad")document.documentElement.classList.add("lx-lpform");})();(function(){if(window.__lxTick)return;window.__lxTick=1;function ck(){var m=document.cookie.split("; ").filter(function(c){return c.indexOf("lx_chain=")===0;})[0];return m?m.slice(9):"stellar";}function rd(k){try{return JSON.parse(localStorage.getItem(k)||"null");}catch(e){return null;}}function bad(x){return !x||x==="$XLM"||x==="$XRP"||x==="$APT";}function fix(){var s=location.pathname.split("/").filter(Boolean);if(s[0]!=="launchpad")return;var net=ck();if(net!=="stellar"&&net!=="xrpl")return;var step=s[1],t="",sel="";if(step==="review"){var d=rd("lumos.launch.draft");t=d&&d.ticker;sel=".hero-ticker";}else if(step==="confirm"){var r=rd("lumos.launch.result");t=r&&(r.code||r.ticker||r.currency);sel=".result-ticker";}else return;t=String(t||"").trim();if(!t)return;if(net==="stellar")t=t.toUpperCase();var els=document.querySelectorAll(sel);for(var i=0;i<els.length;i++){var el=els[i],x=(el.textContent||"").trim();if(el.hasAttribute("data-logo")||bad(x)){el.setAttribute("data-lx-noswap","1");el.removeAttribute("data-logo");el.style.removeProperty("background");el.style.removeProperty("background-image");el.textContent="$"+t;}}if(step==="confirm"){var b=document.querySelectorAll(".primary-cta");for(var j=0;j<b.length;j++){var w=document.createTreeWalker(b[j],4);for(var n=w.nextNode();n;n=w.nextNode()){var v=n.nodeValue,o=v;["$XLM","$XRP","$APT"].forEach(function(z){v=v.split(z+" Token Page").join("$"+t+" Token Page");});if(v!==o)n.nodeValue=v;}}}}document.addEventListener("DOMContentLoaded",fix);window.addEventListener("load",fix);var k=0,iv=setInterval(function(){fix();if(++k>=15)clearInterval(iv);},1000);})();</scr' + 'ipt><style id="lx-lpform-css">html.lx-lpform body main.page .form-section{padding:24px!important;border-radius:16px!important;margin-bottom:14px!important}html.lx-lpform body main.page .section-head{display:flex!important;align-items:center!important;gap:10px!important;padding:0 0 18px!important;margin-bottom:18px!important;border-bottom:1px solid var(--border)!important}html.lx-lpform body main.page .section-head .step-badge,html.lx-lpform body main.page .collapsible-head .step-badge{width:24px!important;height:24px!important;min-width:24px!important;border-radius:50%!important;background:var(--surface-2)!important;color:var(--text-muted)!important;border:1px solid var(--border)!important;font-family:inherit!important;font-size:13.2px!important;font-weight:700!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;padding:0!important;font-variant-numeric:tabular-nums}html.lx-lpform body main.page .section-head h2{font-size:18.7px!important;font-weight:700!important;letter-spacing:-.01em!important;margin:0!important}html.lx-lpform body main.page .section-head .sub{display:none!important}html.lx-lpform body main.page .section-head .optional,html.lx-lpform body main.page .collapsible-head .opt{margin-left:auto!important;font-family:inherit!important;font-size:12.1px!important;font-weight:600!important;letter-spacing:.04em!important;text-transform:uppercase!important;color:var(--text-soft)!important;background:var(--surface-2)!important;border:0!important;border-radius:999px!important;padding:4px 9px!important}html.lx-lpform body main.page .collapsible-head .opt{margin-left:6px!important}html.lx-lpform body main.page .field{margin-bottom:18px!important}html.lx-lpform body main.page .field:last-child{margin-bottom:0!important}html.lx-lpform body main.page .field-label{font-size:14.3px!important;font-weight:600!important;color:var(--text)!important;margin-bottom:7px!important;display:flex!important;align-items:center!important;gap:3px!important}html.lx-lpform body main.page .field-label .helper{margin-left:auto!important;font-size:13.2px!important;font-weight:500!important;color:var(--text-soft)!important}html.lx-lpform body main.page .field-label .req{color:var(--accent)!important;font-weight:600!important}html.lx-lpform body main.page .input,html.lx-lpform body main.page .textarea{min-height:44px!important;padding:11px 14px!important;border-radius:10px!important;font-size:16px!important;background:var(--bg)!important;border:1px solid var(--border)!important;transition:border-color .15s,box-shadow .15s!important}html.lx-lpform body main.page .input.with-prefix{padding-left:38px!important}html.lx-lpform body main.page .textarea{min-height:84px!important;resize:vertical}html.lx-lpform body main.page .input:hover,html.lx-lpform body main.page .textarea:hover{border-color:var(--border-strong)!important}html.lx-lpform body main.page .input:focus,html.lx-lpform body main.page .textarea:focus{outline:0!important;border-color:var(--accent)!important;box-shadow:0 0 0 3px var(--accent-pale)!important}html.lx-lpform body main.page .input::placeholder,html.lx-lpform body main.page .textarea::placeholder{color:var(--text-soft)!important;font-family:"Hanken Grotesk",system-ui,sans-serif!important;letter-spacing:0!important}html.lx-lpform body main.page .input-prefix{left:14px!important;color:var(--text-soft)!important;font-size:15.4px!important}html.lx-lpform body main.page .input-suffix{font-family:inherit!important;font-size:12.7px!important;font-weight:600!important;letter-spacing:.04em!important;color:var(--text-soft)!important}html.lx-lpform body main.page .field-helper{margin-top:6px!important;font-size:13.2px!important;color:var(--text-soft)!important}html.lx-lpform body main.page .field-helper .count{font-family:inherit!important;font-variant-numeric:tabular-nums;font-size:13.2px!important}html.lx-lpform body main.page .row-2{gap:14px!important}html.lx-lpform body main.page .upload-zone{display:grid!important;grid-template-columns:auto 1fr!important;row-gap:2px!important;align-items:center!important;justify-content:flex-start!important;text-align:left!important;gap:14px!important;padding:14px 16px!important;min-height:0!important;border-radius:12px!important;background:var(--bg)!important;border:1px dashed var(--border-strong)!important;transition:border-color .15s,background .15s!important}html.lx-lpform body main.page .upload-zone:hover{border-color:var(--text-soft)!important;background:var(--surface-2)!important}html.lx-lpform body main.page .upload-zone .icon-circle{width:44px!important;height:44px!important;min-width:44px!important;margin:0!important;border-radius:11px!important;background:var(--surface-2)!important;color:var(--text-muted)!important}html.lx-lpform body main.page .upload-zone .ttl{font-size:15.4px!important;font-weight:600!important;margin:0 0 2px!important;color:var(--text)!important}html.lx-lpform body main.page .upload-zone .sub{font-size:13.2px!important;margin:0!important;color:var(--text-soft)!important}html.lx-lpform body main.page .upload-zone>div:not(.icon-circle){flex:0 1 auto}html.lx-lpform body main.page .slider-marks span{font-family:inherit!important;font-size:12.1px!important;color:var(--text-soft)!important;font-variant-numeric:tabular-nums}html.lx-lpform body main.page .num-box{font-family:inherit!important;font-size:16.5px!important;font-weight:700!important;border-radius:10px!important;height:44px!important;font-variant-numeric:tabular-nums}html.lx-lpform body main.page .num-suffix{color:var(--text-muted)!important;font-weight:600!important}html.lx-lpform body main.page .collapsible{border-radius:16px!important}html.lx-lpform body main.page .collapsible-head{padding:16px 24px!important}html.lx-lpform body main.page .collapsible-head .ttl{display:flex!important;align-items:center!important;gap:10px!important;font-size:18.7px!important;font-weight:700!important;letter-spacing:-.01em}html.lx-lpform body main.page .collapsible-head .ttl .step-badge{order:-1}html.lx-lpform body main.page .step-progress{border-radius:999px!important;padding:5px!important}html.lx-lpform body main.page .step-progress .step{border-radius:999px!important;font-size:14.9px!important;padding:6px 12px 6px 7px!important}html.lx-lpform body main.page .step-progress .step .n{font-family:inherit!important;font-size:12.7px!important;font-weight:700!important}html.lx-lpform body main.page .preview-card,html.lx-lpform body main.page .summary-card{border-radius:16px!important}html.lx-lpform body main.page .preview-head,html.lx-lpform body main.page .summary-head{padding:14px 20px!important}html.lx-lpform body main.page .preview-head .ttl,html.lx-lpform body main.page .summary-head .ttl{font-family:inherit!important;font-size:13.2px!important;font-weight:600!important;letter-spacing:.04em!important;color:var(--text-soft)!important}html.lx-lpform body main.page .preview-body{padding:22px 20px 20px!important}html.lx-lpform body main.page .preview-icon{width:64px!important;height:64px!important;border-radius:16px!important;margin:0 auto 12px!important}html.lx-lpform body main.page .preview-icon.empty{background:var(--surface-2)!important;border:1px solid var(--border)!important;color:var(--text-soft)!important}html.lx-lpform body main.page .preview-name{font-size:19.8px!important;font-weight:700!important;letter-spacing:-.01em}html.lx-lpform body main.page .preview-ticker{font-family:inherit!important;font-size:14.3px!important;font-weight:600!important;color:var(--text-muted)!important;margin-top:2px!important}html.lx-lpform body main.page .preview-desc{font-style:normal!important;font-size:14.9px!important;line-height:1.5!important;margin-top:10px!important}html.lx-lpform body main.page .preview-stat{padding:12px 20px!important}html.lx-lpform body main.page .preview-stat .lbl{font-size:12.1px!important;font-weight:600!important;letter-spacing:.04em!important;color:var(--text-soft)!important}html.lx-lpform body main.page .preview-stat .val{font-family:inherit!important;font-size:16.5px!important;font-weight:700!important;font-variant-numeric:tabular-nums;margin-top:3px!important}html.lx-lpform body main.page .summary-body{padding:8px 20px 20px!important}html.lx-lpform body main.page .cost-row{display:flex!important;align-items:baseline!important;justify-content:space-between!important;gap:12px!important;padding:10px 0!important;font-size:14.9px!important}html.lx-lpform body main.page .cost-row .k,html.lx-lpform body main.page .cost-total .k{color:var(--text-muted)!important;font-size:14.9px!important;font-weight:500!important;white-space:nowrap}html.lx-lpform body main.page .cost-row .v,html.lx-lpform body main.page .cost-total .v{font-family:inherit!important;font-size:15.4px!important;font-weight:650!important;font-variant-numeric:tabular-nums;text-align:right!important;white-space:nowrap!important;display:inline-flex!important;align-items:baseline!important;gap:6px!important}html.lx-lpform body main.page .cost-row .v span,html.lx-lpform body main.page .cost-total .v span{font-family:inherit!important;font-size:13.2px!important;font-weight:500!important;color:var(--text-soft)!important}html.lx-lpform body main.page .cost-total{display:flex!important;align-items:baseline!important;justify-content:space-between!important;margin-top:8px!important;padding:14px 0 16px!important;border:0!important;border-top:1px solid var(--border)!important;border-radius:0!important;background:transparent!important}html.lx-lpform body main.page .cost-total .k{color:var(--text)!important;font-weight:700!important;font-size:15.4px!important}html.lx-lpform body main.page .cost-total .v{font-size:18.7px!important;font-weight:800!important;color:var(--text)!important}html.lx-lpform body main.page .summary-cta{height:46px!important;border-radius:12px!important;box-shadow:none!important;font-size:16.5px!important;font-weight:700!important;transition:filter .15s!important}html.lx-lpform body main.page .summary-cta:hover{filter:brightness(1.07)}html.lx-lpform body main.page .upload-zone .icon-circle{grid-row:1/3!important}html.lx-lpform body main.page .row-2{margin-bottom:18px!important}html.lx-lpform body main.page .row-2>.field{margin-bottom:0!important}html.lx-lpform body main.page .form-section:has(> .collapsible){padding:0!important;border:0!important;background:transparent!important}html.lx-lpform body main.page .collapsible{background:var(--surface)!important;border:1px solid var(--border)!important}html.lx-lpform body main.page .slider-marks,html.lx-lpform body main.page .slider-marks span{font-family:"Hanken Grotesk",system-ui,sans-serif!important}html.lx-lpform body main.page .hero-card,html.lx-lpform body main.page .result-card{background-image:none!important;border-radius:16px!important}html.lx-lpform body main.page .hero-card::before,html.lx-lpform body main.page .hero-card::after,html.lx-lpform body main.page .result-card::before,html.lx-lpform body main.page .result-card::after,html.lx-lpform body main.page .result-top::before,html.lx-lpform body main.page .result-top::after{display:none!important}html.lx-lpform body main.page .hero-card{padding:22px 24px!important}html.lx-lpform body main.page .hero-icon{width:64px!important;height:64px!important;min-width:64px!important}html.lx-lpform body main.page .hero-name,html.lx-lpform body main.page .result-name{font-size:26px!important;font-weight:800!important;letter-spacing:-.02em!important}html.lx-lpform body main.page .hero-ticker,html.lx-lpform body main.page .result-ticker{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-size:13px!important;font-weight:700!important;color:var(--text-muted)!important;background:var(--surface-2)!important;border:1px solid var(--border)!important;border-radius:999px!important;padding:3px 10px!important}html.lx-lpform body main.page .hero-desc{font-size:16.5px!important;color:var(--text-muted)!important;line-height:1.5!important}html.lx-lpform body main.page .detail-card{border-radius:16px!important;margin-bottom:14px!important}html.lx-lpform body main.page .detail-head{padding:16px 24px!important}html.lx-lpform body main.page .detail-head .lhs{display:flex!important;align-items:center!important;gap:10px!important}html.lx-lpform body main.page .detail-head h2{font-size:18.7px!important;font-weight:700!important;letter-spacing:-.01em!important;margin:0!important}html.lx-lpform body main.page .detail-head .step-badge{width:24px!important;height:24px!important;min-width:24px!important;border-radius:50%!important;background:var(--surface-2)!important;color:var(--text-muted)!important;border:1px solid var(--border)!important;font-family:inherit!important;font-size:13px!important;font-weight:700!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;padding:0!important}html.lx-lpform body main.page .edit-btn{border-radius:999px!important;font-size:13.5px!important;font-weight:600!important;padding:6px 12px!important;background:var(--surface-2)!important;border:1px solid var(--border)!important;color:var(--text-muted)!important;text-decoration:none!important}html.lx-lpform body main.page .edit-btn:hover{color:var(--text)!important;border-color:var(--border-strong)!important}html.lx-lpform body main.page .detail-body{padding:6px 24px 14px!important}html.lx-lpform body main.page .detail-row{padding:12px 0!important;gap:16px!important}html.lx-lpform body main.page .detail-row .k{text-transform:none!important;letter-spacing:0!important;font-size:16.1px!important;font-weight:500!important;color:var(--text-soft)!important}html.lx-lpform body main.page .detail-row .v{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-size:17.1px!important;font-weight:600!important;font-variant-numeric:tabular-nums;line-height:1.45!important}html.lx-lpform body main.page .detail-row .v span{font-weight:500!important;color:var(--text-soft)!important}html.lx-lpform body main.page .detail-row .v.empty{font-style:normal!important;font-weight:500!important;color:var(--text-soft)!important}html.lx-lpform body main.page .pill.success{font-size:12.5px!important;font-weight:600!important;border-radius:999px!important;padding:3px 9px!important}html.lx-lpform body main.page .warning-card{border-radius:16px!important;padding:18px 20px!important;background-image:none!important}html.lx-lpform body main.page .warning-card .ttl{font-size:15.5px!important}html.lx-lpform body main.page .warning-card .desc{font-size:15.5px!important;line-height:1.55!important;color:var(--text-muted)!important}html.lx-lpform body main.page .wallet-info{border-radius:12px!important;padding:12px 14px!important;align-items:center!important;gap:12px!important}html.lx-lpform body main.page .wallet-info .lbl{font-size:11.5px!important;letter-spacing:.04em!important;color:var(--text-soft)!important}html.lx-lpform body main.page .wallet-info .addr{font-size:14px!important}html.lx-lpform body main.page .wallet-info .balance{font-size:14.5px!important;font-weight:600!important;color:var(--text-muted)!important;text-align:right!important;white-space:nowrap!important}html.lx-lpform body main.page .actions-row{gap:10px!important}html.lx-lpform body main.page .actions-row .btn{height:46px!important;border-radius:12px!important;text-decoration:none!important;font-size:15.5px!important;font-weight:700!important;box-shadow:none!important}html.lx-lpform body main.page .actions-row .btn *{text-decoration:none!important}html.lx-lpform body main.page #lx-lp-rev-err{font-size:14px!important;line-height:1.5!important;text-align:left!important;border-radius:10px!important;padding:10px 12px!important}html.lx-lpform body main.page .terms-foot{font-size:13.5px!important;color:var(--text-soft)!important}html.lx-lpform body main.page .step-progress .step.done .n{font-family:inherit!important}html.lx-lpform body main.page .success-ring{box-shadow:none!important;background:transparent!important;width:72px!important;height:72px!important}html.lx-lpform body main.page .success-ring::before,html.lx-lpform body main.page .success-ring::after{display:none!important}html.lx-lpform body main.page .success-check{box-shadow:none!important;width:56px!important;height:56px!important}html.lx-lpform body main.page .success-hero h1{font-size:33px!important;letter-spacing:-.02em!important}html.lx-lpform body main.page .success-hero p{font-size:17.5px!important;color:var(--text-muted)!important}html.lx-lpform body main.page .result-icon{width:56px!important;height:56px!important;min-width:56px!important}html.lx-lpform body main.page .verified-badge{font-size:12px!important;border-radius:999px!important;padding:3px 9px!important}html.lx-lpform body main.page .result-meta .addr,html.lx-lpform body main.page .tx-row .v,html.lx-lpform body main.page .tx-row .v.hash,html.lx-lpform body main.page .mono-mini{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums}html.lx-lpform body main.page .result-meta .addr,html.lx-lpform body main.page .tx-row .v.hash{background:var(--surface-2)!important;border-radius:6px!important;padding:2px 8px!important}html.lx-lpform body main.page .result-stats .stat{padding:14px 20px!important}html.lx-lpform body main.page .result-stats .lbl{font-size:13px!important;letter-spacing:.04em!important;color:var(--text-soft)!important}html.lx-lpform body main.page .result-stats .val{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-size:20px!important;font-weight:800!important;font-variant-numeric:tabular-nums;margin-top:4px!important}html.lx-lpform body main.page .result-stats .sub{font-size:13.5px!important;color:var(--text-soft)!important}html.lx-lpform body main.page .result-cta{height:48px!important;border-radius:12px!important;box-shadow:none!important;justify-content:center!important;font-size:16px!important}html.lx-lpform body main.page .timeline-card,html.lx-lpform body main.page .tx-card{border-radius:16px!important}html.lx-lpform body main.page .timeline .time{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums;font-size:14px!important;color:var(--text-soft)!important}html.lx-lpform body main.page .timeline .ttl{font-size:17px!important}html.lx-lpform body main.page .timeline .desc{font-size:15.5px!important;color:var(--text-muted)!important}html.lx-lpform body main.page .tx-row{padding:12px 0!important}html.lx-lpform body main.page .tx-row .k{font-size:16px!important;color:var(--text-soft)!important}html.lx-lpform body main.page .tx-row .v{font-size:16px!important;font-weight:600!important;color:var(--text)!important}html.lx-lpform body main.page .action-btn{border-radius:14px!important;padding:16px 18px!important}html.lx-lpform body main.page .action-btn .ttl{font-size:17px!important}html.lx-lpform body main.page .action-btn .sub{font-size:14.5px!important;color:var(--text-soft)!important}html.lx-lpform body main.page .actions-grid .action-btn:first-child{font-size:17px!important;font-weight:700!important;line-height:1.35!important}html.lx-lpform body main.page .result-ticker:empty{display:none!important}@media (max-width:640px){html.lx-lpform body main.page .result-stats .stat{padding:12px 12px!important;min-width:0!important}html.lx-lpform body main.page .result-stats .val{font-size:16px!important}html.lx-lpform body main.page .result-stats .lbl{font-size:11px!important}html.lx-lpform body main.page .hero-name,html.lx-lpform body main.page .result-name{font-size:22px!important}}html.lx-lpform body .bottom-bar .btn,html.lx-lpform body .bottom-bar .btn *{text-decoration:none!important}html.lx-lpform body .bottom-bar .btn{border-radius:12px!important;box-shadow:none!important;font-weight:700!important}html.lx-lpform body .bottom-bar #lx-lp-rev-err,html.lx-lpform body .bottom-bar [id*="err"]{text-align:left!important;border-radius:10px!important;line-height:1.5!important}html.lx-lpform body main.page .hero-ticker:empty{display:none!important}html.lx-lpform body main.page .detail-row .v *,html.lx-lpform body main.page .wallet-info .balance,html.lx-lpform body main.page .wallet-info .balance *{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums}</style>');   // Launchpad restyle v2 + ticker pill fix (RAZA 2026-11-25)
  head.push('<script id="lx-bridgesty">(function(){if(window.__lxBrSty)return;window.__lxBrSty=1;var s=location.pathname.split("/").filter(Boolean);if(s[0]!=="bridge"||s.length>2)return;function cl(){var h=document.documentElement;if(h)h.classList.add("lx-bridge");}cl();document.addEventListener("DOMContentLoaded",cl);})();</scr' + 'ipt><style id="lx-bridgesty-css">html.lx-bridge body .br-wizard{padding-bottom:24px!important}html.lx-bridge body .br-step:has(.brd-trigger) .br-io{max-width:560px!important;width:100%!important;margin:18px 0 0!important;display:flex!important;flex-direction:column!important;align-items:stretch!important}html.lx-bridge body .br-step:has(.brd-trigger) .br-netbox{width:100%!important;max-width:none!important}html.lx-bridge body .br-step:has(.brd-trigger) .br-actions{max-width:560px!important;width:100%!important;margin:18px 0 0!important;padding:0!important;display:flex!important}html.lx-bridge body .br-step:has(.brd-trigger) .br-actions .br-next{flex:1 1 auto!important;width:100%!important}html.lx-bridge body .br-netbox .l{font-size:12px!important;font-weight:600!important;letter-spacing:.04em!important;color:var(--text-soft)!important;margin-bottom:7px!important}html.lx-bridge body .br-netchip{min-height:54px!important;height:auto!important;padding:12px 14px!important;border-radius:12px!important;transition:border-color .15s!important}html.lx-bridge body .brd-trigger:hover{border-color:var(--border-strong)!important}html.lx-bridge body .br-swapmid{min-height:0!important;padding:8px 0!important;justify-content:center!important;display:flex!important}html.lx-bridge body .br-swapmid button{width:36px!important;height:36px!important;border-radius:50%!important;background:var(--surface-2)!important;border:1px solid var(--border)!important;color:var(--text-muted)!important;box-shadow:none!important;font-size:15px!important}html.lx-bridge body .br-swapmid button:hover{color:var(--text)!important;border-color:var(--border-strong)!important}html.lx-bridge body .br-next,html.lx-bridge body .br-back{height:46px!important;border-radius:12px!important;box-shadow:none!important;font-size:15.5px!important;font-weight:700!important}html.lx-bridge body .br-next.lx-disabled,html.lx-bridge body .br-next:disabled{background:var(--surface-2)!important;color:var(--text-soft)!important;border:1px solid var(--border)!important;opacity:1!important;filter:none!important;box-shadow:none!important}html.lx-bridge body .br-steps .br-sd .b{font-family:inherit!important;font-weight:700!important}html.lx-bridge body .lx-brr-tag{background:var(--surface-2)!important;color:var(--text-muted)!important;border:1px solid var(--border)!important;box-shadow:none!important;font-weight:600!important;letter-spacing:.03em!important}html.lx-bridge body .lx-brr.on .lx-brr-tag,html.lx-bridge body .lx-brr.active .lx-brr-tag,html.lx-bridge body .lx-brr[aria-pressed="true"] .lx-brr-tag{color:var(--accent)!important;border-color:transparent!important;background:var(--accent-pale)!important}html.lx-bridge body .lx-brr{border-radius:12px!important;box-shadow:none!important}html.lx-bridge body .lx-brr-stats .lx-brs-v{font-variant-numeric:tabular-nums}html.lx-bridge body .br-txwrap{border-radius:16px!important}html.lx-bridge body .lx-brtxpg-p{border-radius:8px!important;font-family:inherit!important}@media (max-width:760px){html.lx-bridge body .br-wizard{padding-bottom:18px!important}html.lx-bridge body .br-step:has(.brd-trigger) .br-io,html.lx-bridge body .br-step:has(.brd-trigger) .br-actions{max-width:none!important}html.lx-bridge body .br-step .br-actions{margin-top:14px!important}}html.lx-bridge body .br-wizard:has(.brd-trigger),html.lx-bridge body .br-step:has(.brd-trigger){min-height:0!important}html.lx-bridge body .br-wizard .br-step .br-swapmid button,html.lx-bridge body .br-wizard .br-step .br-swapmid button:hover{background:var(--surface-2)!important;border:1px solid var(--border)!important;color:var(--text-muted)!important;box-shadow:none!important;outline:0!important}@media (min-width:901px){html.lx-bridge body .br-step:has(.brd-trigger) .br-io{max-width:none!important;display:grid!important;grid-template-columns:minmax(0,1fr) 40px minmax(0,1fr)!important;align-items:end!important;column-gap:12px!important}html.lx-bridge body .br-step:has(.brd-trigger) .br-swapmid{padding:0 0 9px!important;width:auto!important}html.lx-bridge body .br-step:has(.brd-trigger) .br-swapmid button{transform:rotate(90deg)}html.lx-bridge body .br-step:has(.brd-trigger) .br-actions{max-width:none!important}}</style>');   // Bridge restyle v1.1: step 1 side by side (RAZA 2026-11-25)
  head.push('<script id="lx-walletsty">(function(){if(window.__lxWlSty)return;window.__lxWlSty=1;var s=location.pathname.split("/").filter(Boolean);if(!(s[0]==="wallet"&&s.length===1))return;function cl(){var h=document.documentElement;if(h)h.classList.add("lx-wallet");}cl();document.addEventListener("DOMContentLoaded",cl);})();</scr' + 'ipt><style id="lx-walletsty-css">html.lx-wallet body main.page .hero{background-image:none!important;box-shadow:none!important}html.lx-wallet body main.page .hero::before,html.lx-wallet body main.page .hero::after{display:none!important}html.lx-wallet body main.page .hero .value,html.lx-wallet body main.page .hero .value *,html.lx-wallet body main.page .hero .sub-value,html.lx-wallet body main.page .hero .sub-value *{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums;letter-spacing:-.02em!important}html.lx-wallet body main.page .hero .sub-value{font-weight:800!important}html.lx-wallet body main.page .hero .value{font-weight:600!important;color:var(--text-muted)!important}html.lx-wallet body main.page .hero .lbl{font-size:12.5px!important;font-weight:600!important;letter-spacing:.04em!important;color:var(--text-soft)!important}html.lx-wallet body main.page .chart-axis span,html.lx-wallet body main.page .tf-btn{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums}html.lx-wallet body main.page .chart-axis span{font-size:12px!important;color:var(--text-soft)!important}html.lx-wallet body main.page .tf-btn{font-weight:600!important;border-radius:8px!important}html.lx-wallet body main.page .qa-btn{border-radius:10px!important;box-shadow:none!important}html.lx-wallet body main.page .assets-card table td{padding-top:12px!important;padding-bottom:12px!important;vertical-align:middle!important}html.lx-wallet body main.page .assets-card .p1,html.lx-wallet body main.page .assets-card .p1 *,html.lx-wallet body main.page .assets-card .b1,html.lx-wallet body main.page .assets-card .b2,html.lx-wallet body main.page .assets-card .lx-pxlm,html.lx-wallet body main.page .assets-card .lx-hd,html.lx-wallet body main.page .assets-card .lx-asb-t,html.lx-wallet body main.page .assets-card .lx-iss,html.lx-wallet body main.page .assets-card .lxp{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums;letter-spacing:0!important}html.lx-wallet body main.page .assets-card .p1 span:first-child{font-size:17px!important;font-weight:650!important}html.lx-wallet body main.page .assets-card .lx-chg{font-size:12.5px!important;font-weight:600!important}html.lx-wallet body main.page .assets-card .lx-pxlm{font-size:12.5px!important;color:var(--text-soft)!important;margin-top:2px!important}html.lx-wallet body main.page .assets-card .b1{font-size:16.5px!important;font-weight:650!important}html.lx-wallet body main.page .assets-card .b2{font-size:13px!important;color:var(--text-soft)!important}html.lx-wallet body main.page .assets-card .nm{font-size:16.5px!important;font-weight:700!important}html.lx-wallet body main.page .assets-card .lx-hd,html.lx-wallet body main.page .assets-card .lx-asb-t{font-size:12.5px!important;color:var(--text-soft)!important}html.lx-wallet body main.page .assets-card .lx-iss{font-size:11.5px!important;color:var(--text-soft)!important}html.lx-wallet body main.page .assets-card .ico{width:30px!important;height:30px!important;min-width:30px!important}html.lx-wallet body main.page .qa-row-btn{height:32px!important;border-radius:9px!important;padding:0 11px!important;font-size:14px!important;font-weight:600!important;border:1px solid var(--border)!important;background:var(--surface)!important;box-shadow:none!important}html.lx-wallet body main.page .qa-row-btn:hover{border-color:var(--border-strong)!important}html.lx-wallet body main.page .qa-row-btn.icon-only{border-color:transparent!important;background:transparent!important;width:32px!important;padding:0!important}html.lx-wallet body main.page .day-divider{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-size:12px!important;font-weight:600!important;letter-spacing:.04em!important;color:var(--text-soft)!important}html.lx-wallet body main.page .activity-row{padding-top:11px!important;padding-bottom:11px!important;min-height:0!important}html.lx-wallet body main.page .activity-info .type{font-size:16px!important;font-weight:650!important}html.lx-wallet body main.page .activity-info .meta,html.lx-wallet body main.page .activity-info .meta *{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-size:14px!important}html.lx-wallet body main.page .activity-info .meta{color:var(--text-soft)!important}html.lx-wallet body main.page .activity-info .lx-addr-link{color:var(--text-muted)!important;text-decoration:none!important;border-bottom:1px dashed var(--border-strong)!important}html.lx-wallet body main.page .activity-info .lx-addr-link:hover{color:var(--text)!important}html.lx-wallet body main.page .activity-amt .a1,html.lx-wallet body main.page .activity-amt .a2{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums}html.lx-wallet body main.page .activity-amt .a1{font-size:16.5px!important;font-weight:650!important}html.lx-wallet body main.page .activity-amt .a2{font-size:12.5px!important;color:var(--text-soft)!important}html.lx-wallet body main.page .activity-icon{width:32px!important;height:32px!important;min-width:32px!important;border-radius:9px!important}html.lx-wallet body main.page .asset-tabs .cnt,html.lx-wallet body main.page .lx-wctab .cnt{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums;font-weight:600!important}html.lx-wallet body .lxmw-amt .a,html.lx-wallet body .lxmw-amt .u,html.lx-wallet body .lxmw-row .lx-hd,html.lx-wallet body .lxmw-row .lx-iss{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums;letter-spacing:0!important}html.lx-wallet body .lxmw-amt .a{font-size:15px!important;font-weight:650!important}html.lx-wallet body .lxmw-amt .u{font-size:12px!important;color:var(--text-soft)!important}html.lx-wallet body .lxmw-row .lx-hd{font-size:12px!important;color:var(--text-soft)!important}html.lx-wallet body .lxmw-row .lx-iss{font-size:11px!important;color:var(--text-soft)!important}html.lx-wallet body .lxmw-nm{font-size:15px!important;font-weight:700!important}html.lx-wallet body .lxmw-astacts{margin-top:8px!important;gap:8px!important}html.lx-wallet body .lxmw-astbtn{height:30px!important;border-radius:9px!important;font-size:13px!important;font-weight:600!important;box-shadow:none!important}</style>');   // Wallet restyle v1 (RAZA 2026-11-25)
  head.push('<script id="lx-rewardsty">(function(){if(window.__lxRwSty)return;window.__lxRwSty=1;var s=location.pathname.split("/").filter(Boolean);if(!(s[0]==="rewards"&&s.length<=2))return;function cl(){var h=document.documentElement;if(h)h.classList.add("lx-rewards");}cl();document.addEventListener("DOMContentLoaded",cl);})();</scr' + 'ipt><style id="lx-rewardsty-css">html.lx-rewards body main.page .rwpage .mono,html.lx-rewards body main.page .rwpage .mono *{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums;letter-spacing:-.01em!important}html.lx-rewards body main.page .rwpage .hero{background-image:none!important;box-shadow:none!important}html.lx-rewards body main.page .rwpage .hero::before,html.lx-rewards body main.page .rwpage .hero::after{display:none!important}html.lx-rewards body main.page .rwpage .hstat .v{font-size:28px!important;font-weight:800!important}html.lx-rewards body main.page .rwpage .hstat .v small,html.lx-rewards body main.page .rwpage .amt-big small{font-size:13px!important;font-weight:600!important;color:var(--text-soft)!important;letter-spacing:.02em!important;margin-left:4px!important}html.lx-rewards body main.page .rwpage .hstat .k{font-size:14px!important;color:var(--text-soft)!important}html.lx-rewards body main.page .rwpage .cd .u{border-radius:12px!important}html.lx-rewards body main.page .rwpage .elig .ev{font-size:18px!important;font-weight:700!important}html.lx-rewards body main.page .rwpage .elig .er.tot .ev{font-size:24px!important;font-weight:800!important}html.lx-rewards body main.page .rwpage .amt-big{font-size:32px!important;font-weight:800!important}html.lx-rewards body main.page .rwpage .pa-row .r,html.lx-rewards body main.page .rwpage .pa-row .r b{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums}@media (max-width:760px){html.lx-rewards body main.page .rwpage,html.lx-rewards body main.page .rwpage .wrap{padding-left:0!important;padding-right:0!important}html.lx-rewards body main.page .rwpage .hero{padding:18px 16px!important}html.lx-rewards body main.page .rwpage .hstats{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:10px!important}html.lx-rewards body main.page .rwpage .hstat{min-width:0!important}html.lx-rewards body main.page .rwpage .hstat .v{font-size:17px!important;white-space:nowrap}html.lx-rewards body main.page .rwpage .hstat .v small{display:block!important;margin:2px 0 0!important;font-size:11px!important}html.lx-rewards body main.page .rwpage .hstat .k{font-size:11.5px!important;line-height:1.3!important}html.lx-rewards body main.page .rwpage .elig{padding:6px 16px!important}html.lx-rewards body main.page .rwpage .elig .er{padding:14px 0!important;width:auto!important}html.lx-rewards body main.page .rwpage .elig .ev{font-size:16px!important}html.lx-rewards body main.page .rwpage .elig .er.tot .ev{font-size:19px!important}}</style>');   // Rewards restyle v1 (RAZA 2026-11-25)
  head.push('<script id="lx-mcpsty">(function(){if(window.__lxMcSty)return;window.__lxMcSty=1;var s=location.pathname.split("/").filter(Boolean);if(!(s[0]==="mcp"&&s.length===1))return;function cl(){var h=document.documentElement;if(h)h.classList.add("lx-mcp");}cl();function fix(){cl();var c=document.querySelector(".mcp-wrap .mcp-crumb");if(c&&!c.querySelector(".lx-mcback")){while(c.firstChild)c.removeChild(c.firstChild);var a=document.createElement("a");a.className="lx-mcback";a.href="/dashboard";var NS="http://www.w3.org/2000/svg",sv=document.createElementNS(NS,"svg");sv.setAttribute("viewBox","0 0 24 24");sv.setAttribute("fill","none");sv.setAttribute("stroke","currentColor");sv.setAttribute("stroke-width","2");sv.setAttribute("stroke-linecap","round");sv.setAttribute("stroke-linejoin","round");var pa=document.createElementNS(NS,"path");pa.setAttribute("d","M19 12H5M12 19l-7-7 7-7");sv.appendChild(pa);a.appendChild(sv);a.appendChild(document.createTextNode("Back to dashboard"));c.appendChild(a);}var t=document.querySelectorAll(".nb-tab.active");for(var i=0;i<t.length;i++)t[i].classList.remove("active");}document.addEventListener("DOMContentLoaded",fix);window.addEventListener("load",fix);var k=0,iv=setInterval(function(){fix();if(++k>=20)clearInterval(iv);},600);})();</scr' + 'ipt><style id="lx-mcpsty-css">html.lx-mcp body main.page .mcp-wrap .mcp-crumb{margin:0 0 18px!important;padding:0!important}html.lx-mcp body main.page .mcp-wrap .lx-mcback{display:inline-flex!important;align-items:center!important;gap:6px!important;font-size:15px!important;font-weight:600!important;color:var(--text-muted)!important;text-decoration:none!important}html.lx-mcp body main.page .mcp-wrap .lx-mcback:hover{color:var(--text)!important}html.lx-mcp body main.page .mcp-wrap .lx-mcback svg{width:14px;height:14px}html.lx-mcp body main.page .mcp-wrap section.lxh{background:transparent!important;background-image:none!important;border:0!important;box-shadow:none!important;border-radius:0!important;overflow:visible!important;padding:0!important;margin:0 0 36px!important}html.lx-mcp body main.page .mcp-wrap .lxh-grid,html.lx-mcp body main.page .mcp-wrap .lxh-glow,html.lx-mcp body main.page .mcp-wrap .lxh-particles{display:none!important}html.lx-mcp body main.page .mcp-wrap .lxh-in{padding:0!important;gap:40px!important;align-items:flex-start!important}html.lx-mcp body main.page .mcp-wrap .lxh-badge{background:var(--surface-2)!important;border:1px solid var(--border)!important;border-radius:999px!important;box-shadow:none!important;padding:4px 11px!important}html.lx-mcp body main.page .mcp-wrap .lxh-badge span{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-size:12.5px!important;font-weight:600!important;letter-spacing:0!important;text-transform:none!important;color:var(--text-muted)!important}html.lx-mcp body main.page .mcp-wrap .lxh-l h1{font-size:40px!important;line-height:1.12!important;letter-spacing:-.02em!important;margin:14px 0 12px!important}html.lx-mcp body main.page .mcp-wrap .lxh-l h1 br{display:none!important}html.lx-mcp body main.page .mcp-wrap .lxh-l h1 .grad::before{content:" "}html.lx-mcp body main.page .mcp-wrap .lxh-l h1 .grad{background:none!important;-webkit-background-clip:border-box!important;background-clip:border-box!important;-webkit-text-fill-color:var(--accent)!important;color:var(--accent)!important}html.lx-mcp body main.page .mcp-wrap .lxh-sub{font-size:16.5px!important;line-height:1.6!important;color:var(--text-muted)!important}html.lx-mcp body main.page .mcp-wrap .lxh-install{border-radius:12px!important;box-shadow:none!important}html.lx-mcp body main.page .mcp-wrap .lxh-btn{text-transform:none!important;letter-spacing:0!important;font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-size:15.5px!important;font-weight:700!important;height:46px!important;border-radius:12px!important;box-shadow:none!important;filter:none!important}html.lx-mcp body main.page .mcp-wrap .lxh-term{box-shadow:none!important;border-radius:14px!important}html.lx-mcp body main.page .mcp-wrap .lxh-term .dots i{background:var(--border-strong)!important;box-shadow:none!important}html.lx-mcp body main.page .mcp-wrap .lxh-strip{background:var(--surface)!important;background-image:none!important;border:1px solid var(--border)!important;border-radius:16px!important;margin-top:28px!important;box-shadow:none!important}html.lx-mcp body main.page .mcp-wrap .lxh-strip .v{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-size:26px!important;font-weight:800!important;font-variant-numeric:tabular-nums}html.lx-mcp body main.page .mcp-wrap .lxh-strip .l{font-family:"Hanken Grotesk",system-ui,sans-serif!important;text-transform:none!important;letter-spacing:0!important;font-size:14px!important;color:var(--text-soft)!important}@media (max-width:760px){html.lx-mcp body main.page .mcp-wrap .lxh-l h1{font-size:30px!important}html.lx-mcp body main.page .mcp-wrap .lxh-sub{font-size:15px!important}html.lx-mcp body main.page .mcp-wrap .lxh-strip{margin-top:20px!important}html.lx-mcp body main.page .mcp-wrap .lxh-strip .v{font-size:20px!important}html.lx-mcp body main.page .mcp-wrap .lxh-strip .l{font-size:12px!important}}</style>');   // MCP page v1: matches the app pages (RAZA 2026-11-25)
  head.push('<script id="lx-lumossty">(function(){if(window.__lxLmSty)return;window.__lxLmSty=1;var s=location.pathname.split("/").filter(Boolean);if(!(s[0]==="lumos"&&s.length<=2))return;function cl(){var h=document.documentElement;if(h)h.classList.add("lx-lumos");}cl();function fix(){cl();var b=document.querySelectorAll(".crumb-bar");for(var i=0;i<b.length;i++){var e=b[i];if(!(e.textContent||"").trim()&&!e.querySelector("a,button,img,svg,input"))e.classList.add("lx-lmempty");}}document.addEventListener("DOMContentLoaded",fix);window.addEventListener("load",fix);var k=0,iv=setInterval(function(){fix();if(++k>=10)clearInterval(iv);},800);})();</scr' + 'ipt><style id="lx-lumossty-css">html.lx-lumos body .lh-card,html.lx-lumos body .util-card.fee{background-image:none!important;box-shadow:none!important}html.lx-lumos body .lh-card::before,html.lx-lumos body .lh-card::after{display:none!important}html.lx-lumos body .ticker-pill,html.lx-lumos body .lx-lt-dom span,html.lx-lumos body .hero-price-block .price,html.lx-lumos body .lx-pricemeta .change,html.lx-lumos body .cstat .val,html.lx-lumos body .chart-tooltip .ct-date,html.lx-lumos body .ct-row .ct-price,html.lx-lumos body .chart-tooltip .ct-sub,html.lx-lumos body .lx-cdates span,html.lx-lumos body .util-card .threshold,html.lx-lumos body .lxu-figure .lxu-off,html.lx-lumos body .lxu-eco-id,html.lx-lumos body .supply-totem .big,html.lx-lumos body .alloc-row .amount,html.lx-lumos body .alloc-row .pct{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums;letter-spacing:-.005em!important}html.lx-lumos body .ticker-pill{font-size:13.5px!important;font-weight:700!important;border-radius:999px!important;padding:3px 10px!important}html.lx-lumos body .lx-lt-dom span{font-weight:600!important}html.lx-lumos body .hero-price-block .price{font-size:34px!important;font-weight:800!important;letter-spacing:-.02em!important}html.lx-lumos body .lx-pricemeta .change{font-size:13px!important;font-weight:700!important;border-radius:999px!important;padding:2px 9px!important}html.lx-lumos body .hero-actions .btn-primary,html.lx-lumos body .hero-actions .btn-secondary{border-radius:10px!important;box-shadow:none!important}html.lx-lumos body .cstat .val{font-size:24px!important;font-weight:800!important}html.lx-lumos body .cstat .lbl{letter-spacing:.04em!important}html.lx-lumos body .lx-cdates span{font-size:12px!important;color:var(--text-soft)!important}html.lx-lumos body .util-card .threshold{font-size:12px!important;font-weight:700!important;border-radius:999px!important;padding:2px 9px!important}html.lx-lumos body .lxu-figure .lxu-off{font-size:11.5px!important;font-weight:800!important;text-transform:none!important;letter-spacing:0!important}html.lx-lumos body .lxu-eco-id{font-size:12px!important;color:var(--text-soft)!important}html.lx-lumos body .alloc-row .amount{font-weight:700!important}html.lx-lumos body .supply-totem .big{font-weight:800!important;letter-spacing:-.03em!important}@media (min-width:901px){html.lx-lumos body .lh-stats{grid-template-columns:repeat(4,minmax(0,1fr))!important}}html.lx-lumos body .crumb-bar.lx-lmempty{display:none!important}html.lx-lumos body .tkr,html.lx-lumos body .price-row .price,html.lx-lumos body .price-row .change,html.lx-lumos body .net-tag{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums;letter-spacing:-.005em!important}html.lx-lumos body .tkr{font-size:13px!important;font-weight:700!important;border-radius:999px!important}html.lx-lumos body .price-row .price{font-weight:800!important;letter-spacing:-.02em!important}html.lx-lumos body .price-row .change{font-weight:700!important;border-radius:999px!important;white-space:nowrap!important}html.lx-lumos body .net-tag{font-weight:600!important}</style>');   // $LUMOS page v1 (RAZA 2026-11-25)
  head.push('<script id="lx-dashsty">(function(){if(window.__lxDbSty)return;window.__lxDbSty=1;var s=location.pathname.split("/").filter(Boolean);if(!(s[0]==="dashboard"&&s.length<=2))return;function cl(){var h=document.documentElement;if(h)h.classList.add("lx-dash");}cl();document.addEventListener("DOMContentLoaded",cl);})();</scr' + 'ipt><style id="lx-dashsty-css">html.lx-dash body main.page .lx-xt-lbl,html.lx-dash body main.page .lx-xt-price,html.lx-dash body main.page .lx-xt-chg,html.lx-dash body main.page .lx-vpt .val,html.lx-dash body main.page .lx-vpt .lbl,html.lx-dash body main.page .lx-dbx-v,html.lx-dash body main.page .lx-act24,html.lx-dash body main.page .lx-actwho,html.lx-dash body main.page .lx-frr .time{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums}html.lx-dash body main.page .lx-xt-lbl{letter-spacing:.02em!important;font-weight:700!important;font-size:15px!important}html.lx-dash body main.page .lx-xt-price{font-weight:800!important;letter-spacing:-.02em!important}html.lx-dash body main.page .lx-xt-chg{font-weight:700!important;letter-spacing:0!important}html.lx-dash body main.page .lx-vpt .val{font-weight:800!important;letter-spacing:-.01em!important}html.lx-dash body main.page .lx-vpt .lbl{letter-spacing:.04em!important;font-size:11.5px!important;font-weight:600!important}html.lx-dash body main.page .lx-dbx-v{font-weight:700!important;letter-spacing:-.005em!important}html.lx-dash body main.page .lx-act24{font-weight:700!important;letter-spacing:0!important}html.lx-dash body main.page .lx-actwho{letter-spacing:0!important}html.lx-dash body main.page .quick-card{padding:18px 20px!important;min-height:0!important;height:auto!important;border-radius:16px!important}html.lx-dash body main.page .quick-card{gap:12px!important}html.lx-dash body main.page .quick-card .top{margin-bottom:0!important}html.lx-dash body main.page .quick-card .ic-lg{width:38px!important;height:38px!important}html.lx-dash body main.page .quick-card .bottom .ttl{font-size:18px!important;line-height:1.3!important;margin:0 0 4px!important}html.lx-dash body main.page .quick-card .bottom .desc{font-size:14.5px!important;line-height:1.5!important;margin:0!important;color:var(--text-muted)!important}@media (max-width:760px){html.lx-dash body main.page .quick-card{padding:14px 14px!important}html.lx-dash body main.page .quick-card .top{margin-bottom:10px!important}html.lx-dash body main.page .quick-card .bottom .ttl{font-size:15.5px!important}html.lx-dash body main.page .quick-card .bottom .desc{font-size:12.5px!important}}</style>');   // Dashboard v1 (RAZA 2026-11-25)
  head.push('<style id="lx-hubsty-css">html.lx-lp-on body section.lx-lp{min-height:0!important;padding-top:48px!important;padding-bottom:48px!important}html.lx-lp-on body section.lx-lp .lx-lp-sub{max-width:520px;margin-left:auto!important;margin-right:auto!important}</style>');   // hubs: no forced 740px band (RAZA 2026-11-25)
  head.push('<script id="lx-tradesty">(function(){if(window.__lxTrSty)return;window.__lxTrSty=1;var s=location.pathname.split("/").filter(Boolean);if(!(s[0]==="trade"&&s.length<=2))return;function cl(){var h=document.documentElement;if(h)h.classList.add("lx-trade");}cl();document.addEventListener("DOMContentLoaded",cl);})();</scr' + 'ipt><style id="lx-tradesty-css">html.lx-trade body main.page table td,html.lx-trade body main.page table td *,html.lx-trade body main.page .lx-rm-chg,html.lx-trade body main.page .mdx-mk-rank,html.lx-trade body main.page .mdx-mk-vol,html.lx-trade body main.page .mdx-mk-vol *,html.lx-trade body main.page .mdx-mk-price,html.lx-trade body main.page .mdx-mk-pct,html.lx-trade body .row .lab,html.lx-trade body .row .v-h,html.lx-trade body .row .v-l{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums}html.lx-trade body main.page table td{padding-top:11px!important;padding-bottom:11px!important}html.lx-trade body main.page .dex-mk-rank{font-size:12.5px!important;color:var(--text-soft)!important}html.lx-trade body main.page .dex-mk-pair-name .sub{white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;max-width:200px!important;display:block!important;font-size:12.5px!important;color:var(--text-soft)!important}html.lx-trade body main.page .dex-mk-change{font-weight:700!important}html.lx-trade body main.page .lx-rm-chg{font-weight:700!important;letter-spacing:0!important}html.lx-trade body main.page .mdx-mk-price{font-weight:700!important;letter-spacing:-.01em!important}html.lx-trade body main.page .mdx-mk-pct{font-weight:700!important}html.lx-trade body main.page .mdx-mk-rank{font-size:11.5px!important;color:var(--text-soft)!important}html.lx-trade body main.page .mdx-mk-vol{font-size:12.5px!important;color:var(--text-soft)!important}</style>');   // Trade page v1 (RAZA 2026-11-25)
  head.push('<script id="lx-pooldetsty">(function(){if(window.__lxPdSty)return;window.__lxPdSty=1;var s=location.pathname.split("/").filter(Boolean);if(!(s[0]==="pools"&&s.length>=3))return;function cl(){var h=document.documentElement;if(h)h.classList.add("lx-pooldet");}cl();document.addEventListener("DOMContentLoaded",cl);})();</scr' + 'ipt><style id="lx-pooldetsty-css">html.lx-pooldet body .ph-id span,html.lx-pooldet body .ph-price .v,html.lx-pooldet body .ph-price .s,html.lx-pooldet body .ph-price .value,html.lx-pooldet body .ph-price .vs,html.lx-pooldet body .ph-stat .v,html.lx-pooldet body .ph-stat .s,html.lx-pooldet body .ph-stat .s *,html.lx-pooldet body .lx-unit,html.lx-pooldet body table.tx td,html.lx-pooldet body table.tx td *,html.lx-pooldet body .mp-amount,html.lx-pooldet body .mp-asset-amt,html.lx-pooldet body .mp-fee-val,html.lx-pooldet body .mp-fee-val *,html.lx-pooldet body .part-addr,html.lx-pooldet body .r strong,html.lx-pooldet body .value,html.lx-pooldet body .vs{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums}html.lx-pooldet body .ph-price .v,html.lx-pooldet body .ph-price .value{font-weight:800!important;letter-spacing:-.02em!important}html.lx-pooldet body .ph-stat .head{letter-spacing:.02em!important;font-size:11px!important;line-height:1.3!important}html.lx-pooldet body .ph-stat .v{font-weight:800!important;letter-spacing:-.01em!important}html.lx-pooldet body .ph-stat .s{color:var(--text-soft)!important}html.lx-pooldet body .lx-unit{font-weight:600!important;color:var(--text-soft)!important}html.lx-pooldet body table.tx td{white-space:nowrap!important;padding:11px 10px!important;font-size:13.5px!important}html.lx-pooldet body table.tx td .lx-waddr{white-space:nowrap!important}html.lx-pooldet body .part-addr{font-weight:600!important}html.lx-pooldet body .ph-id{display:block!important;flex-basis:100%!important;margin-top:4px!important}html.lx-pooldet body .part-row .wallet,html.lx-pooldet body .part-row .share{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums}</style>');   // Pool detail v1 (RAZA 2026-11-25)
  head.push('<script id="lx-lprvw">(function(){if(window.__lxRvwSty)return;window.__lxRvwSty=1;var seg=location.pathname.split("/").filter(Boolean);if(seg[0]!=="launchpad"||seg[seg.length-1]!=="review")return;var H=document.documentElement;H.classList.add("lx-lprvw");function tag(){try{H.classList.add("lx-lprvw");var cards=[].slice.call(document.querySelectorAll("main.page .detail-card"));cards.forEach(function(c,i){c.classList.toggle("lx-rvw-first",i===0);c.classList.toggle("lx-rvw-last",i===cards.length-1);});[].slice.call(document.querySelectorAll("main.page .detail-row")).forEach(function(r){var k=r.querySelector(".k"),v=r.querySelector(".v");if(!k||!v)return;var t=(k.textContent||"").trim().toLowerCase();r.classList.toggle("lx-rvw-long",t==="description"||(v.textContent||"").trim().length>34);});}catch(_){}}if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",tag);else tag();setTimeout(tag,1500);setTimeout(tag,4000);})();</scr' + 'ipt><style id="lx-lprvw-css">html.lx-lprvw body main.page .hero-card{margin-bottom:14px!important}html.lx-lprvw body main.page .detail-card{margin:0!important;border-radius:0!important;border-bottom-width:0!important;box-shadow:none!important}html.lx-lprvw body main.page .detail-card.lx-rvw-first{border-radius:16px 16px 0 0!important}html.lx-lprvw body main.page .detail-card.lx-rvw-last{border-radius:0 0 16px 16px!important;border-bottom-width:1px!important}html.lx-lprvw body main.page .detail-card.lx-rvw-first.lx-rvw-last{border-radius:16px!important}html.lx-lprvw body main.page .detail-head{padding:14px 22px 6px!important;border-bottom:0!important;background:transparent!important}html.lx-lprvw body main.page .detail-head h2{font-size:15.5px!important;font-weight:700!important}html.lx-lprvw body main.page .detail-head .step-badge{width:22px!important;height:22px!important;min-width:22px!important;font-size:11.5px!important}html.lx-lprvw body main.page .edit-btn{font-size:12.5px!important;padding:4px 10px!important}html.lx-lprvw body main.page .detail-body{padding:0 22px 10px!important}html.lx-lprvw body main.page .detail-row{padding:9px 0!important;border-bottom:1px solid var(--border)!important;align-items:center!important}html.lx-lprvw body main.page .detail-row:last-child{border-bottom:0!important}html.lx-lprvw body main.page .detail-row .k{font-size:14px!important}html.lx-lprvw body main.page .detail-row .v{font-size:14.5px!important}html.lx-lprvw body main.page .detail-row .v span{font-size:13.5px!important}html.lx-lprvw body main.page .hero-desc{font-size:15px!important}html.lx-lprvw body main.page .hero-name{font-size:24px!important}@media (max-width:768px){html.lx-lprvw body main.page .detail-row{flex-direction:row!important;justify-content:space-between!important;align-items:baseline!important;gap:12px!important;padding:10px 0!important}html.lx-lprvw body main.page .detail-row .k{flex:0 0 auto!important;font-size:13px!important;text-transform:none!important;letter-spacing:0!important;font-weight:500!important}html.lx-lprvw body main.page .detail-row .v{justify-content:flex-end!important;text-align:right!important;font-size:14px!important;gap:6px!important;min-width:0!important}html.lx-lprvw body main.page .detail-row.lx-rvw-long{flex-direction:column!important;align-items:stretch!important;gap:4px!important}html.lx-lprvw body main.page .detail-row.lx-rvw-long .v{justify-content:flex-start!important;text-align:left!important}html.lx-lprvw body main.page .detail-head{padding:12px 16px 4px!important}html.lx-lprvw body main.page .detail-body{padding:0 16px 8px!important}}html.lx-lprvw body main.page .detail-row .v.empty a{color:var(--text-soft)!important;font-weight:500!important;pointer-events:none!important;text-decoration:none!important}</style>');   // Launchpad review v2 (RAZA 2026-11-25)
  head.push('<script id="lx-lpcfm">(function(){if(window.__lxCfmSty)return;window.__lxCfmSty=1;var seg=location.pathname.split("/").filter(Boolean);if(seg[0]!=="launchpad"||seg[seg.length-1]!=="confirm")return;var H=document.documentElement;H.classList.add("lx-lpcfm");document.addEventListener("DOMContentLoaded",function(){H.classList.add("lx-lpcfm");});})();</scr' + 'ipt><style id="lx-lpcfm-css">html.lx-lpcfm body main.page .lxx-issuer-line{display:none!important}html.lx-lpcfm body main.page .result-cta svg{display:none!important}html.lx-lpcfm body main.page .result-stats .val{font-size:18px!important;white-space:nowrap!important}html.lx-lpcfm body main.page .result-stats .sub{font-size:12.5px!important}html.lx-lpcfm body main.page .timeline-head h3,html.lx-lpcfm body main.page .tx-card h3{font-size:15.5px!important;font-weight:700!important}html.lx-lpcfm body main.page .timeline .ttl{font-size:15px!important}html.lx-lpcfm body main.page .timeline .desc{font-size:14px!important;line-height:1.5!important}html.lx-lpcfm body main.page .timeline .time{font-size:12.5px!important}html.lx-lpcfm body main.page .mono-mini{white-space:nowrap!important}html.lx-lpcfm body main.page .tx-row{padding:9px 0!important;border-bottom:1px solid var(--border)!important}html.lx-lpcfm body main.page .tx-row:last-child{border-bottom:0!important}html.lx-lpcfm body main.page .tx-row .k{font-size:14px!important}html.lx-lpcfm body main.page .tx-row .v{font-size:14.5px!important}html.lx-lpcfm body main.page .action-btn{padding:14px 16px!important}html.lx-lpcfm body main.page .action-btn .ttl{font-size:15.5px!important;font-weight:700!important}html.lx-lpcfm body main.page .action-btn .sub{font-size:13px!important;font-weight:400!important;line-height:1.45!important}html.lx-lpcfm body main.page .actions-grid .action-btn:first-child{font-size:inherit!important;font-weight:inherit!important}@media (max-width:768px){html.lx-lpcfm body main.page .result-stats .stat{padding:12px 10px!important;min-width:0!important}html.lx-lpcfm body main.page .result-stats .val{font-size:15px!important}html.lx-lpcfm body main.page .result-stats .lbl{font-size:11px!important}}html.lx-lpcfm body main.page .timeline-head .tx-link{font-size:14px!important}</style>');   // Launchpad confirm v2 (RAZA 2026-11-25)
  head.push('<script id="lx-lphub">(function(){if(window.__lxHubLpSty)return;window.__lxHubLpSty=1;var P=location.pathname.replace(/[/]+$/,"");if(P!=="/launchpad")return;function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x)e.textContent=x;return e;}function build(){var s=document.querySelector("section.lx-lp");if(!s||s.querySelector(".lx-lph-facts"))return;document.documentElement.classList.add("lx-lphub");var head=s.querySelector(".lx-lp-head");if(head){var f=el("div","lx-lph-facts");["Flat $25","Fixed supply","Your own liquidity pool"].forEach(function(t){f.appendChild(el("span","lx-lph-fact",t));});head.appendChild(f);}var pay={"/launchpad/stellar":"Paid in XLM","/launchpad/xrpl":"Paid in XRP","/launchpad/near":"Paid in NEAR"};[].slice.call(s.querySelectorAll("a.lx-lp-card")).forEach(function(a){var m=a.querySelector(".lx-lp-meta"),t=pay[a.getAttribute("href")];if(m&&t)m.textContent=t;});var grid=s.querySelector(".lx-lp-grid");var none=s.querySelector(".lx-lp-none");var w=el("div","lx-lph-steps");w.appendChild(el("div","lx-lph-ttl","How it works"));var ol=el("ol","lx-lph-list");[["Pick a network","Stellar, XRP Ledger or NEAR"],["Add the details","Name, ticker, supply and logo"],["Review and sign","In your own wallet. Your pool opens with the token"]].forEach(function(r,i){var li=el("li","lx-lph-step");li.appendChild(el("span","lx-lph-n",String(i+1)));var b=el("span","lx-lph-b");b.appendChild(el("span","lx-lph-h",r[0]));b.appendChild(el("span","lx-lph-d",r[1]));li.appendChild(b);ol.appendChild(li);});w.appendChild(ol);var after=none||grid;if(after&&after.parentNode===s)s.insertBefore(w,after.nextSibling);else s.appendChild(w);}if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",build);else build();setTimeout(build,1200);})();</scr' + 'ipt><style id="lx-lphub-css">html.lx-lphub body section.lx-lp .lx-lph-facts{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin:18px auto 0;max-width:560px}html.lx-lphub body section.lx-lp .lx-lph-fact{font:600 12.5px/1 "Hanken Grotesk",system-ui,sans-serif;color:var(--text-muted);background:var(--surface-2);border:1px solid var(--border);border-radius:999px;padding:7px 12px;white-space:nowrap}html.lx-lphub body section.lx-lp .lx-lp-meta{display:block!important;font:500 12.5px/1.35 "Hanken Grotesk",system-ui,sans-serif!important;color:var(--text-soft)!important;margin-top:2px!important}html.lx-lphub body section.lx-lp .lx-lph-steps{max-width:460px;margin:28px auto 0;text-align:left}html.lx-lphub body section.lx-lp .lx-lph-ttl{font:700 11.5px/1 "Hanken Grotesk",system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:var(--text-soft);margin:0 0 12px 4px}html.lx-lphub body section.lx-lp .lx-lph-list{list-style:none;margin:0;padding:0;display:grid;gap:2px}html.lx-lphub body section.lx-lp .lx-lph-step{display:flex;align-items:flex-start;gap:12px;padding:9px 4px}html.lx-lphub body section.lx-lp .lx-lph-n{flex:0 0 24px;height:24px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font:700 12px/1 "Hanken Grotesk",system-ui,sans-serif;color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,transparent);border:1px solid color-mix(in srgb,var(--accent) 30%,transparent)}html.lx-lphub body section.lx-lp .lx-lph-b{display:flex;flex-direction:column;gap:2px;min-width:0}html.lx-lphub body section.lx-lp .lx-lph-h{font:700 14.5px/1.3 "Hanken Grotesk",system-ui,sans-serif;color:var(--text)}html.lx-lphub body section.lx-lp .lx-lph-d{font:500 13px/1.4 "Hanken Grotesk",system-ui,sans-serif;color:var(--text-soft)}@media (max-width:768px){html.lx-lphub body section.lx-lp .lx-lph-facts{gap:6px;margin-top:14px}html.lx-lphub body section.lx-lp .lx-lph-fact{font-size:12px;padding:6px 10px}html.lx-lphub body section.lx-lp .lx-lph-steps{margin-top:22px;padding:0 4px}}</style>');   // Launchpad hub v2 (RAZA 2026-11-25)
  head.push('<script id="lx-tokpg">(function(){if(window.__lxTkSty)return;window.__lxTkSty=1;var seg=location.pathname.split("/").filter(Boolean);if(seg[0]!=="trade"||seg.length!==3)return;var H=document.documentElement;H.classList.add("lx-tokpg");function flat(){try{H.classList.add("lx-tokpg");[].slice.call(document.querySelectorAll(".dxa-perf-cell .ch,.mdxa-perf-cell .ch")).forEach(function(c){var t=(c.textContent||"").replace(/[^0-9.]/g,"");var z=t!==""&&Math.abs(parseFloat(t))<0.005;if(c.parentNode.classList.contains("lx-tk-flat")!==z)c.parentNode.classList.toggle("lx-tk-flat",z);});}catch(_){}}var mo=null;function watch(){flat();var g=document.querySelector(".dxa-perf-card,.mdxa-perf-card");if(g&&!mo&&window.MutationObserver){mo=new MutationObserver(flat);mo.observe(g,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["class"]});}}document.addEventListener("DOMContentLoaded",watch);var n=0,iv=setInterval(function(){watch();if(++n>=20)clearInterval(iv);},1500);})();</scr' + 'ipt><style id="lx-tokpg-css">html.lx-tokpg body main.page .mono,html.lx-tokpg body main.page .mono *,html.lx-tokpg body main.page .stat-cell .val,html.lx-tokpg body main.page .stat-cell .val *,html.lx-tokpg body main.page .stat-cell .sub,html.lx-tokpg body main.page .price-display .big,html.lx-tokpg body main.page .change-pill,html.lx-tokpg body main.page .ohlc-strip,html.lx-tokpg body main.page .ohlc-strip *,html.lx-tokpg body main.page .dxa-perf-cell,html.lx-tokpg body main.page .dxa-perf-cell *,html.lx-tokpg body main.page .mdxa-perf-cell,html.lx-tokpg body main.page .mdxa-perf-cell *,html.lx-tokpg body main.page table td,html.lx-tokpg body main.page table td *,html.lx-tokpg body main.page .ex-num,html.lx-tokpg body main.page .ex-num *,html.lx-tokpg body main.page .ex-time,html.lx-tokpg body main.page .lx-acct,html.lx-tokpg body main.page .lx-extot,html.lx-tokpg body main.page .lxda-cprices span,html.lx-tokpg body main.page .lxda-cdates span,html.lx-tokpg body main.page .lxda-cunit,html.lx-tokpg body main.page .asset-meta-row .addr,html.lx-tokpg body main.page .asset-meta .addr{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums}html.lx-tokpg body main.page .price-display .big{font-size:34px!important;font-weight:800!important;letter-spacing:-.02em!important;line-height:1.15!important}html.lx-tokpg body main.page .change-pill{white-space:nowrap!important;font-weight:700!important}html.lx-tokpg body main.page .stat-cell .val{font-weight:800!important;letter-spacing:-.01em!important}html.lx-tokpg body main.page .stat-cell .lbl{letter-spacing:.04em!important}html.lx-tokpg body main.page .dxa-perf-cell,html.lx-tokpg body main.page .mdxa-perf-cell{background:var(--surface-2)!important;border:1px solid var(--border)!important;box-shadow:none!important}html.lx-tokpg body main.page .dxa-perf-cell .tf,html.lx-tokpg body main.page .mdxa-perf-cell .tf{color:var(--text-soft)!important;font-weight:600!important}html.lx-tokpg body main.page .dxa-perf-cell .ch,html.lx-tokpg body main.page .mdxa-perf-cell .ch{font-weight:700!important}html.lx-tokpg body main.page .dxa-perf-cell.lx-tk-flat .ch,html.lx-tokpg body main.page .mdxa-perf-cell.lx-tk-flat .ch{color:var(--text-muted)!important}html.lx-tokpg body main.page table td{padding-top:10px!important;padding-bottom:10px!important}@media (max-width:768px){html.lx-tokpg body main.page .price-display .big{font-size:28px!important}html.lx-tokpg body main.page .stat-cell .val{font-size:15px!important}html.lx-tokpg body main.page .mdxa-perf-cell{padding-top:10px!important;padding-bottom:10px!important}}</style>');   // Token page v1 (RAZA 2026-11-25)
  head.push('<script id="lx-tkhold">(function(){if(window.__lxTkHold)return;window.__lxTkHold=1;var seg=location.pathname.split("/").filter(Boolean);if(seg[0]!=="trade"||seg.length!==3)return;function pctOf(t){var m=String(t||"").match(/([0-9]+[.]?[0-9]*)[ ]*%/);return m?parseFloat(m[1]):NaN;}function txt(el){var s="";[].slice.call(el.childNodes).forEach(function(n){if(n.nodeType===3)s+=n.nodeValue;else if(n.classList&&n.classList.contains("lx-hpv"))s+=n.textContent;});return s;}function bar(host,frac,burn){var b=host.querySelector(".lx-hbar");if(!b){b=document.createElement("span");b.className="lx-hbar";b.appendChild(document.createElement("i"));host.appendChild(b);}var w=(burn?100:Math.max(3,Math.min(100,frac*100))).toFixed(1)+"%";var i=b.firstChild;if(i.style.width!==w)i.style.width=w;if(b.classList.contains("lx-hbar-burn")!==burn)b.classList.toggle("lx-hbar-burn",burn);}function wrapText(td){var t=null;[].slice.call(td.childNodes).forEach(function(n){if(n.nodeType===3&&n.nodeValue.trim())t=n;});if(t){var s=document.createElement("span");s.className="lx-hpv";s.textContent=t.nodeValue.trim();td.replaceChild(s,t);}}function paint(){try{var rows=[];[].slice.call(document.querySelectorAll("table.dxa-hl-table tbody tr")).forEach(function(tr){var td=tr.children[3];if(!td)return;var p=pctOf(txt(td));if(p>=0)rows.push({host:td,p:p,burn:!!tr.querySelector(".lx-burntag"),desk:1});});[].slice.call(document.querySelectorAll(".mdxa-hl-row")).forEach(function(r){var v=r.querySelector(".mdxa-hl-pct"),m=r.querySelector(".mdxa-hl-meta");if(!v||!m)return;var p=pctOf(v.textContent);if(p>=0)rows.push({host:m,p:p,burn:!!r.querySelector(".lx-burntag")});});var top=0;rows.forEach(function(r){if(!r.burn&&r.p>top)top=r.p;});if(!(top>0))return;rows.forEach(function(r){if(r.desk&&!r.host.querySelector(".lx-hpv"))wrapText(r.host);bar(r.host,r.p/top,r.burn);});}catch(_){}}var mo=null,busy=0;function run(){if(busy)return;busy=1;try{paint();}finally{busy=0;}}function watch(){run();var g=document.querySelector("#dxaPanel,#mdxaPanel");if(g&&!mo&&window.MutationObserver){mo=new MutationObserver(function(){if(mo)mo.disconnect();run();if(mo)mo.observe(g,{subtree:true,childList:true,characterData:true});});mo.observe(g,{subtree:true,childList:true,characterData:true});}}document.addEventListener("DOMContentLoaded",watch);var n=0,iv=setInterval(function(){watch();if(++n>=20)clearInterval(iv);},1500);})();</scr' + 'ipt><style id="lx-tkhold-css">html.lx-tokpg body main.page .dxa-hl-head,html.lx-tokpg body main.page .mdxa-hl-head{display:flex!important;gap:10px!important;padding:4px 20px 16px!important;flex-wrap:wrap!important}html.lx-tokpg body main.page .dxa-hl-stat,html.lx-tokpg body main.page .mdxa-hl-stat{display:flex!important;flex-direction:column!important;gap:4px!important;background:var(--surface-2)!important;border:1px solid var(--border)!important;border-radius:12px!important;padding:10px 16px!important;min-width:128px!important}html.lx-tokpg body main.page .dxa-hl-stat .lbl,html.lx-tokpg body main.page .mdxa-hl-stat .lbl{font:600 11px/1.2 "Hanken Grotesk",system-ui,sans-serif!important;letter-spacing:.06em!important;text-transform:uppercase!important;color:var(--text-soft)!important}html.lx-tokpg body main.page .dxa-hl-stat .val,html.lx-tokpg body main.page .mdxa-hl-stat .val{font:800 18px/1.2 "Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums;letter-spacing:-.01em!important;color:var(--text)!important}html.lx-tokpg body main.page .dxa-hl-rank{color:var(--text-soft)!important;font-weight:600!important}html.lx-tokpg body main.page .lx-hpv{display:inline-block;min-width:68px;vertical-align:middle}html.lx-tokpg body main.page .lx-hbar{display:inline-block;vertical-align:middle;width:96px;height:6px;margin-left:10px;border-radius:999px;background:var(--surface-2);border:1px solid var(--border);overflow:hidden}html.lx-tokpg body main.page .lx-hbar i{display:block;height:100%;border-radius:999px;background:var(--accent);opacity:.85}html.lx-tokpg body main.page .lx-hbar.lx-hbar-burn i{background:var(--text-soft);opacity:.45}@media (max-width:768px){html.lx-tokpg body main.page .mdxa-hl-head{padding:2px 16px 12px!important;gap:8px!important;flex-wrap:nowrap!important}html.lx-tokpg body main.page .mdxa-hl-stat{flex:1 1 0!important;min-width:0!important;padding:9px 12px!important}html.lx-tokpg body main.page .mdxa-hl-stat .val{font-size:16px!important}html.lx-tokpg body main.page .mdxa-hl-meta{display:flex!important;flex-direction:column!important;gap:6px!important;min-width:0!important}html.lx-tokpg body main.page .mdxa-hl-meta .lx-hbar{margin-left:0;width:72px;height:5px}}</style>');   // Holders tab v1 (RAZA 2026-11-25)
  head.push('<script id="lx-tkpools">(function(){if(window.__lxTkPools)return;window.__lxTkPools=1;var seg=location.pathname.split("/").filter(Boolean);if(seg[0]!=="trade"||seg.length!==3)return;function pctOf(t){var m=String(t||"").match(/([0-9]+[.]?[0-9]*)[ ]*%/);return m?parseFloat(m[1]):NaN;}function own(el){var s="";[].slice.call(el.childNodes).forEach(function(n){if(n.nodeType===3)s+=n.nodeValue;else if(n.classList&&n.classList.contains("lx-ppv"))s+=n.textContent;});return s;}function bar(host,p){var b=host.querySelector(".lx-pbar");if(!b){b=document.createElement("span");b.className="lx-pbar";b.appendChild(document.createElement("i"));host.appendChild(b);}var w=Math.max(2,Math.min(100,p)).toFixed(1)+"%";if(b.firstChild.style.width!==w)b.firstChild.style.width=w;}function wrapText(td){var t=null;[].slice.call(td.childNodes).forEach(function(n){if(n.nodeType===3&&n.nodeValue.trim())t=n;});if(t){var s=document.createElement("span");s.className="lx-ppv";s.textContent=t.nodeValue.trim();td.replaceChild(s,t);}}function paint(){try{[].slice.call(document.querySelectorAll(".dxa-pools tr.dxa-pl-row")).forEach(function(tr){var td=tr.children[3];if(!td)return;var p=pctOf(own(td));if(!(p>=0))return;if(!td.querySelector(".lx-ppv"))wrapText(td);bar(td,p);});[].slice.call(document.querySelectorAll(".mdxa-pl-row")).forEach(function(r){var v=r.querySelector(".mdxa-pl-apr"),l=r.querySelector(".mdxa-pl-lp");if(!v||!l||!l.parentNode)return;var p=pctOf(v.textContent);if(p>=0)bar(l,p);});}catch(_){}}var mo=null,busy=0;function run(){if(busy)return;busy=1;try{paint();}finally{busy=0;}}function watch(){run();var g=document.querySelector("#dxaPanel,#mdxaPanel");if(g&&!mo&&window.MutationObserver){mo=new MutationObserver(function(){if(mo)mo.disconnect();run();if(mo)mo.observe(g,{subtree:true,childList:true,characterData:true});});mo.observe(g,{subtree:true,childList:true,characterData:true});}}document.addEventListener("DOMContentLoaded",watch);var n=0,iv=setInterval(function(){watch();if(++n>=20)clearInterval(iv);},1500);})();</scr' + 'ipt><style id="lx-tkpools-css">html.lx-tokpg body main.page .lx-ppv{display:inline-block;min-width:52px;vertical-align:middle}html.lx-tokpg body main.page .lx-pbar{display:inline-block;vertical-align:middle;width:96px;height:6px;margin-left:10px;border-radius:999px;background:var(--surface-2);border:1px solid var(--border);overflow:hidden}html.lx-tokpg body main.page .lx-pbar i{display:block;height:100%;border-radius:999px;background:var(--accent);opacity:.85}html.lx-tokpg body main.page .dxa-pl-name{font-weight:700!important}html.lx-tokpg body main.page .mdxa-pl-apr{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums;font-weight:600!important;font-size:12.5px!important;letter-spacing:0!important}html.lx-tokpg body main.page .mdxa-pl-name{font-weight:700!important}html.lx-tokpg body main.page .mdxa-pl-lp{font-size:12.5px!important}@media (max-width:768px){html.lx-tokpg body main.page .mdxa-pl-head{display:flex!important;gap:8px!important;padding:2px 16px 12px!important;flex-wrap:nowrap!important}html.lx-tokpg body main.page .mdxa-pl-head .mdxa-hl-stat{flex:1 1 0!important;min-width:0!important;padding:9px 10px!important}html.lx-tokpg body main.page .mdxa-pl-head .mdxa-hl-stat .lbl{font-size:10px!important;letter-spacing:.03em!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important}html.lx-tokpg body main.page .mdxa-pl-head .mdxa-hl-stat .val{font-size:16px!important}html.lx-tokpg body main.page .mdxa-pl-row .lx-pbar{margin-left:8px;width:56px;height:5px}}</style>');   // Pools tab v1 (RAZA 2026-11-25)
  head.push('<script id="lx-mtlook">(function(){if(window.__lxMtSty)return;window.__lxMtSty=1;var seg=location.pathname.split("/").filter(Boolean);if(seg[0]!=="trade"||seg.length!==3)return;var H=document.documentElement;function sync(){try{var t=document.querySelector("#dxaPanelTitle,#mdxaPanelTitle");var on=!!t&&(t.textContent||"").trim()==="My Trades";if(H.classList.contains("lx-mt-on")!==on)H.classList.toggle("lx-mt-on",on);}catch(_){}}var mo=null;function watch(){sync();var t=document.querySelector("#dxaPanelTitle,#mdxaPanelTitle");if(t&&!mo&&window.MutationObserver){mo=new MutationObserver(sync);mo.observe(t,{subtree:true,childList:true,characterData:true});}}document.addEventListener("DOMContentLoaded",watch);window.addEventListener("click",function(){setTimeout(sync,0);setTimeout(sync,300);},true);var n=0,iv=setInterval(function(){watch();if(++n>=20)clearInterval(iv);},1500);})();</scr' + 'ipt><style id="lx-mtlook-css">html.lx-mt-on body #dxaPanel .ex-table thead th:first-child,html.lx-mt-on body #dxaPanel .ex-table tbody tr:not(.lxda-ex-empty) > td:first-child{display:none!important}html.lx-mt-on body #mdxaPanel .ex-row .ex-ident,html.lx-mt-on body #mdxaPanel .ex-row .ex-meta .nm{display:none!important}html.lx-mt-on body #mdxaPanel .ex-row .ex-meta{min-width:58px!important;width:auto!important}@media (max-width:768px){html.lx-tokpg body #mdxaPanel .panel-head{flex-wrap:wrap!important;row-gap:10px!important;align-items:center!important}html.lx-tokpg body #mdxaPanel .panel-head h3{flex:1 0 100%!important;white-space:nowrap!important;margin:0!important}html.lx-tokpg body #mdxaPanel .panel-head .filters{flex:1 1 100%!important;flex-wrap:nowrap!important;gap:6px!important;justify-content:flex-start!important}html.lx-tokpg body #mdxaPanel .panel-head .filters .chip{white-space:nowrap!important;padding:6px 11px!important;font-size:12px!important;flex:0 0 auto!important}}</style>');   // My Trades look v1 (RAZA 2026-11-25)
  head.push('<style id="lx-obsty-css">html.lx-tokpg body main.page .dxa-ob-row,html.lx-tokpg body main.page .dxa-ob-row span,html.lx-tokpg body main.page .mdxa-ob-row,html.lx-tokpg body main.page .mdxa-ob-row span,html.lx-tokpg body main.page .dxa-ob-head span,html.lx-tokpg body main.page .mdxa-ob-head span,html.lx-tokpg body main.page .dxa-ob-spread span,html.lx-tokpg body main.page .mdxa-ob-spread span{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums}html.lx-tokpg body main.page .dxa-ob-row,html.lx-tokpg body main.page .mdxa-ob-row{font-weight:600!important}html.lx-tokpg body main.page .dxa-ob-row .px,html.lx-tokpg body main.page .mdxa-ob-row .px{font-weight:700!important}html.lx-tokpg body main.page .dxa-ob-row .bar,html.lx-tokpg body main.page .mdxa-ob-row .bar{opacity:.12!important}html.lx-tokpg body main.page .dxa-ob-row .sm,html.lx-tokpg body main.page .mdxa-ob-row .sm{opacity:.85!important}html.lx-tokpg body main.page .lx-ob-empty{padding:28px 16px!important;text-align:center!important;font:500 14px/1.5 "Hanken Grotesk",system-ui,sans-serif!important;color:var(--text-soft)!important}</style>');   // Orderbook look v1 (RAZA 2026-11-25)
  head.push('<style id="lx-limsty-css">html.lx-tokpg body main.page .lx-oc b,html.lx-tokpg body main.page .lx-oc span{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums}html.lx-tokpg body main.page .lx-oc b{font-weight:700!important}html.lx-tokpg body main.page .lx-oc-t{letter-spacing:.06em!important}html.lx-tokpg body main.page .dxa-pane-limit .dxa-trade-asset[data-lxic]:empty{width:auto!important;height:auto!important;min-width:0!important;max-width:none!important;flex:0 0 auto!important;padding:5px 11px 5px 5px!important;border-radius:8px!important;overflow:visible!important;color:var(--text)!important;display:inline-flex!important;align-items:center!important;gap:8px!important}html.lx-tokpg body main.page .dxa-pane-limit .dxa-trade-asset[data-lxic]:empty::before{position:static!important;inset:auto!important;width:22px!important;height:22px!important;flex:0 0 22px!important;border-radius:50%!important}html.lx-tokpg body main.page .dxa-pane-limit .dxa-trade-asset[data-lxic]:empty::after{content:attr(data-lxic);font:700 14px/1 "Hanken Grotesk",system-ui,sans-serif;color:var(--text);white-space:nowrap}</style>');   // Limit look v1 (RAZA 2026-11-25)
  head.push('<style id="lx-swsty-css">html.lx-tokpg body main.page .dxa-pane-swap .lx-feerow,html.lx-tokpg body main.page .mdxa-pane-swap .lx-feerow{border-top-style:solid!important}html.lx-tokpg body main.page .dxa-pane-swap .lx-fee-banner.nudge,html.lx-tokpg body main.page .mdxa-pane-swap .lx-fee-banner.nudge{padding:8px 10px!important;gap:10px!important;border-radius:10px!important;align-items:center!important}html.lx-tokpg body main.page .dxa-pane-swap .lx-fee-banner .lx-fee-ic,html.lx-tokpg body main.page .mdxa-pane-swap .lx-fee-banner .lx-fee-ic{width:24px!important;height:24px!important;min-width:24px!important;flex:0 0 24px!important;border-radius:7px!important}html.lx-tokpg body main.page .dxa-pane-swap .lx-fee-banner .lx-fee-ic svg,html.lx-tokpg body main.page .mdxa-pane-swap .lx-fee-banner .lx-fee-ic svg{width:13px!important;height:13px!important}html.lx-tokpg body main.page .dxa-pane-swap .lx-fee-banner .txt,html.lx-tokpg body main.page .dxa-pane-swap .lx-fee-banner .txt *,html.lx-tokpg body main.page .mdxa-pane-swap .lx-fee-banner .txt,html.lx-tokpg body main.page .mdxa-pane-swap .lx-fee-banner .txt *{font-size:12.5px!important;line-height:1.35!important}</style>');   // Swap look v1 (RAZA 2026-11-25)
  head.push('<style id="lx-exsty-css">html.lx-tokpg body main.page #mdxaExList .ex-row .ex-time{flex:0 0 30px!important;width:30px!important;min-width:30px!important;text-align:right!important}html.lx-tokpg body main.page #mdxaExList .ex-row .ex-num{min-width:0!important}</style>');   // Exchanges look v1 (RAZA 2026-11-25)
  head.push('<style id="lx-pdsty2-css">html.lx-pooldet body #tvlChart svg text{font-family:"Hanken Grotesk",system-ui,sans-serif!important}</style>');   // Pool detail v2 (RAZA 2026-11-25)
  head.push('<style id="lx-rwsty2-css">html.lx-rewards body .rwpage{background:transparent!important}@media (max-width:768px){html.lx-rewards body .rwpage .prog{padding:18px!important}html.lx-rewards body .rwpage .prog .ptop{margin-bottom:12px!important}html.lx-rewards body .rwpage .prog .ptop .ic{width:36px!important;height:36px!important;min-width:36px!important}html.lx-rewards body .rwpage .prog h3{font-size:17.5px!important}html.lx-rewards body .rwpage .prog .amt-big{font-size:26px!important}html.lx-rewards body .rwpage .prog .pdesc{font-size:15px!important;line-height:1.55!important}html.lx-rewards body .rwpage .prog .palloc{margin-top:14px!important}}</style>');   // Rewards v2 (RAZA 2026-11-25)
  head.push('<style id="lx-blogsty-css">html .lx-bp-grid{gap:30px 22px!important;align-items:start!important}html .lx-bp-card{display:flex!important;flex-direction:column!important;gap:0!important;padding:0!important;text-decoration:none!important}html .lx-bp-card .lx-bp-cover{border-radius:14px!important;overflow:hidden!important;border:1px solid var(--border)!important;margin:0 0 12px!important}html .lx-bp-card .lx-bp-cover img{transition:transform .35s ease!important;display:block!important}html .lx-bp-card:hover .lx-bp-cover img{transform:scale(1.03)!important}html .lx-bp-card .lx-bp-title{font-size:16.5px!important;line-height:1.38!important;font-weight:700!important;margin:0 0 7px!important;display:-webkit-box!important;-webkit-line-clamp:2!important;-webkit-box-orient:vertical!important;overflow:hidden!important;transition:color .2s!important}html .lx-bp-card:hover .lx-bp-title{color:var(--accent)!important}html .lx-bp-card .lx-bp-when{font-size:12.5px!important;line-height:1.2!important;font-weight:500!important;color:var(--text-muted)!important;margin:0!important}@media (min-width:769px){html .lx-bp-grid>.lx-bp-card:first-child{grid-column:1/-1!important;display:grid!important;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr)!important;column-gap:32px!important;align-items:center!important;padding-bottom:30px!important;border-bottom:1px solid var(--border)!important}html .lx-bp-grid>.lx-bp-card:first-child .lx-bp-cover{grid-row:1/3!important;margin:0!important}html .lx-bp-grid>.lx-bp-card:first-child .lx-bp-title{font-size:26px!important;line-height:1.25!important;-webkit-line-clamp:4!important;align-self:end!important;margin-bottom:12px!important}html .lx-bp-grid>.lx-bp-card:first-child .lx-bp-when{align-self:start!important;font-size:13.5px!important}}@media (max-width:768px){html .lx-bp-grid{gap:16px!important}html .lx-bp-grid>.lx-bp-card:first-child{padding-bottom:18px!important;border-bottom:1px solid var(--border)!important;margin-bottom:2px!important}html .lx-bp-grid>.lx-bp-card:first-child .lx-bp-title{font-size:19px!important;-webkit-line-clamp:3!important}html .lx-bp-grid>.lx-bp-card:not(:first-child){display:grid!important;grid-template-columns:128px minmax(0,1fr)!important;column-gap:14px!important;align-items:center!important}html .lx-bp-grid>.lx-bp-card:not(:first-child) .lx-bp-cover{grid-row:1/3!important;margin:0!important;border-radius:10px!important;aspect-ratio:16/9!important;height:auto!important}html .lx-bp-grid>.lx-bp-card:not(:first-child) .lx-bp-cover img{width:100%!important;height:100%!important;object-fit:cover!important}html .lx-bp-grid>.lx-bp-card:not(:first-child) .lx-bp-title{font-size:15px!important;line-height:1.35!important;-webkit-line-clamp:3!important;align-self:end!important;margin-bottom:5px!important}html .lx-bp-grid>.lx-bp-card:not(:first-child) .lx-bp-when{align-self:start!important;font-size:12px!important}}html .lx-post{max-width:800px!important;margin-left:auto!important;margin-right:auto!important}html .lx-post .lx-post-head{text-align:left!important;margin:18px 0 16px!important;align-items:flex-start!important;justify-content:flex-start!important}html .lx-post .lx-post-head h1{font-size:36px!important;line-height:1.18!important;letter-spacing:-.01em!important;margin:0 0 12px!important;text-align:left!important}html .lx-post .lx-post-meta{justify-content:flex-start!important;margin:0!important;align-self:flex-start!important;font-size:13px!important;font-weight:500!important}html .lx-post .lx-sh,html .lx-post .lx-sh-in{justify-content:flex-start!important}html .lx-post .lx-sh{margin:0 0 22px!important}html .lx-post .lx-sh-btn{width:34px!important;height:34px!important;min-width:34px!important}html .lx-post .lx-post-cover{border-radius:14px!important;overflow:hidden!important;border:1px solid var(--border)!important;margin:0 0 30px!important}html .lx-post .lx-post-body{font-size:17.5px!important;line-height:1.72!important}html .lx-post .lx-post-body p{margin:0 0 18px!important}html .lx-post .lx-post-body h2{font-size:25px!important;line-height:1.3!important;margin:40px 0 12px!important}html .lx-post .lx-post-body h3{font-size:19.5px!important;line-height:1.35!important;margin:28px 0 10px!important}html .lx-post .lx-post-body>:first-child{margin-top:0!important}html .lx-post .lx-post-tags{justify-content:flex-start!important;margin-top:34px!important;padding-top:20px!important;border-top:1px solid var(--border)!important}@media (max-width:768px){html .lx-post .lx-post-head h1{font-size:25px!important;line-height:1.22!important}html .lx-post .lx-post-crumb{font-size:14.5px!important}html .lx-post .lx-sh{margin-bottom:18px!important}html .lx-post .lx-post-cover{margin-bottom:22px!important;border-radius:12px!important}html .lx-post .lx-post-body{font-size:16.5px!important;line-height:1.65!important}html .lx-post .lx-post-body p{margin-bottom:15px!important}html .lx-post .lx-post-body h2{font-size:21px!important;margin:32px 0 10px!important}html .lx-post .lx-post-body h3{font-size:17.5px!important;margin:24px 0 8px!important}}</style>');   // Blog v1 (RAZA 2026-11-25)
  head.push('<style id="lx-blogsty2-css">html .lx-bp-grid{align-items:stretch!important}html .lx-bp-card{background:var(--surface)!important;border:1px solid var(--border)!important;border-radius:16px!important;overflow:hidden!important;transition:border-color .2s,transform .2s!important}html .lx-bp-card:hover{border-color:var(--border-strong)!important;transform:translateY(-2px)!important}html .lx-bp-card .lx-bp-cover{border:0!important;border-radius:0!important;margin:0!important;border-bottom:1px solid var(--border)!important}html .lx-bp-card .lx-bp-title{margin:14px 16px 8px!important}html .lx-bp-card .lx-bp-when{margin:auto 16px 16px!important;padding-top:2px!important;display:flex!important;align-items:center!important;gap:7px!important}html .lx-bp-dot{width:3px!important;height:3px!important;border-radius:50%!important;background:currentColor!important;opacity:.7!important;flex:0 0 3px!important}@media (min-width:769px){html .lx-bp-grid>.lx-bp-card:first-child{padding:0!important;border-bottom:1px solid var(--border)!important;column-gap:0!important;margin-bottom:6px!important}html .lx-bp-grid>.lx-bp-card:first-child .lx-bp-cover{border-bottom:0!important;border-right:1px solid var(--border)!important;height:100%!important}html .lx-bp-grid>.lx-bp-card:first-child .lx-bp-title{margin:0 34px 12px!important}html .lx-bp-grid>.lx-bp-card:first-child .lx-bp-title::before{content:"Latest";display:block;font-size:12px;line-height:1;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--accent);margin-bottom:12px}html .lx-bp-grid>.lx-bp-card:first-child .lx-bp-when{margin:0 34px!important;padding:0!important}html .lx-bp-grid>.lx-bp-card:first-child:hover{transform:none!important}}@media (max-width:768px){html .lx-bp-grid>.lx-bp-card:first-child{padding-bottom:0!important;border-bottom:1px solid var(--border)!important;margin-bottom:6px!important}html .lx-bp-grid>.lx-bp-card:first-child .lx-bp-title::before{content:"Latest";display:block;font-size:11.5px;line-height:1;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--accent);margin-bottom:9px}html .lx-bp-grid>.lx-bp-card:not(:first-child){background:transparent!important;border:0!important;border-radius:0!important;overflow:visible!important}html .lx-bp-grid>.lx-bp-card:not(:first-child):hover{transform:none!important}html .lx-bp-grid>.lx-bp-card:not(:first-child) .lx-bp-cover{border:1px solid var(--border)!important;border-radius:10px!important;overflow:hidden!important}html .lx-bp-grid>.lx-bp-card:not(:first-child) .lx-bp-title{margin:0 0 5px!important}html .lx-bp-grid>.lx-bp-card:not(:first-child) .lx-bp-when{margin:0!important;padding:0!important}}html .lx-bp-card .lx-bp-title{-webkit-line-clamp:3!important}html .lx-bp-grid>.lx-bp-card:first-child .lx-bp-title{display:block!important;-webkit-line-clamp:unset!important;overflow:visible!important}</style>');   // Blog index v2 (RAZA 2026-11-25)
  head.push('<script id="lx-aboutsty">(function(){if(window.__lxAbSty)return;window.__lxAbSty=1;var s=location.pathname.split("/").filter(Boolean);if(!(s[0]==="about"&&s.length===1))return;function cl(){var h=document.documentElement;if(h)h.classList.add("lx-about");}cl();document.addEventListener("DOMContentLoaded",cl);})();</scr' + 'ipt><style id="lx-aboutsty-css">html.lx-about body .ab-reg .ab-k,html.lx-about body .ab-v.ab-mono,html.lx-about body .ab-note-h,html.lx-about body .ab-n{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums!important}html.lx-about body .ab-reg .ab-k{font-size:13.5px!important;font-weight:600!important;letter-spacing:.04em!important;text-transform:none!important;color:var(--text-muted)!important}html.lx-about body .ab-v.ab-mono{font-size:inherit!important;letter-spacing:0!important}html.lx-about body .ab-note-h{letter-spacing:.06em!important;font-weight:700!important}html.lx-about body .ab-n{font-weight:700!important}@media (max-width:768px){html.lx-about body .ab-top{padding:18px 0 24px!important}html.lx-about body .ab-body p,html.lx-about body .ab-body li{font-size:16px!important;line-height:1.62!important}html.lx-about body .ab-body p{margin-bottom:16px!important}html.lx-about body .ab-toc{padding:14px 16px!important;margin-bottom:28px!important}html.lx-about body .ab-toc li{line-height:1.3!important}html.lx-about body .ab-toc li a{padding-top:6px!important;padding-bottom:6px!important;min-height:0!important}html.lx-about body .ab-say{margin:22px 0 26px!important}html.lx-about body .ab-prod p{font-size:14.5px!important;line-height:1.5!important}html.lx-about body .ab-prod .ab-prod-cta{font-size:14px!important}}@media (max-width:768px){html.lx-about body .ab-prod{padding:18px 18px 18px!important;display:grid!important;grid-template-columns:44px minmax(0,1fr)!important;column-gap:14px!important;align-items:center!important}html.lx-about body .ab-prod .ab-prod-ic{width:44px!important;height:44px!important;margin:0!important;border-radius:12px!important}html.lx-about body .ab-prod .ab-prod-ic svg{width:21px!important;height:21px!important}html.lx-about body .ab-prod .ab-prod-ic img{width:26px!important;height:26px!important}html.lx-about body .ab-prod h3{margin:0!important;font-size:18px!important}html.lx-about body .ab-prod p{grid-column:1/-1!important;margin:12px 0 14px!important}html.lx-about body .ab-prod .ab-prod-cta{grid-column:1/-1!important}html.lx-about body .ab-prodgrid{gap:12px!important}}</style>');   // About v1 (RAZA 2026-11-25)
  head.push('<style id="lx-docsty-css">html body .lxdc .dc-nav-label,html body .lxdc .dc-navsum-k,html body .lxdc .dc-toc-h,html body .lxdc th,html body .lxdc .dc-page-k{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-size:12px!important;font-weight:700!important;letter-spacing:.07em!important}html body .lxdc .dc-num,html body .lxdc .dc-updated,html body .lxdc a.dc-anchor{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums!important}html body .lxdc .dc-updated{font-size:13px!important;color:var(--text-muted)!important}html body .lxdc .dc-note-h{font-family:"Hanken Grotesk",system-ui,sans-serif!important;text-transform:none!important;letter-spacing:0!important;font-size:15.5px!important;font-weight:700!important}@media (max-width:768px){html body .lxdc h1{font-size:27px!important;line-height:1.15!important}html body .lxdc .dc-sub{font-size:16px!important;line-height:1.5!important}html body .lxdc p,html body .lxdc li{font-size:16px!important;line-height:1.62!important}html body .lxdc p{margin-bottom:14px!important}html body .lxdc li{margin-bottom:7px!important}html body .lxdc h2{font-size:20px!important;line-height:1.3!important;margin-top:30px!important;margin-bottom:10px!important}html body .lxdc td,html body .lxdc th{font-size:14.5px!important;line-height:1.5!important}html body .lxdc th{font-size:11.5px!important}html body .lxdc .dc-note p{font-size:15px!important}html body .lxdc .dc-note-h{font-size:15px!important}}@media (max-width:768px){html body .lxdc .dc-tw:has(table.dc-routes){overflow:visible!important;border:0!important;background:transparent!important}html body .lxdc table.dc-routes,html body .lxdc table.dc-routes tbody{display:block!important;width:100%!important}html body .lxdc table.dc-routes thead{display:none!important}html body .lxdc table.dc-routes tr{display:block!important;border:1px solid var(--border)!important;border-radius:12px!important;padding:12px 14px!important;margin:0 0 10px!important;background:var(--surface)!important}html body .lxdc table.dc-routes td{display:block!important;border:0!important;padding:2px 0!important;width:auto!important}html body .lxdc table.dc-routes td:first-child{font-weight:700!important;font-size:16px!important;padding-bottom:6px!important;color:var(--text)!important}html body .lxdc table.dc-routes td:nth-child(n+2)::before{display:inline;font-weight:600;color:var(--text-muted);margin-right:6px}html body .lxdc table.dc-routes td:nth-child(2)::before{content:"Carries"}html body .lxdc table.dc-routes td:nth-child(3)::before{content:"Reaches"}html body .lxdc table.dc-routes td:nth-child(4)::before{content:"Arrival"}}@media (max-width:768px){html body .lxdc table.dc-routes,html body .lxdc table.dc-routes tr,html body .lxdc table.dc-routes td{min-width:0!important;max-width:100%!important;box-sizing:border-box!important;white-space:normal!important}html body .lxdc .dc-tw:has(table.dc-routes){max-width:100%!important;width:100%!important;margin-left:0!important;margin-right:0!important}}</style>');   // Docs v1 (RAZA 2026-11-25)
  head.push('<style id="lx-supsty-css">html body .lxsup #lxsWallet,html body .lxsup #lxsTx{font-family:"Hanken Grotesk",system-ui,sans-serif!important}html body .lxsup-links .tag{letter-spacing:.06em!important}@media (max-width:1040px){html body .lxsup-grid{display:flex!important;flex-direction:column!important;gap:16px!important}html body .lxsup-aside{display:contents!important}html body .lxsup-box--guide{order:-1!important}html body .lxsup-grid>form{order:0!important}html body .lxsup-box--next,html body .lxsup-box.warn{order:1!important}}@media (max-width:768px){html body .lxlg-sup .lxlg-hd{margin-bottom:18px!important;padding-bottom:18px!important}html body .lxlg-sup .lxlg-hd h1{font-size:28px!important}html body .lxlg-sup .lxlg-sub{font-size:16px!important;line-height:1.5!important}html body .lxsup-box{padding:16px 16px 16px 18px!important}html body .lxsup-box h3{font-size:15px!important;margin-bottom:10px!important}html body .lxsup-box p{font-size:14.5px!important;line-height:1.55!important}html body .lxsup-links{display:grid!important;grid-template-columns:1fr 1fr!important;gap:12px 14px!important}html body .lxsup-links .tag{font-size:10.5px!important;margin-bottom:2px!important}html body .lxsup-links .ttl{font-size:13.5px!important;line-height:1.35!important}html body .lxsup-card{padding:18px 16px!important}html body .lxsup-row{margin-bottom:14px!important}html body .lxsup-row label{font-size:14.5px!important;margin-bottom:6px!important}html body .lxsup textarea{min-height:140px!important;height:140px!important}}@media (max-width:768px){html body .lxsup-links{padding:0!important;margin:0!important}html body .lxsup-links li{margin:0!important}html body .lxsup-two{gap:0!important}}@media (max-width:1040px){html body .lxsup-links{display:grid!important;grid-template-columns:1fr 1fr!important;gap:12px 14px!important;padding:0!important;margin:0!important}html body .lxsup-links li{margin:0!important}}</style>');   // Support v1 (RAZA 2026-11-25)
  head.push('<style id="lx-wpsty-css">html body .lxwp dt,html body .lxwp .wp-label,html body .lxwp .wp-rk,html body .lxwp th{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-size:12px!important;font-weight:700!important;letter-spacing:.07em!important}html body .lxwp dd.wp-mono,html body .lxwp .wp-mono,html body .lxwp .wp-n,html body .lxwp .wp-mn,html body .lxwp .wp-ra,html body .lxwp .wp-num{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums!important}html body .lxwp .wp-n{font-weight:700!important}@media (max-width:768px){html body .lxwp .wp-title{font-size:32px!important;line-height:1.08!important}html body .lxwp .wp-standfirst{font-size:16.5px!important;line-height:1.55!important}html body .lxwp p,html body .lxwp li{font-size:16px!important;line-height:1.62!important}html body .lxwp p{margin-bottom:14px!important}html body .lxwp .wp-lead{font-size:18px!important;line-height:1.5!important}html body .lxwp h2{font-size:24px!important;line-height:1.2!important}html body .lxwp h3{font-size:18px!important;line-height:1.35!important;margin-bottom:10px!important}html body .lxwp .wp-gloss{font-size:15px!important;line-height:1.5!important}html body .lxwp td{font-size:14.5px!important;line-height:1.5!important;padding-top:11px!important;padding-bottom:11px!important}html body .lxwp .wp-rd,html body .lxwp .wp-md{font-size:15px!important;line-height:1.55!important}html body .lxwp .wp-cap{font-size:13.5px!important;line-height:1.5!important}html body .lxwp .wp-ghost{font-size:30px!important;line-height:1!important}html body .lxwp .wp-mn{font-size:26px!important;line-height:1!important}}html body .lxwp .wp-rlink,html body .lxwp .wp-rlink a,html body .lxwp sup,html body .lxwp sup a,html body .lxwp .wp-fmeta,html body .lxwp .wp-fmeta *{font-family:"Hanken Grotesk",system-ui,sans-serif!important}</style>');   // Whitepaper v1 (RAZA 2026-11-26)
  head.push('<style id="lx-legalsty-css">@media (max-width:768px){html body .lxlg-doc .lxlg-hd{margin-bottom:22px!important;padding-bottom:20px!important}html body .lxlg-doc .lxlg-hd h1{font-size:28px!important}html body .lxlg-doc .lxlg-sub{font-size:16px!important;line-height:1.5!important;margin-bottom:10px!important}html body .lxlg-doc .lxlg-toc{padding:12px 14px!important;margin-bottom:24px!important}html body .lxlg-doc .lxlg-toc-h{font-size:13px!important;margin-bottom:8px!important}html body .lxlg-doc .lxlg-toc ol{padding-left:8px!important}html body .lxlg-doc .lxlg-toc li{margin:0!important;min-height:0!important}html body .lxlg-doc .lxlg-toc li a{padding-top:5px!important;padding-bottom:5px!important;font-size:14.5px!important;line-height:1.35!important;min-height:0!important}html body .lxlg-doc .lxlg-art p,html body .lxlg-doc .lxlg-art li{font-size:16px!important;line-height:1.62!important}html body .lxlg-doc .lxlg-art p{margin-bottom:14px!important}html body .lxlg-doc .lxlg-art li{margin-bottom:8px!important}html body .lxlg-doc .lxlg-art h2{margin-top:28px!important;margin-bottom:10px!important;font-size:20px!important}html body .lxlg-doc .lxlg-warn{font-size:15px!important;line-height:1.55!important;padding:14px 16px!important}}</style>');   // Legal v1 (RAZA 2026-11-26)
  head.push('<style id="lx-ltsty-css">html body .lxlt .ly-mono{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums!important}html body .lxlt .ly-amt{font-weight:800!important;letter-spacing:-.01em!important}@media (max-width:768px){html body .lxlt .ly-head h1{font-size:30px!important}html body .lxlt .ly-sub{font-size:15px!important;line-height:1.5!important}html body .lxlt .ly-facts{gap:6px!important}html body .lxlt .ly-facts li{font-size:12.5px!important;padding:0 10px!important}html body .lxlt .ly-nets{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:8px!important}html body .lxlt .ly-net{flex-direction:column!important;justify-content:center!important;align-items:center!important;gap:6px!important;height:72px!important;min-height:0!important;padding:8px 4px!important;font-size:13px!important;text-align:center!important;white-space:nowrap!important}html body .lxlt .ly-four{display:grid!important;grid-template-columns:1fr 1fr!important;column-gap:10px!important}html body .lxlt .ly-step{padding:18px 0!important}html body .lxlt .ly-field{margin-bottom:12px!important}}@media (max-width:768px){html body .lxlt .ly-head h1{width:100%!important;max-width:none!important;text-align:center!important}}</style>');   // List your token v1 (RAZA 2026-11-26)
  head.push('<style id="lx-faqsty-css">html body .lxdc .dc-qa-set{background:var(--surface)!important;border:1px solid var(--border)!important;border-radius:14px!important;overflow:hidden!important;margin-top:14px!important}html body .lxdc .dc-qa-set .dc-qa{border-bottom:1px solid var(--border)!important;transition:background-color .15s!important}html body .lxdc .dc-qa-set .dc-qa:last-child{border-bottom:0!important}html body .lxdc .dc-qa-set .dc-qa>summary{padding:15px 44px 15px 18px!important;position:relative!important}html body .lxdc .dc-qa-set .dc-qa>summary:hover{color:var(--accent)!important}html body .lxdc .dc-qa-set .dc-qa[open]{background:var(--accent-pale)!important}html body .lxdc .dc-qa-set .dc-qa .dc-qa-a{padding:0 44px 18px 18px!important}@media (max-width:768px){html body .lxdc .dc-qa-set .dc-qa>summary{font-size:15.5px!important;line-height:1.4!important;padding:13px 40px 13px 14px!important}html body .lxdc .dc-qa-set .dc-qa .dc-qa-a{padding:0 14px 14px 14px!important;font-size:15.5px!important;line-height:1.6!important}html body .lxdc .dc-qa-set .dc-qa .dc-qa-a p{font-size:15.5px!important;line-height:1.6!important}html body .lxdc .dc-qa-more{font-size:15px!important}}html body .lxdc .dc-qa-set .dc-qa>summary::after{right:20px!important}html body .lxdc .dc-qa-set .dc-qa .dc-qa-a>:last-child{margin-bottom:0!important}@media (max-width:768px){html body .lxdc .dc-qa-set .dc-qa>summary::after{right:16px!important;top:19px!important}}</style>');   // FAQ v1 (RAZA 2026-11-26)
  head.push('<style id="lx-docsty2-css">html body .lxdc .dc-card{transition:border-color .15s,transform .15s!important}html body .lxdc .dc-card:hover{border-color:var(--accent)!important;transform:translateY(-1px)!important}html body .lxdc .dc-card:hover .dc-card-t{color:var(--accent)!important}@media (max-width:768px){html body .lxdc .dc-navbox{margin-bottom:12px!important}html body .lxdc .dc-head{padding:14px 0 18px!important;margin-bottom:18px!important}html body .lxdc .dc-sub{margin-bottom:10px!important}html body .lxdc .dc-grid{gap:10px!important;margin:20px 0!important}html body .lxdc .dc-card{padding:14px 16px!important}html body .lxdc .dc-card-t{font-size:15.5px!important;margin-bottom:4px!important}html body .lxdc .dc-card-d{font-size:14px!important;line-height:1.5!important}}</style>');   // Docs v2 (RAZA 2026-11-26)
  head.push('<style id="lx-homesty-css">html body .lx-wsrow[data-why="fees"] .lx-wsterm{font-family:"Hanken Grotesk",system-ui,sans-serif!important;letter-spacing:-.01em!important}@media (min-width:769px){html body:has(#networks.lx-why) #partners.lx-partners{padding-bottom:52px!important}html body:has(#networks.lx-why) #networks.lx-why{padding-top:84px!important;padding-bottom:92px!important}html body:has(#networks.lx-why) #faq.lx-faq{padding-top:84px!important;padding-bottom:92px!important}html body:has(#networks.lx-why) .final-cta-section{padding-top:72px!important;padding-bottom:96px!important}}</style>');   // Home v1 (RAZA 2026-11-26)
  head.push('<style id="lx-dashsty2-css">@media (max-width:768px){html body .lx-dbx-stats .lx-dbx-s:has([data-k="cvia"]){grid-column:1/-1!important}html body .lx-dbx-stats .lx-dbx-s:has([data-k="cvia"]) .lx-dbx-v{white-space:normal!important}}</style>');   // Dashboard v2 (RAZA 2026-11-26)
  head.push('<style id="lx-walletsty2-css">html.lx-wallet body .portfolio-value,html.lx-wallet body .portfolio-value .unit,html.lx-wallet body .portfolio-sub,html.lx-wallet body .portfolio-sub .unit{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums!important;letter-spacing:-.01em!important}</style>');   // Wallet v2 (RAZA 2026-11-26)
  head.push('<style id="lx-quiet-css">html body .lxdc .dc-head::before,html body .lxdc .dc-head::after,html body .lxlg .lxlg-hd::before,html body .lxwp .wp-hero::before,html body .lxab .ab-top::before{display:none!important}html body .lxdc .dc-head{border-bottom:1px solid var(--border)!important}html body .lxdc .dc-main p a,html body .lxdc .dc-main li a,html body .lxdc .dc-main td a,html body .lxlg .lxlg-art a,html body .lxlg-doc p a,html body .lxwp p a,html body .lxwp td a,html body .lxwp span a,html body .lxab p a,html body .lxab .ab-v a{color:var(--text)!important;text-decoration:underline!important;text-decoration-color:var(--text-muted)!important;text-underline-offset:3px!important;border-bottom:0!important}html body .lxdc .dc-main p a:hover,html body .lxdc .dc-main li a:hover,html body .lxdc .dc-main td a:hover,html body .lxlg-doc p a:hover,html body .lxwp p a:hover,html body .lxwp td a:hover,html body .lxab p a:hover,html body .lxab .ab-v a:hover{text-decoration-color:var(--text)!important}html body .lxdc a.dc-anchor{color:var(--text-muted)!important}html body .lxdc a.dc-on{color:var(--text)!important;border-left-color:var(--text)!important;font-weight:600!important;background:var(--surface)!important}html body .lxdc a.dc-tocon{color:var(--text)!important;border-left-color:var(--text)!important}html body .lxdc .dc-note,html body .lxab .ab-note-box{border:1px solid var(--border)!important;background:var(--surface)!important;border-radius:18px!important}html body .lxdc .dc-card{border-radius:18px!important;background:var(--surface)!important}html body .lxdc .dc-card:hover{border-color:var(--text-muted)!important;transform:none!important}html body .lxdc .dc-card:hover .dc-card-t{color:var(--text)!important}html body .lxdc .dc-qa-set{border-radius:18px!important}html body .lxdc .dc-qa-set .dc-qa>summary:hover{color:var(--text)!important}html body .lxdc .dc-qa-set .dc-qa[open]{background:var(--surface-2)!important}html body .lxlg .lxlg-n,html body .lxab .ab-n{display:inline-flex!important;align-items:center!important;justify-content:center!important;min-width:28px!important;height:28px!important;padding:0 6px!important;border-radius:999px!important;background:var(--surface-2)!important;border:1px solid var(--border)!important;color:var(--text-muted)!important;font-size:12px!important;font-weight:700!important;line-height:1!important;vertical-align:middle!important;margin-right:10px!important;box-sizing:border-box!important;font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums!important;position:relative!important;top:-2px!important}html body .lxlg .lxlg-toc,html body .lxab .ab-toc{background:var(--surface)!important;border:1px solid var(--border)!important;border-radius:18px!important;padding:18px 18px 12px!important}html body .lxlg .lxlg-toc ol,html body .lxab .ab-toc ol{border-left:0!important}html body .lxlg .lxlg-toc a.is-on::before{background:var(--text)!important}html body .lxlg .lxlg-toc a.is-on .lxlg-tn,html body .lxlg .lxlg-toc a.is-on{color:var(--text)!important}html body .lxlg .lxlg-warn{border-left:0!important;border:1px solid var(--border)!important;background:var(--surface)!important;border-radius:14px!important}html body .lxsup-card{background:var(--surface)!important;background-image:none!important;border:1px solid var(--border)!important;border-radius:18px!important}html body .lxsup-card::before{display:none!important}html body .lxsup-box{background:var(--surface)!important;background-image:none!important;border:1px solid var(--border)!important;border-radius:18px!important}html body .lxsup-box::before{display:none!important}html body .lxsup-links .tag{color:var(--text-muted)!important}html body .lxwp .wp-title em{color:var(--text)!important}html body .lxwp em{color:inherit!important}html body .lxwp .wp-ghost,html body .lxwp .wp-label,html body .lxwp .wp-rk,html body .lxwp .wp-mn,html body .lxwp .wp-num,html body .lxwp .wp-n,html body .lxwp sup a{color:var(--text-muted)!important}html body .lxwp .wp-cols>div::before{background:var(--text-muted)!important}html body .lxwp tr.wp-hi td{background:var(--surface-2)!important;color:var(--text)!important;box-shadow:none!important}html body .lxwp dl.wp-spec{background:var(--surface)!important;border:1px solid var(--border)!important;border-radius:18px!important;padding:18px 22px!important}html body .lxab em{color:inherit!important}</style>');   // Quiet look: docs/faq/support/whitepaper/privacy/terms/about (RAZA 2026-11-26)
  head.push('<script id="lx-hzcache">(function(){if(window.__lxHz)return;window.__lxHz=2;var F=window.fetch;if(!F)return;var K="lx.hzc1",MEM=null,FLY={},T=0,Q=[],QT=0;function load(){if(MEM)return MEM;try{MEM=JSON.parse(localStorage.getItem(K)||"{}")||{};}catch(e){MEM={};}return MEM;}function save(){if(T)return;T=setTimeout(function(){T=0;try{var c=load(),k=Object.keys(c),keep={},tot=0;k.sort(function(a,b){return c[b].at-c[a].at;});for(var i=0;i<k.length&&i<150;i++){tot+=c[k[i]].b.length;if(tot>900000)break;keep[k[i]]=c[k[i]];}MEM=keep;localStorage.setItem(K,JSON.stringify(keep));}catch(e){}},1500);}function num(s){return !!s&&/^[0-9]+$/.test(s);}function h64(s){if(!s||s.length!==64)return false;for(var i=0;i<64;i++)if("0123456789abcdef".indexOf(s.charAt(i))<0)return false;return true;}function immut(u){var s=u.pathname.split("/");if(s[1]==="transactions"&&h64(s[2]))return !s[3]||s[3]==="operations"||s[3]==="effects"||s[3]==="payments";if(s[1]==="operations"&&num(s[2]))return !s[3];if(s[1]==="ledgers"&&num(s[2]))return !s[3];return false;}function relay(u){var s=u.pathname.split("/"),q=u.searchParams;if(immut(u))return !q.get("join");if(s[1]==="liquidity_pools")return (s.length===2&&!!q.get("reserves")&&!q.get("account"))||(s.length===3&&h64(s[2]))||(s.length===4&&h64(s[2])&&s[3]==="trades");if(s[1]==="trade_aggregations")return s.length===2;if(s[1]==="assets")return s.length===2&&!!q.get("asset_code")&&!!q.get("asset_issuer");return false;}function mk(o){return new Response(o.b,{status:o.s,headers:{"content-type":o.ct||"application/json"}});}function direct(url){return F.call(window,url).then(function(r){return r.text().then(function(b){return {b:b,s:r.status,ct:r.headers.get("content-type")};});});}function flush(){QT=0;var b=Q.splice(0,20);if(Q.length)QT=setTimeout(flush,0);if(!b.length)return;F.call(window,"/lxapi/hzb",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({p:b.map(function(x){return x.p;})})}).then(function(r){return r.ok?r.json():null;}).catch(function(){return null;}).then(function(d){var rr=(d&&d.r)||[];b.forEach(function(x,i){var a=rr[i];if(a&&a.s&&a.s<500&&a.s!==429&&typeof a.b==="string")x.ok({b:a.b,s:a.s,ct:"application/json"});else direct(x.url).then(x.ok,x.no);});});}function viaRelay(url,u){return new Promise(function(ok,no){Q.push({p:u.pathname+u.search,url:url,ok:ok,no:no});if(Q.length>=20){clearTimeout(QT);flush();}else if(!QT)QT=setTimeout(flush,25);});}window.fetch=function(input,init){try{if(typeof input!=="string")return F.apply(this,arguments);if(init&&(init.body||init.signal||(init.method&&String(init.method).toUpperCase()!=="GET")))return F.apply(this,arguments);if(init&&init.headers&&JSON.stringify(init.headers).indexOf("event-stream")>=0)return F.apply(this,arguments);var u=new URL(input,location.href);if(u.hostname!=="horizon.stellar.org"&&u.hostname!=="horizon.stellar.lobstr.co")return F.apply(this,arguments);var key=u.pathname+u.search,im=immut(u);if(im){var c=load()[key];if(c)return Promise.resolve(mk(c));}if(!FLY[key]){var go=(u.hostname==="horizon.stellar.org"&&relay(u))?viaRelay(input,u):direct(input);FLY[key]=go.then(function(o){delete FLY[key];if(im&&o.s===200&&o.b.length<60000){load()[key]={b:o.b,s:200,ct:o.ct,at:Date.now()};save();}return o;},function(e){delete FLY[key];throw e;});}return FLY[key].then(mk);}catch(e){return F.apply(this,arguments);}};})();</scr' + 'ipt>');   // Stellar requests: immutable reads kept, identical reads shared, public reads batched via /lxapi/hzb (RAZA 2026-11-26)
  head.push('<script id="lx-acctsty">(function(){if(window.__lxAcSty)return;window.__lxAcSty=1;var s=location.pathname.split("/").filter(Boolean);if(!(s[0]==="account"&&s.length===3))return;function cl(){var h=document.documentElement;if(h)h.classList.add("lx-acctpg");}cl();document.addEventListener("DOMContentLoaded",cl);function zinit(){var t=document.getElementById("accAssetsTbl");if(!t)return false;if(t.__lxZ)return true;t.__lxZ=1;var pane=t.closest(".acc-pane");if(!pane)return true;var bar=document.createElement("button");bar.type="button";bar.className="lx-zbar";bar.hidden=true;var sc=t.closest(".acc-scroll")||t;sc.parentNode.insertBefore(bar,sc.nextSibling);var show=false;function paint(){var n=0,rows=t.querySelectorAll("tr.acc-row");for(var i=0;i<rows.length;i++){var r=rows[i],c=r.querySelector("td.num"),is=r.querySelector(".acc-iss");var nat=!!is&&/^Native/.test(is.textContent.trim());var z=!nat&&!!c&&c.textContent.trim()!==""&&parseFloat(c.textContent.replace(/,/g,""))===0;r.classList.toggle("lx-z0",z);if(z)n++;}bar.hidden=!n;bar.textContent=show?"Hide empty balances":("Show "+n+" empty balance"+(n===1?"":"s"));pane.classList.toggle("lx-zshow",show);}bar.addEventListener("click",function(){show=!show;paint();});var T=0;new MutationObserver(function(){clearTimeout(T);T=setTimeout(paint,60);}).observe(t,{childList:true,subtree:true,characterData:true});paint();return true;}function boot(){if(zinit())return;var mo=new MutationObserver(function(){if(document.getElementById("accAssetsTbl")){mo.disconnect();zinit();}});mo.observe(document.documentElement,{childList:true,subtree:true});}if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);else boot();})();</scr' + 'ipt><style id="lx-acctsty-css">html.lx-acctpg body .acc-addr{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-weight:700!important;letter-spacing:.01em!important;word-break:break-all!important}html.lx-acctpg body .acc-stat .v,html.lx-acctpg body .acc-tbl td.num,html.lx-acctpg body .acc-tbl th.num,html.lx-acctpg body .acc-iss,html.lx-acctpg body .acc-who,html.lx-acctpg body .activity-row .meta,html.lx-acctpg body .activity-row .meta *,html.lx-acctpg body .activity-amt .a1,html.lx-acctpg body .activity-amt .a2{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums!important;letter-spacing:0!important}html.lx-acctpg body .acc-stat .v{font-weight:800!important;letter-spacing:-.01em!important}html.lx-acctpg body .acc-stat,html.lx-acctpg body .acc-card{border-radius:18px!important}html.lx-acctpg body .acc-tab.active{border-bottom-color:var(--text)!important}html.lx-acctpg body .crumb.lx-crumb a span:last-child:not(.lx-nohide){visibility:visible!important}html.lx-acctpg body .acc-head a[target=_blank]{color:var(--text-muted)!important}html.lx-acctpg body .acc-head a[target=_blank]:hover{color:var(--text)!important}html.lx-acctpg body .activity-icon.swap{background:var(--surface-2)!important;color:var(--text-muted)!important}html.lx-acctpg body .activity-amt .a1.swap{color:var(--text)!important}html.lx-acctpg body .activity-amt .a1{font-weight:700!important}html.lx-acctpg body .activity-amt .a2{color:var(--text-muted)!important}html.lx-acctpg body .activity-row .meta{color:var(--text-muted)!important}@media (max-width:768px){html.lx-acctpg body .acc-addr{font-size:17px!important;line-height:1.35!important}html.lx-acctpg body .activity-row{display:grid!important;grid-template-columns:32px minmax(0,1fr) auto 18px!important;grid-template-rows:auto auto!important;column-gap:10px!important;row-gap:3px!important;align-items:center!important;padding:12px 14px!important;min-height:0!important}html.lx-acctpg body .activity-row .activity-icon{width:32px!important;height:32px!important;border-radius:10px!important;grid-column:1!important;grid-row:1/3!important;align-self:center!important}html.lx-acctpg body .activity-row .activity-info{display:contents!important}html.lx-acctpg body .activity-row .activity-info .type{grid-column:2!important;grid-row:1!important;min-width:0!important;font-size:14.5px!important;line-height:1.3!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;display:block!important}html.lx-acctpg body .activity-row .activity-info .meta{grid-column:2!important;grid-row:2!important;min-width:0!important;font-size:12.5px!important;line-height:1.3!important;margin:0!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important}html.lx-acctpg body .activity-row .activity-info .meta::before{display:none!important}html.lx-acctpg body .activity-row .activity-amt{display:contents!important}html.lx-acctpg body .activity-row .activity-amt .a1{grid-column:3!important;grid-row:1!important;text-align:right!important;font-size:13.5px!important;line-height:1.3!important;white-space:nowrap!important}html.lx-acctpg body .activity-row .activity-amt .a2{grid-column:3!important;grid-row:2!important;text-align:right!important;font-size:12px!important;line-height:1.3!important;white-space:nowrap!important}html.lx-acctpg body .activity-row .lx-txlink{grid-column:4!important;grid-row:1/3!important;align-self:center!important}html.lx-acctpg body .activity-row .activity-info .type .lx-act-ilogo{display:none!important}}html.lx-acctpg body #accAssetsTbl tr.lx-z0{display:none!important}html.lx-acctpg body .acc-pane.lx-zshow #accAssetsTbl tr.lx-z0{display:table-row!important}html.lx-acctpg body .lx-zbar{display:block;width:100%;margin:0;padding:13px 16px;border:0;border-top:1px solid var(--border);background:transparent;color:var(--text-muted);font:600 14px/1.3 "Hanken Grotesk",system-ui,sans-serif;text-align:center;cursor:pointer}html.lx-acctpg body .lx-zbar:hover{color:var(--text);background:var(--surface-2)}html.lx-acctpg body .lx-zbar[hidden]{display:none!important}@media (max-width:768px){html.lx-acctpg body #accAssetsTbl,html.lx-acctpg body #accAssetsTbl>tbody,html.lx-acctpg body #accAssetsTbl>thead{display:block!important;width:100%!important}html.lx-acctpg body #accAssetsTbl tr{display:grid!important;grid-template-columns:minmax(0,1fr) auto!important;column-gap:12px!important;align-items:center!important;padding:11px 14px!important;border-bottom:1px solid var(--border)!important}html.lx-acctpg body #accAssetsTbl tr:last-child{border-bottom:0!important}html.lx-acctpg body #accAssetsTbl th,html.lx-acctpg body #accAssetsTbl td{display:block!important;padding:0!important;border:0!important;width:auto!important;min-width:0!important;background:none!important}html.lx-acctpg body #accAssetsTbl tr>:first-child{grid-column:1!important;grid-row:1/3!important;min-width:0!important;overflow:hidden!important}html.lx-acctpg body #accAssetsTbl tr>.num{grid-column:2!important;text-align:right!important;white-space:nowrap!important}html.lx-acctpg body #accAssetsTbl tr:not(:has(>th))>.num:nth-child(2){grid-row:1!important;font-size:15px!important;font-weight:700!important;color:var(--text)!important}html.lx-acctpg body #accAssetsTbl tr:not(:has(>th))>.num:nth-child(3){grid-row:2!important;font-size:12.5px!important;font-weight:500!important;color:var(--text-muted)!important}html.lx-acctpg body #accAssetsTbl tr:has(>th)>.num:nth-child(3){display:none!important}html.lx-acctpg body #accAssetsTbl tr:has(>th)>.num:nth-child(2){grid-row:1/3!important}html.lx-acctpg body #accAssetsTbl tr:has(>th){padding-top:9px!important;padding-bottom:9px!important;border-bottom:1px solid var(--border)!important}html.lx-acctpg body .acc-pane.lx-zshow #accAssetsTbl tr.lx-z0{display:grid!important}html.lx-acctpg body .acc-pane:has(#accAssetsTbl) .acc-scroll{overflow-x:visible!important}}</style>');   // Public wallet page v3: + phone assets table fits (RAZA 2026-11-26)
  head.push('<style id="lx-rmsty-css">html.lx-trade body .lx-rm{border-radius:18px!important;background:var(--surface)!important;background-image:none!important;border:1px solid var(--border)!important;box-shadow:none!important;overflow:hidden!important}html.lx-trade body .lx-rm::before,html.lx-trade body .lx-rm::after,html.lx-trade body .lx-rm-h::before,html.lx-trade body .lx-rm-h::after{display:none!important}html.lx-trade body .lx-rm-h{background:transparent!important;background-image:none!important;border-bottom:1px solid var(--border)!important}html.lx-trade body .lx-rm-h h3{color:var(--text)!important;text-transform:none!important;letter-spacing:-.01em!important;font-size:15px!important;font-weight:700!important;gap:10px!important}html.lx-trade body .lx-rm-h h3 svg{display:none!important}html.lx-trade body .lx-rm-h h3::before{content:"";flex:0 0 auto;width:8px;height:8px;border-radius:50%;background:#1fa968;box-shadow:0 0 0 4px rgba(31,169,104,.16)}html.lx-trade body .lx-rm-sub{color:var(--text-muted)!important}html.lx-trade body .lx-rm-go,html.lx-trade body .lx-rm .lx-rm-go,html.lx-trade body .lx-rm-acts .lx-rm-go{background:var(--surface)!important;background-image:none!important;color:var(--text)!important;border:1px solid var(--border)!important;border-radius:12px!important;font-weight:600!important;box-shadow:none!important;filter:none!important}html.lx-trade body .lx-rm-go:hover,html.lx-trade body .lx-rm .lx-rm-go:hover,html.lx-trade body .lx-rm-acts .lx-rm-go:hover{background:var(--surface-2)!important;border-color:var(--text-muted)!important;color:var(--text)!important}html.lx-trade body .lx-rm-go svg{color:var(--text)!important;stroke:currentColor!important}html.lx-trade body .lx-rm-row{border-color:var(--border)!important;transition:background-color .15s!important}html.lx-trade body .lx-rm-row:hover{background:var(--surface-2)!important}html.lx-trade body .lx-rm-row .c{color:var(--text)!important;font-weight:700!important}html.lx-trade body .lx-rm-act,html.lx-trade body .lx-rm-wal{color:var(--text-muted)!important}html.lx-trade body .lx-rm-wal:hover{color:var(--text)!important;text-decoration:underline!important}html.lx-trade body .lx-rm-all{color:var(--text)!important;font-weight:600!important;border-top:1px solid var(--border)!important}html.lx-trade body .lx-rm-all span{color:var(--text-muted)!important}html.lx-trade body .lx-rm-card{border-radius:14px!important;border-color:var(--border)!important;background:var(--surface-2)!important}</style>');   // Trade right side: Recent Mints + Launch Token, no orange (RAZA 2026-11-27)
  if (cleanPath === '/wallet') head.push('<style id="lx-walletsty3-css">html body{background-image:none!important}html body section.hero::before,html body section.hero::after{display:none!important}html body section.hero{background-image:none!important}html body #heroChart path[fill^="url"]{fill:none!important}html body section.hero .tf-btn.active{background:var(--surface-2)!important;color:var(--text)!important;border-color:var(--border)!important;box-shadow:none!important}html body .lx-chartskel{background-image:none!important}html body .lx-skel{background-image:linear-gradient(90deg,rgba(140,145,165,.1) 0%,rgba(140,145,165,.1) 38%,rgba(140,145,165,.22) 50%,rgba(140,145,165,.1) 62%,rgba(140,145,165,.1) 100%)!important}html body .lx-chartskel .lx-carea{fill:rgba(140,145,165,.06)!important}html body .lx-chartskel .lx-cbase,html body .lx-chartskel .lx-cline{stroke:rgba(140,145,165,.45)!important;filter:none!important}</style>');   // Wallet top without gradients, /wallet only (RAZA 2026-11-27)
  head.push('<style id="lx-srchsty-css">html .search-overlay{background:rgba(6,6,8,.5)!important;backdrop-filter:blur(8px)!important}html[data-theme="light"] .search-overlay{background:rgba(15,15,20,.22)!important}html .search-popup{border-radius:16px!important;box-shadow:0 20px 48px rgba(0,0,0,.35)!important}html[data-theme="light"] .search-popup{box-shadow:0 20px 44px rgba(15,15,20,.12)!important}html .search-popup .sp-input-row .esc-hint{font-family:inherit!important;font-size:11px!important;font-weight:600!important;letter-spacing:.04em!important;background:transparent!important;border-color:var(--border)!important;border-radius:6px!important;padding:3px 7px!important}html .search-popup .sp-section-head{padding:12px 12px 6px!important}html .search-popup .sp-section-head h4,html .search-popup .lx-recgrp{font-family:inherit!important;font-size:11px!important;font-weight:600!important;letter-spacing:.06em!important;text-transform:uppercase!important;color:var(--text-soft)!important}html .search-popup .sp-section-head h4 .count{font-weight:600!important;color:var(--text-soft)!important;opacity:.8}html .search-popup .lx-recgrp{padding:14px 12px 6px!important;margin-top:4px!important;border-top:1px solid var(--border)!important}html .search-popup .sp-row{border-radius:10px!important;padding:10px 12px!important;transition:background .12s!important}html .search-popup .sp-row:hover,html .search-popup .sp-row.lx-xs-sel{background:rgba(140,145,165,.09)!important}html[data-theme="light"] .search-popup .sp-row:hover,html[data-theme="light"] .search-popup .sp-row.lx-xs-sel{background:rgba(20,22,30,.05)!important}html .search-popup .sp-row .sp-name-row{font-weight:600!important;gap:6px!important}html .search-popup .sp-row .sp-domain{font-size:11.5px!important;font-weight:500!important;letter-spacing:0!important;padding:2px 8px!important;border-radius:999px!important;background:rgba(140,145,165,.12)!important;color:var(--text-muted)!important}html[data-theme="light"] .search-popup .sp-row .sp-domain{background:rgba(20,22,30,.06)!important}html .search-popup .sp-row .sp-sub{font-family:inherit!important;font-size:13px!important;font-variant-numeric:tabular-nums!important;color:var(--text-soft)!important;margin-top:2px!important}html .search-popup .sp-row .sp-addr-mini{font-family:inherit!important;font-size:12px!important;font-variant-numeric:tabular-nums!important;color:var(--text-soft)!important;padding:3px 8px!important;border-radius:999px!important;border:1px solid var(--border)!important;margin-top:0!important}html .search-popup .sp-row .sp-addr-mini:hover{color:var(--text)!important;border-color:var(--text-soft)!important}html .search-popup .sp-row .sp-price,html .search-popup .sp-row .sp-change,html .search-popup .sp-foot .kbd-mini{font-family:inherit!important;font-variant-numeric:tabular-nums!important}html .search-popup .sp-filter-pill.active{background:var(--surface-2)!important;border-color:var(--text-soft)!important;color:var(--text)!important;box-shadow:none!important}html .search-popup .sp-filter-clear:hover{color:var(--text)!important}html .search-popup .sp-row--asset.lx-searow .sp-ico{font-family:inherit!important}</style>');   // Search panel: quiet look, site font, neutral pills (RAZA 2026-11-27)
  head.push('<style id="lx-popsty-css">html .modal-overlay,html .lx-custom-modal{background:rgba(6,6,8,.5)!important;backdrop-filter:blur(8px)!important}html[data-theme="light"] .modal-overlay,html[data-theme="light"] .lx-custom-modal{background:rgba(15,15,20,.22)!important}html .lx-lhiw-bd,html .lx-bhiw-bd{background:rgba(6,6,8,.5)!important;backdrop-filter:blur(8px)!important}html[data-theme="light"] .lx-lhiw-bd,html[data-theme="light"] .lx-bhiw-bd{background:rgba(15,15,20,.22)!important}html .modal-overlay .modal,html .lx-lhiw-card,html .lx-bhiw-card,html .lxw-modal,html .lx-cm-box{border-radius:16px!important;box-shadow:0 20px 48px rgba(0,0,0,.35)!important}html[data-theme="light"] .modal-overlay .modal,html[data-theme="light"] .lx-lhiw-card,html[data-theme="light"] .lx-bhiw-card,html[data-theme="light"] .lxw-modal,html[data-theme="light"] .lx-cm-box{box-shadow:0 20px 44px rgba(15,15,20,.12)!important}html .modal-overlay .modal-head .ico,html .modal-overlay .modal-head .modal-ico{background:var(--surface-2)!important;border:1px solid var(--border)!important;color:var(--text)!important;box-shadow:none!important;width:34px!important;height:34px!important;border-radius:10px!important}html .modal-overlay .modal-head .ico svg,html .modal-overlay .modal-head .modal-ico svg{color:var(--text)!important;stroke:currentColor!important}html .modal-overlay .modal-head h3,html .modal-overlay .modal-head .modal-title,html .lx-lhiw-head h3,html .lx-bhiw-head h3{font-weight:700!important;letter-spacing:-.01em!important}html .modal-overlay .modal-close,html .lx-lhiw-x,html .lx-bhiw-x{border-radius:9px!important;background:transparent!important;border:1px solid var(--border)!important;color:var(--text-soft)!important;box-shadow:none!important;outline:none!important}html .modal-overlay .modal-close:hover,html .lx-lhiw-x:hover,html .lx-bhiw-x:hover{color:var(--text)!important;background:var(--surface-2)!important}html .modal-overlay .modal-close:focus-visible,html .lx-lhiw-x:focus-visible,html .lx-bhiw-x:focus-visible{box-shadow:0 0 0 3px rgba(140,145,165,.25)!important}html .modal-overlay .btn-primary{background:var(--accent)!important;background-image:none!important;border-color:var(--accent)!important;color:#fff!important;box-shadow:none!important;border-radius:11px!important}html .modal-overlay .btn-primary:hover{filter:brightness(1.06)!important}html .modal-overlay .btn-primary[disabled],html .modal-overlay .btn-primary.lx-btn-off,html .modal-overlay .btn-primary:disabled{background:var(--surface-2)!important;border-color:var(--border)!important;color:var(--text-soft)!important;opacity:1!important;filter:none!important}html .modal-overlay .btn-danger,html .modal-overlay .btn-primary.danger,html .modal-overlay [class*="btn"][class*="danger"]{box-shadow:none!important;background-image:none!important}html .modal-overlay .btn-secondary,html .modal-overlay .btn-ghost{border-radius:11px!important;box-shadow:none!important}html .modal-overlay .pill-btn,html .modal-overlay .lx-paste-btn,html .modal-overlay .lx-swapmax,html .modal-overlay .max-btn,html .modal-overlay .lx-max-inline{background:rgba(140,145,165,.12)!important;border:1px solid transparent!important;color:var(--text-muted)!important;border-radius:999px!important;font-family:inherit!important;font-weight:600!important;box-shadow:none!important;letter-spacing:0!important}html .modal-overlay .pill-btn:hover,html .modal-overlay .lx-paste-btn:hover,html .modal-overlay .lx-swapmax:hover,html .modal-overlay .max-btn:hover,html .modal-overlay .lx-max-inline:hover{background:rgba(140,145,165,.2)!important;color:var(--text)!important}html[data-theme="light"] .modal-overlay .pill-btn,html[data-theme="light"] .modal-overlay .lx-paste-btn,html[data-theme="light"] .modal-overlay .lx-swapmax,html[data-theme="light"] .modal-overlay .max-btn,html[data-theme="light"] .modal-overlay .lx-max-inline{background:rgba(20,22,30,.06)!important}html .modal-overlay .pill-btn-range.active{background:var(--surface-2)!important;border-color:var(--text-soft)!important;color:var(--text)!important;box-shadow:none!important}html .modal-overlay input[type="range"]{accent-color:var(--text-muted)!important}html .modal-overlay input:focus,html .modal-overlay textarea:focus,html .modal-overlay .input:focus,html .modal-overlay .lx-cm-box input:focus{border-color:var(--text-soft)!important;box-shadow:0 0 0 3px rgba(140,145,165,.16)!important;outline:none!important}html .modal-overlay *:focus-within>input{caret-color:var(--text)}html .modal-overlay .field-divider .plus,html #createPoolModal .plus{border:1px solid var(--border)!important;color:var(--text-muted)!important;background:var(--surface-2)!important}html .modal-overlay .swap-flip,html .modal-overlay [class*="flip"] button,html .modal-overlay button[class*="flip"]{color:var(--text-muted)!important;box-shadow:none!important}html .modal-overlay .swap-flip svg,html .modal-overlay button[class*="flip"] svg{stroke:currentColor!important;color:var(--text-muted)!important}html .modal-overlay .lx-rc-corner{border-color:var(--border-strong,rgba(140,145,165,.45))!important}html .modal-overlay .lx-rc-qr,html .modal-overlay .lx-rc-qrwrap{box-shadow:none!important}html .modal-overlay .lx-rc-addrlabel{font-family:inherit!important;letter-spacing:.06em!important;color:var(--text-soft)!important}html .modal-overlay .lx-rc-addrlabel svg{color:var(--text-soft)!important;stroke:currentColor!important}html .modal-overlay .lx-recv-note{background:var(--surface-2)!important;border:1px solid var(--border)!important;border-left-width:1px!important;color:var(--text-soft)!important;box-shadow:none!important}html .modal-overlay .lx-recv-note strong,html .modal-overlay .lx-recv-note b{color:var(--text)!important}html .modal-overlay .lx-recv-note svg{color:var(--text-muted)!important;stroke:currentColor!important}html .modal-overlay .form-label,html .modal-overlay .field-label,html .modal-overlay .lbl,html .modal-overlay label{letter-spacing:.04em!important}html .lx-lhiw-steps li::before,html .lx-bhiw-steps li::before{font-family:inherit!important;font-weight:700!important;background:var(--surface-2)!important;color:var(--text-muted)!important;border:1px solid var(--border)!important;box-shadow:none!important}html .lx-lhiw-steps h4,html .lx-bhiw-steps h4{font-weight:700!important}html .lx-lhiw-note,html .lx-bhiw-note{border-radius:12px!important}html .lx-cm-box button[class*="add"],html .lx-cm-box .lx-cm-ok,html .lx-am-customitem button{box-shadow:none!important}html .modal-overlay .field-label{font-size:12px!important;font-weight:600!important;letter-spacing:.05em!important;color:var(--text-soft)!important}html .modal-overlay .field-label *{font-size:inherit}html .modal-overlay .modal span.ico{background:var(--surface-2)!important;background-image:none!important;border:1px solid var(--border)!important;color:var(--text)!important;box-shadow:none!important;border-radius:10px!important}html .modal-overlay .modal span.ico svg{color:var(--text)!important;stroke:currentColor!important}html .modal-overlay .swap-arrow{background:var(--surface-2)!important;border:1px solid var(--border)!important;color:var(--text-muted)!important;box-shadow:none!important}html .modal-overlay .swap-arrow:hover{color:var(--text)!important}html .modal-overlay .swap-arrow svg,html .modal-overlay .swap-arrow svg *{stroke:currentColor!important}html .modal-overlay.lx-recv-modal .modal .btn-primary,html .modal-overlay .modal .modal-foot .btn-primary{background:var(--accent)!important;background-image:none!important;box-shadow:none!important}html .modal-overlay .lx-rc-corner{border-color:rgba(140,145,165,.55)!important}html .lx-am-search:focus,html .lx-am-custin:focus,html .lx-cm-code:focus,html .lx-cm-iss:focus{border-color:var(--text-soft)!important;box-shadow:0 0 0 3px rgba(140,145,165,.16)!important}html .lx-hiw-bd{background:rgba(6,6,8,.5)!important;backdrop-filter:blur(8px)!important}html[data-theme="light"] .lx-hiw-bd{background:rgba(15,15,20,.22)!important}html .lx-hiw-card{border-radius:16px!important;box-shadow:0 20px 48px rgba(0,0,0,.35)!important}html .lx-hiw-n{font-family:inherit!important;font-weight:700!important;background:var(--surface-2)!important;color:var(--text-muted)!important;border:1px solid var(--border)!important;box-shadow:none!important}html .lx-hiw-x{border-radius:9px!important;border:1px solid var(--border)!important;background:transparent!important;color:var(--text-soft)!important;box-shadow:none!important}html .modal-overlay .modal .modal-foot .btn-primary[disabled],html .modal-overlay .modal .modal-foot .btn-primary:disabled,html .modal-overlay .modal .modal-foot .btn-primary.lx-btn-off,html .modal-overlay .modal .btn-primary[disabled],html .modal-overlay .modal .btn-primary.lx-btn-off{background:var(--surface-2)!important;background-image:none!important;border-color:var(--border)!important;color:var(--text-soft)!important;opacity:1!important;filter:none!important;box-shadow:none!important}html .modal-overlay .modal .modal-foot .btn-primary[style*="opacity: 0.6"],html .modal-overlay .modal .btn-primary[style*="opacity:0.6"]{background:var(--surface-2)!important;background-image:none!important;border-color:var(--border)!important;color:var(--text-soft)!important;opacity:1!important;box-shadow:none!important}</style>');   // Popups: quiet look, no orange glows (RAZA 2026-11-27)
  if (cleanPath.indexOf('/launchpad') === 0) head.push('<script id="lx-revshare">(function(){function go(){var a=document.querySelector("a[data-lxlhiw]");if(!a||document.getElementById("lxRevShare"))return;var s=document.createElement("span");s.id="lxRevShare";s.style.display="block";s.style.marginTop="4px";var l=document.createElement("a");l.className="ui-link";l.href="/blog/revenue-sharing-for-minters";l.textContent="Revenue sharing for minters";s.appendChild(l);s.appendChild(document.createTextNode(": get up to 70% of the fees LumosCore collects on trades of your token."));a.parentNode.appendChild(s);}if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",go);else go();})();</script>');   // Launchpad: Revenue sharing for minters line (RAZA 2026-11-27)
  if (cleanPath === '/dashboard' || cleanPath === '/') head.push('<script src="/assets/js/lx-tour.js?v=4" defer></script>');   // Welcome tour: once per browser on the dashboard, replay button; landing page: button only (RAZA 2026-11-27)
  if (cleanPath === '/dashboard') head.push('<style id="lx-dbxsty-css">html body .lx-dbx{gap:12px!important}html body a.lx-dbx-card{padding:16px 18px 16px 16px!important;border-radius:16px!important;gap:14px!important;align-items:flex-start!important;background:var(--surface)!important;border:1px solid var(--border)!important;box-shadow:none!important;transition:border-color .18s,transform .18s,box-shadow .18s!important}html body a.lx-dbx-card .lx-dbx-art{display:none!important}html body a.lx-dbx-card::before{content:""!important;position:static!important;display:block!important;flex:0 0 42px!important;width:42px!important;height:42px!important;transform:none!important;border-radius:12px!important;background-color:rgba(140,145,165,.1)!important;background-repeat:no-repeat!important;background-position:center!important;background-size:20px 20px!important;border:1px solid rgba(140,145,165,.16)!important;transition:transform .18s!important}html body a.lx-dbx-card[href^="/trade"]::before{background-color:rgba(168,85,247,.12)!important;border-color:rgba(168,85,247,.28)!important;background-image:url("data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%23b37bff%22 stroke-width=%222%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22><polyline points=%223 17 9 11 13 15 21 7%22/><polyline points=%2215 7 21 7 21 13%22/></svg>")!important}html body a.lx-dbx-card[href^="/pools"]::before{background-color:rgba(56,189,248,.12)!important;border-color:rgba(56,189,248,.28)!important;background-image:url("data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%2338bdf8%22 stroke-width=%222%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22><path d=%22M12 3s6 6.2 6 10.5a6 6 0 0 1-12 0C6 9.2 12 3 12 3z%22/><path d=%22M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5%22/></svg>")!important}html body a.lx-dbx-card[href^="/bridge"]::before{background-color:rgba(45,212,191,.12)!important;border-color:rgba(45,212,191,.28)!important;background-image:url("data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%232dd4bf%22 stroke-width=%222%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22><path d=%22M4 9h14l-3.5-3.5%22/><path d=%22M20 15H6l3.5 3.5%22/></svg>")!important}html body a.lx-dbx-card[href^="/launchpad"]::before{background-color:rgba(245,197,66,.12)!important;border-color:rgba(245,197,66,.3)!important;background-image:url("data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%23f5c542%22 stroke-width=%222%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22><path d=%22M14 4c3 0 6 3 6 6-2 4-6 7-9 8l-5-5c1-3 4-7 8-9z%22/><path d=%22M5 19c1-2.5 2.5-4.2 4.5-5.2%22/><circle cx=%2215%22 cy=%229%22 r=%221.6%22/></svg>")!important}html body a.lx-dbx-card:hover{transform:translateY(-2px)!important;border-color:rgba(140,145,165,.38)!important;box-shadow:0 14px 30px -18px rgba(0,0,0,.6)!important}html[data-theme="light"] body a.lx-dbx-card:hover{box-shadow:0 14px 28px -18px rgba(15,15,20,.25)!important}html body a.lx-dbx-card:hover::before{transform:scale(1.04)!important}html body .lx-dbx-body{gap:12px!important}html body .lx-dbx-head{min-height:42px!important;gap:10px!important}html body .lx-dbx-t{font:700 16.5px/1.15 "Hanken Grotesk",system-ui,sans-serif!important;letter-spacing:-.01em!important}html body .lx-dbx-go{width:30px!important;height:30px!important;border-radius:999px!important;align-items:center!important;justify-content:center!important;border:1px solid var(--border)!important;color:var(--text-soft)!important;transition:background .18s,color .18s,transform .18s!important}html body a.lx-dbx-card:hover .lx-dbx-go{background:var(--text)!important;color:var(--bg)!important;border-color:var(--text)!important;transform:translateX(2px)!important}html body .lx-dbx-stats{gap:0!important;margin-left:-56px!important;background:rgba(140,145,165,.06)!important;border:1px solid rgba(140,145,165,.1)!important;border-radius:12px!important;padding:11px 0!important}html[data-theme="light"] body .lx-dbx-stats{background:rgba(20,22,30,.025)!important;border-color:rgba(20,22,30,.06)!important}html body .lx-dbx-s{padding:0 14px!important;border-left:1px solid rgba(140,145,165,.14)!important}html body .lx-dbx-s:first-child{border-left:0!important}html body .lx-dbx-l{font:600 10.5px/1.2 "Hanken Grotesk",system-ui,sans-serif!important;letter-spacing:.06em!important;color:var(--text-soft)!important}html body .lx-dbx-v{margin-top:6px!important;font-size:17px!important;font-weight:700!important;letter-spacing:-.01em!important;font-variant-numeric:tabular-nums!important}html body .lx-dbx-v[data-k="cvia"]{font:600 12.5px/1.45 "Hanken Grotesk",system-ui,sans-serif!important;color:var(--text-muted)!important;margin-top:6px!important;white-space:normal!important;overflow:visible!important;text-overflow:clip!important}html body .lx-dbx-foot{display:none!important}@media (max-width:520px){html body a.lx-dbx-card{padding:14px!important;gap:12px!important}html body a.lx-dbx-card::before{flex-basis:38px!important;width:38px!important;height:38px!important;background-size:18px 18px!important}html body .lx-dbx-head{min-height:38px!important}html body .lx-dbx-stats{margin-left:-50px!important}html body .lx-dbx-s{padding:0 11px!important}html body .lx-dbx-v{font-size:15.5px!important}}@media (max-width:768px){html body .lx-dbx-stats .lx-dbx-s:has([data-k="cvia"]){grid-column:1/-1!important;border-left:0!important;border-top:1px solid rgba(140,145,165,.14)!important;margin-top:10px!important;padding-top:10px!important}}</style>');   // Dashboard feature cards: line icons, inset stats (RAZA 2026-11-27)
  if (cleanPath === '/dashboard') head.push('<style id="lx-actsty-css">html body .activity-card{border-radius:16px!important}html body .activity-card .market-head{padding:16px 18px!important;border-bottom:1px solid var(--border)!important;gap:10px!important}html body .activity-card .market-head h3{font:700 16.5px/1.2 "Hanken Grotesk",system-ui,sans-serif!important;letter-spacing:-.01em!important;gap:6px!important}html body .activity-card .market-head .lx-act24{display:inline-flex!important;align-items:center!important;gap:7px!important;font:600 12px/1 "Hanken Grotesk",system-ui,sans-serif!important;letter-spacing:0!important;color:var(--text-muted)!important;padding:6px 10px!important;border:1px solid var(--border)!important;background:rgba(140,145,165,.06)!important;border-radius:999px!important;font-variant-numeric:tabular-nums!important}html body .activity-card .market-head .lx-act24::before{content:""!important;width:7px!important;height:7px!important;border-radius:50%!important;background:#22c55e!important;box-shadow:0 0 0 3px rgba(34,197,94,.18)!important;animation:lxActLive 2.2s ease-in-out infinite!important}@keyframes lxActLive{0%,100%{box-shadow:0 0 0 3px rgba(34,197,94,.18)}50%{box-shadow:0 0 0 5px rgba(34,197,94,.06)}}html body .activity-card .activity-scroll{padding:6px!important}html body .activity-card .activity-feed-row{border-bottom:0!important;border-radius:12px!important;padding:11px 12px!important;gap:12px!important;transition:background .15s!important}html body .activity-card .activity-feed-row+.activity-feed-row{margin-top:2px!important}html body .activity-card .activity-feed-row:hover{background:rgba(140,145,165,.08)!important}html[data-theme="light"] body .activity-card .activity-feed-row:hover{background:rgba(20,22,30,.04)!important}html body .activity-card .activity-feed-row .lx-fg{flex:0 0 40px!important;width:40px!important;height:40px!important}html body .activity-card .activity-feed-row .lx-fgt{border-radius:12px!important}html body .activity-card .activity-feed-row .info{gap:6px!important}html body .activity-card .activity-feed-row .info .type{font:600 14.5px/1.4 "Hanken Grotesk",system-ui,sans-serif!important;color:var(--text-muted)!important}html body .activity-card .activity-feed-row .info .type b{font:650 14.5px/1.4 "Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums!important;color:var(--text)!important;letter-spacing:-.005em!important}html body .activity-card .activity-feed-row .info .type b .lx-lppos{color:#22c55e!important}html body .activity-card .activity-feed-row .info .type b .lx-lpneg{color:#f0616d!important}html body .activity-card .activity-feed-row .act-inl{width:18px!important;height:18px!important;vertical-align:-4px!important;margin-right:5px!important}html body .activity-card .lx-actmeta{gap:8px!important}html body .activity-card .lx-actverb{font:600 11px/1 "Hanken Grotesk",system-ui,sans-serif!important;text-transform:none!important;letter-spacing:0!important;padding:4px 8px!important;border-radius:6px!important}html body .activity-card .lx-actverb.mint{background:rgba(245,197,66,.14)!important;color:#e6b733!important}html body .activity-card .lx-actwho{font:500 12.5px/1 "Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums!important;color:var(--text-soft)!important}html body .activity-card .lx-actwho:hover{color:var(--text)!important}html body .activity-card .lx-actvia{font:600 11px/1 "Hanken Grotesk",system-ui,sans-serif!important;text-transform:none!important;letter-spacing:0!important;color:var(--text-soft)!important;opacity:1!important}html body .activity-card .activity-feed-row .lx-frr{gap:6px!important}html body .activity-card .activity-feed-row .lx-frr .time{font:500 12px/1 "Hanken Grotesk",system-ui,sans-serif!important;color:var(--text-soft)!important;font-variant-numeric:tabular-nums!important}html body .activity-card .activity-feed-row .lx-actlink{opacity:0!important;color:var(--text-soft)!important;transition:opacity .15s,color .15s!important}html body .activity-card .activity-feed-row:hover .lx-actlink,html body .activity-card .activity-feed-row .lx-actlink:focus-visible{opacity:1!important}html body .activity-card .activity-feed-row .lx-actlink:hover{color:var(--text)!important}html body .activity-card .activity-scroll::-webkit-scrollbar{width:6px!important}html body .activity-card .activity-scroll::-webkit-scrollbar-thumb{background:rgba(140,145,165,.25)!important;border-radius:6px!important}@media (hover:none){html body .activity-card .activity-feed-row .lx-actlink{opacity:.55!important}}@media (max-width:760px){html body .activity-card .market-head{padding:14px!important}html body .activity-card .activity-scroll{padding:4px!important}html body .activity-card .activity-feed-row{padding:10px!important}html body .activity-card .activity-feed-row .lx-fg{flex-basis:34px!important;width:34px!important;height:34px!important}html body .activity-card .activity-feed-row .info .type,html body .activity-card .activity-feed-row .info .type b{font-size:13.5px!important}}@media (prefers-reduced-motion:reduce){html body .activity-card .market-head .lx-act24::before{animation:none!important}}html body .activity-card .market-head .lx-act24[title^="0 "]::before{background:rgba(140,145,165,.55)!important;box-shadow:none!important;animation:none!important}html body .activity-card .lx-actverb,html body .activity-card .lx-actvia{display:inline-flex!important;align-items:center!important}html body .activity-card .lx-actverb{display:inline-block!important;text-transform:lowercase!important}html body .activity-card .lx-actverb::first-letter{text-transform:uppercase!important}</style>');   // Platform Activity: quiet modern rows (RAZA 2026-11-27)
  if (cleanPath === '/dashboard') head.push('<style id="lx-herosty-css">html body .lx-xlmpanel{border-radius:18px!important;padding:20px 22px 0!important;gap:24px!important;grid-template-columns:minmax(0,1fr) minmax(0,1.35fr)!important;background:var(--surface)!important}html body .lx-xt-l{gap:12px!important;justify-content:center!important}html body .lx-xt-head{gap:10px!important}html body .lx-xt-mark{width:30px!important;height:30px!important;flex-basis:30px!important;margin-right:0!important;box-shadow:0 0 0 1px var(--border)!important}html.lx-dash body main.page .lx-xt-lbl,html body .lx-xt-lbl{font:600 14px/1.2 "Hanken Grotesk",system-ui,sans-serif!important;letter-spacing:0!important;text-transform:none!important;color:var(--text-muted)!important}html.lx-dash body main.page .lx-xt-price,html body .lx-xt-price{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-size:46px!important;font-weight:700!important;letter-spacing:-.03em!important;font-variant-numeric:tabular-nums!important;line-height:1!important}html body .lx-xt-row{gap:12px!important}html.lx-dash body main.page .lx-xt-chg,html body .lx-xt-chg{font:600 13px/1 "Hanken Grotesk",system-ui,sans-serif!important;padding:6px 10px!important;border-radius:8px!important;font-variant-numeric:tabular-nums!important}html body .lx-xt-chg.up::before,html body .lx-xt-chg.down::before{font-size:8px!important}html body .lx-xt-r{align-self:stretch!important;align-items:stretch!important;gap:10px!important}html body .lx-xt-r .lx-xt-tfs{align-self:flex-end!important}html body .lx-xt-tfs{background:rgba(140,145,165,.1)!important;border:1px solid rgba(140,145,165,.12)!important;padding:3px!important;border-radius:10px!important;gap:2px!important}html body .lx-xt-tfs button{font:600 12.5px/1 "Hanken Grotesk",system-ui,sans-serif!important;padding:6px 12px!important;border-radius:7px!important;color:var(--text-soft)!important;background:transparent!important}html body .lx-xt-tfs button:hover{color:var(--text)!important}html body .lx-xt-tfs button.active{background:var(--surface)!important;color:var(--text)!important;box-shadow:0 1px 2px rgba(0,0,0,.25),0 0 0 1px rgba(140,145,165,.18)!important}html[data-theme="light"] body .lx-xt-tfs button.active{background:#fff!important;box-shadow:0 1px 3px rgba(15,15,20,.12),0 0 0 1px rgba(15,15,20,.06)!important}html body .lx-xt-chart{width:100%!important;min-width:0!important;height:128px!important}html body .lx-xt-chart svg{background-image:repeating-linear-gradient(rgba(140,145,165,.09) 0,rgba(140,145,165,.09) 1px,transparent 1px,transparent 25%)!important}html body .lx-xt-tip{border-radius:12px!important;box-shadow:0 14px 30px -14px rgba(0,0,0,.6)!important}html body .lx-xt-tr .v{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums!important}html body .lx-xlmpanel>.status-row{margin:18px -22px 0!important;padding:14px 22px 16px!important;background:rgba(140,145,165,.04)!important;border-radius:0 0 17px 17px!important}html[data-theme="light"] body .lx-xlmpanel>.status-row{background:rgba(20,22,30,.02)!important}html body .lx-xlmpanel>.status-row>.status-pill.lx-netcard::before{font:600 14px/1.2 "Hanken Grotesk",system-ui,sans-serif!important;color:var(--text-muted)!important}html body .lx-xlmpanel>.status-row .lx-pico{width:36px!important;height:36px!important;border-radius:11px!important}html body .lx-xlmpanel>.status-row .lx-vpill:first-of-type .lx-pico,html body .lx-xlmpanel>.status-row .lx-netcard+.lx-vpill .lx-pico{color:#f5c542!important;background:rgba(245,197,66,.12)!important}html.lx-dash body main.page .lx-xlmpanel>.status-row .val,html body .lx-xlmpanel>.status-row .val{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-size:19px!important;font-weight:700!important;letter-spacing:-.01em!important;font-variant-numeric:tabular-nums!important}html.lx-dash body main.page .lx-xlmpanel>.status-row .lbl,html body .lx-xlmpanel>.status-row .lbl{font:500 12px/1 "Hanken Grotesk",system-ui,sans-serif!important;letter-spacing:0!important;text-transform:none!important;color:var(--text-soft)!important}html body .lx-xlmpanel>.status-row .val svg{opacity:.5!important}@media (max-width:860px){html body .lx-xlmpanel{grid-template-columns:1fr!important;padding:16px 16px 0!important;gap:14px!important}html.lx-dash body main.page .lx-xt-price,html body .lx-xt-price{font-size:36px!important}html body .lx-xt-chart{height:104px!important}html body .lx-xlmpanel>.status-row{margin:14px -16px 0!important;padding:12px 16px 14px!important}html body .lx-xlmpanel>.status-row .val{font-size:17px!important}}</style>');   // Dashboard hero: wider chart, neutral range switch (RAZA 2026-11-27)
  if (cleanPath === '/dashboard') head.push('<style id="lx-qasty-css">html body .section-heading:has(+.quick-actions){margin-bottom:12px!important}html body .section-heading:has(+.quick-actions) h2{font:700 19px/1.2 "Hanken Grotesk",system-ui,sans-serif!important;letter-spacing:-.01em!important}html body .quick-actions{gap:12px!important}html.lx-dash body main.page .quick-card,html body .quick-actions .quick-card{display:grid!important;grid-template-columns:42px minmax(0,1fr)!important;column-gap:14px!important;row-gap:0!important;align-items:start!important;padding:16px 46px 16px 16px!important;border-radius:16px!important;background:var(--surface)!important;border:1px solid var(--border)!important;box-shadow:none!important;transition:transform .18s,border-color .18s,box-shadow .18s!important}html body .quick-actions .quick-card .top{display:contents!important}html.lx-dash body main.page .quick-card .ic-lg,html body .quick-actions .quick-card .ic-lg{width:42px!important;height:42px!important;border-radius:12px!important;border:1px solid rgba(140,145,165,.16)!important;background:rgba(140,145,165,.1)!important;box-shadow:none!important;transition:transform .18s!important}html body .quick-actions .quick-card .ic-lg{grid-column:1!important;grid-row:1/span 2!important}html body .quick-actions .quick-card .ic-lg svg{width:20px!important;height:20px!important}html body .quick-actions .quick-card.orange .ic-lg,html.lx-dash body main.page .quick-actions .quick-card.orange .ic-lg{color:#f5c542!important;background:rgba(245,197,66,.15)!important;border-color:rgba(245,197,66,.3)!important}html body .quick-actions .quick-card.blue .ic-lg,html.lx-dash body main.page .quick-actions .quick-card.blue .ic-lg{color:#b37bff!important;background:rgba(168,85,247,.15)!important;border-color:rgba(168,85,247,.28)!important}html body .quick-actions .quick-card.green .ic-lg,html.lx-dash body main.page .quick-actions .quick-card.green .ic-lg{color:#38bdf8!important;background:rgba(56,189,248,.15)!important;border-color:rgba(56,189,248,.28)!important}html body .quick-actions .quick-card.purple .ic-lg,html.lx-dash body main.page .quick-actions .quick-card.purple .ic-lg{color:#2dd4bf!important;background:rgba(45,212,191,.15)!important;border-color:rgba(45,212,191,.28)!important}html body .quick-actions .quick-card .arrow-circle{position:absolute!important;top:14px!important;right:14px!important;width:28px!important;height:28px!important;border-radius:999px!important;border:1px solid var(--border)!important;background:transparent!important;color:var(--text-soft)!important;transform:none!important;transition:background .18s,color .18s,transform .18s!important}html body .quick-actions .quick-card .arrow-circle svg{width:14px!important;height:14px!important}html body .quick-actions .quick-card .bottom{grid-column:2!important;grid-row:1/span 2!important;align-self:center!important}html.lx-dash body main.page .quick-card .bottom .ttl,html body .quick-actions .quick-card .ttl{font:700 15.5px/1.25 "Hanken Grotesk",system-ui,sans-serif!important;letter-spacing:-.01em!important;margin:0 0 4px!important;color:var(--text)!important}html.lx-dash body main.page .quick-card .bottom .desc,html body .quick-actions .quick-card .desc{font:400 13px/1.45 "Hanken Grotesk",system-ui,sans-serif!important;color:var(--text-soft)!important;margin:0!important}html body .quick-actions .quick-card:hover{transform:translateY(-2px)!important;border-color:rgba(140,145,165,.38)!important;box-shadow:0 14px 30px -18px rgba(0,0,0,.6)!important}html[data-theme="light"] body .quick-actions .quick-card:hover{box-shadow:0 14px 28px -18px rgba(15,15,20,.25)!important}html body .quick-actions .quick-card:hover .ic-lg{transform:scale(1.04)!important}html body .quick-actions .quick-card:hover .arrow-circle,html body .quick-actions .quick-card.orange:hover .arrow-circle,html body .quick-actions .quick-card.blue:hover .arrow-circle,html body .quick-actions .quick-card.green:hover .arrow-circle,html body .quick-actions .quick-card.purple:hover .arrow-circle{background:var(--text)!important;color:var(--bg)!important;border-color:var(--text)!important;transform:translateX(2px)!important}@media (max-width:760px){html body .quick-actions{gap:10px!important}html.lx-dash body main.page .quick-card,html body .quick-actions .quick-card{grid-template-columns:1fr!important;row-gap:12px!important;padding:14px!important}html body .quick-actions .quick-card .ic-lg{grid-column:1!important;grid-row:1!important}html.lx-dash body main.page .quick-card .ic-lg,html body .quick-actions .quick-card .ic-lg{width:38px!important;height:38px!important}html body .quick-actions .quick-card .bottom{grid-column:1!important;grid-row:2!important;align-self:start!important}html body .quick-actions .quick-card .arrow-circle{top:14px!important;right:14px!important}html.lx-dash body main.page .quick-card .bottom .ttl,html body .quick-actions .quick-card .ttl{font-size:14.5px!important}html.lx-dash body main.page .quick-card .bottom .desc,html body .quick-actions .quick-card .desc{font-size:12.5px!important}}</style>');   // Quick actions: compact cards, tinted icons (RAZA 2026-11-27)
  if (cleanPath === '/wallet') head.push('<style id="lx-wmodsty-css">html body #heroChart path[stroke="#ea6a2c"]{stroke:var(--text)!important;stroke-opacity:.85!important}html body section.hero .wallet-chip .text,html.lx-wallet body main.page section.hero .wallet-chip .text,html body .copy-addr-btn{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums!important;font-weight:600!important;letter-spacing:0!important}html body .actions-grid{gap:10px!important}html body .actions-grid .action-btn{border-radius:16px!important;background:var(--surface)!important;border:1px solid var(--border)!important;box-shadow:none!important;gap:8px!important}html body .actions-grid .action-btn .ic{background:rgba(140,145,165,.12)!important;color:var(--text)!important;border:1px solid rgba(140,145,165,.16)!important;border-radius:12px!important;box-shadow:none!important}html body .actions-grid .action-btn .ic svg{stroke:currentColor!important;color:var(--text)!important}html body .actions-grid .action-btn .lbl{font-weight:600!important}html body .lx-wctab .cnt,html body .asset-tabs .cnt{background:rgba(140,145,165,.16)!important;color:var(--text-muted)!important;font-weight:600!important;font-variant-numeric:tabular-nums!important;border-radius:999px!important}html body .lx-wctab.active .cnt,html body .asset-tabs .active .cnt{background:rgba(140,145,165,.24)!important;color:var(--text)!important}html body .section-heading h2{font:700 19px/1.2 "Hanken Grotesk",system-ui,sans-serif!important;letter-spacing:-.01em!important}html body .section-heading h2 .meta,html body .section-heading .meta{font-size:13.5px!important;font-weight:500!important;color:var(--text-soft)!important}html body .assets-card,html body .lp-card,html body .lx-wcpanel{border-radius:16px!important}html body .activity-block{border-radius:16px!important;padding:6px!important;overflow:hidden!important}html body .activity-block .day-divider{font:600 11.5px/1 "Hanken Grotesk",system-ui,sans-serif!important;letter-spacing:.04em!important;color:var(--text-soft)!important;background:transparent!important;border:0!important;padding:12px 12px 8px!important}html body .activity-block .activity-row{border:0!important;border-radius:12px!important;padding:10px 12px!important;gap:12px!important;transition:background .15s!important}html body .activity-block .activity-row:hover{background:rgba(140,145,165,.08)!important}html[data-theme="light"] body .activity-block .activity-row:hover{background:rgba(20,22,30,.04)!important}html body .activity-block .activity-icon{width:36px!important;height:36px!important;flex:0 0 36px!important;border-radius:11px!important}html body .activity-block .activity-info{flex:1 1 auto!important;min-width:0!important}html body .activity-block .activity-info .type{font:600 14.5px/1.4 "Hanken Grotesk",system-ui,sans-serif!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important}html body .activity-block .activity-amt{flex:0 0 auto!important;margin-left:auto!important;text-align:right!important;min-width:0!important}html body .activity-block .activity-amt .a1{font:650 14.5px/1.3 "Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums!important;white-space:nowrap!important}html body .activity-block .activity-amt .a1.swap{color:var(--text)!important}html body .activity-block .activity-amt .a2{font:500 12px/1.3 "Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums!important;color:var(--text-soft)!important;white-space:nowrap!important}html body .activity-block .lx-txlink{opacity:0!important;color:var(--text-soft)!important;transition:opacity .15s,color .15s!important}html body .activity-block .activity-row:hover .lx-txlink,html body .activity-block .lx-txlink:focus-visible{opacity:1!important}html body .activity-block .lx-txlink:hover{color:var(--text)!important}@media (hover:none){html body .activity-block .lx-txlink{opacity:.55!important}}@media (max-width:760px){html body .section-heading h2{font-size:17px!important}html body .activity-block{padding:4px!important}html body .activity-block .activity-row{padding:10px 8px!important;gap:10px!important}html body .activity-block .activity-icon{width:32px!important;height:32px!important;flex-basis:32px!important}html body .activity-block .activity-info .type,html body .activity-block .activity-amt .a1{font-size:13.5px!important}}html body .asset-list,html body .asset-list *:not(svg):not(path){font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums!important}@media (max-width:760px){html body .activity-block .activity-info .type{white-space:normal!important;display:-webkit-box!important;-webkit-line-clamp:2!important;-webkit-box-orient:vertical!important;line-height:1.35!important}}</style>');   // Wallet page: modern pass, phone activity overlap fix (RAZA 2026-11-27)
  if (cleanPath === '/wallet') head.push('<script src="/assets/js/lx-wchart.js?v=1" defer></script>');   // Wallet chart: green/red/grey line, % change per range, 1D default (RAZA 2026-11-27)
  if (cleanPath === '/trade' || cleanPath.indexOf('/trade/') === 0) head.push('<style id="lx-tmodsty-css">html body .dex-markets h2,html body .mdx-section-head h2{font:700 20px/1.2 "Hanken Grotesk",system-ui,sans-serif!important;letter-spacing:-.01em!important}html body .dex-mk-table-wrap{border-radius:16px!important;border:1px solid var(--border)!important;background:var(--surface)!important}html body .dex-mk-table thead th{background:transparent!important;border-bottom:1px solid var(--border)!important;font:600 11px/1.2 "Hanken Grotesk",system-ui,sans-serif!important;letter-spacing:.05em!important;color:var(--text-soft)!important;padding-top:13px!important;padding-bottom:13px!important}html body .dex-mk-table thead th.lx-son,html body .dex-mk-table thead th.lx-son .lx-sarrow{color:var(--text)!important}html body .dex-mk-table thead th .lx-sarrow{opacity:.55!important;margin-left:4px!important}html body .dex-mk-table thead th.lx-son .lx-sarrow{opacity:1!important}html body .dex-mk-table tbody td{border-bottom:1px solid rgba(140,145,165,.08)!important;padding-top:11px!important;padding-bottom:11px!important;transition:background .12s!important}html body .dex-mk-table tbody tr:last-child td{border-bottom:0!important}html body .dex-mk-table tbody tr:hover td{background:rgba(140,145,165,.06)!important}html[data-theme="light"] body .dex-mk-table tbody tr:hover td{background:rgba(20,22,30,.03)!important}html body .dex-mk-table th,html body .dex-mk-table td{padding-left:12px!important;padding-right:12px!important}html body .dex-mk-rank{font:600 11px/1 "Hanken Grotesk",system-ui,sans-serif!important;color:var(--text-soft)!important;opacity:.8!important;min-width:22px!important}html body .dex-mk-pair-head{font-weight:650!important}html body .dex-mk-price,html body .dex-mk-vol,html body .dex-mk-trades,html body .dex-mk-tvl,html body .dex-mk-change,html body .dex-mk-hl{font-variant-numeric:tabular-nums!important}html body .dex-mk-price,html body .dex-mk-vol,html body .dex-mk-trades,html body .dex-mk-tvl .lc-money{font-size:15px!important;font-weight:650!important}html body .dex-mk-change{font-size:14.5px!important;font-weight:650!important}html body .dex-mk-table .sub,html body .dex-mk-table .sub .lc-money{font-size:12px!important;font-weight:500!important;color:var(--text-soft)!important}html body .dex-mk-action-btn{border-radius:10px!important;background:transparent!important;border:1px solid var(--border)!important;color:var(--text)!important;font-weight:600!important;box-shadow:none!important;transition:background .15s,color .15s,border-color .15s!important}html body .dex-mk-table tbody tr:hover .dex-mk-action-btn,html body .dex-mk-action-btn:hover{background:var(--text)!important;color:var(--bg)!important;border-color:var(--text)!important}html body .dex-mk-filter,html body .mdx-mk-filter{border-radius:10px!important}html body .dex-mk-filter.active{box-shadow:none!important}html body .mdx-mk-list{gap:8px!important}html body .mdx-mk-row{border-radius:14px!important;border:1px solid rgba(140,145,165,.14)!important;background:var(--surface)!important;transition:background .15s!important}html body .mdx-mk-row:active{background:rgba(140,145,165,.08)!important}html body .mdx-mk-rank{font:600 10.5px/1 "Hanken Grotesk",system-ui,sans-serif!important;color:var(--text-soft)!important;opacity:.8!important}html body .mdx-mk-name{font-weight:650!important}html body .mdx-mk-domain{font:500 10.5px/1 "Hanken Grotesk",system-ui,sans-serif!important;padding:3px 7px!important;border-radius:999px!important;background:rgba(140,145,165,.1)!important;border:0!important;color:var(--text-soft)!important}html body .mdx-mk-vol,html body .mdx-mk-trades{font-size:12px!important;color:var(--text-soft)!important;font-variant-numeric:tabular-nums!important}html body .mdx-mk-price{font-weight:650!important;font-variant-numeric:tabular-nums!important}html body .mdx-mk-pct{font-weight:650!important;font-variant-numeric:tabular-nums!important}html body .lx-msort.act{color:var(--text)!important}html body .lx-msheet button.on{color:var(--text)!important;background:rgba(140,145,165,.12)!important;border-radius:8px!important}html body .lx-msheet button.on i{color:var(--text)!important}@media (max-width:1700px){html body .dex-mk-table th.th-hl,html body .dex-mk-table th.th-spark,html body .dex-mk-table tbody td:nth-child(7),html body .dex-mk-table tbody td:nth-child(8){display:none!important}html body .dex-mk-table{min-width:0!important;width:100%!important}}html body .dex-mk-table thead th.lx-sortable{white-space:normal!important;line-height:1.35!important;vertical-align:bottom!important}html body .dex-mk-table th.th-pair{min-width:190px!important}html body .dex-mk-table .dex-mk-pair-name{min-width:0!important}html body .dex-mk-table .dex-mk-pair-name .sub{display:block!important;max-width:150px!important;overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important}html body .dex-mk-table td .dex-mk-vol,html body .dex-mk-table td .dex-mk-price,html body .dex-mk-table td .dex-mk-tvl,html body .dex-mk-table td .dex-mk-trades{white-space:nowrap!important}html body .dex-mk-table td .dex-mk-vol .sub,html body .dex-mk-table td .dex-mk-price .sub{display:block!important}html body .dex-mk-table th.th-pair{min-width:170px!important;width:auto!important}html body .dex-mk-table .dex-mk-pair-name .sub{max-width:130px!important}@media (max-width:1700px){html body .dex-mk-table th,html body .dex-mk-table td{padding-left:9px!important;padding-right:9px!important}}</style>');   // Trade page: modern pass, table fits on laptops (RAZA 2026-11-27)
  if (cleanPath === '/pools' || cleanPath === '/pools/stellar' || cleanPath === '/pools/xrpl' || cleanPath === '/pools/near') head.push('<style id="lx-pmodsty-css">html body .table-controls .filter-tabs{border-radius:12px!important;padding:3px!important;gap:2px!important;background:rgba(140,145,165,.08)!important;border:1px solid rgba(140,145,165,.12)!important}html body .table-controls .filter-tabs button{border-radius:9px!important;font-weight:600!important;color:var(--text-soft)!important;background:transparent!important;box-shadow:none!important}html body .table-controls .filter-tabs button:hover{color:var(--text)!important}html body .table-controls .filter-tabs button.active{background:var(--surface)!important;color:var(--text)!important;box-shadow:0 1px 2px rgba(0,0,0,.25),0 0 0 1px rgba(140,145,165,.18)!important}html[data-theme="light"] body .table-controls .filter-tabs button.active{background:#fff!important;box-shadow:0 1px 3px rgba(15,15,20,.12),0 0 0 1px rgba(15,15,20,.06)!important}html body .table-controls .filter-tabs button .count{background:rgba(140,145,165,.16)!important;color:var(--text-muted)!important;font-weight:600!important;font-variant-numeric:tabular-nums!important;border-radius:999px!important}html body .table-controls .filter-tabs button.active .count{background:rgba(140,145,165,.24)!important;color:var(--text)!important}html body .table-controls .filter-tabs button .lx-tabic,html body .table-controls .filter-tabs button .lx-tabic svg{color:currentColor!important;stroke:currentColor!important}html body .pools-card{border-radius:16px!important}html body .pools-card thead th{background:transparent!important;border-bottom:1px solid var(--border)!important;font:600 11px/1.2 "Hanken Grotesk",system-ui,sans-serif!important;letter-spacing:.05em!important;color:var(--text-soft)!important;padding-top:13px!important;padding-bottom:13px!important}html body .pools-card thead th .sort-i{opacity:.55!important}html body .pools-card tbody td{border-bottom:1px solid rgba(140,145,165,.08)!important;padding-top:12px!important;padding-bottom:12px!important;font-variant-numeric:tabular-nums!important;transition:background .12s!important}html body .pools-card tbody tr:last-child td{border-bottom:0!important}html body .pools-card tbody tr:hover td{background:rgba(140,145,165,.06)!important}html[data-theme="light"] body .pools-card tbody tr:hover td{background:rgba(20,22,30,.03)!important}html body .pools-card td.idx{font:600 11.5px/1 "Hanken Grotesk",system-ui,sans-serif!important;color:var(--text-soft)!important;opacity:.8!important}html body .pools-card .pair-name{font-weight:650!important}html body .pools-card tbody td>div:first-child{font-weight:650!important}html body .pools-card .pair-sub{font-size:12px!important;font-weight:500!important;color:var(--text-soft)!important}html body .mdx-hero-btn.ghost{color:var(--text-soft)!important}html body .mdx-hero-btn.ghost svg,html body .mdx-hero-btn.ghost svg *{stroke:currentColor!important;color:var(--text-soft)!important}html body .lx-nsb{border-radius:999px!important;font-weight:600!important}html body .lx-nsb.on{background:rgba(140,145,165,.16)!important;border-color:rgba(140,145,165,.3)!important;color:var(--text)!important}html body .lx-nsb.on .lx-nsb-a{color:var(--text)!important}html body .pool-card.lx-ammcard{border-radius:16px!important;border:1px solid rgba(140,145,165,.14)!important;background:var(--surface)!important;padding:14px!important}html body .pool-card .pc-head{padding-bottom:12px!important;border-bottom:1px solid rgba(140,145,165,.1)!important}html body .pool-card .pc-name{font-weight:650!important}html body .pool-card .pc-idx{font:600 11px/1 "Hanken Grotesk",system-ui,sans-serif!important;color:var(--text-soft)!important;opacity:.8!important}html body .pool-card .pc-stats{padding-top:12px!important;gap:8px!important}html body .pool-card .pc-stat .l{font:500 11.5px/1.2 "Hanken Grotesk",system-ui,sans-serif!important;text-transform:none!important;letter-spacing:0!important;color:var(--text-soft)!important}html body .pool-card .pc-stat .v{font-size:16px!important;font-weight:650!important;font-variant-numeric:tabular-nums!important;margin-top:4px!important}html body .pool-card .pc-stat .vs{font-size:11px!important;color:var(--text-soft)!important}</style>');   // Pools page: modern pass (RAZA 2026-11-27)
  if (cleanPath === '/bridge' || cleanPath === '/bridge/stellar' || cleanPath === '/bridge/xrpl' || cleanPath === '/bridge/near') head.push('<style id="lx-bmodsty-css">html body .br-steps .br-sd .b{box-shadow:none!important;border:1px solid var(--border)!important;background:transparent!important;color:var(--text-soft)!important;font-weight:600!important}html body .br-steps .br-sd.active .b,html body .br-steps .br-sd.done .b{background:var(--text)!important;color:var(--bg)!important;border-color:var(--text)!important}html body .br-steps .br-sd .t{font-weight:600!important}html body .br-wizard .l,html body .br-card .l{font:600 12px/1.2 "Hanken Grotesk",system-ui,sans-serif!important;text-transform:none!important;letter-spacing:0!important;color:var(--text-soft)!important}html body .br-card{border-radius:18px!important}html body .lx-brtabs .lx-brtab{font-weight:600!important;color:var(--text-soft)!important;border-bottom-color:transparent!important}html body .lx-brtabs .lx-brtab.active{color:var(--text)!important;border-bottom-color:var(--text)!important}html body .lx-brtabs .lx-brtab-n{background:rgba(140,145,165,.16)!important;color:var(--text-muted)!important;border-radius:999px!important}html body .br-txwrap{border-radius:18px!important}html body .br-txwrap table th{background:transparent!important;font:600 11px/1.2 "Hanken Grotesk",system-ui,sans-serif!important;letter-spacing:.05em!important;color:var(--text-soft)!important;border-bottom:1px solid var(--border)!important}html body .br-txwrap table td{border-bottom:1px solid rgba(140,145,165,.08)!important;font-variant-numeric:tabular-nums!important;transition:background .12s!important}html body .br-txwrap table tbody tr:last-child td{border-bottom:0!important}html body .br-txwrap table tbody tr:hover td{background:rgba(140,145,165,.06)!important}html[data-theme="light"] body .br-txwrap table tbody tr:hover td{background:rgba(20,22,30,.03)!important}html body .lx-txaddr{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-weight:500!important;font-variant-numeric:tabular-nums!important;color:var(--text-muted)!important;border-bottom:1px dotted rgba(140,145,165,.45)!important;text-decoration:none!important;letter-spacing:0!important}html body .lx-txaddr:hover{color:var(--text)!important;border-bottom-color:var(--text-soft)!important}html body .lx-brtxpg-p.active,html body button.lx-brtxpg-p.active{border-color:var(--text-soft)!important;background:rgba(140,145,165,.14)!important;color:var(--text)!important}html body .lx-brmhost{gap:10px!important}html body .brm-txc.lx-brmtx{border-radius:16px!important;border:1px solid rgba(140,145,165,.14)!important;background:var(--surface)!important;padding:14px!important;gap:10px!important}html body .brm-txc .brm-tr1{margin-bottom:2px!important}html body .brm-txc .brm-tm{font:500 12px/1 "Hanken Grotesk",system-ui,sans-serif!important;text-transform:none!important;letter-spacing:0!important;color:var(--text-soft)!important}html body .brm-txc .br-xplink{color:var(--text-soft)!important;opacity:.8!important}html body .brm-txc .brm-flow{display:flex!important;flex-wrap:nowrap!important;align-items:center!important;gap:8px!important;padding:10px!important;border-radius:12px!important;background:rgba(140,145,165,.06)!important;border:1px solid rgba(140,145,165,.1)!important}html[data-theme="light"] body .brm-txc .brm-flow{background:rgba(20,22,30,.025)!important;border-color:rgba(20,22,30,.06)!important}html body .brm-txc .brm-flow .br-asschip{flex:1 1 0!important;min-width:0!important;display:flex!important;align-items:center!important;gap:8px!important}html body .brm-txc .brm-flow .br-asschip>span:last-child{min-width:0!important;display:flex!important;flex-direction:column!important}html body .brm-txc .brm-flow .br-ar{flex:0 0 auto!important;color:var(--text-soft)!important;font-size:14px!important}html body .brm-txc .am{font:650 14px/1.25 "Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums!important;letter-spacing:-.005em!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important}html body .brm-txc .nt{font:500 11.5px/1.3 "Hanken Grotesk",system-ui,sans-serif!important;text-transform:none!important;letter-spacing:0!important;color:var(--text-soft)!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important}html body .brm-txc .brm-recv{font:500 12.5px/1.5 "Hanken Grotesk",system-ui,sans-serif!important;color:var(--text-soft)!important;border:0!important;padding:0 2px!important;margin:0!important}html body .brm-txc .brm-recv .lx-txaddr{font-size:12.5px!important}html body .brm-txc .lx-buse-r{font-weight:600!important;color:var(--text-muted)!important}html body .brm-txh{font:700 17px/1.2 "Hanken Grotesk",system-ui,sans-serif!important}html body .lx-brtabs .lx-brtab.active::after{background:var(--text)!important}html body .brm-txc .brm-flow+.brm-recv{margin-top:12px!important}html body .brm-txc .brm-recv+.brm-recv{margin-top:4px!important}</style>');   // Bridge page + phone Recent transactions: modern pass (RAZA 2026-11-27)
  if (cleanPath === '/launchpad' || cleanPath === '/launchpad/stellar' || cleanPath === '/launchpad/xrpl' || cleanPath === '/launchpad/near') head.push('<style id="lx-lpmsty-css">html body h1 .hl,html body h1.page-title .hl{background:none!important;-webkit-background-clip:border-box!important;background-clip:border-box!important;-webkit-text-fill-color:currentColor!important;color:var(--text)!important}html body .page-header .ui-link,html body .page-sub .ui-link,html body #lxRevShare .ui-link{color:var(--text)!important;font-weight:600!important;text-decoration:underline!important;text-decoration-color:rgba(140,145,165,.5)!important;text-underline-offset:3px!important}html body .page-header .ui-link:hover,html body .page-sub .ui-link:hover,html body #lxRevShare .ui-link:hover{text-decoration-color:var(--text)!important}html body .step-progress{background:rgba(140,145,165,.06)!important;border:1px solid rgba(140,145,165,.14)!important;box-shadow:none!important}html body .step-progress .step{color:var(--text-soft)!important;background:transparent!important;font-weight:600!important;box-shadow:none!important}html body .step-progress .step .n{background:transparent!important;border:1px solid var(--border)!important;color:var(--text-soft)!important;box-shadow:none!important;font-family:"Hanken Grotesk",system-ui,sans-serif!important}html body .step-progress .step.active{color:var(--text)!important;background:rgba(140,145,165,.14)!important}html body .step-progress .step.active .n,html body .step-progress .step.done .n{background:var(--text)!important;border-color:var(--text)!important;color:var(--bg)!important}html body .s .d{font-family:"Hanken Grotesk",system-ui,sans-serif!important;box-shadow:none!important}html body .s.active .d,html body .s.done .d{background:var(--text)!important;border-color:var(--text)!important;color:var(--bg)!important;box-shadow:none!important}html body .s.active .lbl{color:var(--text)!important;font-weight:600!important}html body .field-label .req{color:var(--text-soft)!important}html body .ttl .lnk{color:var(--text)!important;font-weight:600!important;text-decoration:underline!important;text-decoration-color:rgba(140,145,165,.5)!important;text-underline-offset:3px!important}html body .slider-track .slider-fill{background:var(--text)!important;opacity:.85!important}html body .slider-track .slider-thumb{border-color:var(--text)!important;box-shadow:0 0 0 4px rgba(140,145,165,.18)!important;background:var(--bg)!important}html body .preview-icon.empty{box-shadow:none!important}html body .summary-cta{box-shadow:none!important;background-image:none!important}html body .summary-collapsed .left .val,html body .summary-collapsed .left .val *{font-family:"Hanken Grotesk",system-ui,sans-serif!important;color:var(--text)!important;font-variant-numeric:tabular-nums!important;letter-spacing:-.01em!important}html body .summary-collapsed .left .val .usd{color:var(--text-soft)!important;font-weight:500!important}html body .input-prefix,html body .num-suffix{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-weight:600!important;color:var(--text-soft)!important}html.lx-lpform body main.page label.field-label span.req,html body label.field-label span.req{color:var(--text-soft)!important}</style>');   // Launchpad form: no orange accents (RAZA 2026-11-27)
  if (cleanPath.indexOf('/trade/') === 0 && cleanPath.split('/').length > 3) head.push('<style id="lx-amsty-css">html body .lx-fee-banner.nudge,html.lx-tokpg body main.page .dxa-pane-swap .lx-fee-banner.nudge,html.lx-tokpg body main.page .mdxa-pane-swap .lx-fee-banner.nudge{background:rgba(140,145,165,.07)!important;background-image:none!important;border:1px solid rgba(140,145,165,.14)!important;border-radius:12px!important;padding:9px 12px!important;gap:10px!important;box-shadow:none!important}html[data-theme="light"] body .lx-fee-banner.nudge{background:rgba(20,22,30,.03)!important;border-color:rgba(20,22,30,.08)!important}html body .lx-fee-banner.nudge .lx-fee-ic,html.lx-tokpg body main.page .dxa-pane-swap .lx-fee-banner.nudge .lx-fee-ic,html.lx-tokpg body main.page .mdxa-pane-swap .lx-fee-banner.nudge .lx-fee-ic{background:rgba(34,197,94,.14)!important;color:#22c55e!important;border:0!important;box-shadow:none!important;border-radius:8px!important}html body .lx-fee-banner.nudge .lx-fee-ic svg,html body .lx-fee-banner.nudge .lx-fee-ic svg *{color:#22c55e!important;fill:currentColor!important}html body .lx-fee-banner.nudge .txt,html.lx-tokpg body main.page .dxa-pane-swap .lx-fee-banner.nudge .txt,html.lx-tokpg body main.page .mdxa-pane-swap .lx-fee-banner.nudge .txt{color:var(--text-soft)!important;font-weight:500!important}html body .lx-fee-banner.nudge .txt b,html.lx-tokpg body main.page .dxa-pane-swap .lx-fee-banner.nudge .txt b,html.lx-tokpg body main.page .mdxa-pane-swap .lx-fee-banner.nudge .txt b{color:var(--text)!important;font-weight:650!important}html body .lx-fee-banner.nudge .lx-fee-lumos,html.lx-tokpg body main.page .dxa-pane-swap .lx-fee-banner.nudge .lx-fee-lumos,html.lx-tokpg body main.page .mdxa-pane-swap .lx-fee-banner.nudge .lx-fee-lumos{color:var(--text)!important;font-weight:650!important;text-decoration:underline!important;text-decoration-color:rgba(140,145,165,.5)!important;text-underline-offset:3px!important;border-bottom:0!important}html body .dxa-trade-cta{height:48px!important;border-radius:12px!important;font:650 15px/1 "Hanken Grotesk",system-ui,sans-serif!important;letter-spacing:0!important;box-shadow:none!important;background-image:none!important;transition:filter .15s,background .15s,color .15s!important}html body .dxa-trade-cta:not([data-lxdis="1"]):hover{filter:brightness(1.06)!important}html body .dxa-trade-cta[data-lxdis="1"]{opacity:1!important;filter:none!important;background:rgba(140,145,165,.12)!important;color:var(--text-soft)!important;border:1px solid rgba(140,145,165,.16)!important;box-shadow:none!important}html[data-theme="light"] body .dxa-trade-cta[data-lxdis="1"]{background:rgba(20,22,30,.05)!important;border-color:rgba(20,22,30,.08)!important}html body .lxad{border-radius:18px!important;padding:18px!important;border:1px solid rgba(140,145,165,.16)!important;background:linear-gradient(180deg,rgba(140,145,165,.07),rgba(140,145,165,0) 55%),var(--surface)!important;box-shadow:none!important}html body .lxad::before,html body .lxad::after{display:none!important}html body .lxad:hover{border-color:rgba(140,145,165,.34)!important;transform:translateY(-2px)!important;box-shadow:0 14px 30px -18px rgba(0,0,0,.6)!important}html[data-theme="light"] body .lxad:hover{box-shadow:0 14px 28px -18px rgba(15,15,20,.25)!important}html body .lxad-top{margin-bottom:16px!important}html body .lxad-lab{color:var(--text-soft)!important;font:600 11px/1 "Hanken Grotesk",system-ui,sans-serif!important;letter-spacing:.06em!important}html body .lxad-lab::before{background:var(--text-soft)!important;opacity:.7!important}html body .lxad-tag{border-radius:999px!important;border-color:rgba(140,145,165,.25)!important;padding:2px 8px!important}html body .lxad-logo{width:48px!important;height:48px!important;border-radius:14px!important;box-shadow:0 0 0 1px rgba(140,145,165,.2)!important}html body .lxad-pair{font-size:18px!important;font-weight:700!important;letter-spacing:-.01em!important}html body .lxad-sub{font-weight:500!important;font-size:12.5px!important}html body .lxad-dom{color:var(--text-muted)!important}html body .lxad-copy{font-size:13.5px!important;line-height:1.6!important;color:var(--text-muted)!important}html body .lxad-foot{margin-top:16px!important}html body .lxad-cta{background:var(--text)!important;color:var(--bg)!important;border-radius:11px!important;padding:10px 16px!important;font-weight:650!important;font-size:13.5px!important}html body .lxad:hover .lxad-cta{filter:none!important;opacity:.92!important}html body .lxad-why{font-weight:500!important}html body [data-lxunfill="1"] .dxa-trade-cta,html body [data-lxunfill="1"] [class*="dxa-trade-cta"]{opacity:1!important;filter:none!important;background:rgba(140,145,165,.12)!important;color:var(--text-soft)!important;border:1px solid rgba(140,145,165,.16)!important;box-shadow:none!important}html[data-theme="light"] body [data-lxunfill="1"] .dxa-trade-cta{background:rgba(20,22,30,.05)!important;border-color:rgba(20,22,30,.08)!important}</style>');   // Trade asset page: fee note, Swap button, Promoted card (RAZA 2026-11-27)
  head.push('<style id="lx-lightbtn-css">html[data-theme="light"] body .lxad-cta{background:rgba(20,22,30,.06)!important;color:var(--text)!important;border:1px solid rgba(20,22,30,.14)!important;box-shadow:none!important}html[data-theme="light"] body .lxad:hover .lxad-cta{background:rgba(20,22,30,.1)!important;opacity:1!important}html[data-theme="light"] body a.lx-dbx-card:hover .lx-dbx-go,html[data-theme="light"] body .quick-actions .quick-card:hover .arrow-circle,html[data-theme="light"] body .quick-actions .quick-card.orange:hover .arrow-circle,html[data-theme="light"] body .quick-actions .quick-card.blue:hover .arrow-circle,html[data-theme="light"] body .quick-actions .quick-card.green:hover .arrow-circle,html[data-theme="light"] body .quick-actions .quick-card.purple:hover .arrow-circle{background:rgba(20,22,30,.08)!important;color:var(--text)!important;border-color:rgba(20,22,30,.18)!important}html[data-theme="light"] body .dex-mk-table tbody tr:hover .dex-mk-action-btn,html[data-theme="light"] body .dex-mk-action-btn:hover{background:rgba(20,22,30,.08)!important;color:var(--text)!important;border-color:rgba(20,22,30,.18)!important}</style>');   // Light mode: no black buttons (RAZA 2026-11-27)
  if (cleanPath === '/') { head.push('<style id="lx-landsty-css">html body .orb{opacity:.7;will-change:transform}html body .orb.o1{background:radial-gradient(circle,rgba(90,110,200,.9),rgba(0,0,0,0) 62%)!important}html body .btn.primary{box-shadow:none!important}html body .lxu-cue,html body .lxu-cue b{color:rgba(246,245,243,.46)!important;text-shadow:none!important;letter-spacing:.22em!important}html body .lxu-onecore{color:var(--text)!important;text-shadow:none!important;letter-spacing:-.5px}html body .lxu-flame{filter:drop-shadow(0 6px 18px rgba(0,0,0,.45))!important}html body .lxu-nd{box-shadow:none!important}html body #products .lxpc-bar{background:rgba(255,255,255,.06)!important}html body #products .lxpc-bar>i{box-shadow:none!important}html body #products .product-card.lxpc{background:linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,.01))!important;border:1px solid rgba(255,255,255,.08)!important;border-radius:16px!important;transition:border-color .2s ease,transform .2s ease,background .2s ease!important}html body #products .product-card.lxpc:hover{border-color:rgba(255,255,255,.16)!important;transform:translateY(-2px)}html body #products .product-card .ic-prod{background:rgba(255,255,255,.05)!important;border:1px solid rgba(255,255,255,.08)!important;border-radius:12px!important}html body #products .product-card .ic-prod::after{display:none!important}html body #products .product-card .ic-prod-img{filter:none!important}html body #products .lx-pc-cta{color:var(--text)!important;opacity:.78;font-weight:600}html body #products .product-card:hover .lx-pc-cta{opacity:1}html body #products .lxpc-orb{opacity:.35}html body .lx-pt-track li,html body .lx-pt-track>*{background:rgba(255,255,255,.035)!important;border-color:rgba(255,255,255,.08)!important}html body .lx-why .lx-whyspec{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;border-top:0!important}html body .lx-why .lx-wsrow{display:block!important;padding:24px 26px 26px!important;border:1px solid rgba(255,255,255,.08)!important;border-radius:16px;background:linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,.01))}html body .lx-why .lx-wsrow:hover{background:linear-gradient(180deg,rgba(255,255,255,.05),rgba(255,255,255,.015))!important;border-color:rgba(255,255,255,.14)!important}html body .lx-why .lx-wsterm{flex-direction:column;gap:14px;font-size:18px!important}html body .lx-why .lx-wsic{width:40px!important;height:40px!important;border-radius:11px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08);color:var(--text)!important;margin:0!important}html body .lx-why .lx-wsic svg{width:20px!important;height:20px!important}html body .lx-why .lx-wsdef{margin-top:10px!important;font-size:15px!important;line-height:1.65!important}html body .lx-bl-go,html body .lx-bl-go span,html body .lx-bl-all,html body .lx-bl-all span{color:var(--text)!important}html body .lx-bl-go{opacity:.8}html body #blog .lx-bl-dotb[aria-current] i,html body #blog .lx-bl-dotb.is-on i,html body #blog .lx-bl-dotb[aria-selected="true"] i{background:var(--text)!important}html body .final-cta.lx-fcta{background:radial-gradient(90% 80% at 92% 4%,rgba(70,90,150,.22),transparent 62%),linear-gradient(160deg,#111319 0%,#0b0c10 60%,#0d0e12 100%)!important;border-color:rgba(255,255,255,.09)!important}html body .final-cta .grad{background:linear-gradient(120deg,#f6f5f3 10%,rgba(246,245,243,.55))!important;-webkit-background-clip:text!important;background-clip:text!important;color:transparent!important}html body .final-cta .fw{box-shadow:0 30px 60px -20px rgba(0,0,0,.6)!important}html body .final-cta .fw-flame{filter:none!important}html body .final-cta .fw-go{box-shadow:none!important}html body .final-cta .lx-fcta-art svg{opacity:.35}html[data-theme="light"] body .orb{opacity:.18!important}html[data-theme="light"] body .lxu-cue,html[data-theme="light"] body .lxu-cue b{color:rgba(20,22,30,.5)!important}html[data-theme="light"] body .lxu-flame{filter:drop-shadow(0 6px 14px rgba(15,15,20,.16))!important}html[data-theme="light"] body #products .lxpc-bar{background:rgba(20,22,30,.07)!important}html[data-theme="light"] body #products .product-card.lxpc,html[data-theme="light"] body .lx-why .lx-wsrow{background:#fff!important;border-color:rgba(20,22,30,.1)!important}html[data-theme="light"] body #products .product-card.lxpc:hover,html[data-theme="light"] body .lx-why .lx-wsrow:hover{border-color:rgba(20,22,30,.2)!important}html[data-theme="light"] body #products .product-card .ic-prod,html[data-theme="light"] body .lx-why .lx-wsic{background:rgba(20,22,30,.04)!important;border-color:rgba(20,22,30,.09)!important}html[data-theme="light"] body .lx-pt-track li,html[data-theme="light"] body .lx-pt-track>*{background:rgba(20,22,30,.03)!important;border-color:rgba(20,22,30,.09)!important}@media (max-width:760px){html body .lx-why .lx-whyspec{grid-template-columns:1fr;gap:10px}html body .lx-why .lx-wsrow{padding:18px 18px 20px!important}}html body #products .ic-prod.mcp{color:#22d3ee}html[data-theme="light"] body #products .ic-prod.mcp{color:#0891b2}@media (min-width:1101px){html body .lx-why .lx-whyspec{grid-template-columns:repeat(3,minmax(0,1fr))}}@keyframes lxpc-slide-m7{from{transform:translateX(0)}to{transform:translateX(calc(-446% - 6 * var(--g)))}}@supports not (animation-timeline:view()){@media (prefers-reduced-motion:no-preference) and (max-width:900px) and (min-height:600px){html body .block#products .lxpc-view .products-grid{animation-name:lxpc-slide-m7}}}@media (min-width:901px){html body #products .product-card[data-pc="wallet"]{grid-column:1/-1!important;display:grid!important;grid-template-columns:auto minmax(0,1fr) auto!important;grid-template-rows:auto auto!important;column-gap:20px!important;row-gap:0!important;align-items:center!important}html body #products .product-card[data-pc="wallet"] .ic-prod{grid-row:1/3!important;grid-column:1!important;margin:0!important}html body #products .product-card[data-pc="wallet"] h3{grid-column:2!important;grid-row:1!important;align-self:end;margin:0 0 4px!important}html body #products .product-card[data-pc="wallet"] p{grid-column:2!important;grid-row:2!important;align-self:start;margin:0!important;max-width:78ch!important}html body #products .product-card[data-pc="wallet"] .lx-pc-cta{grid-column:3!important;grid-row:1/3!important;align-self:center!important;margin:0!important;white-space:nowrap}}html body .lx-pg .lx-pg-list{display:flex;flex-direction:column;border-top:1px solid rgba(255,255,255,.08);margin-top:8px}html body .lx-pg .lx-pg-row{display:grid;grid-template-columns:minmax(0,260px) minmax(0,1fr);gap:20px 40px;align-items:center;padding:22px 0;border-bottom:1px solid rgba(255,255,255,.08)}html body .lx-pg .lx-pg-head h3{margin:0 0 4px;font-size:17px;font-weight:700;letter-spacing:-.2px;color:var(--text)}html body .lx-pg .lx-pg-head p{margin:0;font-size:14px;line-height:1.5;color:var(--text-muted)}html body .lx-pg .lx-pg-chips{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:10px}html body .lx-pg .lx-pg-chip{position:relative;display:inline-flex;align-items:center;gap:10px;height:44px;padding:0 16px 0 10px;border-radius:12px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.035);font-size:14.5px;font-weight:600;color:var(--text);transition:border-color .2s ease,background .2s ease}html body .lx-pg .lx-pg-chip img{width:24px;height:24px;border-radius:50%;object-fit:cover;flex:0 0 auto}html body .lx-pg .lx-pg-has-link:hover{border-color:rgba(255,255,255,.18);background:rgba(255,255,255,.06)}html body .lx-pg .lx-pg-link{position:absolute;inset:0;border-radius:inherit}html[data-theme="light"] body .lx-pg .lx-pg-list,html[data-theme="light"] body .lx-pg .lx-pg-row{border-color:rgba(20,22,30,.09)}html[data-theme="light"] body .lx-pg .lx-pg-chip{background:#fff;border-color:rgba(20,22,30,.1)}html[data-theme="light"] body .lx-pg .lx-pg-has-link:hover{border-color:rgba(20,22,30,.22)}@media (max-width:760px){html body .lx-pg .lx-pg-row{grid-template-columns:1fr;gap:14px;padding:20px 0}html body .lx-pg .lx-pg-chip{height:40px;font-size:14px;padding:0 14px 0 8px}html body .lx-pg .lx-pg-chips{gap:8px}}html body .lx-why .container{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:0 28px;align-items:stretch}html body .lx-why .lx-whyhead{grid-column:1/-1}html body .lx-why .lx-whyfig{margin:0;position:relative;border-radius:18px;overflow:hidden;border:1px solid rgba(255,255,255,.08);min-height:100%}html body .lx-why .lx-whyfig img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:62% center;filter:saturate(.85) brightness(.82)}html body .lx-why .lx-whyfig::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(10,10,14,0) 55%,rgba(10,10,14,.45))}html body .lx-why .lx-whyspec{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:12px}html body .lx-why .lx-wsrow{padding:20px 20px 22px!important}html body .lx-why .lx-wsdef{font-size:14.5px!important;line-height:1.6!important}html[data-theme="light"] body .lx-why .lx-whyfig{border-color:rgba(20,22,30,.1)}html[data-theme="light"] body .lx-why .lx-whyfig img{filter:none}html[data-theme="light"] body .lx-why .lx-whyfig::after{display:none}@media (max-width:1100px){html body .lx-why .container{grid-template-columns:1fr}html body .lx-why .lx-whyfig{min-height:0;aspect-ratio:16/8;margin-bottom:14px}}@media (max-width:760px){html body .lx-why .lx-whyspec{grid-template-columns:1fr!important}html body .lx-why .lx-whyfig{aspect-ratio:16/10}}html body #faq .lx-faq-kicker{color:var(--text-muted)!important;font-family:inherit!important;letter-spacing:.08em!important;font-size:12px!important;font-weight:600!important}html body #faq .lx-faq-ask{display:inline-flex!important;align-items:center;gap:8px;height:40px;padding:0 16px!important;border-radius:999px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:var(--text)!important;font-weight:600;text-decoration:none!important}html body #faq .lx-faq-ask:hover{background:rgba(255,255,255,.08)}html body #faq .lx-faqtabs{display:flex!important;flex-wrap:wrap;gap:4px!important;padding:5px;border-radius:16px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.025);margin-bottom:18px!important}html body #faq .lx-faqtab{height:36px!important;padding:0 14px!important;border-radius:11px!important;border:0!important;background:transparent!important;box-shadow:none!important;color:var(--text-muted)!important;font-weight:600!important;font-size:14px!important}html body #faq .lx-faqtab:hover{color:var(--text)!important;background:rgba(255,255,255,.04)!important}html body #faq .lx-faqtab.is-on{background:rgba(255,255,255,.1)!important;color:var(--text)!important}html body #faq .lx-faqtab span{background:transparent!important;color:inherit!important;opacity:.55;margin-left:6px;padding:0!important;min-width:0!important;font-weight:600}html body #faq .lx-faq-list{border-top:0!important}html body #faq .lx-faq-item+.lx-faq-item{margin-top:8px!important}html body #faq .lx-faq-item{border:1px solid rgba(255,255,255,.08)!important;border-radius:14px!important;background:rgba(255,255,255,.02)!important;transition:border-color .2s ease,background .2s ease}html body #faq .lx-faq-item:hover{border-color:rgba(255,255,255,.14)!important}html body #faq .lx-faq-item.is-open{background:rgba(255,255,255,.045)!important;border-color:rgba(255,255,255,.14)!important}html body #faq .lx-faq-q{padding:18px 20px!important;font-size:16px!important}html body #faq .lx-faq-ans>div{padding:0 20px!important}html body #faq .lx-faq-item.is-open .lx-faq-ans>div{padding-bottom:2px!important}html body #faq .lx-faq-ic{background:rgba(255,255,255,.06)!important;color:var(--text)!important;border:0!important;box-shadow:none!important}html body #faq .lx-faq-item.is-open .lx-faq-ic{background:rgba(255,255,255,.12)!important;color:var(--text)!important}html[data-theme="light"] body #faq .lx-faq-ask{border-color:rgba(20,22,30,.14);background:#fff}html[data-theme="light"] body #faq .lx-faq-ask:hover{background:rgba(20,22,30,.04)}html[data-theme="light"] body #faq .lx-faqtabs{border-color:rgba(20,22,30,.09);background:rgba(20,22,30,.03)}html[data-theme="light"] body #faq .lx-faqtab:hover{background:rgba(20,22,30,.04)!important}html[data-theme="light"] body #faq .lx-faqtab.is-on{background:#fff!important;box-shadow:0 1px 2px rgba(20,22,30,.1)!important}html[data-theme="light"] body #faq .lx-faq-item{border-color:rgba(20,22,30,.1)!important;background:#fff!important}html[data-theme="light"] body #faq .lx-faq-item:hover,html[data-theme="light"] body #faq .lx-faq-item.is-open{border-color:rgba(20,22,30,.2)!important}html[data-theme="light"] body #faq .lx-faq-ic,html[data-theme="light"] body #faq .lx-faq-item.is-open .lx-faq-ic{background:rgba(20,22,30,.06)!important}html body #products .product-card[data-pc="wallet"] .lx-lu-perks{grid-column:2!important;grid-row:3!important;list-style:none;margin:14px 0 0!important;padding:0;display:flex;flex-wrap:wrap;gap:8px}html body #products .product-card[data-pc="wallet"]{grid-template-rows:auto auto auto!important}html body #products .product-card[data-pc="wallet"] .ic-prod{grid-row:1/4!important;align-self:start;margin-top:2px!important}html body #products .product-card[data-pc="wallet"] .lx-pc-cta{grid-row:1/4!important}html body #products .lx-lu-perks li{display:inline-block;height:32px;line-height:30px;padding:0 12px;border-radius:999px;border:1px solid rgba(255,255,255,.09);background:rgba(255,255,255,.04);font-size:13px;color:var(--text-muted);white-space:nowrap}html body #products .lx-lu-perks b{color:var(--text);font-weight:700}html[data-theme="light"] body #products .lx-lu-perks li{border-color:rgba(20,22,30,.1);background:rgba(20,22,30,.03)}@media (max-width:900px){html body #products .lx-lu-perks{display:flex;flex-direction:column;gap:6px;list-style:none;padding:0;margin:12px 0 14px}html body #products .lx-lu-perks li{white-space:normal;height:auto;padding:6px 10px;border-radius:10px;font-size:12.5px;line-height:1.4}}html body #products .product-card.lxpc,html body .lx-why .lx-wsrow,html body .lx-pt2 .lx-pt2-card{background:#111115!important;border:1px solid rgba(255,255,255,.07)!important}html body .lx-netline.lx-why,html body .lx-pt2{background:transparent!important}html body .lx-netline.lx-why::before,html body .lx-netline.lx-why::after{display:none!important}html body .lx-pt2 .lx-pt2-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:auto auto;gap:14px;margin-top:6px}html body .lx-pt2 .lx-pt2-card{display:flex;flex-direction:column;position:relative;overflow:hidden;border-radius:20px;padding:24px}html body .lx-pt2 [data-pg="crosschain"]{grid-row:1/3}html body .lx-pt2 .lx-pt2-head{position:relative;margin-bottom:18px}html body .lx-pt2 .lx-pt2-head h3{display:flex;align-items:center;gap:10px;margin:0 0 4px;font-size:19px;font-weight:800;letter-spacing:-.3px;color:var(--text)}html body .lx-pt2 .lx-pt2-head h3 span{font-size:12px;font-weight:700;line-height:1;padding:5px 8px;border-radius:999px;background:rgba(255,255,255,.07);color:var(--text-muted)}html body .lx-pt2 .lx-pt2-head p{margin:0;font-size:14px;color:var(--text-muted)}html body .lx-pt2 .lx-pt2-tiles{flex:1;grid-auto-rows:1fr;position:relative;list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}html body .lx-pt2 [data-pg="wallets"] .lx-pt2-tiles{grid-template-columns:repeat(5,minmax(0,1fr))}html body .lx-pt2 .lx-pt2-tile{position:relative;overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:18px 8px 14px;border-radius:14px;border:1px solid rgba(255,255,255,.06);background:rgba(255,255,255,.02);transition:transform .35s cubic-bezier(.2,.8,.2,1),border-color .3s ease;min-width:0}html body .lx-pt2 [data-pg="crosschain"] .lx-pt2-tile{padding:30px 8px 22px}html body .lx-pt2 .lx-pt2-tile:hover{transform:translateY(-3px)}html body .lx-pt2 .lx-pt2-tile img{transition:transform .45s cubic-bezier(.2,.8,.2,1)}html body .lx-pt2 .lx-pt2-tile:hover img{transform:scale(1.12)}html body .lx-pt2 .lx-pt2-logo{width:44px;height:44px;border-radius:13px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px rgba(255,255,255,.06)}html body .lx-pt2 [data-pg="crosschain"] .lx-pt2-logo{width:52px;height:52px;border-radius:15px}html body .lx-pt2 .lx-pt2-logo img{width:28px;height:28px;border-radius:50%;object-fit:cover}html body .lx-pt2 [data-pg="crosschain"] .lx-pt2-logo img{width:32px;height:32px}html body .lx-pt2 .lx-pt2-name{font-size:13.5px;font-weight:600;color:var(--text);text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}html body .lx-pt2 .lx-pt2-link{position:absolute;inset:0;border-radius:inherit;z-index:3}@media (max-width:900px){html body .lx-pt2 .lx-pt2-grid{grid-template-columns:1fr}html body .lx-pt2 [data-pg="crosschain"]{grid-row:auto}html body .lx-pt2 [data-pg="wallets"] .lx-pt2-tiles{grid-template-columns:repeat(3,minmax(0,1fr))}html body .lx-pt2 .lx-pt2-card{padding:18px}html body .lx-pt2 [data-pg="crosschain"] .lx-pt2-tile{padding:20px 6px 14px}}html body .lx-why .lx-wsrow{position:relative;overflow:hidden;transition:transform .35s cubic-bezier(.2,.8,.2,1)!important}html body .lx-why .lx-wsrow:hover{transform:translateY(-3px)}html body .lx-why .lx-wsrow::after{display:none!important}html body .lx-why .lx-wsrow::before{position:absolute;top:22px;right:22px;font-size:28px;font-weight:800;letter-spacing:-1.2px;line-height:1;color:var(--text);opacity:.92;z-index:1}html body .lx-why .lx-wsrow[data-why="all"]::before{content:"7-in-1"}html body .lx-why .lx-wsrow[data-why="custody"]::before{content:"$0 held"}html body .lx-why .lx-wsrow[data-why="fees"]::before{content:"0.2%"}html body .lx-why .lx-wsrow[data-why="curated"]::before{content:"Reviewed"}html body .lx-why .lx-wsrow[data-why="creators"]::before{content:"30–70%"}html body .lx-why .lx-wsrow[data-why="chains"]::before{content:"";width:98px;height:28px;opacity:1;background:url(/assets/networks/near.png) right center/28px 28px no-repeat,url(/assets/networks/xrpl.png) center center/28px 28px no-repeat,url(/assets/networks/stellar.png) left center/28px 28px no-repeat}html body .lx-why .lx-wsic{position:relative;z-index:1}html body .lx-why .lx-wsterm,html body .lx-why .lx-wsdef{position:relative;z-index:1}html body .lx-why .lx-whyfig img{filter:saturate(.95) brightness(.9)!important;object-position:30% center!important}html body .lx-spot{position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:2;opacity:0;transition:opacity .35s ease}html body .lx-spot::before{content:"";position:absolute;inset:0;border-radius:inherit;background:radial-gradient(420px circle at var(--mx,50%) var(--my,50%),rgba(255,255,255,.07),transparent 42%)}html body .lx-spot::after{content:"";position:absolute;inset:0;border-radius:inherit;padding:1px;background:radial-gradient(320px circle at var(--mx,50%) var(--my,50%),rgba(255,255,255,.55),transparent 45%);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}html body .lx-fxc:hover>.lx-spot,html body .lx-fxgrid:hover .lx-fxc>.lx-spot{opacity:1}html body .lx-fxgrid:hover .lx-fxc>.lx-spot::before{opacity:.35}html body .lx-fxgrid .lx-fxc:hover>.lx-spot::before{opacity:1}html.lx-fxon body .lx-rv{opacity:0;transform:translateY(22px) scale(.985);filter:blur(8px)}html.lx-fxon body .lx-rv.lx-in{opacity:1;transform:none;filter:none;transition:opacity .8s cubic-bezier(.2,.7,.2,1) var(--rd,0ms),transform .9s cubic-bezier(.2,.7,.2,1) var(--rd,0ms),filter .8s cubic-bezier(.2,.7,.2,1) var(--rd,0ms)}html body .lx-why .lx-whyfig{isolation:isolate}html body .lx-why .lx-whyfig::before{content:"";position:absolute;inset:0;border-radius:inherit;padding:1px;z-index:3;pointer-events:none;background:conic-gradient(from var(--lxa,0deg),transparent 0deg,transparent 280deg,rgba(255,255,255,.85) 330deg,transparent 360deg);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);animation:lxfx-beam 6s linear infinite}@property --lxa{syntax:"<angle>";inherits:false;initial-value:0deg}@keyframes lxfx-beam{to{--lxa:360deg}}@supports (animation-timeline:view()){html body .lx-why .lx-whyfig img{animation:lxfx-zoom linear both;animation-timeline:view();animation-range:entry 0% cover 60%}}@keyframes lxfx-zoom{from{transform:scale(1.14)}to{transform:scale(1)}}@media (prefers-reduced-motion:reduce){html.lx-fxon body .lx-rv{opacity:1;transform:none;filter:none}html body .lx-why .lx-whyfig::before{animation:none}html body .lx-why .lx-whyfig img{animation:none}}html[data-theme="light"] body #products .product-card.lxpc,html[data-theme="light"] body .lx-why .lx-wsrow,html[data-theme="light"] body .lx-pt2 .lx-pt2-card{background:#fff!important;border-color:rgba(20,22,30,.09)!important}html[data-theme="light"] body .lx-pt2 .lx-pt2-tile{border-color:rgba(20,22,30,.08);background:rgba(20,22,30,.02)}html[data-theme="light"] body .lx-pt2 .lx-pt2-logo{background:#fff;box-shadow:inset 0 0 0 1px rgba(20,22,30,.08),0 1px 2px rgba(20,22,30,.06)}html[data-theme="light"] body .lx-pt2 .lx-pt2-head h3 span{background:rgba(20,22,30,.06)}html[data-theme="light"] body .lx-spot::before{background:radial-gradient(420px circle at var(--mx,50%) var(--my,50%),rgba(20,22,30,.045),transparent 42%)}html[data-theme="light"] body .lx-spot::after{background:radial-gradient(320px circle at var(--mx,50%) var(--my,50%),rgba(20,22,30,.35),transparent 45%)}html[data-theme="light"] body .lx-why .lx-whyfig::before{background:conic-gradient(from var(--lxa,0deg),transparent 0deg,transparent 280deg,rgba(255,255,255,.95) 330deg,transparent 360deg)}@media (max-width:900px){html body #products .products-grid{align-items:flex-start!important}html body #products .product-card[data-pc="wallet"]{flex:0 0 88%!important}html body #products .lx-lu-perks{display:flex!important;flex-direction:row!important;flex-wrap:wrap;gap:6px!important;margin:12px 0 16px!important}html body #products .lx-lu-perks li{display:inline-block!important;height:auto!important;line-height:1.3!important;padding:5px 10px!important;border-radius:999px!important;font-size:11.5px!important;white-space:nowrap!important}html body #products .product-card.lxpc{padding-top:22px!important;padding-bottom:22px!important}html body #products .product-card.lxpc.lx-rv{opacity:1!important;transform:none!important;filter:none!important}}html body .hero-rays-rotate{animation:none!important}html body .hero-rays{animation:lxRaysSpin 180s linear infinite;will-change:transform}@keyframes lxRaysSpin{from{transform:translate(-50%,-50%) rotate(0deg)}to{transform:translate(-50%,-50%) rotate(360deg)}}html body .lxu-orbit,html body .lxu-nspin{will-change:transform}@media (prefers-reduced-motion:reduce){html body .hero-rays{animation:none}}</style>'); head.push('<script src="/assets/js/lx-landfx.js?v=2" defer></script>'); }   // Landing page restyle + smoother scroll scenes (RAZA 2026-11-27)
  head.push('<style id="lx-lighttheme-css">html[data-theme="light"]{--bg:#eef0f4;--surface:#ffffff;--surface-2:#f6f7f9;--surface-3:#ffffff;--border:#e2e4e9;--border-strong:#d6d9e0;--lx-sh:0 1px 2px rgba(16,24,40,.04),0 2px 6px -1px rgba(16,24,40,.05),0 12px 28px -12px rgba(16,24,40,.10)}html[data-theme="light"] body{background:radial-gradient(1100px 480px at 50% -200px,rgba(110,130,190,.12),rgba(110,130,190,0) 70%),#eef0f4!important}html[data-theme="light"] body .block#products,html[data-theme="light"] body section.block,html[data-theme="light"] body .lx-netline.lx-why,html[data-theme="light"] body .lx-pt2{background:transparent!important}html[data-theme="light"] body aside.nx-side{background:#f8f9fb!important;border-right:1px solid rgba(16,24,40,.07)!important}html[data-theme="light"] body header.topbar{background:rgba(238,240,244,.85)!important;backdrop-filter:saturate(160%) blur(10px);-webkit-backdrop-filter:saturate(160%) blur(10px);border-bottom:1px solid rgba(16,24,40,.06)!important}html[data-theme="light"] body :is(.dex-mk-table-wrap,aside.lx-rm,.asset-header.lxda,.dxa-trade-card,.lxad,.tabs-bar,.lx-pls,.pools-card,.br-card,.br-txwrap,.form-section,.preview-card,.summary-card,.orders-block,.assets-card,.activity-block,.elig.lxrw,.prog,.tcard,.rep,.lh-card,.chart-card,.lt-cmp,.util-card,.supply-card,.lx-dbx-card,.quick-card,.lx-act,.hero-card,.dash-card,.card,.panel,.wallet-card,.portfolio-card){background:#fff!important;border-color:rgba(16,24,40,.07)!important;box-shadow:var(--lx-sh)!important}html[data-theme="light"] body :is(.stat-cell,.dxa-trade-field,.dxa-trade-summary,.cstat,.upload-zone){background:#f6f7f9!important;border-color:rgba(16,24,40,.06)!important}html[data-theme="light"] body :is(#products .product-card.lxpc,.lx-why .lx-wsrow,.lx-pt2 .lx-pt2-card,#faq .lx-faq-item,.lx-bl-slide){box-shadow:var(--lx-sh)!important;border-color:rgba(16,24,40,.07)!important}html[data-theme="light"] body .lx-pt2 .lx-pt2-tile{background:#f6f7f9!important}html[data-theme="light"] body .nav-inner{box-shadow:0 1px 2px rgba(16,24,40,.05),0 10px 30px -14px rgba(16,24,40,.18)!important}</style>');   // Light theme with depth: grey page, white shadowed cards (RAZA 2026-11-27)
  if (cleanPath === '/') head.push('<style id="lx-landlight-css">html[data-theme="light"] body section.hero.lxu-hero{background:radial-gradient(900px 520px at 12% 18%,rgba(99,102,241,.16),rgba(99,102,241,0) 70%),radial-gradient(820px 520px at 88% 30%,rgba(56,189,248,.15),rgba(56,189,248,0) 70%),radial-gradient(900px 600px at 55% 85%,rgba(168,85,247,.08),rgba(168,85,247,0) 70%) fixed!important}html[data-theme="light"] body section.hero.lxu-hero{position:relative;isolation:isolate}html[data-theme="light"] body section.hero.lxu-hero::after{content:"";position:absolute;left:0;right:0;top:0;height:1200px;pointer-events:none;z-index:-1;background:radial-gradient(rgba(16,24,40,.22) 1.1px,transparent 1.4px) 0 0/22px 22px;-webkit-mask-image:radial-gradient(ellipse 65% 55% at 55% 38%,#000 15%,transparent 72%);mask-image:radial-gradient(ellipse 65% 55% at 55% 38%,#000 15%,transparent 72%);opacity:.8}html[data-theme="light"] body .orb{opacity:.42!important}html[data-theme="light"] body .orb.o1{background:radial-gradient(circle,rgba(99,102,241,.9),rgba(0,0,0,0) 62%)!important}html[data-theme="light"] body .hero-rays line,html[data-theme="light"] body .hero-rays path{stroke:rgba(71,85,105,.7)!important;opacity:.55!important}html[data-theme="light"] body .lxu-nd{background:#fff!important;border-color:rgba(16,24,40,.07)!important;box-shadow:0 1px 2px rgba(16,24,40,.06),0 8px 20px -6px rgba(16,24,40,.18)!important}html[data-theme="light"] body .lxu-halo{opacity:.25!important}html[data-theme="light"] body .lxu-h1 i:not(.lxu-accent),html[data-theme="light"] body .lx-sec-head h2,html[data-theme="light"] body #products .block-title{background:linear-gradient(180deg,#0e0e10 30%,#3a4150);-webkit-background-clip:text;background-clip:text;color:transparent!important}html[data-theme="light"] body section.block#products{background:radial-gradient(900px 460px at 50% 140px,rgba(99,102,241,.10),rgba(99,102,241,0) 70%)!important}html[data-theme="light"] body section.lx-netline.lx-why{background:radial-gradient(800px 460px at 25% 55%,rgba(56,189,248,.10),rgba(56,189,248,0) 70%)!important}html[data-theme="light"] body section.lx-partners.lx-pt2{background:radial-gradient(700px 400px at 78% 50%,rgba(168,85,247,.08),rgba(168,85,247,0) 70%)!important}html[data-theme="light"] body .lx-pt2 .lx-pt2-tile:hover,html[data-theme="light"] body #products .product-card.lxpc:hover,html[data-theme="light"] body .lx-why .lx-wsrow:hover{box-shadow:0 2px 4px rgba(16,24,40,.05),0 18px 40px -12px rgba(16,24,40,.20)!important}html[data-theme="light"] body footer{background:#e8eaef!important;border-top:1px solid rgba(16,24,40,.08)!important}html[data-theme="light"] body .final-cta.lx-fcta{box-shadow:0 30px 70px -30px rgba(16,24,40,.45)!important}html[data-theme="light"] body .hero-vignette{opacity:.25!important}</style>');   // Landing page light mode: hero glow, floating icons, tints (RAZA 2026-11-27)
  head.push('<script id="lx-pools">(function(){if(window.__lxPl)return;window.__lxPl=1;var s=location.pathname.split("/").filter(Boolean);if(s[0]!=="pools"||s.length>2)return;function cl(){var h=document.documentElement;if(h)h.classList.add("lx-pools");}cl();document.addEventListener("DOMContentLoaded",cl);var mo=null;function txt(e){if(!e)return "";var p=[];for(var i=0;i<e.childNodes.length;i++){var n=e.childNodes[i];var t=(n.textContent||"").trim();if(t)p.push(t);}return p.join(" ").replace(/ +/g," ");}function build(){var c=document.querySelector(".amm-snapshot-card");var t=document.querySelector(".table-controls")||document.getElementById("poolTabs");if(!c||!t||!t.parentNode)return;var st=document.getElementById("lx-plstats");if(!st){st=document.createElement("div");st.id="lx-plstats";}if(st.nextElementSibling!==t)t.parentNode.insertBefore(st,t);var rows=c.querySelectorAll(".amm-snapshot-row"),data=[];for(var i=0;i<rows.length;i++){data.push([txt(rows[i].querySelector(".amm-snapshot-label")),txt(rows[i].querySelector(".amm-snapshot-value")),txt(rows[i].querySelector(".amm-snapshot-vsub"))]);}var sig=JSON.stringify(data);if(st.__sig!==sig){st.__sig=sig;while(st.firstChild)st.removeChild(st.firstChild);data.forEach(function(d){var b=document.createElement("div");b.className="lx-pls";var l=document.createElement("div");l.className="l";l.textContent=d[0];var v=document.createElement("div");v.className="v";v.textContent=d[1];b.appendChild(l);b.appendChild(v);if(d[2]){var u=document.createElement("div");u.className="u";u.textContent=d[2];b.appendChild(u);}st.appendChild(b);});}c.classList.add("lx-plhide");if(!mo&&window.MutationObserver){mo=new MutationObserver(build);mo.observe(c,{subtree:true,childList:true,characterData:true});}}document.addEventListener("DOMContentLoaded",build);window.addEventListener("load",build);var k=0,iv=setInterval(function(){build();if(++k>=30)clearInterval(iv);},700);})();</scr' + 'ipt><style id="lx-pools-css">html.lx-pools body #poolTabs .count{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums;font-weight:600!important}html.lx-pools body .lx-cplink{border:1px solid var(--border)!important;background:var(--surface)!important;border-radius:10px!important;padding:9px 14px!important;color:var(--text)!important;transition:border-color .15s!important}html.lx-pools body .lx-cplink:hover{border-color:var(--accent)!important}html.lx-pools body .lx-cplink span{font-size:14.5px!important;font-weight:600!important}html.lx-pools body table.pools th{font-size:12.5px!important;font-weight:600!important;letter-spacing:.04em!important;color:var(--text-soft)!important}html.lx-pools body table.pools td{padding-top:12px!important;padding-bottom:12px!important}html.lx-pools body table.pools td,html.lx-pools body table.pools td div{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums}html.lx-pools body table.pools td>div:first-child:not(.pair-cell){font-size:15.5px!important;font-weight:650!important}html.lx-pools body table.pools td.idx{font-size:13.5px!important;color:var(--text-soft)!important;font-weight:500!important}html.lx-pools body table.pools .pair-sub{font-size:12.5px!important;color:var(--text-soft)!important;font-weight:500!important;margin-top:2px!important}html.lx-pools body table.pools .pair-name{font-size:15.5px!important;font-weight:700!important}html.lx-pools body table.pools tbody tr{transition:background .12s}html.lx-pools body .lx-netpag button{border-radius:10px!important;font-family:inherit!important}html.lx-pools body .mdx-hero-ctas{margin:4px 0 12px!important;padding:0!important;justify-content:space-between!important;align-items:center!important;gap:10px!important}html.lx-pools body .mdx-hero-ctas .mdx-hero-btn.primary{height:38px!important;border-radius:10px!important;padding:0 14px!important;font-size:14px!important;font-weight:700!important;border:1px solid var(--border)!important;background:var(--surface)!important;color:var(--text)!important;box-shadow:none!important}html.lx-pools body .mdx-hero-ctas .mdx-hero-btn.ghost{height:38px!important;width:38px!important;padding:0!important;border-radius:10px!important;border:1px solid var(--border)!important;background:var(--surface)!important;display:inline-flex!important;align-items:center!important;justify-content:center!important}html.lx-pools body .pool-card{padding:14px 16px!important;border-radius:14px!important;margin-bottom:10px!important}html.lx-pools body .pool-card .pc-head{padding:0 0 12px!important;margin:0 0 12px!important;gap:10px!important}html.lx-pools body .pool-card .pair-icons>div{width:30px!important;height:30px!important}html.lx-pools body .pool-card .pc-name{font-size:16px!important;font-weight:700!important}html.lx-pools body .pool-card .pc-idx{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-size:12.5px!important;color:var(--text-soft)!important}html.lx-pools body .pool-card .pc-stats{gap:10px!important}html.lx-pools body .pool-card .pc-stat{min-width:0!important}html.lx-pools body .pool-card .pc-stat .l{font-size:11px!important;font-weight:600!important;letter-spacing:.04em!important;color:var(--text-soft)!important}html.lx-pools body .pool-card .pc-stat .v{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-size:15.5px!important;font-weight:700!important;font-variant-numeric:tabular-nums;margin-top:3px!important}html.lx-pools body .pool-card .pc-stat .vs{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-size:11.5px!important;color:var(--text-soft)!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important}html.lx-pools body .amm-snapshot-card.lx-plhide{display:none!important}html.lx-pools body #lx-plstats{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:10px;margin:0 0 16px}html.lx-pools body #lx-plstats .lx-pls{padding:14px 16px;background:var(--surface);border:1px solid var(--border);border-radius:14px;min-width:0}html.lx-pools body #lx-plstats .l{font-size:13px;font-weight:500;color:var(--text-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}html.lx-pools body #lx-plstats .v{margin-top:6px;font-family:"Hanken Grotesk",system-ui,sans-serif;font-size:20px;font-weight:800;letter-spacing:-.01em;color:var(--text);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}html.lx-pools body #lx-plstats .u{margin-top:2px;font-size:12.5px;color:var(--text-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}html:not(.lx-ammready) body #lx-plstats .v,html:not(.lx-ammready) body #lx-plstats .u{color:transparent!important;background:var(--surface-2);border-radius:6px}html.lx-pools body main.page table.pools tbody tr td,html.lx-pools body main.page table.pools tbody tr td div{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums}html.lx-pools body main.page table.pools tbody tr td.idx{font-size:13.5px!important;color:var(--text-soft)!important;font-weight:500!important}html.lx-pools body main.page table.pools tbody tr td:last-child{font-size:15.5px!important;font-weight:650!important}html.lx-pools body .mdx-hero-ctas .mdx-hero-btn.ghost{flex:0 0 38px!important}html.lx-pools body .mdx-hero-ctas .mdx-hero-btn.primary{flex:0 0 auto!important;margin-left:auto!important}html.lx-pools body .pool-card .pc-head{padding:0!important;margin:0!important;border:0!important;min-height:0!important}html.lx-pools body .pool-card .pc-stats{margin-top:12px!important;padding-top:12px!important}@media (max-width:760px){html.lx-pools body #lx-plstats{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;gap:8px;margin:0 0 12px;padding:0}html.lx-pools body #lx-plstats::-webkit-scrollbar{display:none}html.lx-pools body #lx-plstats .lx-pls{flex:0 0 auto;min-width:140px;scroll-snap-align:start;padding:12px 14px}html.lx-pools body #lx-plstats .v{font-size:17px}}html.lx-pools body #poolsBody tr td,html.lx-pools body #poolsBody tr td div,html.lx-pools body #lx-mypanel tr td,html.lx-pools body #lx-mypanel tr td div,html.lx-pools body #lx-rwpanel tr td,html.lx-pools body #lx-rwpanel tr td div{font-family:"Hanken Grotesk",system-ui,sans-serif!important;font-variant-numeric:tabular-nums}</style>');   // Pools list restyle v1 (RAZA 2026-11-25)
  head.push('<script id="lx-kbdblur">(function(){if(window.__lxKbd)return;window.__lxKbd=1;function off(){var a=document.activeElement;if(a&&a!==document.body&&(a.tagName==="INPUT"||a.tagName==="TEXTAREA"||a.isContentEditable)){try{a.blur();}catch(e){}}}document.addEventListener("visibilitychange",function(){if(document.hidden)off();});window.addEventListener("pagehide",off);})();</scr' + 'ipt>');
  head.push('<script type="application/ld+json" id="lx-ld-core">'
    // THIS ESCAPE WAS A NO-OP AND THAT WAS AN INJECTION. It used to read .join('<\\/'), which this
    // template literal turns into .join('<\/') in the generated file -- and '<\/' in JavaScript is
    // just '</', so the replacement replaced a string with itself. Any path segment reaching this
    // JSON could therefore close the ld+json element early: the breadcrumb name decodes the segment
    // (see buildLd), so /trade/xrpl/%3C%2Fscript%3E... shipped a literal </script> inside it and
    // everything after it was parsed as markup.
    //
    // Written with String.fromCharCode(92) rather than a backslash because the backslash has to
    // survive this template literal AND the generated file's own string parsing, and it did not. The
    // result is the three characters < \ / : still valid JSON (\/ is an escaped solidus) and no
    // longer the sequence that ends a script element. Verified on the built file, not here.
    + JSON.stringify(ld).split('</').join('<' + String.fromCharCode(92) + '/') + '</scr' + 'ipt>');

  let rw = new HTMLRewriter().on('head', new HeadInjector(head.join('')));
  // FEATURE NAVIGATION ALWAYS OPENS THE FEATURE'S HUB (RAZA 2026-11-18: "if not connected, and if we tap
  // anything Trade, Launch, Cross-chain, Pools, Lumos, it should always bring to the hub page for that
  // feature. Thats where the user will select the network"). Each fork bakes its own network into its
  // menus at build time -- XRPL pages pointed every nav link at /<feature>/xrpl, NEAR's bar and menu at
  // /<feature>/near, and _mobnavlaunch.js pins Stellar's Launch tab to /launchpad/stellar -- so a
  // signed-out visitor on any network page was taken past the network choice. Fixed HERE, on the way
  // out, because every page of every network passes through this one place and a fork rebuild cannot
  // undo it. A CONNECTED wallet loses nothing: the hub forwards it to its own network's page.
  //
  // ONLY the four navigation areas: the phone bar (.nb-bar), the phone menu (.menu-links), the desktop
  // side menu (a.nx-item) and the footer (.site-footer). Links in page content -- the hub's own network
  // cards above all -- keep their network. Exact /<feature>/<network> only: deeper links (a pool, an
  // asset) are content, not navigation. No backslashes here: this is inside a template literal.
  // footer a[href] too: the DESKTOP footer is a plain <footer> with no class (the phone one is .site-footer).
  rw = rw.on('.nb-bar a[href], .menu-links a[href], a.nx-item[href], .site-footer a[href], footer a[href]', {
    element(el) {
      const parts = String(el.getAttribute('href') || '').split('?')[0].split('/');
      if (parts.length === 4 && parts[3] === '') parts.pop();
      if (parts.length !== 3 || parts[0] !== '') return;
      const FEATURE = { trade: 1, pools: 1, bridge: 1, launchpad: 1, lumos: 1, rewards: 1 };
      const NETWORK = { stellar: 1, xrpl: 1, near: 1, arc: 1, hedera: 1 };
      if (FEATURE[parts[1]] === 1 && NETWORK[parts[2]] === 1) el.setAttribute('href', '/' + parts[1]);
    }
  });
  // THE BRIDGE'S "Connected" TAG IS A FACT, NOT DECORATION (RAZA 2026-11-18: "im not connected but it shows
  // connected tag. also check for other networks"). The design ships the source-network box with a fixed
  // <span class="st">Connected</span>, and every network's bridge page inherited it, so a signed-out
  // visitor was told their wallet was connected. On /bridge/<network> the tag is hidden by default and
  // shown only while a wallet ON THAT NETWORK is stored -- network read the way the hub gate reads it
  // (lumos.network, else the address shape). Re-checked every second, so connecting or disconnecting
  // without a reload updates it. No backslashes here: this is inside a template literal.
  {
    const bp = String(canonPath || '').split('/');
    const BRIDGE_NETS = { stellar: 1, xrpl: 1, near: 1, arc: 1, hedera: 1 };
    if (bp[1] === 'bridge' && BRIDGE_NETS[bp[2]] === 1) {
      const css = '<style id="lx-bridge-conn-css">html:not(.lx-src-on) .br-netbox .br-netchip .st{display:none!important}</style>';
      const js = '<script id="lx-bridge-conn">(function(){var net=' + JSON.stringify(bp[2]) + ';'
        + 'function upd(){var a="",n="";try{a=localStorage.getItem("lumos.address")||"";n=(localStorage.getItem("lumos.network")||"").toLowerCase();}catch(_){}'
        + 'if(n!=="xrpl"&&n!=="stellar"&&n!=="near"&&n!=="arc"&&n!=="hedera"){var c=a.charAt(0);n=!a?"":(c==="r"?"xrpl":((c==="G"&&a.length===56)?"stellar":"near"));}'
        + 'document.documentElement.classList.toggle("lx-src-on",!!a&&n===net);}'
        + 'upd();setInterval(upd,1000);window.addEventListener("storage",upd);})();</scr' + 'ipt>';
      rw = rw.on('head', { element(el) { el.append(css + js, { html: true }); } });
    }
  }
  // "VIEW FULL HOLDER LIST" OPENS OUR OWN HOLDERS TAB (RAZA 2026-11-18: "should connect with Trade asset (lumos) -->
  // Holders tab. On all 3 networks"). The design shipped href="#" (Stellar, XRPL) or NearBlocks (NEAR); now every
  // /lumos/<network> page links to that network's LUMOS asset page with ?tab=holders, and every asset page opens
  // the tab its ?tab= names. The opener clicks the tab the page already has (a real click, so the page's own
  // loader runs), re-asserts it for ~9s in case a late init flips back to the default, stops the moment the
  // visitor touches anything, and scrolls the tab bar into view once. No backslashes: template literal.
  {
    const tp = String(canonPath || '').split('/');
    const LUMOS_ASSET = { stellar: 'LUMOS-GB5T2EQC2VDG2XEYQ5C2CQJ2SCB5RFPPWALUU2GQ3R5HUEGOZST55B6S', xrpl: 'LUMOS-rsPqeamjpr3Bxu4LhtCgvJEAQusYRRg6Ha', near: 'lumos.lumoscore.near' };
    if (tp.length === 3 && tp[1] === 'lumos' && LUMOS_ASSET[tp[2]]) {
      const to = '/trade/' + tp[2] + '/' + LUMOS_ASSET[tp[2]] + '?tab=holders';
      rw = rw.on('.h-foot a', { element(el) { el.setAttribute('href', to); el.removeAttribute('target'); el.removeAttribute('rel'); } });
    }
    const TAB_NETS = { stellar: 1, xrpl: 1, near: 1 };
    if (tp.length === 4 && tp[1] === 'trade' && TAB_NETS[tp[2]] === 1 && tp[3]) {
      const js = '<script id="lx-tabparam">(function(){var w="";try{w=new URLSearchParams(location.search).get("tab")||"";}catch(_){}'
        + 'if(w!=="holders"&&w!=="pools"&&w!=="exchanges")return;var user=false,done=false,n=0;'
        + '["pointerdown","touchstart","keydown","wheel"].forEach(function(e){window.addEventListener(e,function(){user=true;},{capture:true,passive:true});});'
        + 'function tick(){if(user)return;var t=[].slice.call(document.querySelectorAll("[data-tab="+JSON.stringify(w)+"]")).filter(function(x){return x.offsetParent;})[0];'
        + 'if(t){if(!t.classList.contains("active"))t.click();if(!done){done=true;try{(t.closest(".tabs-bar")||t).scrollIntoView({block:"start"});window.scrollBy(0,-90);}catch(_){}}}'
        + 'if(++n<30)setTimeout(tick,300);}'
        + 'if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",tick);else tick();})();</scr' + 'ipt>';
      rw = rw.on('head', { element(el) { el.append(js, { html: true }); } });
    }
  }
  // GUARDED ON THE VALUE, NOT ON seo EXISTING.
  //
  // These two rewrite the page's OWN title and description, so an seo object carrying empty strings
  // does not leave them alone -- it BLANKS them. That is what the general-card fallback did the
  // moment it was added: it builds an seo object for every route that previously had none, purely to
  // carry an image, and every one of those pages started serving <title></title> and an empty
  // description while still saying index,follow. Measured on /rewards/stellar and /lumos/stellar,
  // which had real titles an hour earlier.
  //
  // Checking the value means a card-only seo cannot touch the wording, and it also protects any
  // branch that ever computes an empty one.
  if (seo){
    // The image-only routes are the ones with no wording of their own in the seo table, so they are
    // exactly the ones whose title and description have to come out of the page itself.
    if (seo.imageOnly) {
      const fill = new OgTextFill();
      rw = rw.on('title', fill.titleHandler())
             .on('meta[name="description"]', fill.descHandler())
             .on('head', fill.headHandler());
    }
    if (seo.title) rw = rw.on('title', new TitleSetter(seo.title));
    if (seo.desc) rw = rw.on('meta[name="description"]', {
      element(el){ el.setAttribute('content', seo.desc); },
    });
  }

  // ---- the hub and the network page stop being the same document --------------------------------
  //
  // See the note on HUB_SEO. Until this ran, /trade and /trade/stellar differed by their <title> and
  // nothing else, so only one of them could ever be indexed.
  //
  // A HUB serves the chooser and drops the network app. A NETWORK PAGE serves the app and drops the
  // chooser. Both were already true on screen; neither was true in the bytes.
  if (want && want.kind === 'hub' && HUB_SEO[want.id]) {
    const hub = HUB_SEO[want.id];
    // BOTH HOSTS, because the phone builds of /pools and /lumos wrap their content in a
    // div.container where the desktop ones use main.page -- which is why those two hubs served TWO
    // h1 elements to a phone, the chooser's and the network page's, until this was added. The
    // stylesheet has always named .page, main and .container together for the same reason.
    rw = rw.on('html', new ClassAdder('lx-lp-on'))
           .on('main.page > *', new KeepOnly(['lx-lp', 'crumb']))
           .on('div.container > *', new KeepOnly(['lx-lp', 'crumb']));
    // The three the stylesheet has to name separately because they sit OUTSIDE every content
    // wrapper -- the launchpad cost bar is position:fixed at body level and the phone stepper is
    // nested inside .crumb. Both were found on 2026-10-26 by RAZA looking at the hub signed out.
    rw = rw.on('.summary-fixed', new Dropper())
           .on('#summaryFixed', new Dropper())
           .on('.steps-mobile', new Dropper())
           .on('.step-bar', new Dropper());   // phone launchpad: the emptied stepper bar (sweep 2026-11-24)
    // THE PHONE BAR'S LAUNCH TAB GOES TO THE LAUNCHPAD HUB HERE (RAZA 2026-11-17, signed out on /trade:
    // tapping Launch opened the Stellar launchpad, not the hub). _mobnavlaunch.js pins that tab to
    // /launchpad/stellar on every Stellar page -- right on a network page (RAZA 2026-11-16: "make stellar
    // and xrpl go straight to their own launchpad"), wrong on a hub, which is served from those same
    // Stellar pages and has no network yet. So only a hub response is rewritten; network pages keep the pin.
    rw = rw.on('a.nb-tab[data-id="launch"]', { element(el){ el.setAttribute('href', '/launchpad'); } });
    // The SAME CLASS OF MISS, found on 2026-10-27 by diffing the hub text against its network page:
    // these two explainers are modal overlays at body level, so neither strip above reached them, and
    // the /trade hub was serving 220 words of "How the Stellar DEX works" -- a single chain's prose on
    // the page that exists to choose between chains, which held the hub at 78% shared text with
    // /trade/stellar. Only these two are dropped. They are pure content, their wiring is guarded with
    // if (!btn || !modal) return, and the button that opens each one lives in the page body the strip
    // above has already removed, so the handler was dead on a hub either way. The wallet and pool FORM
    // overlays are deliberately left in place: they are read by id from layers this file does not own.
    rw = rw.on('#hiwModal', new Dropper())
           .on('#ammHiwModal', new Dropper());
    // One h1 per page, and on a hub it is the chooser's own heading. The shipped markup makes it an
    // h2 because the same file also carries the network page, whose h1 this branch has just removed.
    if (hub.h1) {
      rw = rw.on('.lx-lp-head', new HtmlSetter(
        '<h1 class="lx-lp-h">' + hub.h1 + '</h1><p class="lx-lp-sub">' + hub.intro + '</p>'));
    }
  }
  else if (want && want.kind === 'net' && NET_SEO[want.id]) {
    const net = NET_SEO[want.id];
    const sel = NET_SEL[want.section];
    rw = rw.on('section.lx-lp', new Dropper());
    if (sel && net.h1) for (let i = 0; i < sel.h1.length; i++) rw = rw.on(sel.h1[i], new HtmlSetter(net.h1));
    if (sel && net.intro) for (let i = 0; i < sel.sub.length; i++) rw = rw.on(sel.sub[i], new HtmlSetter(net.intro));
  }
  // The asset identity block ships as the design's USDC sample. Fill it with what this page is
  // actually about, so a crawler that never runs the page's JavaScript reads the right asset.
  // GATED ON THE ROUTE, NOT ON THE FACTS. assetFacts() depends on stellar.expert, and when that
  // subrequest comes back empty the block used to be skipped entirely -- leaving the design's USDC
  // sample in place, so the page told a non-rendering crawler it was USD Coin. Measured 2026-08-31:
  // every asset page served that way to GPTBot and ClaudeBot while answering correctly to Googlebot
  // and to browsers, which is the worst possible audience to get it wrong for.
  //
  // The code and the issuer are in the URL and need no upstream, so the identity is always corrected
  // and only the enrichment is conditional. A missing price is a missing line; it is never another
  // asset's name.
  if (want && want.kind === 'asset'){
    const f = seo && seo.facts ? seo.facts : null;
    const code = (f && f.code) || want.id.split('-')[0];
    const bits = [];
    if (f && f.price) bits.push('Price ' + fmtUsd(f.price));
    if (f && f.trustlines) bits.push(f.trustlines.toLocaleString('en-US') + ' trustlines');
    // The issuer's own words when they published any; otherwise a factual sentence rather than a
    // borrowed one. Never another asset's copy.
    // THE CHAIN IS NOT ALWAYS STELLAR HERE ANY MORE. This sentence said "is a Stellar asset"
    // unconditionally, which was harmless only while the middleware never reached an XRPL page --
    // it returned at the route gate above. Now that it does, the literal would tell a crawler that
    // every XRP Ledger token is a Stellar one. (What it replaced was worse: the XRPL build serves
    // ONE file for every asset, so without this rewrite each of those pages shipped the design's
    // hardcoded Circle blurb and BERT's page told a crawler it was USD Coin.)
    // Phrased "an asset on <network>" so it can take netName(), the ONE place the two networks are
    // named (assetSeo and the hub titles already read it). "a Stellar asset" would have needed its
    // own ternary, which is how a third spelling of the chain name gets into the codebase.
    const desc = (f && f.desc)
      || (code + ' is an asset on ' + netName(want.chain)
          + (f && f.domain ? ', issued by ' + f.domain : '')
          + '. ' + (bits.length ? bits.join(' \u00b7 ') + '. ' : '')
          + 'Trade it non-custodially on LumosCore from your own wallet.');
    // data-lxdescown MARKS A DESCRIPTION AS OURS, and the client layer leaves a marked one alone.
    //
    // The page does its own SEP-1 walk after load: issuer -> home_domain -> that domain's stellar.toml
    // -> the [[CURRENCIES]] block. For LUMOS the home_domain is lumosdao.io, which still carries the
    // pre-2026-10-10 wording, so the correct text this middleware had just injected was overwritten
    // about five seconds later. Measured in a browser rather than with curl -- curl only ever sees the
    // served HTML, which is why an earlier check of this called it fixed when a reader could plainly
    // see that it was not.
    //
    // The attribute is only set when stellarAssetMeta() actually supplied the words, so it says
    // something true: "this came from the toml LumosCore publishes". Every other asset is unmarked and
    // the client walk behaves exactly as before.
    // READ OFF seo, NOT off a variable from the fetch block. The first version of this referenced
    // mineDesc directly and threw a ReferenceError on every asset page -- a 500, not a wrong
    // description. The two blocks look adjacent in this file but are different scopes: the facts here are
    // re-derived on its own line as seo.facts, which is exactly the clue I talked myself out of when a
    // brace count said the scopes matched. That count was reading braces inside comments.
    const ownDesc = !!(seo && seo.ownDesc);
    rw = rw.on('.asset-name', new TextSetter(code))
           .on('.asset-description', new TextSetter(desc, 'inner', ownDesc ? 'data-lxdescown' : null));
    // THE NUMBERS BELONG IN THE BODY, NOT ONLY IN THE HEAD. NO BACKTICKS IN THIS COMMENT.
    //
    // Measured 2026-10-19 on the live AQUA page as an answer-engine crawler: price and trustline
    // count present in the head, ABSENT from the body. A model quoting the page read 582 words of
    // navigation and an issuer blurb -- not the data the page exists to show.
    //
    // The cause is just above. Those figures live in the FALLBACK description, which is skipped the
    // moment an issuer publishes their own toml text -- and the better-documented the asset, the more
    // certain it was to lose its numbers. The meta description kept them, which is why this looked
    // solved from a head-only check.
    //
    // So they got their own line, built from the same facts and always emitted when any exist. Written
    // as a sentence rather than a stat strip because that is the form a language model restates.
    // Nothing is invented: each clause appears only when its value does, and an asset with no facts
    // at all adds nothing instead of a line of dashes.
    //
    // ---- AND IT IS NO LONGER SHOWN TO READERS (RAZA 2026-10-20: "This is still there") ------------
    //
    // The sentence restates, in prose and under the description, numbers the page already shows as
    // stat cells a few hundred pixels below it. For a person that is duplication with a rounding
    // disagreement built in -- the cells are painted client-side from our own price path while these
    // come per-request from stellar.expert, so the two legitimately differ by a few percent and read
    // as a bug. Removed from the rendered page.
    //
    // NOT HIDDEN, REMOVED. Keeping the paragraph in the DOM behind a visually-hidden rule would serve
    // a crawler text a reader cannot see, which is cloaking -- a far worse outcome for this site's
    // search standing than losing one line of body copy.
    //
    // WHAT THE CRAWLER STILL GETS, measured on production before removing it:
    //     meta description: Price $0.000071 - 1,472 trustlines - issued by <domain>. LUMOS price...
    //     ld+json         : 2 blocks (Organization/WebSite, FAQPage)
    // So the head keeps the price, the trustline count and the issuer domain; it is the BODY prose
    // that goes, which is what the 2026-10-19 measurement above was about. If the body channel is
    // wanted back, the right form is asset-level structured data (an ld+json block carrying price and
    // holder count as declared metadata) rather than restoring this paragraph -- structured data is
    // the sanctioned machine channel and is not duplicated visible text.
    //
    // The clauses are gone with it: nothing else read bodyBits. The meta description is built from the
    // bits array further up, which is a different array and is untouched -- that is why the head keeps
    // the numbers while the body loses them. NO BACKTICKS IN THIS COMMENT: it sits inside the
    // middleware template literal, where one ends the string mid-function.
    // AND THE DESIGN'S APTOS FIGURES COME OUT. NO BACKTICKS IN THIS COMMENT.
    //
    // Found 2026-10-19 while verifying the line above: the AQUA page served a crawler "Price 4.2271 APT
    // $0.916142 · 24h Volume 4.14M APT · Market Cap $222.5M · FDV $232M · Supply 223.9M". Classified by
    // region to be sure it was not CSS or script: THREE occurrences sit in real markup -- the stat row,
    // the chart's price display, and the trade panel's "Market:" line.
    //
    // A browser never shows them: the client paints real values in, and the .lxp mask hides each cell
    // until its own value lands. GPTBot, ClaudeBot and PerplexityBot run none of that, so the numbers
    // they read are another chain's sample data -- and now they sit directly beneath a true sentence we
    // just added, which makes the page MORE quotable, not less.
    //
    // This is the same fault the identity fields were fixed for in August (.asset-name, .asset-description,
    // a.website, all rewritten right here because the design's USDC sample was reaching crawlers). The
    // stat block was simply never included in that sweep.
    //
    // BLANKED, NOT FILLED. We hold price, trustlines and issuer at the edge -- not volume, market cap,
    // FDV or supply -- so filling some and inventing the rest is the one outcome worse than blank. The
    // client overwrites every one of these within a second for a real visitor, and the mask means an
    // empty node looks exactly as it does today.
    //
    // AND BLANKING SUMMONED A LOGO. NO BACKTICKS IN THIS COMMENT.
    //
    // Reported 2026-10-20 on staging: the Price cell came back as a blue sphere with no label. The
    // inherited nxnav healer walks every span/div/i/b and repaints any whose whitespace-stripped
    // textContent is 1-5 characters and that looksLikeIcon -- a border-radius of 4px or more is enough,
    // and these cells are rounded cards. Its place() then wipes the text and paints a background.
    //
    // Before the blanking the cell read Price4.2271APT$0.916142, far over the limit, so it was never a
    // candidate. Removing the numbers left exactly Price -- five characters. The other three cells
    // survived only because their labels are longer: 24hVolume, MarketCap, Supply.
    //
    // The escape is the healer's own first test, isCandidate bailing on any element that already holds
    // an img or svg. One inert zero-size img per cell opts the cell out for good and does not depend on
    // what the label happens to say. data-logoed is NOT an escape from this healer -- only from the
    // separate logo engine -- which is recorded in the notes and was proved the hard way on the XRPL
    // bridge, where the attribute pair was eaten along with the amount input.
    //
    // The client finds these cells by querySelector(".lbl"), so an extra child does not disturb it.
    rw = rw.on('.stat-row .stat-cell', {
      element(el){ el.prepend('<img alt="" aria-hidden="true" style="position:absolute;width:0;height:0;opacity:0;pointer-events:none">', { html: true }); },
    });
    rw = rw.on('.stat-row .stat-cell .val', new TextSetter('', 'inner'))
           .on('.stat-row .stat-cell .sub', new TextSetter('', 'inner'))
           .on('.price-display .big', new TextSetter('', 'inner'))
           .on('.dxa-trade-frow .mono', new TextSetter('', 'inner'));
    // The <p class="lx-assetfacts" data-lxfacts="1"> that used to be inserted here is gone -- see the
    // note above the clause list. It was placed with .after() on .asset-description, which put it
    // directly beneath the Show more toggle, and that is where RAZA was pointing.
    // Always rewritten, even to an empty string: an asset with no home domain was otherwise left
    // showing the design's placeholder, which claims the issuer is circle.com. Blank is honest.
    // Text mode because this anchor also holds the globe icon, which setInnerContent would delete.
    rw = rw.on('a.website', new TextSetter((f && f.domain) || '', 'text'));
  }

  // THE ARTICLE ITSELF, for a crawler that runs no JavaScript.
  //
  // The post page ships an empty shell -- <h1></h1> and <article class="lx-post-body"></article> --
  // and the browser fills both from /lxapi/blog. So what a crawler received was 329 words of nav and
  // footer and not one word of the article, on the exact pages the backlink plan points at. Links to
  // a page whose body is invisible pass their authority to a nav bar.
  //
  // The post is already in hand: the metadata above reads it at request time to build the title and
  // description, so this costs no extra work. The client sets the same innerHTML on load, so it
  // overwrites this with identical content -- no duplication, and nothing visibly changes.
  if (want && want.kind === 'blog' && seo && seo.post){
    const p = seo.post;
    if (p.title) rw = rw.on('.lx-post-head h1', new TextSetter(String(p.title)));
    if (p.body) rw = rw.on('.lx-post-body', new HtmlSetter(repairBlogLinks(p.body)));
  }

  // THE BLOG INDEX, likewise. Same shape the client builds, so when its own render lands a moment
  // later it replaces this with an equivalent grid and nothing moves. The cover and the date are left
  // to the client: the cover needs a second lookup, and the date it prints is relative ("today",
  // "3 days ago"), which cannot be computed server-side without going stale in cache.
  if (url.pathname === '/blog' && blogList && blogList.length){
    const cards = blogList.map((p) => '<a class="lx-bp-card" href="/blog/' + esc(p.slug) + '">'
      + '<div class="lx-bp-cover" data-cov="' + esc(p.slug) + '"></div>'
      + '<div class="lx-bp-title">' + esc(p.title || p.slug) + '</div>'
      + '<div class="lx-bp-when"></div></a>').join('');
    rw = rw.on('.lx-bp-grid', new HtmlSetter(cards));
  }

  out = rw.transform(out);
  // Set AGAIN here, and it must match the earlier one: this is the last writer on the response, so a
  // narrower value here silently undoes it. That is exactly what happened — the chain-aware pages went
  // out with "Vary: User-Agent" despite the header being set correctly further up, which would let a
  // shared cache hand one network's dashboard to somebody connected to the other.
  //
  // The xrplPage condition is the same one as the earlier writer, for that same reason: if only one
  // of the two skipped it, this last writer would decide, and which way it went would depend on
  // which line someone edited.
  if (!xrplPage) out.headers.set('Vary', 'User-Agent, Cookie');
  return out;
}
`;
}

function routesJson(){
  // WHICH PATHS REACH THE FUNCTIONS RUNTIME. Anything not included here is served straight from
  // static storage and `functions/_middleware.js` never runs for it.
  //
  // This used to enumerate the routes ("/trade/stellar/*", "/lumoscore-*", …) so that only real
  // pages cost an invocation. That silently broke the legacy->clean 301: the app navigates with a
  // RELATIVE url (`location.href="lumoscore-dex-asset.html?asset=…"`), so from /trade/stellar the
  // browser asks for **/trade/lumoscore-dex-asset.html**. The middleware matches on the LAST path
  // segment and would have redirected it — but "/lumoscore-*" only matches at the ROOT, so that
  // path hit no include rule, the middleware never ran, and it fell through to a static 404.
  // Enumerating routes cannot fix this in general: a relative navigation can land the legacy
  // filename under ANY prefix, including ones added later.
  //
  // So: include everything, and exclude what must stay static. `/assets/*` is the only high-volume
  // path and it stays excluded, so images/video/fonts still bypass the runtime and stay free. Every
  // other request is an HTML page view, which was already invoking the middleware anyway.
  // A single "/*" also sidesteps the "Overlapping rules found" failure that used to require careful
  // splat-vs-splat and splat-vs-exact deduping — one rule cannot overlap itself.
  return JSON.stringify({
    version: 1,
    include: ['/*'],
    exclude: ['/assets/*', '/_headers', '/_redirects', '/404.html'],
  }, null, 2) + '\n';
}

function notFoundHtml(isAdmin){
  const home = isAdmin ? 'lumoscore-admin-dashboard.html' : '/';
  return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<meta name="robots" content="noindex">'
    + '<link rel="icon" type="image/png" href="/assets/favicon.png">'
    + '<title>Page not found — LumosCore</title>'
    + '<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;'
    + 'background:#0f111a;color:#e7e9ee;font:16px/1.6 system-ui,-apple-system,Segoe UI,sans-serif;text-align:center}'
    + 'div{padding:32px}h1{font-size:56px;margin:0 0 8px;letter-spacing:-.02em}'
    + 'p{margin:0 0 22px;color:#9aa0ad}a{display:inline-block;padding:11px 20px;border-radius:10px;'
    + 'background:#ea6a2c;color:#fff;text-decoration:none;font-weight:700}</style></head><body>'
    + '<div><h1>404</h1><p>That page doesn’t exist.</p>'
    + '<a href="' + home + '">Back to LumosCore</a></div></body></html>';
}

function adminIndexHtml(){
  return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<meta name="robots" content="noindex,nofollow">'
    + '<link rel="icon" type="image/png" href="/assets/favicon.png">'
    + '<title>LumosCore Admin</title></head><body>'
    + '<script>location.replace("lumoscore-admin-dashboard.html");</scr' + 'ipt>'
    + '<noscript><a href="lumoscore-admin-dashboard.html">LumosCore Admin</a></noscript>'
    + '</body></html>';
}

// THE ADMIN PANEL INHERITS THE PUBLIC FOOTER, AND EVERY LINK IN IT IS DEAD.
// The footer is site chrome: Home, Trade, Pools, Blogs, Support, Terms… 14 root-relative links that
// resolve against whatever origin serves the page. The admin panel is a SEPARATE Cloudflare project
// holding only lumoscore-admin-* pages, and its _routes.json sends only /lxapi/* to the functions
// runtime -- so there is no page at /blog AND no redirect layer to catch the miss. Cloudflare serves
// the static 404.html, which is why the screen read "That page doesn't exist. Back to LumosCore".
//
// RAZA hit this while writing a blog post (2026-11-06): "the page suddenly starts showing 404 while
// i was just trying to create the blog post". The editor is a hidden PANEL on the Blogs page, not a
// route -- so the obvious click while drafting, the footer's own "Blogs", navigated off the admin
// origin and took the unsaved draft with it. 18 of the 29 admin pages ship this footer, so it was
// never a Blogs-only trap.
//
// Same fix as the asset-row link in _admin.js: point them at the real site, absolutely, and open a
// new tab so a stray click can never cost a draft again. Scoped to the <footer> block, so the admin
// panel's own navigation is untouched. Runs AFTER cleanLinks, which is the pass that turns a
// filename into the clean public path in the first place -- fixing it earlier would miss the links
// cleanLinks itself creates.
const PUBLIC_ORIGIN = 'https://lumoscore.com';
function adminFooterLinks(html){
  return html.replace(/<footer\b[\s\S]*?<\/footer>/gi, (block) =>
    block.replace(/<a\b([^>]*?)href="(\/[^"]*)"([^>]*)>/gi, (m, pre, href, post) => {
      // /assets/* is a real file on the admin origin. Everything else is a public-site route.
      if(href.indexOf('/assets/') === 0) return m;
      let add = '';
      if(!/\btarget=/i.test(m)) add += ' target="_blank"';
      if(!/\brel=/i.test(m)) add += ' rel="noopener"';
      return '<a' + pre + 'href="' + PUBLIC_ORIGIN + href + '"' + post + add + '>';
    }));
}

function build(chain, srcDir, outRoot, atRoot, adminOnly){
  const desktop = getContents(read(path.join(srcDir, 'lumoscore-'+chain+'-desktop.html')));
  const mobile  = getContents(read(path.join(srcDir, 'lumoscore-'+chain+'-mobile.html')));
  const all = Object.assign({}, desktop, mobile);
  const files = Object.keys(all).filter(n => ADMIN_RE.test(n) === adminOnly && !isDropped(n));
  const validArray = files.slice(); // filenames shipped in this folder

  // --root: single-version build lands directly in dist/ (no per-chain subfolder), so the
  // landing page sits at the site root. Assets are left in place (extract only writes html).
  const outDir = adminOnly ? ADMIN_OUT : (atRoot ? outRoot : path.join(outRoot, chain));
  fs.mkdirSync(outDir, { recursive: true });

  let written = 0;
  for(const name of files){
    const src  = adminOnly ? stripAuthGate(all[name]) : all[name];
    // the device swap is for the public site's mobile builds; the admin has none, so on a tablet it would only reload
    const built = injectHints(cleanLinks(rootRelative(injectRuntime(injectTokenRegistry(src), validArray))));
    const html = adminOnly ? adminFooterLinks(built) : injectDeviceSwap(built, name);
    fs.writeFileSync(path.join(outDir, name), html, 'utf8');
    written++;
  }
  // an admin build is not a site: no landing redirect, and it opens on the dashboard
  if(adminOnly) fs.writeFileSync(path.join(outDir, 'index.html'), adminIndexHtml(), 'utf8');
  else {
    const landing = all['lumoscore-landing.html'];
    if(!landing) throw new Error('lumoscore-landing.html missing — cannot build the site root');
    // index.html is written HERE rather than in the loop above, so it misses anything the loop injects --
    // which is how the site root, the one page a tablet lands on first, was the only desktop page without
    // the device swap (RAZA: "the landing page is kinda breaking on tablet", 2026-09-21).
    fs.writeFileSync(path.join(outDir, 'index.html'),
      injectDeviceSwap(indexHtml(injectHints(cleanLinks(rootRelative(injectRuntime(injectTokenRegistry(landing), validArray))))), 'index.html'), 'utf8');
  }
  // The admin panel deploys as its OWN Cloudflare project, so it cannot borrow dist/assets the way
  // serve.js lets it locally — without this its favicon and wallet logos 404 in production.
  // Only what the admin build actually references is copied (~470 KB), not the whole 19 MB folder.
  if(adminOnly){
    // 'vendor' holds the self-hosted Stellar libraries. The admin panel signs mainnet transactions
    // too (rewards payouts), so it must NOT be the one origin left loading them off a public CDN.
    // 'fonts' + the launchpad icon map (2026-11-21): every admin page asked for /assets/fonts/*.woff2 and
    // /assets/tokens/launchpad-icons.json and got 404 -- fallback fonts on every page, 14 console errors.
    const need = ['favicon.png', 'wallets', 'vendor', 'fonts', 'tokens/launchpad-icons.json'];
    for(const item of need){
      const src = path.join(outRoot, 'assets', item);
      const dst = path.join(outDir, 'assets', item);
      if(!fs.existsSync(src)) { console.warn('  ! admin asset missing: ' + item); continue; }
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.cpSync(src, dst, { recursive: true });
    }
    // Functions run ONLY on /lxapi/*; every other path serves a static file and costs nothing.
    //
    // ⚠ NO "exclude" HERE. In Cloudflare Pages, exclude ALWAYS takes priority over include, so the
    // previous {include:['/lxapi/*'], exclude:['/*']} cancelled itself out and no Function ever ran on
    // the admin origin -- every /lxapi/ call 404'd. That is why the holder count and the connected-
    // wallet figures came back empty on the deployed admin panel while working everywhere else.
    // Paths outside `include` already fall through to static assets; excluding them as well is not
    // "extra safety", it is the off switch.
    fs.writeFileSync(path.join(outDir, '_routes.json'),
      JSON.stringify({ version: 1, include: ['/lxapi/*'], exclude: [] }, null, 2) + '\n', 'utf8');
  }

  fs.writeFileSync(path.join(outDir, '_headers'), headersFile(adminOnly), 'utf8');
  fs.writeFileSync(path.join(outDir, '404.html'), notFoundHtml(adminOnly), 'utf8');
  // clean URLs are a public-site concern; the admin build keeps its filenames
  if(!adminOnly){
    fs.writeFileSync(path.join(outDir, '_redirects'), redirectsFile(), 'utf8');

    // device resolution at the edge. "/" is the landing page, which _redirects never covers because
    // index.html answers it directly — so it is added here explicitly.
    // 4th field carries the alias flag through to the sitemap and the canonical map. The middleware
    // ignores it for routing -- an alias resolves to its file exactly like any other url.
    const routePairs = [['/', 'index', 'lumoscore-landing-mobile', null]]
      .concat(ROUTES.map(([u, f, flag]) => [u, f.replace(/\.html$/, ''), null, flag || null]));
    const mobileFiles = files
      .filter(n => /-mobile\.html$/.test(n))
      .map(n => n.replace(/\.html$/, ''));

    fs.writeFileSync(path.join(outDir, '_routes.json'), routesJson(), 'utf8');
    const fnDir = path.join(__dirname, '..', 'functions');
    fs.mkdirSync(fnDir, { recursive: true });
    // No chain alternatives in a single-chain build; combine_with_stellar.js fills the table in when it
    // assembles a deployment that serves two.
    fs.writeFileSync(path.join(fnDir, '_middleware.js'), middlewareJs(routePairs, mobileFiles, {}, {}), 'utf8');
    fs.writeFileSync(path.join(fnDir, '_sitemap-routes.js'), sitemapRoutesJs(routePairs), 'utf8');
  }

  // a stale admin page left over from an earlier build would still be served, so sweep the public dir
  let purged = 0;
  if(!adminOnly){
    for(const f of fs.readdirSync(outDir)){
      if(ADMIN_RE.test(f)){ fs.unlinkSync(path.join(outDir, f)); purged++; }
    }
  }
  return { chain, total: written, purged, dir: outDir };
}

const SRC = 'C:/LumosCore';
const OUT = 'C:/LumosCore/dist';
const ADMIN_OUT = 'C:/LumosCore/dist-admin';
const chains = ['aptos','hedera','starknet','vechain','worldchain','stellar','xrpl'];
const argv = process.argv.slice(2).filter(a=>a!=='--root'&&a!=='--admin');
const atRoot = process.argv.includes('--root');
const adminOnly = process.argv.includes('--admin');
const target = argv[0];
const list = target ? [target] : chains;
if(atRoot && list.length>1){ console.error('--root builds a single version; pass one chain (e.g. aptos --root)'); process.exit(1); }
if(adminOnly && list.length>1){ console.error('--admin builds one version; pass one chain (e.g. aptos --admin)'); process.exit(1); }
for(const c of list){
  const r = build(c, SRC, OUT, atRoot, adminOnly);
  console.log(r.chain.padEnd(11), 'pages:'+r.total, (r.purged?('purged '+r.purged+' stale admin page(s)  '):''), '->', r.dir);

  // The browser card kit travels with EVERY build, public or admin.
  //
  // The launchpad and the admin panel both load /assets/js/lx-ogkit.js on demand to draw a card the
  // moment an asset is minted or curated. Emitting it only from _ogsection.js meant an admin-only
  // build shipped the hook without the scripts it loads -- a 404 at exactly the moment it matters,
  // and silent, because the publish is deliberately fire-and-forget. Doing it here ties the kit to
  // the build that serves it instead of to a card script someone may not have run.
  // The cross-network search module the middleware loads on every page (see _tools/lx-xsearch.browser.js).
  try {
    fs.mkdirSync(path.join(outRoot, 'assets', 'js'), { recursive: true });
    fs.copyFileSync(path.join(__dirname, 'lx-xsearch.browser.js'), path.join(outRoot, 'assets', 'js', 'lx-xsearch.js'));
    fs.copyFileSync(path.join(__dirname, 'lx-earnings.browser.js'), path.join(outRoot, 'assets', 'js', 'lx-earnings.js'));
    fs.copyFileSync(path.join(__dirname, 'lx-recentmints.browser.js'), path.join(outRoot, 'assets', 'js', 'lx-recentmints.js'));
  } catch (e) { console.error('            lx-xsearch.js NOT emitted: ' + e.message); }
  try {
    const emitted = require('./_ogkit.js').emitBrowser();
    if (emitted.length) console.log('            card kit:', emitted.join(' '));
  } catch (e) {
    console.error('            card kit NOT emitted: ' + e.message);
  }
}
if(!adminOnly) console.log('admin pages excluded from the public build \u2014 build them with: node _tools/extract_site.js '+(target||'aptos')+' --admin');
