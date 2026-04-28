const DAY_NAMES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;
type DayName = (typeof DAY_NAMES)[number];

interface ParsedRule {
  freq: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  interval: number;
  byday: { pos: number; day: DayName }[];
  bymonth: number[];
  bymonthday: number[];
  bysetpos: number[];
  byhour: number[];
  byminute: number[];
  count: number | null;
  until: Date | null;
  wkst: DayName;
}

function parseRRule(rrule: string): ParsedRule {
  const parts = rrule.split(';');
  const map = new Map<string, string>();
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq >= 0) {
      map.set(part.substring(0, eq).trim(), part.substring(eq + 1).trim());
    }
  }

  const freq = map.get('FREQ') as ParsedRule['freq'];
  const interval = map.has('INTERVAL') ? parseInt(map.get('INTERVAL')!, 10) : 1;
  const wkst = (map.get('WKST') as DayName) || 'MO';

  const byday: { pos: number; day: DayName }[] = [];
  if (map.has('BYDAY')) {
    for (const d of map.get('BYDAY')!.split(',')) {
      const m = d.match(/^(-?\d+)?([A-Z]{2})$/);
      if (m) {
        byday.push({ pos: m[1] ? parseInt(m[1], 10) : 0, day: m[2] as DayName });
      }
    }
  }

  const bymonth = map.has('BYMONTH')
    ? map.get('BYMONTH')!.split(',').map((s) => parseInt(s, 10))
    : [];
  const bymonthday = map.has('BYMONTHDAY')
    ? map.get('BYMONTHDAY')!.split(',').map((s) => parseInt(s, 10))
    : [];
  const bysetpos = map.has('BYSETPOS')
    ? map.get('BYSETPOS')!.split(',').map((s) => parseInt(s, 10))
    : [];
  const byhour = map.has('BYHOUR')
    ? map.get('BYHOUR')!.split(',').map((s) => parseInt(s, 10))
    : [];
  const byminute = map.has('BYMINUTE')
    ? map.get('BYMINUTE')!.split(',').map((s) => parseInt(s, 10))
    : [];

  let count: number | null = null;
  if (map.has('COUNT')) count = parseInt(map.get('COUNT')!, 10);

  let until: Date | null = null;
  if (map.has('UNTIL')) {
    const u = map.get('UNTIL')!;
    until = new Date(
      `${u.substring(0, 4)}-${u.substring(4, 6)}-${u.substring(6, 8)}T${u.substring(9, 11)}:${u.substring(11, 13)}:${u.substring(13, 15)}Z`,
    );
  }

  return { freq, interval, byday, bymonth, bymonthday, bysetpos, byhour, byminute, count, until, wkst };
}

function fmt(d: Date): string {
  const Y = d.getUTCFullYear();
  const M = String(d.getUTCMonth() + 1).padStart(2, '0');
  const D = String(d.getUTCDate()).padStart(2, '0');
  const h = String(d.getUTCHours()).padStart(2, '0');
  const m = String(d.getUTCMinutes()).padStart(2, '0');
  const sec = String(d.getUTCSeconds()).padStart(2, '0');
  return `${Y}-${M}-${D}T${h}:${m}:${sec}Z`;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function dayNameToNum(name: DayName): number {
  return DAY_NAMES.indexOf(name);
}

function nthDayInMonth(year: number, month: number, day: number, n: number): Date | null {
  const dim = daysInMonth(year, month);
  if (n > 0) {
    let count = 0;
    for (let d = 1; d <= dim; d++) {
      if (new Date(Date.UTC(year, month - 1, d)).getUTCDay() === day) {
        count++;
        if (count === n) return new Date(Date.UTC(year, month - 1, d));
      }
    }
    return null;
  } else {
    let count = 0;
    for (let d = dim; d >= 1; d--) {
      if (new Date(Date.UTC(year, month - 1, d)).getUTCDay() === day) {
        count++;
        if (count === -n) return new Date(Date.UTC(year, month - 1, d));
      }
    }
    return null;
  }
}

function resolveMonthDay(year: number, month: number, md: number): number | null {
  const dim = daysInMonth(year, month);
  if (md > 0) {
    return md <= dim ? md : null;
  } else {
    const resolved = dim + md + 1;
    return resolved >= 1 ? resolved : null;
  }
}

function applySetPos<T>(candidates: T[], positions: number[]): T[] {
  if (positions.length === 0) return candidates;
  const result: T[] = [];
  for (const pos of positions) {
    const idx = pos > 0 ? pos - 1 : candidates.length + pos;
    if (idx >= 0 && idx < candidates.length) {
      result.push(candidates[idx]);
    }
  }
  return result;
}

function sortAsc<T>(arr: T[], key: (item: T) => number): T[] {
  return arr.slice().sort((a, b) => key(a) - key(b));
}

export function expand(dtstart: string, rrule: string, n: number): string[] {
  const rule = parseRRule(rrule);
  const ds = new Date(dtstart);
  const dsYear = ds.getUTCFullYear();
  const dsMonth = ds.getUTCMonth() + 1;
  const dsDay = ds.getUTCDate();
  const dsHour = ds.getUTCHours();
  const dsMinute = ds.getUTCMinutes();
  const dsSecond = ds.getUTCSeconds();

  const hours = rule.byhour.length > 0 ? [...rule.byhour].sort((a, b) => a - b) : [dsHour];
  const minutes = rule.byminute.length > 0 ? [...rule.byminute].sort((a, b) => a - b) : [dsMinute];

  const results: string[] = [];
  const maxIter = 10000;

  const isDone = () =>
    (rule.count !== null && results.length >= rule.count) || results.length >= n;

  const pastUntil = (ts: number) => rule.until !== null && ts > rule.until.getTime();

  if (rule.freq === 'DAILY') {
    dailyLoop:
    for (let i = 0; i < maxIter; i++) {
      const dayTs = Date.UTC(dsYear, dsMonth - 1, dsDay) + i * rule.interval * 86400000;
      if (pastUntil(dayTs)) break;
      for (const h of hours) {
        for (const m of minutes) {
          const ts = dayTs + h * 3600000 + m * 60000 + dsSecond * 1000;
          if (pastUntil(ts)) break dailyLoop;
          results.push(fmt(new Date(ts)));
          if (isDone()) break dailyLoop;
        }
      }
    }
    return results;
  }

  if (rule.freq === 'WEEKLY') {
    const byDayNums = rule.byday.map((b) => dayNameToNum(b.day));
    const wkstNum = dayNameToNum(rule.wkst);

    if (byDayNums.length === 0) {
      byDayNums.push(ds.getUTCDay());
    }

    const sortedDays = [...byDayNums].sort((a, b) => ((a - wkstNum + 7) % 7) - ((b - wkstNum + 7) % 7));

    const dsDow = ds.getUTCDay();
    const dsWkstDow = (dsDow - wkstNum + 7) % 7;
    const dsWeekStart = Date.UTC(dsYear, dsMonth - 1, dsDay) - dsWkstDow * 86400000;

    weeklyLoop:
    for (let wi = 0; wi < maxIter; wi++) {
      const weekStart = dsWeekStart + wi * rule.interval * 7 * 86400000;

      for (const dayNum of sortedDays) {
        const dayOffset = (dayNum - wkstNum + 7) % 7;
        const dayTs = weekStart + dayOffset * 86400000;

        for (const h of hours) {
          for (const m of minutes) {
            const ts = dayTs + h * 3600000 + m * 60000 + dsSecond * 1000;
            if (ts < ds.getTime()) continue;
            if (pastUntil(ts)) break weeklyLoop;
            results.push(fmt(new Date(ts)));
            if (isDone()) break weeklyLoop;
          }
        }
      }
    }
    return results;
  }

  if (rule.freq === 'MONTHLY') {
    const months = rule.bymonth.length > 0 ? [...rule.bymonth].sort((a, b) => a - b) : null;

    monthlyLoop:
    for (let mi = 0; mi < maxIter; mi++) {
      let year: number;
      let month: number;
      if (months) {
        year = dsYear + Math.floor(mi / months.length);
        month = months[mi % months.length]!;
      } else {
        const totalMonths = (dsYear * 12 + (dsMonth - 1)) + mi * rule.interval;
        year = Math.floor(totalMonths / 12);
        month = (totalMonths % 12) + 1;
      }

      let candidates: number[] = [];

      if (rule.byday.length > 0) {
        for (const bd of rule.byday) {
          const dayNum = dayNameToNum(bd.day);
          if (bd.pos !== 0) {
            const d = nthDayInMonth(year, month, dayNum, bd.pos);
            if (d) candidates.push(d.getUTCDate());
          } else {
            const dim = daysInMonth(year, month);
            for (let d = 1; d <= dim; d++) {
              if (new Date(Date.UTC(year, month - 1, d)).getUTCDay() === dayNum) {
                candidates.push(d);
              }
            }
          }
        }
        candidates = sortAsc([...new Set(candidates)], (d) => d);
      } else if (rule.bymonthday.length > 0) {
        for (const md of rule.bymonthday) {
          const resolved = resolveMonthDay(year, month, md);
          if (resolved !== null) candidates.push(resolved);
        }
        candidates = sortAsc([...new Set(candidates)], (d) => d);
      } else {
        const dim = daysInMonth(year, month);
        if (dsDay > dim) continue;
        candidates = [dsDay];
      }

      if (rule.bysetpos.length > 0) {
        candidates = applySetPos(candidates, rule.bysetpos);
      }

      for (const day of candidates) {
        const dayTs = Date.UTC(year, month - 1, day);
        for (const h of hours) {
          for (const m of minutes) {
            const ts = dayTs + h * 3600000 + m * 60000 + dsSecond * 1000;
            if (ts < ds.getTime()) continue;
            if (pastUntil(ts)) break monthlyLoop;
            results.push(fmt(new Date(ts)));
            if (isDone()) break monthlyLoop;
          }
        }
      }
    }
    return results;
  }

  if (rule.freq === 'YEARLY') {
    const months = rule.bymonth.length > 0 ? [...rule.bymonth].sort((a, b) => a - b) : [dsMonth];

    yearlyLoop:
    for (let yi = 0; yi < maxIter; yi++) {
      const year = dsYear + yi * rule.interval;

      for (const month of months) {
        let candidates: number[] = [];

        if (rule.byday.length > 0) {
          for (const bd of rule.byday) {
            const dayNum = dayNameToNum(bd.day);
            if (bd.pos !== 0) {
              const d = nthDayInMonth(year, month, dayNum, bd.pos);
              if (d) candidates.push(d.getUTCDate());
            } else {
              const dim = daysInMonth(year, month);
              for (let d = 1; d <= dim; d++) {
                if (new Date(Date.UTC(year, month - 1, d)).getUTCDay() === dayNum) {
                  candidates.push(d);
                }
              }
            }
          }
          candidates = sortAsc([...new Set(candidates)], (d) => d);
        } else if (rule.bymonthday.length > 0) {
          for (const md of rule.bymonthday) {
            const resolved = resolveMonthDay(year, month, md);
            if (resolved !== null) candidates.push(resolved);
          }
          candidates = sortAsc([...new Set(candidates)], (d) => d);
        } else {
          const dim = daysInMonth(year, month);
          if (dsDay > dim) continue;
          candidates = [dsDay];
        }

        if (rule.bysetpos.length > 0) {
          candidates = applySetPos(candidates, rule.bysetpos);
        }

        for (const day of candidates) {
          const dayTs = Date.UTC(year, month - 1, day);
          for (const h of hours) {
            for (const m of minutes) {
              const ts = dayTs + h * 3600000 + m * 60000 + dsSecond * 1000;
              if (ts < ds.getTime()) continue;
              if (pastUntil(ts)) break yearlyLoop;
              results.push(fmt(new Date(ts)));
              if (isDone()) break yearlyLoop;
            }
          }
        }
      }
    }
    return results;
  }

  return results;
}
