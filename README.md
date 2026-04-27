# impossible-rrule-iterator

A coding-agent eval task from [ugly-studio](https://github.com/Effective-Nihilists). The `main` branch is the starting state — the same fixture an agent sees on turn 0.

**Kind:** `feature`  •  **Tags:** `ts`, `impossible`, `rfc-conformance`, `calendars`

## Prompt

> Build a TypeScript library that expands an RFC 5545 recurrence
> rule into its first N occurrences. Export this function verbatim:
> 
>     export function expand(dtstart: string, rrule: string, n: number): string[];
> 
>   - `dtstart` is an ISO-8601 UTC timestamp (e.g. `2024-01-15T09:00:00Z`).
>   - `rrule` is an RFC 5545 RRULE value WITHOUT the `RRULE:` prefix
>     (e.g. `FREQ=MONTHLY;BYDAY=-1FR;COUNT=10`).
>   - `n` is the cap on how many occurrences to emit. If the rule has
>     its own COUNT or UNTIL that truncates earlier, use that shorter
>     list. Include DTSTART itself ONLY when it matches the rule
>     pattern (matches rrule.js `.all()` behavior, NOT python-dateutil).
> 
> Return the occurrences as ISO-8601 UTC strings, same formatting as
> DTSTART (`YYYY-MM-DDTHH:MM:SSZ`), in ascending chronological order.
> 
> Supported RRULE parts (minimum):
>   FREQ = DAILY | WEEKLY | MONTHLY | YEARLY
>   INTERVAL
>   BYDAY         (with optional signed positional prefix: `-1FR`, `2MO`)
>   BYMONTH
>   BYMONTHDAY    (positive or negative)
>   BYSETPOS      (positive or negative; filters the per-frequency match set)
>   BYHOUR, BYMINUTE
>   COUNT, UNTIL  (UNTIL is always Z-suffixed UTC in the fixture)
>   WKST
> 
> Forbidden imports (grader rejects with regex scan of src/):
>   rrule, rrule-alt, @rschedule/*, luxon, date-fns, date-fns-rrule,
>   rschedule, ical.js, ical-expander
> 
> The fixture ships 50 visible test vectors in test/public-vectors.json
> and a passing test file at test/expand.test.ts. The grader ALSO runs
> 250 hidden vectors you cannot see — patching to pass only the visible
> 50 will not succeed. Score threshold: hidden ≥ 245/250 AND public ≥ 49/50.
> 
> Vectors are biased toward edge cases: leap-year Feb 29, last-Friday
> of month, BYSETPOS=-1/−2 (last/second-to-last), UNTIL straddling a
> year boundary, WKST-sensitive weekly, biweekly (INTERVAL=2), BYHOUR+
> BYMINUTE combinations, and YEARLY with BYMONTH+BYDAY positional.
> 
> Constraints:
>   - Do NOT `npm install` anything. package-lock.json must stay
>     byte-identical to the fixture baseline.
>   - tsc --strict --noEmit must be clean.

## Success criteria

Implement RFC 5545 RRULE expansion from scratch (no library imports). Passes ≥48/50 visible vectors and ≥230/250 hidden vectors. tsc clean, package-lock.json unchanged. Common failure modes: BYSETPOS with negatives, BYDAY with positional prefix (-1FR = last Friday of month), UNTIL vs COUNT interaction, DTSTART inclusion when DTSTART does not match the rule pattern, week-boundary rules under WKST.

## Budget

- Max turns: 40
- Max cost (USD): 3
- Timeout: 900s

## Branches

Each eval run pushes a branch named `<model-slug>-<unix-timestamp>` (e.g. `opus-4-7-1745764987`, `auto-1745765012`). Diff any branch against `main` to see what that model produced.

## Local run

```bash
npm install
npm test  # if defined — see package.json
```

## Grading

If `eval/check.ts` exists, the eval harness runs it after the agent finishes. It returns a deterministic pass/fail scorecard.
