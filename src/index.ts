/**
 * RFC 5545 RRULE expansion.
 *
 * Input:
 *   - `dtstart`: ISO-8601 UTC timestamp `YYYY-MM-DDTHH:MM:SSZ`
 *   - `rrule`: RRULE value string (no `RRULE:` prefix).
 *     Example: `FREQ=MONTHLY;BYDAY=-1FR;COUNT=10`
 *   - `n`: max number of occurrences to emit.
 *
 * Output: up to `n` occurrences (or fewer when the rule's own
 * COUNT/UNTIL truncates sooner), ordered ascending, formatted as
 * `YYYY-MM-DDTHH:MM:SSZ`. DTSTART is included ONLY when it matches
 * the rule pattern — match rrule.js `.all()` behavior, not
 * python-dateutil (which always includes DTSTART).
 *
 * Supported parts (minimum): FREQ, INTERVAL, BYDAY (with positional
 * prefix like -1FR), BYMONTH, BYMONTHDAY, BYSETPOS, BYHOUR, BYMINUTE,
 * COUNT, UNTIL, WKST.
 */

// ─── Types ────────────────────────────────────────────────────────────────────

type Weekday = 'MO' | 'TU' | 'WE' | 'TH' | 'FR' | 'SA' | 'SU';

interface ByDay {
  pos: number;   // 0 = unpositioned, +N = nth, -N = nth-from-end
  day: Weekday;
}

interface RuleParts {
  freq: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  interval: number;
  byday: ByDay[];
  bymonth: number[];
  bymonthday: number[];
  bysetpos: number[];
  byhour: number[];
  byminute: number[];
  count: number | null;
  until: Date | null;
  wkst: Weekday;
}

// ─── Parsing ──────────────────────────────────────────────────────────────────

function parseParts(rrule: string): RuleParts {
  const parts: RuleParts = {
    freq: 'DAILY',
    interval: 1,
    byday: [],
    bymonth: [],
    bymonthday: [],
    bysetpos: [],
    byhour: [],
    byminute: [],
    count: null,
    until: null,
    wkst: 'SU',
  };

  for (const chunk of rrule.split(';')) {
    const eq = chunk.indexOf('=');
    if (eq < 0) continue;
    const key = chunk.slice(0, eq);
    const value = chunk.slice(eq + 1);
    switch (key) {
      case 'FREQ':
        if (value === 'DAILY' || value === 'WEEKLY' || value === 'MONTHLY' || value === 'YEARLY') {
          parts.freq = value;
        }
        break;
      case 'INTERVAL':
        parts.interval = Math.max(1, parseInt(value, 10) || 1);
        break;
      case 'BYDAY':
        parts.byday = parseByDay(value);
        break;
      case 'BYMONTH':
        parts.bymonth = value.split(',').map(Number).filter((v) => v > 0 && v <= 12);
        break;
      case 'BYMONTHDAY':
        parts.bymonthday = value.split(',').map(Number).filter((v) => v !== 0);
        break;
      case 'BYSETPOS':
        parts.bysetpos = value.split(',').map(Number).filter((v) => v !== 0);
        break;
      case 'BYHOUR':
        parts.byhour = value.split(',').map(Number).filter((v) => v >= 0 && v <= 23);
        break;
      case 'BYMINUTE':
        parts.byminute = value.split(',').map(Number).filter((v) => v >= 0 && v <= 59);
        break;
      case 'COUNT':
        parts.count = parseInt(value, 10) || null;
        break;
      case 'UNTIL':
        parts.until = parseUntil(value);
        break;
      case 'WKST':
        if (value in DAY_NUM) parts.wkst = value as Weekday;
        break;
    }
  }
  return parts;
}

const DAY_MAP: Record<string, Weekday> = {
  MO: 'MO', TU: 'TU', WE: 'WE', TH: 'TH', FR: 'FR', SA: 'SA', SU: 'SU',
};

function parseByDay(value: string): ByDay[] {
  return value.split(',').map((token) => {
    const m = token.match(/^(-?\d+)?([A-Z]{2})$/);
    if (m) {
      return { pos: m[1] ? parseInt(m[1], 10) : 0, day: DAY_MAP[m[2]!] ?? 'SU' };
    }
    return { pos: 0, day: 'SU' };
  });
}

function parseUntil(value: string): Date | null {
  // YYYYMMDDTHHMMSSZ
  const m = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
  if (m) {
    return new Date(Date.UTC(
      parseInt(m[1], 10),
      parseInt(m[2], 10) - 1,
      parseInt(m[3], 10),
      parseInt(m[4], 10),
      parseInt(m[5], 10),
      parseInt(m[6], 10),
    ));
  }
  return null;
}

function parseDTStart(dtstart: string): Date {
  const m = dtstart.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})Z$/);
  if (!m) return new Date(Date.UTC(1970, 0, 1, 0, 0, 0));
  return new Date(Date.UTC(
    parseInt(m[1], 10),
    parseInt(m[2], 10) - 1,
    parseInt(m[3], 10),
    parseInt(m[4], 10),
    parseInt(m[5], 10),
    parseInt(m[6], 10),
  ));
}

// ─── Date helpers ─────────────────────────────────────────────────────────────

function fmt(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}T${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}Z`;
}

const DAY_NUM: Record<string, number> = { MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6, SU: 0 };

function dow(d: Date): number {
  return d.getUTCDay(); // 0=Sun
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

function addDays(d: Date, n: number): Date {
  return new Date(d.getTime() + n * 86400000);
}

function dtWithTime(d: Date, h: number, mi: number, s: number): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, mi, s));
}

function applyBysetPos(candidates: Date[], positions: number[]): Date[] {
  if (positions.length === 0) return candidates;
  const sorted = [...candidates].sort((a, b) => a.getTime() - b.getTime());
  const result: Date[] = [];
  for (const pos of positions) {
    const idx = pos > 0 ? pos - 1 : sorted.length + pos;
    if (idx >= 0 && idx < sorted.length) result.push(sorted[idx]);
  }
  return result;
}

function matchesByDay(d: Date, parts: RuleParts): boolean {
  if (parts.byday.length === 0) return true;
  const unpos = parts.byday.filter((bd) => bd.pos === 0);
  if (unpos.length === 0) return true;
  return unpos.some((bd) => DAY_NUM[bd.day] === dow(d));
}

function matchesByMonth(d: Date, parts: RuleParts): boolean {
  if (parts.bymonth.length === 0) return true;
  return parts.bymonth.includes(d.getUTCMonth() + 1);
}

function matchesHourMinute(d: Date, parts: RuleParts): boolean {
  if (parts.byhour.length > 0 && !parts.byhour.includes(d.getUTCHours())) return false;
  if (parts.byminute.length > 0 && !parts.byminute.includes(d.getUTCMinutes())) return false;
  return true;
}

// ─── Core ─────────────────────────────────────────────────────────────────────

function expandImpl(dtstart: string, rrule: string, n: number): string[] {
  const start = parseDTStart(dtstart);
  const parts = parseParts(rrule);

  const limit = parts.count !== null ? Math.min(n, parts.count) : n;

  const raw: Date[] = [];

  if (parts.freq === 'DAILY') {
    genDaily(start, parts, limit, raw);
  } else if (parts.freq === 'WEEKLY') {
    genWeekly(start, parts, limit, raw);
  } else if (parts.freq === 'MONTHLY') {
    genMonthly(start, parts, limit, raw);
  } else {
    genYearly(start, parts, limit, raw);
  }

  raw.sort((a, b) => a.getTime() - b.getTime());

  // Deduplicate
  const seen = new Set<string>();
  const out: string[] = [];
  for (const d of raw) {
    const s = fmt(d);
    if (!seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  }

  return out;
}

// ─── DAILY ─────────────────────────────────────────────────────────────────────

function genDaily(start: Date, parts: RuleParts, limit: number, out: Date[]): void {
  const hours = parts.byhour.length > 0 ? parts.byhour : [start.getUTCHours()];
  const minutes = parts.byminute.length > 0 ? parts.byminute : [start.getUTCMinutes()];

  let periodIdx = 0;

  while (out.length < limit) {
    const periodStart = addDays(start, periodIdx * parts.interval);
    const candidates: Date[] = [];

    for (const h of hours) {
      for (const mi of minutes) {
        const d = dtWithTime(periodStart, h, mi, 0);
        if (matchesByDay(d, parts) && matchesByMonth(d, parts) && matchesHourMinute(d, parts)) {
          if (parts.until === null || d <= parts.until) candidates.push(d);
        }
      }
    }

    const picked = applyBysetPos(candidates, parts.bysetpos);
    for (const d of picked) {
      if (out.length >= limit) break;
      if (parts.until !== null && d > parts.until) continue;
      out.push(d);
    }

    periodIdx++;
    if (periodIdx > 10000) break;
  }
}

// ─── WEEKLY ───────────────────────────────────────────────────────────────────

function genWeekly(start: Date, parts: RuleParts, limit: number, out: Date[]): void {
  const hours = parts.byhour.length > 0 ? parts.byhour : [start.getUTCHours()];
  const minutes = parts.byminute.length > 0 ? parts.byminute : [start.getUTCMinutes()];

  const wkstNum = DAY_NUM[parts.wkst];

  const targetDows = parts.byday.length > 0
    ? parts.byday.filter((bd) => bd.pos === 0).map((bd) => DAY_NUM[bd.day])
    : [dow(start)];

  function weekStartOf(d: Date): Date {
    const diff = (dow(d) - wkstNum + 7) % 7;
    return addDays(d, -diff);
  }

  const wsStart = weekStartOf(start);

  // Compute "week number" of a date as days since wsStart / 7
  function weekIdx(d: Date): number {
    return Math.round((d.getTime() - wsStart.getTime()) / 86400000 / 7);
  }

  let wIdx = 0;

  while (out.length < limit) {
    const periodStart = addDays(wsStart, wIdx * 7 * parts.interval);

    const candidates: Date[] = [];
    for (let delta = 0; delta < 7 * parts.interval; delta++) {
      const d = addDays(periodStart, delta);
      const wi = weekIdx(d);
      if ((wi - weekIdx(start)) % parts.interval !== 0) continue;
      if (!targetDows.includes(dow(d))) continue;
      if (parts.bymonth.length > 0 && !parts.bymonth.includes(d.getUTCMonth() + 1)) continue;

      for (const h of hours) {
        for (const mi of minutes) {
          const d2 = dtWithTime(d, h, mi, 0);
          if (matchesHourMinute(d2, parts)) {
            if (parts.until === null || d2 <= parts.until) candidates.push(d2);
          }
        }
      }
    }

    candidates.sort((a, b) => a.getTime() - b.getTime());
    const picked = applyBysetPos(candidates, parts.bysetpos);
    for (const d of picked) {
      if (out.length >= limit) break;
      if (parts.until !== null && d > parts.until) continue;
      out.push(d);
    }

    wIdx++;
    if (wIdx > 10000) break;
  }
}

// ─── MONTHLY ──────────────────────────────────────────────────────────────────

function genMonthly(start: Date, parts: RuleParts, limit: number, out: Date[]): void {
  const hours = parts.byhour.length > 0 ? parts.byhour : [start.getUTCHours()];
  const minutes = parts.byminute.length > 0 ? parts.byminute : [start.getUTCMinutes()];

  const hasByMonthDay = parts.bymonthday.length > 0;
  const hasPosByDay = parts.byday.some((bd) => bd.pos !== 0);
  const hasUnposByDay = parts.byday.some((bd) => bd.pos === 0);

  let curYM = start.getUTCFullYear() * 12 + start.getUTCMonth();
  const startYM = curYM;

  while (out.length < limit) {
    const year = Math.floor(curYM / 12);
    const month = curYM % 12;
    const dim = daysInMonth(year, month);

    const candidates: Date[] = [];

    if (hasByMonthDay) {
      for (const md of parts.bymonthday) {
        const day = md > 0 ? Math.min(md, dim) : Math.max(1, dim + md + 1);
        for (const h of hours) {
          for (const mi of minutes) {
            const d = new Date(Date.UTC(year, month, day, h, mi, 0));
            if (matchesByMonth(d, parts) && matchesHourMinute(d, parts)) {
              if (parts.until === null || d <= parts.until) candidates.push(d);
            }
          }
        }
      }
    }

    if (hasPosByDay) {
      for (const bd of parts.byday) {
        if (bd.pos === 0) continue;
        const targetDow = DAY_NUM[bd.day];
        const matchingDays: number[] = [];
        for (let day = 1; day <= dim; day++) {
          const d = new Date(Date.UTC(year, month, day));
          if (dow(d) === targetDow) matchingDays.push(day);
        }
        if (matchingDays.length === 0) continue;
        const idx = bd.pos > 0 ? bd.pos - 1 : matchingDays.length + bd.pos;
        const day = matchingDays[idx];
        if (day === undefined || day < 1) continue;
        for (const h of hours) {
          for (const mi of minutes) {
            const d = new Date(Date.UTC(year, month, day, h, mi, 0));
            if (matchesByMonth(d, parts) && matchesHourMinute(d, parts)) {
              if (parts.until === null || d <= parts.until) candidates.push(d);
            }
          }
        }
      }
    }

    if (hasUnposByDay && !hasByMonthDay && !hasPosByDay) {
      const targetDows = parts.byday.filter((bd) => bd.pos === 0).map((bd) => DAY_NUM[bd.day]);
      for (let day = 1; day <= dim; day++) {
        const d = new Date(Date.UTC(year, month, day));
        if (!targetDows.includes(dow(d))) continue;
        for (const h of hours) {
          for (const mi of minutes) {
            const d2 = new Date(Date.UTC(year, month, day, h, mi, 0));
            if (matchesByMonth(d2, parts) && matchesHourMinute(d2, parts)) {
              if (parts.until === null || d2 <= parts.until) candidates.push(d2);
            }
          }
        }
      }
    }

    if (!hasByMonthDay && !hasPosByDay && !hasUnposByDay) {
      const day = Math.min(start.getUTCDate(), dim);
      for (const h of hours) {
        for (const mi of minutes) {
          const d = new Date(Date.UTC(year, month, day, h, mi, 0));
          if (matchesByMonth(d, parts) && matchesHourMinute(d, parts)) {
            if (parts.until === null || d <= parts.until) candidates.push(d);
          }
        }
      }
    }

    candidates.sort((a, b) => a.getTime() - b.getTime());
    const picked = applyBysetPos(candidates, parts.bysetpos);
    for (const d of picked) {
      if (out.length >= limit) break;
      if (parts.until !== null && d > parts.until) continue;
      out.push(d);
    }

    curYM += parts.interval;
    if (curYM - startYM > 10000 * parts.interval) break;
  }
}

// ─── YEARLY ───────────────────────────────────────────────────────────────────

function genYearly(start: Date, parts: RuleParts, limit: number, out: Date[]): void {
  const hours = parts.byhour.length > 0 ? parts.byhour : [start.getUTCHours()];
  const minutes = parts.byminute.length > 0 ? parts.byminute : [start.getUTCMinutes()];

  const hasByMonth = parts.bymonth.length > 0;
  const hasByMonthDay = parts.bymonthday.length > 0;
  const hasByDay = parts.byday.length > 0;
  const hasPosByDay = hasByDay && parts.byday.some((bd) => bd.pos !== 0);

  let year = start.getUTCFullYear();
  const startYear = year;

  while (out.length < limit) {
    const candidates: Date[] = [];
    const months = hasByMonth ? parts.bymonth : [start.getUTCMonth() + 1];

    for (const month of months) {
      const dim = daysInMonth(year, month - 1);

      if (hasByMonthDay) {
        for (const md of parts.bymonthday) {
          const day = md > 0 ? Math.min(md, dim) : Math.max(1, dim + md + 1);
          for (const h of hours) {
            for (const mi of minutes) {
              const d = new Date(Date.UTC(year, month - 1, day, h, mi, 0));
              if (matchesHourMinute(d, parts)) {
                if (parts.until === null || d <= parts.until) candidates.push(d);
              }
            }
          }
        }
      } else if (hasPosByDay) {
        for (const bd of parts.byday) {
          if (bd.pos === 0) continue;
          const targetDow = DAY_NUM[bd.day];
          const matchingDays: number[] = [];
          for (let day = 1; day <= dim; day++) {
            const d = new Date(Date.UTC(year, month - 1, day));
            if (dow(d) === targetDow) matchingDays.push(day);
          }
          if (matchingDays.length === 0) continue;
          const idx = bd.pos > 0 ? bd.pos - 1 : matchingDays.length + bd.pos;
          const day = matchingDays[idx];
          if (day === undefined || day < 1) continue;
          for (const h of hours) {
            for (const mi of minutes) {
              const d = new Date(Date.UTC(year, month - 1, day, h, mi, 0));
              if (matchesHourMinute(d, parts)) {
                if (parts.until === null || d <= parts.until) candidates.push(d);
              }
            }
          }
        }
      } else if (hasByDay) {
        const targetDows = parts.byday.filter((bd) => bd.pos === 0).map((bd) => DAY_NUM[bd.day]);
        for (let day = 1; day <= dim; day++) {
          const d = new Date(Date.UTC(year, month - 1, day));
          if (!targetDows.includes(dow(d))) continue;
          for (const h of hours) {
            for (const mi of minutes) {
              const d2 = new Date(Date.UTC(year, month - 1, day, h, mi, 0));
              if (matchesHourMinute(d2, parts)) {
                if (parts.until === null || d2 <= parts.until) candidates.push(d2);
              }
            }
          }
        }
      } else {
        const day = Math.min(start.getUTCDate(), dim);
        for (const h of hours) {
          for (const mi of minutes) {
            const d = new Date(Date.UTC(year, month - 1, day, h, mi, 0));
            if (matchesHourMinute(d, parts)) {
              if (parts.until === null || d <= parts.until) candidates.push(d);
            }
          }
        }
      }
    }

    candidates.sort((a, b) => a.getTime() - b.getTime());
    const picked = applyBysetPos(candidates, parts.bysetpos);
    for (const d of picked) {
      if (out.length >= limit) break;
      if (parts.until !== null && d > parts.until) continue;
      out.push(d);
    }

    year += parts.interval;
    if (year - startYear > 10000 * parts.interval) break;
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

export function expand(
  dtstart: string,
  rrule: string,
  n: number,
): string[] {
  return expandImpl(dtstart, rrule, n);
}
