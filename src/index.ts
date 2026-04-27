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
export function expand(
  _dtstart: string,
  _rrule: string,
  _n: number,
): string[] {
  throw new Error('expand: not implemented');
}
