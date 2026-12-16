// Run:  node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runUpdate, mergeGames, validateIncoming, ADAPTERS, tvJoin } from '../scripts/update.mjs';
import { buildSeed } from '../scripts/seed.mjs';
import { centralToUtc } from '../scripts/tz.mjs';

const NOW = Date.parse('2026-12-15T12:00:00Z');
const seed = () => buildSeed();
const env = { CFBD_API_KEY: 'test-key' };
const only = (key, adapter) => ({ football: { adapter: 'manual' }, mens: { adapter: 'manual' }, womens: { adapter: 'manual' }, volleyball: { adapter: 'manual' }, baseball: { adapter: 'manual' }, softball: { adapter: 'manual' }, [key]: { adapter, team: 'Nebraska', everyHours: 12 } });

// Turn the men's seed into what a source would send back (with source IDs and full names).
function mensFromSource(data, edit = g => g) {
  return data.sports.mens.games.map((g, i) => edit({
    srcId: `cbbd:${1000 + i}`, date: g.date, time: g.time, opp: g.opp === 'FDU' ? 'Fairleigh Dickinson' : g.opp,
    ha: g.ha || undefined, tv: g.tv, result: g.result,
  }));
}

/* ---------- Page logic (pulled straight out of index.html) ---------- */
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const grab = name => html.match(new RegExp(`function ${name}\\([\\s\\S]*?\\n}`))[0];
const page = new Function(`${grab('parseScore')}\n${grab('validatePair')}\n${grab('scorePick')}\nreturn { parseScore, validatePair, scorePick };`)();

test('scoring: predict 80-70, actual 78-71 = 17 points', () => {
  assert.equal(page.scorePick({ us: 80, them: 70 }, { us: 78, them: 71 }), 17);
  assert.equal(page.scorePick({ us: 80, them: 70 }, { us: 80, them: 70 }), 20);           // perfect
  assert.equal(page.scorePick({ us: 80, them: 70 }, { us: 60, them: 90 }), 0);            // wrong winner, way off
  assert.equal(page.scorePick({ us: 3, them: 1 }, { us: 3, them: 2 }), 19);               // volleyball sets
});

test('score inputs reject blank, negative, tied, non-integer', () => {
  for (const [a, b] of [['', '70'], ['-1', '70'], ['70', '70'], ['70.5', '60'], ['abc', '1'], ['1e2', '3'], ['  ', '2']]) {
    assert.ok(page.validatePair(a, b, 'points').error, `${a}-${b} should be rejected`);
  }
  assert.deepEqual(page.validatePair(' 80 ', '70', 'points'), { us: 80, them: 70 });
  assert.ok(page.validatePair('3', '3', 'sets').error);
  assert.ok(page.validatePair('4', '1', 'sets').error);
  assert.deepEqual(page.validatePair('2', '3', 'sets'), { us: 2, them: 3 });
});

/* ---------- Seed ---------- */
test('seed: every game has a unique permanent ID and times convert to Central correctly', () => {
  const d = seed();
  const ids = Object.values(d.sports).flatMap(s => s.games.map(g => g.id));
  assert.equal(new Set(ids).size, ids.length);
  const sb = d.sports.softball.games;
  assert.equal(sb.find(g => g.date === '2027-03-13').time, '2027-03-13T19:00:00.000Z'); // 1 PM CST (UTC-6)
  assert.equal(sb.find(g => g.date === '2027-03-14').time, '2027-03-14T17:00:00.000Z'); // noon CDT (UTC-5), DST starts Mar 14
  assert.equal(centralToUtc('2026-12-31', '11:00'), '2026-12-31T17:00:00.000Z');
  assert.equal(d.sports.baseball.games.filter(g => g.end).length, 14);
  assert.equal(d.sports.mens.games.find(g => g.date === '2027-02-06').time, null);       // TBA
});

/* ---------- Failed / empty / bad sources keep the last good data ---------- */
test('failed source: sport keeps last good data, others still update', async () => {
  const data = seed();
  const { data: out, report, changed } = await runUpdate({
    data, now: NOW, env, force: true,
    sources: { ...only('mens', 'boom'), football: { adapter: 'good', team: 'Nebraska', everyHours: 12 } },
    adapters: {
      boom: async () => { throw new Error('HTTP 503 from /games'); },
      good: async () => ({ games: data.sports.football.games.map((g, i) => ({ srcId: `cfbd:${i}`, date: g.date, time: g.time, opp: g.opp, result: g.result })), record: '7-5 (4-5 Big Ten)', source: 'Test' }),
    },
  });
  assert.deepEqual(out.sports.mens, data.sports.mens);
  assert.match(report.find(r => r.key === 'mens').status, /FAILED/);
  assert.match(report.find(r => r.key === 'mens').detail, /503.*kept last good data/);
  assert.equal(report.find(r => r.key === 'football').status, 'updated');
  assert.ok(changed);
});

test('missing API key counts as a failed source', async () => {
  const data = seed();
  const { data: out, report } = await runUpdate({ data, now: NOW, env: {}, force: true, sources: only('mens', 'cbbd') });
  assert.deepEqual(out, data);
  assert.match(report.find(r => r.key === 'mens').detail, /CFBD_API_KEY is not set/);
});

test('empty, shrunken, or invalid source data is rejected', async () => {
  const data = seed();
  const cases = {
    empty: [],
    shrunk: mensFromSource(data).slice(0, 5),
    tie: mensFromSource(data, g => g.date === '2026-12-12' ? { ...g, result: { wl: 'W', us: 80, them: 80 } } : g),
    badDate: mensFromSource(data, g => g.date === '2026-12-17' ? { ...g, date: '2026-13-45' } : g),
    noOpponent: mensFromSource(data, g => g.date === '2026-12-17' ? { ...g, opp: '' } : g),
  };
  for (const [name, games] of Object.entries(cases)) {
    const { data: out, report } = await runUpdate({ data, now: NOW, env, force: true, sources: only('mens', 'x'), adapters: { x: async () => ({ games, source: 'Test' }) } });
    assert.deepEqual(out, data, name);
    assert.equal(report.find(r => r.key === 'mens').status, 'FAILED', name);
  }
});

/* ---------- Rescheduled game keeps its ID ---------- */
test('rescheduled game keeps its permanent ID (first update and later updates)', async () => {
  const data = seed();
  // First run from the seed: Iowa home game moves from Jan 16 7 PM to Jan 18 8 PM, new TV.
  const moved = mensFromSource(data, g => g.opp === 'Iowa' && g.date === '2027-01-16'
    ? { ...g, date: '2027-01-18', time: centralToUtc('2027-01-18', '20:00'), tv: 'FS1' } : g);
  const r1 = await runUpdate({ data, now: NOW, env, force: true, sources: only('mens', 'x'), adapters: { x: async () => ({ games: moved, record: '10-1', source: 'Test' }) } });
  const games1 = r1.data.sports.mens.games;
  const iowa1 = games1.find(g => g.id === 'mbb27-iowa-1');
  assert.equal(iowa1.date, '2027-01-18');
  assert.equal(iowa1.time, '2027-01-19T02:00:00.000Z');
  assert.equal(iowa1.tv, 'FS1');
  assert.equal(games1.find(g => g.id === 'mbb27-iowa-2').date, '2027-01-30');          // the other Iowa game is untouched
  assert.equal(games1.length, data.sports.mens.games.length);                            // no duplicates
  assert.deepEqual(games1.map(g => g.id).sort(), data.sports.mens.games.map(g => g.id).sort()); // every ID survived
  assert.equal(games1.find(g => g.id === 'mbb27-fdu-1').opp, 'FDU');                     // name spelled differently still matched

  // Second run: the game moves again AND becomes "time TBA"; matched by the source's own game ID.
  const again = moved.map(g => g.srcId === iowa1.src ? { ...g, date: '2027-02-01', time: null } : g);
  const r2 = await runUpdate({ data: r1.data, now: NOW, env, force: true, sources: only('mens', 'x'), adapters: { x: async () => ({ games: again, record: '10-1', source: 'Test' }) } });
  const iowa2 = r2.data.sports.mens.games.find(g => g.id === 'mbb27-iowa-1');
  assert.equal(iowa2.date, '2027-02-01');
  assert.equal(iowa2.time, null);
});

test('new games get new unique IDs; dropped unplayed games are removed; results are never lost', () => {
  const old = seed().sports.mens.games;
  const incoming = old.filter(g => g.id !== 'mbb27-usc-1').map((g, i) => ({ srcId: `cbbd:${i}`, date: g.date, time: g.time, opp: g.opp }));
  incoming.push({ srcId: 'cbbd:999', date: '2027-03-12', time: null, opp: 'Iowa' });
  const { games, dropped } = mergeGames(old, incoming, 'mbb27');
  assert.ok(games.find(g => g.id === 'mbb27-iowa-3'));
  assert.deepEqual(dropped.map(g => g.id), ['mbb27-usc-1']);
  assert.equal(games.find(g => g.id === 'mbb27-missouri-1').result.us, 83);
});

test('throttle: skips a sport checked recently unless a game is on', async () => {
  const data = seed();
  data.sports.mens.source = 'Test';
  data.sports.mens.updated = new Date(NOW - 2 * 3600e3).toISOString();
  let calls = 0;
  const adapters = { x: async () => { calls++; return { games: mensFromSource(data), source: 'Test' }; } };
  const r = await runUpdate({ data, now: NOW, env, sources: only('mens', 'x'), adapters });
  assert.equal(r.report.find(x => x.key === 'mens').status, 'not due');
  const gameNight = Date.parse('2026-12-18T01:30:00Z'); // 30 min after Mount St. Mary's tip-off
  data.sports.mens.updated = new Date(gameNight - 3600e3).toISOString();
  await runUpdate({ data, now: gameNight, env, sources: only('mens', 'x'), adapters });
  assert.equal(calls, 1);
});

/* ---------- Adapters map the API fields correctly (fake API responses) ---------- */
function fakeFetch(routes) {
  return async url => {
    const path = new URL(url).pathname;
    if (!(path in routes)) throw new Error('HTTP 404 from ' + path);
    return routes[path];
  };
}

test('CFBD adapter: games, TV, record', async () => {
  const fetchJson = fakeFetch({
    '/games': [
      { id: 1, startDate: '2026-09-05T23:30:00.000Z', startTimeTBD: false, completed: true, neutralSite: false, homeTeam: 'Nebraska', homePoints: 49, awayTeam: 'Ohio', awayPoints: 21, venue: 'Memorial Stadium' },
      { id: 2, startDate: '2026-12-31T17:00:00.000Z', startTimeTBD: false, completed: false, neutralSite: true, homeTeam: 'Florida', awayTeam: 'Nebraska', venue: 'Raymond James Stadium', notes: 'ReliaQuest Bowl' },
    ],
    '/games/media': [{ id: 2, outlet: 'ESPN', mediaType: 'tv' }, { id: 2, outlet: 'Espn', mediaType: 'tv' }, { id: 2, outlet: 'ERADM', mediaType: 'radio' }],
    '/records': [{ team: 'Nebraska', conference: 'Big Ten', total: { wins: 7, losses: 5, ties: 0 }, conferenceGames: { wins: 4, losses: 5, ties: 0 } }],
  });
  const got = await ADAPTERS.cfbd({ cfg: { team: 'Nebraska' }, env, fetchJson, now: NOW });
  assert.equal(got.record, '7-5 (4-5 Big Ten)');
  assert.deepEqual(got.games[0], { srcId: 'cfbd:1', date: '2026-09-05', time: '2026-09-05T23:30:00.000Z', opp: 'Ohio', ha: 'vs', result: { wl: 'W', us: 49, them: 21 } });
  assert.equal(got.games[1].opp, 'Florida');
  assert.equal(got.games[1].ha, undefined);   // neutral: keeps the "vs" from data.json when matched
  assert.equal(got.games[1].tv, 'ESPN');
  assert.equal(got.games[1].note, 'ReliaQuest Bowl');
  assert.equal(validateIncoming(got.games, [], NOW), null);
});

test('CBBD adapter: status, TBA, overtime, postponed, cancelled, TV', async () => {
  const fetchJson = fakeFetch({
    '/games': [
      { id: 10, startDate: '2026-12-13T00:00:00.000Z', startTimeTbd: false, status: 'final', neutralSite: true, homeTeam: 'Missouri', homePoints: 75, awayTeam: 'Nebraska', awayPoints: 83, homePeriodPoints: [30, 35, 10], city: 'Kansas City' },
      { id: 11, startDate: '2027-02-06T18:00:00.000Z', startTimeTbd: true, status: 'scheduled', neutralSite: false, homeTeam: 'Nebraska', awayTeam: 'Indiana' },
      { id: 12, startDate: '2027-02-09T23:30:00.000Z', startTimeTbd: false, status: 'postponed', neutralSite: false, homeTeam: 'Maryland', awayTeam: 'Nebraska' },
      { id: 13, startDate: '2027-02-10T23:30:00.000Z', startTimeTbd: false, status: 'cancelled', neutralSite: false, homeTeam: 'Nebraska', awayTeam: 'Nobody' },
    ],
    '/games/media': [{ gameId: 11, broadcasts: [{ broadcastName: 'FOX', broadcastType: 'TV' }] }],
  });
  const got = await ADAPTERS.cbbd({ cfg: { team: 'Nebraska' }, env, fetchJson, now: NOW });
  assert.equal(got.games.length, 3);
  assert.deepEqual(got.games[0].result, { wl: 'W', us: 83, them: 75, ot: true });
  assert.equal(got.games[0].site, 'Kansas City');
  assert.equal(got.games[1].time, null);
  assert.equal(got.games[1].tv, 'FOX');
  assert.equal(got.games[2].note, 'Postponed');
  assert.equal(got.record, undefined); // /records missing -> record left as it was
});

test('TBA games keep their calendar date (no shift to the day before)', async () => {
  const fetchJson = fakeFetch({ '/games': [{ id: 20, startDate: '2027-02-06T00:00:00.000Z', startTimeTbd: true, status: 'scheduled', neutralSite: false, homeTeam: 'Nebraska', awayTeam: 'Indiana' }] });
  const got = await ADAPTERS.cbbd({ cfg: { team: 'Nebraska' }, env, fetchJson, now: NOW });
  assert.equal(got.games[0].date, '2027-02-06');
  assert.equal(got.games[0].time, null);
});

test('TV names: spellings merged, duplicates dropped', () => {
  assert.equal(tvJoin(['FOX', 'Fox']), 'FOX');
  assert.equal(tvJoin(['BTN', 'b1g+', 'Peacock', 'peacock']), 'BTN/b1g+/Peacock');
  assert.equal(tvJoin([]), undefined);
});

test('a place name we already had is not replaced by a stadium name', () => {
  const old = [{ id: 'fb26-florida-1', date: '2026-12-31', time: '2026-12-31T17:00:00.000Z', ha: 'vs', opp: 'Florida', site: 'Tampa' },
               { id: 'mbb27-butler-1', date: '2026-11-22', time: null, ha: '', opp: 'Butler', site: 'Neutral site', result: { wl: 'W', us: 76, them: 74 } }];
  const { games } = mergeGames(old, [
    { srcId: 'cfbd:2', date: '2026-12-31', time: '2026-12-31T17:00:00.000Z', opp: 'Florida', site: 'Raymond James Stadium' },
    { srcId: 'cbbd:7', date: '2026-11-22', time: '2026-11-22T17:00:00.000Z', opp: 'Butler', site: 'Chicago' },
  ], 'x');
  assert.equal(games.find(g => g.opp === 'Florida').site, 'Tampa');
  assert.equal(games.find(g => g.opp === 'Butler').site, 'Chicago');
});

/* ---------- The real data.json must be valid before GitHub publishes it ---------- */
test('data.json is valid (blocks publishing a broken hand edit)', () => {
  let d;
  try { d = JSON.parse(readFileSync(new URL('../data.json', import.meta.url), 'utf8')); }
  catch (e) { assert.fail(`data.json is not valid JSON — look for a missing comma or bracket. ${e.message}`); }
  const expected = ['football', 'mens', 'womens', 'volleyball', 'baseball', 'softball', 'iwbaseball', 'niaccbaseball'];
  for (const key of expected) {
    const s = d.sports && d.sports[key];
    assert.ok(s, `sport "${key}" is missing from data.json`);
    assert.ok(Array.isArray(s.games) && s.games.length > 0, `"${key}" has no games`);
    assert.ok(typeof s.record === 'string' && s.record.trim(), `"${key}" has no record`);
    for (const g of s.games) {
      assert.ok(typeof g.id === 'string' && g.id, `a ${key} game has no id`);
      assert.match(g.date, /^\d{4}-\d{2}-\d{2}$/, `${g.id} has a bad date`);
      assert.ok(typeof g.opp === 'string' && g.opp.trim(), `${g.id} has no opponent`);
      if (g.time != null) assert.ok(!isNaN(Date.parse(g.time)), `${g.id} has a bad time`);
    }
  }
  const ids = expected.flatMap(k => d.sports[k].games.map(g => g.id));
  assert.equal(new Set(ids).size, ids.length, 'two games share the same id');
});

test('page: three schools, every sport has a schedule, and addresses go to the right page', () => {
  const d = JSON.parse(readFileSync(new URL('../data.json', import.meta.url), 'utf8'));
  const list = html.match(/schools: (\[[\s\S]*?\n  \])/)[1];
  const { CONFIG, place } = new Function(`const CONFIG = { schools: ${list} };\n${grab('place')}\nreturn { CONFIG, place };`)();
  assert.deepEqual(CONFIG.schools.map(s => s.name), ['Nebraska', 'Iowa Western', 'NIACC']);
  const routes = CONFIG.schools.flatMap(s => [s.route, ...s.sports.map(x => x.route)]);
  assert.equal(new Set(routes).size, routes.length, 'two pages share an address');
  const keys = CONFIG.schools.flatMap(s => s.sports.map(x => x.route));
  assert.deepEqual(keys.slice().sort(), Object.keys(d.sports).sort());
  assert.equal(place('#baseball').school.abbr, 'NU');         // old links still open Nebraska
  assert.equal(place('#iwbaseball').school.abbr, 'IW');
  assert.equal(place('#niaccbaseball').school.abbr, 'NIACC');
  assert.equal(place('#niacc').sport, undefined);             // school page, no sport picked yet
  assert.deepEqual(place('#nonsense'), {});                   // unknown address goes home
});

test('NIACC schedule: 56 games, matching the monthly totals on the school page', () => {
  const games = JSON.parse(readFileSync(new URL('../data.json', import.meta.url), 'utf8')).sports.niaccbaseball.games;
  const count = m => games.filter(g => g.id.startsWith('nib27-') && g.date.startsWith(`2027-${m}`)).length;
  assert.deepEqual(['02', '03', '04', '05'].map(count), [11, 18, 19, 8]);
});

test("CBBD adapter: record includes the Big Ten record", async () => {
  const fetchJson = fakeFetch({
    '/games': [{ id: 30, startDate: '2026-12-18T00:00:00.000Z', startTimeTbd: false, status: 'scheduled', neutralSite: false, homeTeam: 'Nebraska', awayTeam: "Mount St. Mary's" }],
    '/records': [{ team: 'Nebraska', conference: 'Big Ten', total: { games: 11, wins: 10, losses: 1, unresolved: 0 }, conferenceGames: { games: 2, wins: 1, losses: 1, unresolved: 0 } }],
  });
  const got = await ADAPTERS.cbbd({ cfg: { team: 'Nebraska' }, env, fetchJson, now: NOW });
  assert.equal(got.record, '10-1 (1-1 Big Ten)');
});

test('CBBD adapter: no conference data means overall record only', async () => {
  const fetchJson = fakeFetch({
    '/games': [{ id: 31, startDate: '2026-12-18T00:00:00.000Z', startTimeTbd: false, status: 'scheduled', neutralSite: false, homeTeam: 'Nebraska', awayTeam: 'FDU' }],
    '/records': [{ team: 'Nebraska', total: { wins: 10, losses: 1 } }],
  });
  const got = await ADAPTERS.cbbd({ cfg: { team: 'Nebraska' }, env, fetchJson, now: NOW });
  assert.equal(got.record, '10-1');
});
