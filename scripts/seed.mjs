// Builds the starting data.json from the Dec 14, 2026 snapshot, exactly as written.
// Run once:  node scripts/seed.mjs --force   (refuses to overwrite data.json without --force)
import { writeFileSync, existsSync } from 'node:fs';
import { centralToUtc } from './tz.mjs';

const SNAPSHOT_TAKEN = centralToUtc('2026-12-14', '00:00');

export const SPORTS = {
  football:   { name: 'Football',          short: 'Football',   prefix: 'fb26',  resultsYear: 2026, units: 'points' },
  mens:       { name: "Men's Basketball",   short: "Men's BB",   prefix: 'mbb27', resultsYear: 2026, units: 'points' },
  womens:     { name: "Women's Basketball", short: "Women's BB", prefix: 'wbb27', resultsYear: 2026, units: 'points' },
  volleyball: { name: 'Volleyball',         short: 'Volleyball', prefix: 'vb26',  resultsYear: 2026, units: 'sets' },
  baseball:   { name: 'Baseball',           short: 'Baseball',   prefix: 'bsb27', resultsYear: 2026, units: 'runs' },
  softball:   { name: 'Softball',           short: 'Softball',   prefix: 'sb27',  resultsYear: 2026, units: 'runs' },
};

// Snapshot text, copied verbatim. Section key in brackets.
const SNAPSHOT = String.raw`
[football] record: 7-5 (4-5 Big Ten)
Results:
- Sep 5 vs Ohio W 49-21
- Sep 12 vs Bowling Green W 56-7
- Sep 19 vs North Dakota W 34-7
- Sep 26 at Michigan State W 31-13
- Oct 3 vs Maryland W 48-23
- Oct 10 vs Indiana L 17-20
- Oct 17 at Oregon L 14-17
- Oct 31 vs Washington L 10-17
- Nov 6 at Illinois L 13-24
- Nov 14 at Rutgers W 31-0
- Nov 21 vs Ohio State W 31-28
- Nov 27 at Iowa L 7-31
Upcoming:
- 2026-12-31 11:00 vs Florida, ReliaQuest Bowl (Tampa), ESPN

[womens] record: 10-1
Results:
- Nov 2 vs San Jose State W 81-54
- Nov 7 vs Western Illinois W 98-35
- Nov 10 vs North Carolina A&T W 76-35
- Nov 14 Kansas (neutral) W 105-73
- Nov 17 vs Mount St. Mary's W 113-37
- Nov 22 at Creighton W 55-45
- Nov 24 vs UMKC W 100-56
- Dec 1 vs Omaha W 81-38
- Dec 5 at Iowa L 51-77
- Dec 8 vs North Dakota W 81-37
- Dec 12 vs Texas A&M W 88-52
Upcoming:
- 2026-12-20 17:00 California (San Francisco), BTN
- 2026-12-29 19:00 vs Washington, B1G+
- 2027-01-02 19:00 at UCLA, BTN
- 2027-01-05 21:00 at USC, BTN
- 2027-01-10 15:30 vs Michigan State, BTN
- 2027-01-13 18:00 vs Michigan, FS1
- 2027-01-17 TBA vs Ohio State, FOX
- 2027-01-20 19:00 at Northwestern, B1G+
- 2027-01-26 18:00 at Illinois, B1G+
- 2027-01-31 13:00 vs Oregon, BTN
- 2027-02-04 19:30 vs Iowa, Peacock/FOX
- 2027-02-07 11:00 at Purdue, B1G+
- 2027-02-11 19:00 vs Minnesota, BTN
- 2027-02-14 11:00 at Maryland, BTN
- 2027-02-17 19:00 vs Wisconsin, B1G+
- 2027-02-21 14:00 vs Penn State, B1G+
- 2027-02-24 18:00 at Rutgers, B1G+
- 2027-02-27 11:00 at Indiana, BTN

[volleyball] record: 34-1
Results:
- Dec 3 NCAA R1: vs FDU W 3-0
- Dec 4 NCAA R2: vs Miami W 3-0
- Dec 11 Regional semi: vs Texas W
- Dec 13 Regional final: vs Penn State L 2-3

[baseball] record: Season opens Feb 19
Upcoming:
- 2027-02-19 21:00 UC Santa Barbara (Surprise, AZ)
- 2027-02-20 17:30 Oregon State (Surprise, AZ)
- 2027-02-21 21:00 Vanderbilt (Surprise, AZ)
- 2027-02-22 TBA at Grand Canyon
- 2027-02-26 to 2027-02-28 TBA Notre Dame, Air Force, Army (San Antonio)
- 2027-03-04 to 2027-03-07 TBA at Pepperdine, 4 games
- 2027-03-09 TBA vs Kansas State
- 2027-03-12 to 2027-03-14 TBA vs Illinois
- 2027-03-16 to 2027-03-17 TBA vs Wichita State
- 2027-03-19 to 2027-03-21 TBA at Indiana
- 2027-03-23 TBA at Kansas State
- 2027-03-26 to 2027-03-28 TBA vs Oregon
- 2027-03-30 TBA vs Creighton
- 2027-04-02 to 2027-04-04 TBA at Rutgers
- 2027-04-06 TBA vs Kansas
- 2027-04-09 to 2027-04-11 TBA vs Purdue
- 2027-04-13 TBA vs Creighton
- 2027-04-16 to 2027-04-18 TBA at Iowa
- 2027-04-21 TBA vs South Dakota State
- 2027-04-23 to 2027-04-25 TBA at Northwestern
- 2027-04-27 TBA at Kansas
- 2027-04-30 to 2027-05-02 TBA vs Houston Christian
- 2027-05-07 to 2027-05-09 TBA vs Michigan
- 2027-05-11 TBA at Creighton
- 2027-05-14 to 2027-05-16 TBA at Washington
- 2027-05-20 to 2027-05-22 TBA vs Ohio State

[softball] record: Season opens Feb 11
Upcoming:
- 2027-02-11 17:00 Auburn (Clearwater)
- 2027-02-12 12:00 Virginia Tech (Clearwater)
- 2027-02-12 15:00 Tennessee (Clearwater)
- 2027-02-13 12:00 Mississippi State (Clearwater)
- 2027-02-13 15:00 Liberty (Clearwater)
- 2027-02-14 09:00 Bethune-Cookman (Clearwater)
- 2027-02-20 13:00 San Jose State (Stanford)
- 2027-02-20 16:00 at Stanford
- 2027-02-21 12:00 Arkansas (Stanford)
- 2027-02-21 15:00 at Stanford
- 2027-02-22 19:30 at Stanford
- 2027-03-05 16:00 vs Drake
- 2027-03-05 18:30 vs Northern Colorado
- 2027-03-06 16:00 vs South Dakota State
- 2027-03-07 13:30 vs South Dakota State
- 2027-03-07 16:00 vs Drake
- 2027-03-12 18:00 vs Minnesota
- 2027-03-13 13:00 vs Minnesota
- 2027-03-14 12:00 vs Minnesota
- 2027-03-19 18:00 vs Northwestern
- 2027-03-20 13:00 vs Northwestern
- 2027-03-21 12:00 vs Northwestern
- 2027-03-23 TBA at Omaha
- 2027-03-25 TBA at Indiana
- 2027-03-26 TBA at Indiana
- 2027-03-27 TBA at Indiana
- 2027-04-02 18:00 at Iowa
- 2027-04-03 13:00 at Iowa
- 2027-04-04 12:00 at Iowa
- 2027-04-08 18:00 vs UConn
- 2027-04-09 18:00 vs UConn
- 2027-04-10 12:00 vs UConn
- 2027-04-14 18:00 vs Creighton
- 2027-04-16 18:00 vs Ohio State
- 2027-04-17 13:00 vs Ohio State
- 2027-04-18 12:00 vs Ohio State
- 2027-04-23 20:00 at Oregon
- 2027-04-24 17:00 at Oregon
- 2027-04-25 14:00 at Oregon
- 2027-04-30 18:00 vs Purdue
- 2027-05-01 13:00 vs Purdue
- 2027-05-02 12:00 vs Purdue
- 2027-05-07 18:00 at Illinois
- 2027-05-08 13:00 at Illinois
- 2027-05-09 12:00 at Illinois
- 2027-05-12 to 2027-05-16 TBA Big Ten Tournament (Lincoln)

[mens] record: 10-1
Results:
- Nov 2 vs Le Moyne W 106-64
- Nov 7 Providence (neutral) W 67-58
- Nov 11 vs Lindenwood W 94-60
- Nov 15 Boise State (neutral) W 102-75
- Nov 18 vs South Dakota W 73-47
- Nov 22 Butler (neutral) W 76-74
- Nov 25 vs Southern W 101-72
- Dec 2 vs Ohio State L 75-85
- Dec 5 at Creighton W 78-73
- Dec 8 at Penn State W 98-69
- Dec 12 Missouri (neutral) W 83-75 OT
Upcoming:
- 2026-12-17 18:00 vs Mount St. Mary's, BTN
- 2026-12-20 15:00 vs FDU, BTN
- 2026-12-30 13:00 vs New Haven, BTN
- 2027-01-02 14:45 vs Michigan State, CBS
- 2027-01-05 18:00 vs Michigan, Peacock
- 2027-01-10 17:30 at Oregon, BTN
- 2027-01-13 22:00 at Washington, BTN
- 2027-01-16 19:00 vs Iowa, FOX/FS1
- 2027-01-19 20:00 at Illinois, Peacock
- 2027-01-22 20:00 vs UCLA, FS1
- 2027-01-26 17:00 at Purdue, Peacock
- 2027-01-30 16:00 at Iowa, Peacock
- 2027-02-06 TBA vs Indiana, FOX
- 2027-02-09 17:30 at Maryland, FS1
- 2027-02-12 20:30 vs Penn State, FS1
- 2027-02-16 18:00 vs Rutgers, BTN
- 2027-02-20 19:00 at Michigan State, FOX
- 2027-02-23 20:00 vs USC, Peacock
- 2027-02-27 14:00 at Northwestern, FOX
- 2027-03-03 19:30 at Wisconsin, BTN/FOX
- 2027-03-07 18:00 vs Minnesota, FS1
`;

const TV = new Set(['ESPN', 'BTN', 'CBS', 'Peacock', 'FOX', 'FS1', 'B1G+']);
const MONTHS = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };

export const slug = s => s.toLowerCase().replace(/&/g, 'and').replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function parseMatchup(text) {
  const g = {};
  let s = text.trim();
  const round = s.match(/^([^:]+): (.*)$/);
  if (round) { g.note = round[1]; s = round[2]; }
  const ha = s.match(/^(vs|at) (.*)$/);
  g.ha = ha ? ha[1] : '';
  if (ha) s = ha[2];
  const site = s.match(/^(.*?)\s*\(([^)]*)\)$/);
  if (site) { s = site[1]; g.site = site[2] === 'neutral' ? 'Neutral site' : site[2]; }
  const extra = s.match(/^(.*), ([^,]*(?:Bowl|games|Tournament))$/);
  if (extra) { s = extra[1]; g.note = g.note ? `${g.note} · ${extra[2]}` : extra[2]; }
  g.opp = s;
  return g;
}

function parseSection(key, body) {
  const cfg = SPORTS[key];
  const games = [];
  let mode = null;
  for (const raw of body.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (line === 'Results:') { mode = 'r'; continue; }
    if (line === 'Upcoming:') { mode = 'u'; continue; }
    const t = line.replace(/^- /, '');
    if (mode === 'r') {
      const m = t.match(/^([A-Z][a-z]{2}) (\d{1,2}) (.+?) ([WL])(?: (\d+)-(\d+))?( OT)?$/);
      if (!m) throw new Error(`Cannot parse result: ${line}`);
      const date = `${cfg.resultsYear}-${String(MONTHS[m[1]]).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
      const result = { wl: m[4], us: m[5] == null ? null : +m[5], them: m[6] == null ? null : +m[6] };
      if (m[7]) result.ot = true;
      games.push({ date, time: null, ...parseMatchup(m[3]), result });
    } else if (mode === 'u') {
      const m = t.match(/^(\d{4}-\d{2}-\d{2})(?: to (\d{4}-\d{2}-\d{2}))? (TBA|\d{1,2}:\d{2}) (.+)$/);
      if (!m) throw new Error(`Cannot parse upcoming: ${line}`);
      let rest = m[4];
      let tv;
      const parts = rest.split(', ');
      const last = parts[parts.length - 1];
      if (parts.length > 1 && last.split('/').every(n => TV.has(n))) { tv = last; rest = parts.slice(0, -1).join(', '); }
      const g = { date: m[1], time: m[3] === 'TBA' ? null : centralToUtc(m[1], m[3]), ...parseMatchup(rest) };
      if (m[2]) g.end = m[2];
      if (tv) g.tv = tv;
      games.push(g);
    }
  }
  // Permanent IDs: <prefix>-<opponent>-<nth meeting>. Assigned once, never recomputed.
  const seen = {};
  for (const g of games) {
    const s = slug(g.opp);
    seen[s] = (seen[s] || 0) + 1;
    g.id = `${cfg.prefix}-${s}-${seen[s]}`;
  }
  return games.map(({ id, ...rest }) => ({ id, ...rest }));
}

export function buildSeed() {
  const sports = {};
  for (const block of SNAPSHOT.split(/^\[/m).slice(1)) {
    const [, key, record, body] = block.match(/^(\w+)\] record: (.*)\n([\s\S]*)$/);
    const { prefix, resultsYear, ...meta } = SPORTS[key];
    sports[key] = { ...meta, record: record.trim(), updated: SNAPSHOT_TAKEN, source: 'seed', games: parseSection(key, body) };
  }
  return { schema: 1, timezone: 'America/Chicago', generated: SNAPSHOT_TAKEN, sports };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const out = new URL('../data.json', import.meta.url);
  if (existsSync(out) && !process.argv.includes('--force')) {
    console.error('data.json already exists. Use --force to overwrite it with the seed snapshot.');
    process.exit(1);
  }
  writeFileSync(out, JSON.stringify(buildSeed(), null, 2) + '\n');
  console.log('Wrote data.json');
}
