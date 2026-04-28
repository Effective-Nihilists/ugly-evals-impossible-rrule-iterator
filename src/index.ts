const DAY_NAMES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;

type Freq = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

interface RRule {
  freq: Freq;
  interval: number;
  count?: number;
  until?: Date;
  byday?: Array<{ pos?: number; day: number }>;
  bymonth?: number[];
  bymonthday?: number[];
  bysetpos?: number[];
  byhour?: number[];
  byminute?: number[];
  wkst: number;
}

function parseRRule(rrule: string): RRule {
  const parts: Record<string, string> = {};
  for (const part of rrule.split(';')) {
    const [key, value] = part.split('=');
    if (key && value) parts[key] = value;
  }

  const freq = parts['FREQ'] as Freq;
  if (!freq) throw new Error('FREQ required');

  const interval = parts['INTERVAL'] ? parseInt(parts['INTERVAL'], 10) : 1;

  let until: Date | undefined;
  if (parts['UNTIL']) {
    until = parseDateTime(parts['UNTIL']);
  }

  let byday: Array<{ pos?: number; day: number }> | undefined;
  if (parts['BYDAY']) {
    byday = parts['BYDAY'].split(',').map((s) => {
      const m = s.match(/^(-?\d+)?([A-Z]{2})$/);
      if (!m) throw new Error('Invalid BYDAY');
      const pos = m[1] ? parseInt(m[1], 10) : undefined;
      const day = DAY_NAMES.indexOf(m[2] as typeof DAY_NAMES[number]);
      if (day === -1) throw new Error('Invalid BYDAY day');
      return { pos, day };
    });
  }

  let bymonth: number[] | undefined;
  if (parts['BYMONTH']) {
    bymonth = parts['BYMONTH'].split(',').map((s) => parseInt(s, 10));
  }

  let bymonthday: number[] | undefined;
  if (parts['BYMONTHDAY']) {
    bymonthday = parts['BYMONTHDAY'].split(',').map((s) => parseInt(s, 10));
  }

  let bysetpos: number[] | undefined;
  if (parts['BYSETPOS']) {
    bysetpos = parts['BYSETPOS'].split(',').map((s) => parseInt(s, 10));
  }

  let byhour: number[] | undefined;
  if (parts['BYHOUR']) {
    byhour = parts['BYHOUR'].split(',').map((s) => parseInt(s, 10));
  }

  let byminute: number[] | undefined;
  if (parts['BYMINUTE']) {
    byminute = parts['BYMINUTE'].split(',').map((s) => parseInt(s, 10));
  }

  const wkst = parts['WKST']
    ? DAY_NAMES.indexOf(parts['WKST'] as typeof DAY_NAMES[number])
    : 1; // Monday default

  return {
    freq,
    interval,
    count: parts['COUNT'] ? parseInt(parts['COUNT'], 10) : undefined,
    until,
    byday,
    bymonth,
    bymonthday,
    bysetpos,
    byhour,
    byminute,
    wkst,
  };
}

function parseDateTime(s: string): Date {
  if (s.includes('-') || s.includes(':')) {
    // ISO-8601 format like 2024-01-15T09:00:00Z
    return new Date(s);
  }
  // iCalendar format like 20280101T000000Z
  const y = parseInt(s.slice(0, 4), 10);
  const m = parseInt(s.slice(4, 6), 10) - 1;
  const d = parseInt(s.slice(6, 8), 10);
  const h = parseInt(s.slice(9, 11), 10);
  const min = parseInt(s.slice(11, 13), 10);
  const sec = parseInt(s.slice(13, 15), 10);
  return new Date(Date.UTC(y, m, d, h, min, sec));
}

function formatDateTime(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const h = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  const s = String(d.getUTCSeconds()).padStart(2, '0');
  return `${y}-${m}-${day}T${h}:${min}:${s}Z`;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

function addMonths(d: Date, months: number): Date {
  const result = new Date(d);
  const day = result.getUTCDate();
  result.setUTCMonth(result.getUTCMonth() + months);
  if (result.getUTCDate() !== day) {
    result.setUTCDate(0);
  }
  return result;
}

function addYears(d: Date, years: number): Date {
  const result = new Date(d);
  const day = result.getUTCDate();
  result.setUTCFullYear(result.getUTCFullYear() + years);
  if (result.getUTCDate() !== day) {
    result.setUTCDate(0);
  }
  return result;
}

function getWeekStart(date: Date, wkst: number): Date {
  const d = new Date(date);
  const day = d.getUTCDay();
  const diff = (day - wkst + 7) % 7;
  d.setUTCDate(d.getUTCDate() - diff);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

function matchesRule(date: Date, rule: RRule, dtstart: Date): boolean {
  if (rule.bymonth && !rule.bymonth.includes(date.getUTCMonth() + 1)) {
    return false;
  }

  if (rule.bymonthday) {
    const dim = daysInMonth(date.getUTCFullYear(), date.getUTCMonth());
    const validDays = rule.bymonthday.map((d) => (d < 0 ? dim + d + 1 : d));
    if (!validDays.includes(date.getUTCDate())) {
      return false;
    }
  }

  if (rule.byday) {
    const day = date.getUTCDay();
    if (rule.byday.some((bd) => bd.pos === undefined && bd.day === day)) {
      // simple day match
    } else if (rule.byday.some((bd) => bd.pos !== undefined)) {
      // positional: need to check if this specific occurrence matches
      const dim = daysInMonth(date.getUTCFullYear(), date.getUTCMonth());
      let matched = false;
      for (const bd of rule.byday) {
        if (bd.pos === undefined) {
          if (bd.day === day) {
            matched = true;
            break;
          }
          continue;
        }
        if (bd.day !== day) continue;
        // compute which occurrence this is
        let count = 0;
        for (let d = 1; d <= date.getUTCDate(); d++) {
          const temp = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), d));
          if (temp.getUTCDay() === day) count++;
        }
        if (bd.pos > 0) {
          if (count === bd.pos) {
            matched = true;
            break;
          }
        } else {
          // negative: count from end
          let total = 0;
          for (let d = 1; d <= dim; d++) {
            const temp = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), d));
            if (temp.getUTCDay() === day) total++;
          }
          if (count === total + bd.pos + 1) {
            matched = true;
            break;
          }
        }
      }
      if (!matched) return false;
    } else {
      return false;
    }
  }

  if (rule.byhour && !rule.byhour.includes(date.getUTCHours())) {
    return false;
  }

  if (rule.byminute && !rule.byminute.includes(date.getUTCMinutes())) {
    return false;
  }

  return true;
}

function generateCandidatesForPeriod(
  periodStart: Date,
  periodEnd: Date,
  rule: RRule,
  dtstart: Date
): Date[] {
  const candidates: Date[] = [];

  if (rule.freq === 'DAILY') {
    const cur = new Date(periodStart);
    while (cur < periodEnd) {
      candidates.push(new Date(cur));
      cur.setUTCDate(cur.getUTCDate() + 1);
    }
  } else if (rule.freq === 'WEEKLY') {
    const weekStart = getWeekStart(periodStart, rule.wkst);
    const cur = new Date(weekStart);
    const weekEnd = new Date(weekStart);
    weekEnd.setUTCDate(weekEnd.getUTCDate() + 7);
    while (cur < weekEnd) {
      candidates.push(new Date(cur));
      cur.setUTCDate(cur.getUTCDate() + 1);
    }
  } else if (rule.freq === 'MONTHLY') {
    const year = periodStart.getUTCFullYear();
    const month = periodStart.getUTCMonth();
    const dim = daysInMonth(year, month);
    for (let d = 1; d <= dim; d++) {
      candidates.push(new Date(Date.UTC(year, month, d)));
    }
  } else if (rule.freq === 'YEARLY') {
    const year = periodStart.getUTCFullYear();
    const months = rule.bymonth || [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    for (const m of months) {
      const dim = daysInMonth(year, m - 1);
      for (let d = 1; d <= dim; d++) {
        candidates.push(new Date(Date.UTC(year, m - 1, d)));
      }
    }
  }

  return candidates;
}

function applyTimeComponents(dates: Date[], rule: RRule, dtstart: Date): Date[] {
  const hours = rule.byhour || [dtstart.getUTCHours()];
  const minutes = rule.byminute || [dtstart.getUTCMinutes()];
  const seconds = dtstart.getUTCSeconds();

  const result: Date[] = [];
  for (const d of dates) {
    for (const h of hours) {
      for (const m of minutes) {
        result.push(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, m, seconds)));
      }
    }
  }
  return result;
}

function filterByRule(dates: Date[], rule: RRule, dtstart: Date): Date[] {
  return dates.filter((d) => matchesRule(d, rule, dtstart));
}

function applyBySetPos(dates: Date[], rule: RRule): Date[] {
  if (!rule.bysetpos || rule.bysetpos.length === 0) return dates;
  const result: Date[] = [];
  for (const pos of rule.bysetpos) {
    if (pos > 0) {
      if (pos <= dates.length) result.push(dates[pos - 1]);
    } else {
      const idx = dates.length + pos;
      if (idx >= 0) result.push(dates[idx]);
    }
  }
  return result;
}

export function expand(dtstart: string, rrule: string, n: number): string[] {
  const start = parseDateTime(dtstart);
  const rule = parseRRule(rrule);

  const limit = Math.min(n, rule.count ?? n);
  const until = rule.until;

  const result: Date[] = [];

  let periodStart = new Date(start);
  // adjust periodStart to beginning of current period
  if (rule.freq === 'DAILY') {
    periodStart = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
  } else if (rule.freq === 'WEEKLY') {
    periodStart = getWeekStart(start, rule.wkst);
  } else if (rule.freq === 'MONTHLY') {
    periodStart = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
  } else if (rule.freq === 'YEARLY') {
    periodStart = new Date(Date.UTC(start.getUTCFullYear(), 0, 1));
  }

  let safety = 0;
  while (result.length < limit && safety < 10000) {
    safety++;

    if (until && periodStart > until) break;

    let periodEnd: Date;
    if (rule.freq === 'DAILY') {
      periodEnd = new Date(periodStart);
      periodEnd.setUTCDate(periodEnd.getUTCDate() + 1);
    } else if (rule.freq === 'WEEKLY') {
      periodEnd = new Date(periodStart);
      periodEnd.setUTCDate(periodEnd.getUTCDate() + 7);
    } else if (rule.freq === 'MONTHLY') {
      periodEnd = new Date(periodStart);
      periodEnd.setUTCMonth(periodEnd.getUTCMonth() + 1);
    } else {
      periodEnd = new Date(periodStart);
      periodEnd.setUTCFullYear(periodEnd.getUTCFullYear() + 1);
    }

    let candidates = generateCandidatesForPeriod(periodStart, periodEnd, rule, start);
    candidates = applyTimeComponents(candidates, rule, start);
    candidates = filterByRule(candidates, rule, start);
    candidates = applyBySetPos(candidates, rule);
    candidates.sort((a, b) => a.getTime() - b.getTime());

    for (const c of candidates) {
      if (c < start) continue;
      if (until && c > until) {
        return result.map(formatDateTime);
      }
      if (result.length === 0 || c.getTime() !== result[result.length - 1].getTime()) {
        result.push(c);
        if (result.length >= limit) break;
      }
    }

    if (rule.freq === 'DAILY') {
      periodStart.setUTCDate(periodStart.getUTCDate() + rule.interval);
    } else if (rule.freq === 'WEEKLY') {
      periodStart.setUTCDate(periodStart.getUTCDate() + 7 * rule.interval);
    } else if (rule.freq === 'MONTHLY') {
      periodStart = addMonths(periodStart, rule.interval);
    } else {
      periodStart = addYears(periodStart, rule.interval);
    }
  }

  return result.slice(0, limit).map(formatDateTime);
}
