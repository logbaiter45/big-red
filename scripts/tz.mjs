// Time zone helpers. All game times are stored in UTC and shown in Central time.
export const TZ = 'America/Chicago';

// How far (ms) the wall clock in `tz` is ahead of UTC at a given instant.
export function tzOffset(instantMs, tz = TZ) {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  const p = Object.fromEntries(f.formatToParts(new Date(instantMs)).map(x => [x.type, x.value]));
  const wall = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return wall - Math.floor(instantMs / 1000) * 1000;
}

// "2027-03-14", "12:00" in Central -> "2027-03-14T17:00:00.000Z"
export function centralToUtc(date, time = '00:00', tz = TZ) {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let utc = guess - tzOffset(guess, tz);
  utc = guess - tzOffset(utc, tz); // second pass handles DST edges
  return new Date(utc).toISOString();
}

// UTC ISO -> "YYYY-MM-DD" calendar date in Central
export function centralDate(iso, tz = TZ) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date(iso));
}
