// Refreshes data.json from the data sources. Run by GitHub Actions every 30 minutes.
//   node scripts/update.mjs            (needs CFBD_API_KEY in the environment for football + men's)
//
// Safety rules:
//  - If a source errors, times out, returns nothing, or returns data that fails validation,
//    that sport keeps its last good data. Other sports still update.
//  - Every game keeps a permanent ID. Games are matched to existing ones by the source's own
//    game ID, then by opponent + nearest date, then by same date, so a moved game keeps its ID
//    (and the picks people made on it).
import { readFile, writeFile, rename, appendFile } from 'node:fs/promises';
import { centralToUtc, centralDate } from './tz.mjs';
import { slug } from './seed.mjs';

/* ============================== SETTINGS ============================== */
// adapter: which source refreshes the sport. 'manual' = edit data.json by hand on GitHub.
// everyHours: how often to call the source while games are coming up. From 30 minutes before to
// 4 hours after a game starts it is called every run; with no game in the next 30 days, every 48 hours.
export const SOURCES = {
  football:   { adapter: 'cfbd', team: 'Nebraska', everyHours: 12 },
  mens:       { adapter: 'cbbd', team: 'Nebraska', everyHours: 12 },
  womens:     { adapter: 'manual' },
  volleyball: { adapter: 'manual' },
  baseball:   { adapter: 'manual' },
  softball:   { adapter: 'manual' },
  iwbaseball: { adapter: 'manual' },    // Iowa Western
  niaccbaseball: { adapter: 'manual' }, // NIACC
};
const GAME_WINDOW = { beforeMs: 30 * 60e3, afterMs: 4 * 60 * 60e3 }; // poll every run from 30 min before to 4h after start
const IDLE_HOURS = 48; // no game in the next 30 days
const TIMEOUT_MS = 20000;
/* ===================================================================== */

const startOf = g => Date.parse(g.time || centralToUtc(g.date));

/* ---------- HTTP helper ---------- */
export function makeFetchJson(fetchImpl = globalThis.fetch) {
  return async function fetchJson(url, key) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await fetchImpl(url, { headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' }, signal: ctrl.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).pathname}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  };
}

/* ---------- Adapters: each returns { games: [...normalized], record, source } ---------- */
// Normalized game: { srcId, date, time|null, opp, ha?, site?, note?, tv?, result? }
// Fields left undefined keep whatever data.json already had for a matched game.

function baseGame({ id, prefix, startDate, tbd, home, away, team, neutral, venue }) {
  const isHome = home === team;
  const g = {
    srcId: `${prefix}:${id}`,
    // A "time TBA" game is stored as midnight UTC; converting that to Central would move it to the day before.
    date: tbd ? String(startDate).slice(0, 10) : centralDate(startDate),
    time: tbd ? null : new Date(startDate).toISOString(),
    opp: isHome ? away : home,
  };
  if (!neutral) g.ha = isHome ? 'vs' : 'at';
  else if (venue) g.site = venue;
  return { g, isHome };
}
// TV: merge spellings ("Fox" = "FOX"), drop duplicates.
const TV_CAPS = new Set(['FOX', 'FS1', 'FS2', 'BTN', 'CBS', 'CBSSN', 'NBC', 'ABC', 'ESPN', 'ESPN2', 'ESPNU', 'ESPNEWS', 'SECN', 'ACCN', 'TNT', 'TBS', 'TRUTV', 'CW']);
export function tvJoin(names) {
  const out = [];
  for (const raw of names) {
    const n = String(raw || '').trim();
    if (!n) continue;
    const name = TV_CAPS.has(n.toUpperCase()) ? n.toUpperCase() : n;
    if (!out.some(x => x.toLowerCase() === name.toLowerCase())) out.push(name);
  }
  return out.length ? out.join('/') : undefined;
}
function resultFrom(isHome, homePts, awayPts, extra = {}) {
  if (!Number.isInteger(homePts) || !Number.isInteger(awayPts)) return undefined;
  const us = isHome ? homePts : awayPts, them = isHome ? awayPts : homePts;
  return { wl: us > them ? 'W' : 'L', us, them, ...extra };
}

export const ADAPTERS = {
  // CollegeFootballData.com — https://api.collegefootballdata.com (API v2)
  async cfbd({ cfg, env, fetchJson, now }) {
    const key = env.CFBD_API_KEY;
    if (!key) throw new Error('CFBD_API_KEY is not set (add it as a GitHub Secret)');
    const d = new Date(now);
    const year = d.getUTCMonth() >= 7 ? d.getUTCFullYear() : d.getUTCFullYear() - 1; // Jan bowls belong to last season
    const base = 'https://api.collegefootballdata.com';
    const q = `year=${year}&team=${encodeURIComponent(cfg.team)}`;
    const games = await fetchJson(`${base}/games?${q}&seasonType=both`, key);
    let media = [];
    try { media = await fetchJson(`${base}/games/media?${q}&seasonType=both`, key); } catch { /* TV is optional */ }
    let records = [];
    try { records = await fetchJson(`${base}/records?${q}`, key); } catch { /* fall back to counting */ }
    if (!Array.isArray(games)) throw new Error('games response was not a list');

    const tv = {};
    for (const m of Array.isArray(media) ? media : []) {
      if (!m || m.id == null || !m.outlet) continue;
      if (m.mediaType && !['tv', 'web'].includes(String(m.mediaType).toLowerCase())) continue; // skip radio, mobile, etc.
      (tv[m.id] ||= []).push(m.outlet);
    }
    const out = games.map(x => {
      const { g, isHome } = baseGame({ id: x.id, prefix: 'cfbd', startDate: x.startDate, tbd: x.startTimeTBD, home: x.homeTeam, away: x.awayTeam, team: cfg.team, neutral: x.neutralSite, venue: x.venue });
      if (x.notes) g.note = x.notes;
      if (tv[x.id]) g.tv = tvJoin(tv[x.id]);
      if (x.completed) g.result = resultFrom(isHome, x.homePoints, x.awayPoints);
      return g;
    });
    const r = Array.isArray(records) ? records.find(x => x && x.team === cfg.team) : null;
    let record;
    if (r && r.total && Number.isInteger(r.total.wins)) {
      record = `${r.total.wins}-${r.total.losses}${r.total.ties ? '-' + r.total.ties : ''}`;
      if (r.conferenceGames && Number.isInteger(r.conferenceGames.wins) && r.conference) {
        record += ` (${r.conferenceGames.wins}-${r.conferenceGames.losses} ${r.conference})`;
      }
    }
    return { games: out, record, source: 'CollegeFootballData.com' };
  },

  // CollegeBasketballData.com — https://api.collegebasketballdata.com (men's basketball)
  async cbbd({ cfg, env, fetchJson, now }) {
    const key = env.CFBD_API_KEY || env.CBBD_API_KEY; // one key works for both sites
    if (!key) throw new Error('CFBD_API_KEY is not set (add it as a GitHub Secret)');
    const d = new Date(now);
    const season = d.getUTCMonth() >= 7 ? d.getUTCFullYear() + 1 : d.getUTCFullYear(); // 2026-27 season = 2027
    const base = 'https://api.collegebasketballdata.com';
    const q = `season=${season}&team=${encodeURIComponent(cfg.team)}`;
    const games = await fetchJson(`${base}/games?${q}`, key);
    let media = [];
    try { media = await fetchJson(`${base}/games/media?${q}`, key); } catch { /* TV is optional */ }
    let records = [];
    try { records = await fetchJson(`${base}/records?${q}`, key); } catch { /* fall back to counting */ }
    if (!Array.isArray(games)) throw new Error('games response was not a list');

    const tv = {};
    for (const m of Array.isArray(media) ? media : []) {
      const names = (m && Array.isArray(m.broadcasts) ? m.broadcasts : []).map(b => b && b.broadcastName).filter(Boolean);
      if (m && m.gameId != null && names.length) tv[m.gameId] = tvJoin(names);
    }
    const out = [];
    for (const x of games) {
      if (x.status === 'cancelled') continue;
      const { g, isHome } = baseGame({ id: x.id, prefix: 'cbbd', startDate: x.startDate, tbd: x.startTimeTbd, home: x.homeTeam, away: x.awayTeam, team: cfg.team, neutral: x.neutralSite, venue: x.city || x.venue });
      if (x.status === 'postponed') { g.time = null; g.note = 'Postponed'; }
      else if (x.tournament) g.note = x.tournament;
      if (tv[x.id]) g.tv = tv[x.id];
      if (x.status === 'final') {
        const ot = Array.isArray(x.homePeriodPoints) && x.homePeriodPoints.length > 2;
        g.result = resultFrom(isHome, x.homePoints, x.awayPoints, ot ? { ot: true } : {});
      }
      out.push(g);
    }
    const r = Array.isArray(records) ? records.find(x => x && x.team === cfg.team) : null;
    let record;
    if (r && r.total && Number.isInteger(r.total.wins)) {
      record = `${r.total.wins}-${r.total.losses}`;
      // Add the conference record, e.g. "10-1 (1-1 Big Ten)", the same way football does
      const c = r.conferenceGames;
      if (c && Number.isInteger(c.wins) && Number.isInteger(c.losses) && r.conference) {
        record += ` (${c.wins}-${c.losses} ${r.conference})`;
      }
    }
    return { games: out, record, source: 'CollegeBasketballData.com' };
  },
};

/* ---------- Validation ---------- */
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z'));

export function validateIncoming(games, oldGames, now) {
  if (!Array.isArray(games) || games.length === 0) return 'source returned no games';
  if (games.length > 150) return `source returned ${games.length} games, which is too many`;
  const ids = new Set();
  for (const g of games) {
    const label = `${g && g.date} ${g && g.opp}`;
    if (!g || typeof g.opp !== 'string' || !g.opp.trim() || g.opp.length > 80) return `bad opponent in ${label}`;
    if (!isDate(g.date)) return `bad date in ${label}`;
    if (Math.abs(Date.parse(g.date) - now) > 400 * 86400e3) return `date too far from today in ${label}`;
    if (g.time != null && isNaN(Date.parse(g.time))) return `bad time in ${label}`;
    if (g.end != null && (!isDate(g.end) || g.end < g.date)) return `bad end date in ${label}`;
    if (g.srcId) { if (ids.has(g.srcId)) return `duplicate game ${g.srcId}`; ids.add(g.srcId); }
    if (g.result) {
      const { wl, us, them } = g.result;
      if (wl !== 'W' && wl !== 'L') return `bad result in ${label}`;
      if (us != null || them != null) {
        if (![us, them].every(n => Number.isInteger(n) && n >= 0 && n < 1000)) return `bad score in ${label}`;
        if (us === them) return `tied score in ${label}`;
        if ((us > them) !== (wl === 'W')) return `score and W/L disagree in ${label}`;
      }
    }
  }
  if (oldGames.length >= 5 && games.length < oldGames.length * 0.5) {
    return `source returned ${games.length} games but we had ${oldGames.length}; refusing a big drop`;
  }
  return null;
}

/* ---------- Merge: keep permanent IDs ---------- */
export function mergeGames(oldGames, newGames, prefix) {
  const used = new Set();
  const matchOf = new Map(); // new index -> old game
  const bySrc = new Map(oldGames.filter(g => g.src).map(g => [g.src, g]));
  newGames.forEach((n, i) => {
    const o = n.srcId && bySrc.get(n.srcId);
    if (o && !used.has(o.id)) { matchOf.set(i, o); used.add(o.id); }
  });
  // Same opponent, closest date within 45 days (handles reschedules)
  const pairs = [];
  newGames.forEach((n, i) => {
    if (matchOf.has(i)) return;
    for (const o of oldGames) {
      if (used.has(o.id) || (o.src && n.srcId && o.src.split(':')[0] === n.srcId.split(':')[0])) continue;
      if (slug(o.opp) !== slug(n.opp)) continue;
      const diff = Math.abs(Date.parse(o.date) - Date.parse(n.date));
      if (diff <= 45 * 86400e3) pairs.push({ i, o, diff });
    }
  });
  pairs.sort((a, b) => a.diff - b.diff);
  for (const { i, o } of pairs) if (!matchOf.has(i) && !used.has(o.id)) { matchOf.set(i, o); used.add(o.id); }
  // Same date, different spelling (e.g. "FDU" vs "Fairleigh Dickinson")
  newGames.forEach((n, i) => {
    if (matchOf.has(i)) return;
    const same = oldGames.filter(o => !used.has(o.id) && !o.src && !o.end && o.date === n.date);
    if (same.length === 1) { matchOf.set(i, same[0]); used.add(same[0].id); }
  });

  const taken = new Set(oldGames.map(g => g.id));
  const merged = newGames.map((n, i) => {
    const o = matchOf.get(i);
    const { srcId, ...fields } = n;
    if (o) {
      const g = { ...o };
      for (const [k, v] of Object.entries(fields)) if (v !== undefined && k !== 'opp') g[k] = v;
      if (o.site && o.site !== 'Neutral site') g.site = o.site; // keep a place name we already had
      if (n.time === null) g.time = null;
      if (!n.result && o.result) g.result = o.result; // never lose a known result
      if (srcId) g.src = srcId;
      return g;
    }
    let k = 1;
    while (taken.has(`${prefix}-${slug(n.opp)}-${k}`)) k++;
    const id = `${prefix}-${slug(n.opp)}-${k}`;
    taken.add(id);
    const g = { id, ha: '', ...fields };
    if (srcId) g.src = srcId;
    return g;
  });
  // Old games the source no longer lists: keep finished ones (history), drop unplayed ones.
  const dropped = [];
  for (const o of oldGames) {
    if (used.has(o.id)) continue;
    if (o.result) merged.push(o); else dropped.push(o);
  }
  merged.sort((a, b) => startOf(a) - startOf(b) || a.id.localeCompare(b.id));
  return { games: merged, dropped, matched: used.size };
}

/* ---------- One run ---------- */
function due(sport, cfg, now) {
  const last = Date.parse(sport.updated) || 0;
  const unplayed = sport.games.filter(g => !g.result && !g.end);
  const busy = unplayed.some(g => startOf(g) > now - 6 * 3600e3 && startOf(g) < now + 30 * 86400e3);
  if (sport.source === 'seed' || now - last >= (busy ? cfg.everyHours : IDLE_HOURS) * 3600e3) return true;
  return unplayed.some(g => now >= startOf(g) - GAME_WINDOW.beforeMs && now <= startOf(g) + GAME_WINDOW.afterMs);
}

export async function runUpdate({ data, now = Date.now(), env = process.env, adapters = ADAPTERS, sources = SOURCES, fetchJson = makeFetchJson(), force = false }) {
  const next = structuredClone(data);
  const report = [];
  for (const [key, cfg] of Object.entries(sources)) {
    const sport = next.sports[key];
    if (!sport) { report.push({ key, status: 'skipped', detail: 'not in data.json' }); continue; }
    if (!cfg || cfg.adapter === 'manual') { report.push({ key, status: 'manual', detail: 'edited by hand' }); continue; }
    if (!force && !due(sport, cfg, now)) { report.push({ key, status: 'not due', detail: `checked ${sport.updated}` }); continue; }
    try {
      const adapter = adapters[cfg.adapter];
      if (!adapter) throw new Error(`unknown adapter "${cfg.adapter}"`);
      const got = await adapter({ cfg, env, fetchJson, now });
      const problem = validateIncoming(got && got.games, sport.games, now);
      if (problem) throw new Error(problem);
      if (got.record != null && (typeof got.record !== 'string' || !got.record.trim() || got.record.length > 60)) throw new Error('bad record');
      const prefix = (sport.games[0] && sport.games[0].id.split('-')[0]) || key;
      const { games, dropped, matched } = mergeGames(sport.games, got.games, prefix);
      sport.games = games;
      if (got.record) sport.record = got.record;
      sport.source = got.source;
      sport.updated = new Date(now).toISOString();
      report.push({ key, status: 'updated', detail: `${games.length} games, ${matched} matched to existing IDs${dropped.length ? `, removed ${dropped.map(g => g.id).join(', ')}` : ''}` });
    } catch (e) {
      report.push({ key, status: 'FAILED', detail: `${e.message} — kept last good data from ${sport.updated}` });
    }
  }
  const changed = JSON.stringify(next) !== JSON.stringify(data);
  if (changed) next.generated = new Date(now).toISOString();
  return { data: next, changed, report };
}

/* ---------- Command line ---------- */
async function main() {
  const file = new URL('../data.json', import.meta.url);
  const data = JSON.parse(await readFile(file, 'utf8'));
  const { data: out, changed, report } = await runUpdate({ data, force: process.argv.includes('--force') });
  for (const r of report) {
    const line = `${r.key.padEnd(11)} ${r.status.padEnd(8)} ${r.detail}`;
    console.log(r.status === 'FAILED' ? `::warning title=${r.key} source failed::${line}` : line);
  }
  if (changed) {
    const tmp = new URL('../data.json.tmp', import.meta.url);
    await writeFile(tmp, JSON.stringify(out, null, 2) + '\n');
    JSON.parse(await readFile(tmp, 'utf8')); // make sure what we wrote parses
    await rename(tmp, file);
    console.log('data.json updated');
  } else {
    console.log('No changes');
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY,
      `### Data update\n| Sport | Status | Detail |\n|---|---|---|\n${report.map(r => `| ${r.key} | ${r.status} | ${r.detail.replace(/\|/g, '/')} |`).join('\n')}\n`);
  }
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/update.mjs')) {
  main().catch(e => { console.error(e); process.exit(1); });
}
