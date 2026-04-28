/**
 * RFC 5545 RRULE expansion.
 */

const DAY_CODES: Record<string, number> = {
  SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6,
};

interface ByDay { pos: number; day: number; }

type Freq = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

interface Opts {
  freq: Freq;
  interval: number;
  wkst: number;
  count: number | null;
  until: number | null;
  byMonth: number[] | null;
  byMonthDay: number[] | null;
  byDay: ByDay[] | null;
  byHour: number[] | null;
  byMinute: number[] | null;
  bySetPos: number[] | null;
}

interface Start {
  ms: number;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number;
}

function parseRRule(s: string): Opts {
  const opts: Opts = {
    freq: 'DAILY', interval: 1, wkst: 1,
    count: null, until: null,
    byMonth: null, byMonthDay: null, byDay: null,
    byHour: null, byMinute: null, bySetPos: null,
  };
  for (const part of s.split(';')) {
    if (!part) continue;
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    const k = part.slice(0, eq).toUpperCase();
    const v = part.slice(eq + 1);
    switch (k) {
      case 'FREQ': opts.freq = v.toUpperCase() as Freq; break;
      case 'INTERVAL': opts.interval = parseInt(v, 10); break;
      case 'WKST': opts.wkst = DAY_CODES[v.toUpperCase()] ?? 1; break;
      case 'COUNT': opts.count = parseInt(v, 10); break;
      case 'UNTIL': opts.until = parseUntil(v); break;
      case 'BYMONTH': opts.byMonth = v.split(',').map((x) => parseInt(x, 10)); break;
      case 'BYMONTHDAY': opts.byMonthDay = v.split(',').map((x) => parseInt(x, 10)); break;
      case 'BYDAY': opts.byDay = v.split(',').map(parseByDay); break;
      case 'BYHOUR': opts.byHour = v.split(',').map((x) => parseInt(x, 10)); break;
      case 'BYMINUTE': opts.byMinute = v.split(',').map((x) => parseInt(x, 10)); break;
      case 'BYSETPOS': opts.bySetPos = v.split(',').map((x) => parseInt(x, 10)); break;
    }
  }
  return opts;
}

function parseByDay(s: string): ByDay {
  const m = /^(-?\d+)?([A-Z]{2})$/.exec(s.trim().toUpperCase());
  if (!m) throw new Error('bad BYDAY: ' + s);
  return { pos: m[1] ? parseInt(m[1], 10) : 0, day: DAY_CODES[m[2]!]! };
}

function parseStart(s: string): Start {
  const ms = Date.UTC(
    +s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10),
    +s.slice(11, 13), +s.slice(14, 16), +s.slice(17, 19),
  );
  const d = new Date(ms);
  return {
    ms,
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds(),
    weekday: d.getUTCDay(),
  };
}

function parseUntil(s: string): number {
  const t = s.replace(/[-:]/g, '');
  return Date.UTC(
    +t.slice(0, 4), +t.slice(4, 6) - 1, +t.slice(6, 8),
    +t.slice(9, 11), +t.slice(11, 13), +t.slice(13, 15),
  );
}

function pad(n: number, w = 2): string {
  return String(n).padStart(w, '0');
}

function formatISO(t: number): string {
  const d = new Date(t);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}Z`;
}

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function computeByDayInMonth(year: number, month: number, byDay: ByDay[]): number[] {
  const dim = daysInMonth(year, month);
  const firstWd = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const out = new Set<number>();
  for (const { pos, day } of byDay) {
    const firstMatch = ((day - firstWd + 7) % 7) + 1;
    const allDays: number[] = [];
    for (let d = firstMatch; d <= dim; d += 7) allDays.push(d);
    if (pos === 0) {
      for (const d of allDays) out.add(d);
    } else if (pos > 0) {
      if (pos <= allDays.length) out.add(allDays[pos - 1]!);
    } else {
      const idx = allDays.length + pos;
      if (idx >= 0 && idx < allDays.length) out.add(allDays[idx]!);
    }
  }
  return [...out].sort((a, b) => a - b);
}

function computeByDayInYear(year: number, byDay: ByDay[]): number[] {
  const out = new Set<number>();
  for (const { pos, day } of byDay) {
    const allDays: number[] = [];
    let t = Date.UTC(year, 0, 1);
    const yEnd = Date.UTC(year + 1, 0, 1);
    const firstWd = new Date(t).getUTCDay();
    t += ((day - firstWd + 7) % 7) * 86400000;
    while (t < yEnd) {
      allDays.push(t);
      t += 7 * 86400000;
    }
    if (pos === 0) {
      for (const d of allDays) out.add(d);
    } else if (pos > 0) {
      if (pos <= allDays.length) out.add(allDays[pos - 1]!);
    } else {
      const idx = allDays.length + pos;
      if (idx >= 0 && idx < allDays.length) out.add(allDays[idx]!);
    }
  }
  return [...out].sort((a, b) => a - b);
}

function expandHM(opts: Opts, start: Start): { hours: number[]; mins: number[] } {
  return {
    hours: opts.byHour ?? [start.hour],
    mins: opts.byMinute ?? [start.minute],
  };
}

function genYearly(year: number, opts: Opts, start: Start): number[] {
  const { hours, mins } = expandHM(opts, start);
  const out: number[] = [];

  if (opts.byDay && !opts.byMonth && !opts.byMonthDay) {
    const dates = computeByDayInYear(year, opts.byDay);
    for (const dayMs of dates) {
      const d = new Date(dayMs);
      for (const h of hours) for (const m of mins) {
        out.push(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, m, start.second));
      }
    }
    return out;
  }

  const months = opts.byMonth ?? [start.month];
  for (const month of months) {
    const dim = daysInMonth(year, month);
    let days: number[];
    if (opts.byMonthDay && opts.byDay) {
      const mdSet = new Set(opts.byMonthDay.map((d) => d > 0 ? d : dim + 1 + d));
      const bd = computeByDayInMonth(year, month, opts.byDay);
      days = bd.filter((d) => mdSet.has(d));
    } else if (opts.byMonthDay) {
      days = opts.byMonthDay.map((d) => d > 0 ? d : dim + 1 + d).filter((d) => d >= 1 && d <= dim);
    } else if (opts.byDay) {
      days = computeByDayInMonth(year, month, opts.byDay);
    } else {
      days = [start.day];
    }
    for (const day of days) {
      if (day < 1 || day > dim) continue;
      for (const h of hours) for (const m of mins) {
        out.push(Date.UTC(year, month - 1, day, h, m, start.second));
      }
    }
  }
  return out;
}

function genMonthly(year: number, month: number, opts: Opts, start: Start): number[] {
  if (opts.byMonth && !opts.byMonth.includes(month)) return [];
  const dim = daysInMonth(year, month);
  let days: number[];
  if (opts.byMonthDay && opts.byDay) {
    const mdSet = new Set(opts.byMonthDay.map((d) => d > 0 ? d : dim + 1 + d));
    const bd = computeByDayInMonth(year, month, opts.byDay);
    days = bd.filter((d) => mdSet.has(d));
  } else if (opts.byMonthDay) {
    days = opts.byMonthDay.map((d) => d > 0 ? d : dim + 1 + d).filter((d) => d >= 1 && d <= dim);
  } else if (opts.byDay) {
    days = computeByDayInMonth(year, month, opts.byDay);
  } else {
    days = [start.day];
  }
  const { hours, mins } = expandHM(opts, start);
  const out: number[] = [];
  for (const d of days) {
    if (d < 1 || d > dim) continue;
    for (const h of hours) for (const m of mins) {
      out.push(Date.UTC(year, month - 1, d, h, m, start.second));
    }
  }
  return out;
}

function genWeekly(weekStartUTC: number, opts: Opts, start: Start): number[] {
  const days = opts.byDay ? opts.byDay.map((b) => b.day) : [start.weekday];
  const { hours, mins } = expandHM(opts, start);
  const out: number[] = [];
  for (const d of days) {
    const offset = (d - opts.wkst + 7) % 7;
    const dayUTC = weekStartUTC + offset * 86400000;
    const dt = new Date(dayUTC);
    if (opts.byMonth && !opts.byMonth.includes(dt.getUTCMonth() + 1)) continue;
    for (const h of hours) for (const m of mins) {
      out.push(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate(), h, m, start.second));
    }
  }
  return out;
}

function genDaily(dayUTC: number, opts: Opts, start: Start): number[] {
  const dt = new Date(dayUTC);
  const y = dt.getUTCFullYear();
  const mo = dt.getUTCMonth() + 1;
  const d = dt.getUTCDate();
  if (opts.byMonth && !opts.byMonth.includes(mo)) return [];
  if (opts.byMonthDay) {
    const dim = daysInMonth(y, mo);
    const allowed = new Set(opts.byMonthDay.map((x) => x > 0 ? x : dim + 1 + x));
    if (!allowed.has(d)) return [];
  }
  if (opts.byDay) {
    const wd = dt.getUTCDay();
    if (!opts.byDay.some((b) => b.day === wd)) return [];
  }
  const { hours, mins } = expandHM(opts, start);
  const out: number[] = [];
  for (const h of hours) for (const m of mins) {
    out.push(Date.UTC(y, mo - 1, d, h, m, start.second));
  }
  return out;
}

export function expand(dtstart: string, rrule: string, n: number): string[] {
  const start = parseStart(dtstart);
  const opts = parseRRule(rrule);
  const result: number[] = [];
  if (n <= 0) return [];

  const cap = (): boolean => {
    if (opts.count !== null && result.length >= opts.count) return true;
    if (result.length >= n) return true;
    return false;
  };

  const processCandidates = (cands: number[]): boolean => {
    cands.sort((a, b) => a - b);
    const dedup: number[] = [];
    for (const c of cands) {
      if (dedup.length === 0 || dedup[dedup.length - 1] !== c) dedup.push(c);
    }
    let filtered: number[];
    if (opts.bySetPos) {
      const picked = new Set<number>();
      for (const p of opts.bySetPos) {
        const idx = p > 0 ? p - 1 : dedup.length + p;
        if (idx >= 0 && idx < dedup.length) picked.add(dedup[idx]!);
      }
      filtered = [...picked].sort((a, b) => a - b);
    } else {
      filtered = dedup;
    }
    for (const c of filtered) {
      if (c < start.ms) continue;
      if (opts.until !== null && c > opts.until) return true;
      result.push(c);
      if (cap()) return true;
    }
    return false;
  };

  const MAX_ITERS = 200000;

  if (opts.freq === 'YEARLY') {
    let year = start.year;
    for (let i = 0; i < MAX_ITERS && !cap(); i++) {
      if (processCandidates(genYearly(year, opts, start))) break;
      year += opts.interval;
      if (year > start.year + 4000) break;
    }
  } else if (opts.freq === 'MONTHLY') {
    let year = start.year;
    let month = start.month;
    for (let i = 0; i < MAX_ITERS && !cap(); i++) {
      if (processCandidates(genMonthly(year, month, opts, start))) break;
      month += opts.interval;
      while (month > 12) { month -= 12; year++; }
    }
  } else if (opts.freq === 'WEEKLY') {
    const startMidnight = Date.UTC(start.year, start.month - 1, start.day);
    const offset = (start.weekday - opts.wkst + 7) % 7;
    let weekStart = startMidnight - offset * 86400000;
    for (let i = 0; i < MAX_ITERS && !cap(); i++) {
      if (processCandidates(genWeekly(weekStart, opts, start))) break;
      weekStart += opts.interval * 7 * 86400000;
    }
  } else if (opts.freq === 'DAILY') {
    let day = Date.UTC(start.year, start.month - 1, start.day);
    for (let i = 0; i < MAX_ITERS && !cap(); i++) {
      if (processCandidates(genDaily(day, opts, start))) break;
      day += opts.interval * 86400000;
    }
  }

  return result.map(formatISO);
}
