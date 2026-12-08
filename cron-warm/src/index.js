// Keeps /lxapi/pools warm so no visitor ever pays for a cold build.
//
// WHY THIS IS A SEPARATE WORKER. Cloudflare Pages Functions cannot run cron -- there is no `scheduled`
// handler on Pages, it is a Workers-only feature. So the site itself cannot schedule its own refresh;
// something outside has to poke it. This Worker exists for that one job and nothing else.
//
// It is deliberately dumb: it makes plain public GETs to an endpoint that is already public, reads no
// secret, and can do nothing a visitor refreshing the page could not do.

const SLEEP_MS = 20000;   // one build step is ~40 sequential Horizon pages, ~16s -- don't overlap them
const ROUNDS = 8;         // a full cold build takes 2-3 steps; 8 is headroom, not an expectation
const FRESH_MS = 900000;  // must match RANK_TTL in functions/lxapi/pools.js

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function warm(base, log) {
  for (let i = 0; i < ROUNDS; i++) {
    // The cache-buster is the point: the endpoint answers `public, max-age=120`, so without a varying
    // query the edge would hand us its own cached copy and the Function would never run.
    let d = null;
    try {
      const r = await fetch(base + '/lxapi/pools?per=25&page=1&warm=' + Date.now(),
        { headers: { 'user-agent': 'lumos-pool-warmer' } });
      if (r.ok) d = await r.json();
    } catch (e) { log.push('round ' + i + ': ' + e.message); }

    if (!d) { log.push('round ' + i + ': no response'); await sleep(SLEEP_MS); continue; }
    if (d.warming) { log.push('round ' + i + ': building, ' + (d.scanned || 0) + ' pools scanned'); await sleep(SLEEP_MS); continue; }

    // Served a ranking. If it is fresh we are done; if it is stale this request just kicked off a
    // refresh behind the response, so wait for that step and look again.
    const age = Date.now() - (d.ts || 0);
    if (age < FRESH_MS) { log.push('round ' + i + ': fresh (' + Math.round(age / 1000) + 's old, ' + d.ranked + ' pools)'); return log; }
    log.push('round ' + i + ': stale (' + Math.round(age / 1000) + 's), refresh triggered');
    await sleep(SLEEP_MS);
  }
  log.push('gave up after ' + ROUNDS + ' rounds');
  return log;
}


// HOLDERS (2026-11-28, RAZA: asset holders "taking pathetically long to load"). /lxapi/holders has to read EVERY
// trustline before it can rank them (Horizon will not sort), so a cold asset costs its first visitor ~90s of
// polling (yXLM, 24.5K holders, 5 rounds). Once built, a ranking answers in ~0.1s and is served even when stale
// while a fresh one builds. So once an hour, poke the assets of the top pools: a fresh ranking costs nothing,
// a stale one starts its refresh, a missing one is built here instead of in front of a visitor.
const HOLD_POOLS = 60;    // assets taken from the top 60 pools by TVL (covers the listed tokens)
const HOLD_ROUNDS = 8;    // a cold 25K-holder build is ~5 rounds of ~20s (1 round on Workers Paid)
const HOLD_SEEN = 150;    // + the most recently VISITED assets (/lxapi/holders?seen=1, 2026-11-28 RAZA: "no one's
                          //   going to wait 86s") so a token anyone has opened stays instant for everyone after
const LUMOS = 'LUMOS-GB5T2EQC2VDG2XEYQ5C2CQJ2SCB5RFPPWALUU2GQ3R5HUEGOZST55B6S';

async function warmHolders(base, log) {
  const set = new Set([LUMOS]);
  try {
    const r = await fetch(base + '/lxapi/pools?per=' + HOLD_POOLS + '&page=1&warm=' + Date.now(), { headers: { 'user-agent': 'lumos-pool-warmer' } });
    const d = r.ok ? await r.json() : null;
    for (const p of (d && d.rows) || []) for (const x of [p.a, p.b]) if (x && x.issuer && x.code) set.add(x.code + '-' + x.issuer);
  } catch (e) { log.push('holders: pool list failed: ' + e.message); }
  try {
    const r = await fetch(base + '/lxapi/holders?seen=1&warm=' + Date.now(), { headers: { 'user-agent': 'lumos-pool-warmer' } });
    const d = r.ok ? await r.json() : null;
    for (const a of ((d && d.assets) || []).slice(0, HOLD_SEEN)) set.add(a);
  } catch (e) { log.push('holders: visited list failed: ' + e.message); }
  for (const a of set) {
    let line = 'holders ' + a.split('-')[0] + ': ';
    for (let i = 0; i < HOLD_ROUNDS; i++) {
      let r = null;
      try { r = await fetch(base + '/lxapi/holders?asset=' + encodeURIComponent(a) + '&limit=1&warm=' + Date.now(), { headers: { 'user-agent': 'lumos-pool-warmer' } }); } catch (_) {}
      if (r && r.status === 200) { line += 'ready (' + (r.headers.get('x-lx-holders-age') || '?') + 's old)'; break; }
      const why = r ? (r.headers.get('x-lx-holders') || r.status) : 'no response';
      if (why === 'giant') { line += 'too big, skipped'; break; }
      line += why + ' ';
      if (i === HOLD_ROUNDS - 1) line += '-> gave up';
    }
    log.push(line);
  }
  return log;
}

export default {
  async scheduled(event, env, ctx) {
    // Holders run on their own HOURLY cron (wrangler.toml): an hourly trigger gets a 15-minute wall clock,
    // a sub-hourly one only 30s, and a cold holders build alone can take ~2 minutes.
    if (event.cron === '7 * * * *') { ctx.waitUntil(warmHolders(env.SITE || 'https://lumoscore.com', [])); return; }
    ctx.waitUntil(warm(env.SITE || 'https://lumoscore.com', []));

  },
  // Manual trigger, so the schedule can be proved to work without waiting for it. Reports what it did.
  async fetch(request, env) {
    const base = env.SITE || 'https://lumoscore.com';
    const log = new URL(request.url).searchParams.has('holders') ? await warmHolders(base, []) : await warm(base, []);
    return new Response(log.join('\n') + '\n', { headers: { 'content-type': 'text/plain' } });
  },
};
