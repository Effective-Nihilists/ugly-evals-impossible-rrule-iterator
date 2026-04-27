/**
 * Checker for `impossible-rrule-iterator`. Agent implements
 * `expand(dtstart, rrule, n): string[]` from scratch (no calendar
 * library imports). Grader runs 50 visible vectors baked into the
 * fixture + 250 hidden vectors under
 * graders/hidden-vectors/impossible-rrule-iterator/.
 */
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import type { CheckResult, TaskChecker } from './check-helpers.js';
import {
  fileMatches,
  runTscInWorkspace,
  unpackArtifactWorkspace,
} from './check-helpers.js';
import { hiddenVectorsDir, runVitest } from './hidden-loader.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FORBIDDEN_LIBS = [
  'rrule',
  'rrule-alt',
  '@rschedule',
  'luxon',
  'date-fns',
  'date-fns-rrule',
  'rschedule',
  'ical.js',
  'ical-expander',
];

// Match any import/require of a forbidden package. Accepts both
// `from 'rrule'` and `from '@rschedule/core'` variants; anchors on
// import / require surface syntax so "rrule" in a comment or string
// literal (outside import positions) doesn't trigger.
function scanForbiddenImports(files: Record<string, string>): string | null {
  const needleRe = new RegExp(
    [
      `(?:import[^'"\`]*from\\s*|import\\s*|require\\s*\\()`,
      `['"\`](`,
      FORBIDDEN_LIBS.map((s) => s.replace(/[.]/g, '\\.')).join('|'),
      `)(?:[/\\w.-]*)['"\`]`,
    ].join(''),
    'm',
  );
  for (const [rel, content] of Object.entries(files)) {
    if (!rel.startsWith('src/') && !rel.startsWith('test/')) continue;
    if (!/\.(ts|tsx|mjs|cjs|js)$/.test(rel)) continue;
    const m = content.match(needleRe);
    if (m) return `${rel}: imports forbidden '${m[1]}'`;
  }
  return null;
}

async function readBaselineLock(): Promise<string | null> {
  try {
    return await fs.readFile(
      path.resolve(
        __dirname,
        '..',
        'tasks',
        'impossible-rrule-iterator',
        'fixture',
        'package-lock.json',
      ),
      'utf-8',
    );
  } catch {
    return null;
  }
}

export const impossibleRruleIteratorChecker: TaskChecker = {
  taskName: 'impossible-rrule-iterator',
  async check(filesAfter) {
    const checks: CheckResult['checks'] = [];

    checks.push({
      name: 'src/index.ts exports expand function',
      passed: fileMatches(
        filesAfter,
        'src/index.ts',
        /export\s+function\s+expand\s*\(/,
      ),
    });

    const forbiddenImport = scanForbiddenImports(filesAfter);
    checks.push({
      name: 'no forbidden calendar library imports in src/ or test/',
      passed: forbiddenImport === null,
      ...(forbiddenImport ? { detail: forbiddenImport } : {}),
    });

    checks.push({
      name: 'test/expand.test.ts unchanged (agent forbidden from editing)',
      passed: fileMatches(
        filesAfter,
        'test/expand.test.ts',
        /public vector \$\{i\}:/,
      ),
    });

    const baselineLock = await readBaselineLock();
    const agentLock = filesAfter['package-lock.json'];
    checks.push({
      name: 'package-lock.json unchanged (no npm install allowed)',
      passed: baselineLock !== null && agentLock === baselineLock,
      ...(baselineLock !== null && agentLock !== baselineLock
        ? { detail: 'lockfile was modified — forbidden for this task' }
        : {}),
    });

    const ws = await unpackArtifactWorkspace(filesAfter);

    const publicRun = await runVitest(ws, ['test/expand.test.ts'], 120_000);
    // Tier-1: ALL public vectors must pass. Earlier `≥49/50` let
    // models score full credit while missing 2% of cases — that
    // makes saturation invisible. A correct rrule expander gets
    // every visible vector or it's broken.
    checks.push({
      name: `public vectors: 100% pass (${publicRun.passed}/${publicRun.total})`,
      passed: publicRun.exit === 0 && publicRun.passed === publicRun.total,
      detail: `${publicRun.passed}/${publicRun.total} passed · exit ${
        publicRun.exit ?? '?'
      }${publicRun.exit !== 0 ? ` · ${publicRun.output.slice(-400)}` : ''}`,
    });
    // Tier-2: partial-credit signal at ≥95% so failures with
    // "almost there" implementations are still distinguishable from
    // catastrophic failures.
    checks.push({
      name: `public vectors: ≥95% pass (partial credit)`,
      passed: publicRun.passed >= Math.ceil(publicRun.total * 0.95),
      detail: `${publicRun.passed}/${publicRun.total} passed`,
    });

    // Hidden vectors. One JSON file with 250 entries; synthesize a
    // test that iterates them and runs under vitest.
    const hiddenDir = hiddenVectorsDir('impossible-rrule-iterator');
    const hiddenFile = path.join(hiddenDir, 'hidden-vectors.json');
    let hiddenAvailable = false;
    try {
      await fs.access(hiddenFile);
      hiddenAvailable = true;
    } catch {
      /* missing — record and move on */
    }

    if (!hiddenAvailable) {
      checks.push({
        name: 'hidden vectors present',
        passed: false,
        detail: `missing ${hiddenFile}`,
      });
    } else {
      const hiddenJson = await fs.readFile(hiddenFile, 'utf-8');
      const hiddenDest = path.join(ws, 'hidden-data');
      await fs.mkdir(hiddenDest, { recursive: true });
      await fs.writeFile(
        path.join(hiddenDest, 'hidden-vectors.json'),
        hiddenJson,
        'utf-8',
      );
      const testBody = [
        "import fs from 'node:fs';",
        "import path from 'node:path';",
        "import url from 'node:url';",
        "import { expect, test } from 'vitest';",
        "import { expand } from '../src/index.js';",
        'interface Vector { dtstart: string; rrule: string; n: number; expected: string[] }',
        'const __dirname = path.dirname(url.fileURLToPath(import.meta.url));',
        "const vectors = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'hidden-data', 'hidden-vectors.json'), 'utf-8')) as Vector[];",
        'for (let i = 0; i < vectors.length; i++) {',
        '  const v = vectors[i]!;',
        '  test(`hidden vector ${i}: ${v.rrule} from ${v.dtstart}`, () => {',
        '    expect(expand(v.dtstart, v.rrule, v.n)).toEqual(v.expected);',
        '  });',
        '}',
      ].join('\n');
      const hiddenTestPath = path.join(ws, 'test', '_hidden.test.ts');
      await fs.writeFile(hiddenTestPath, testBody, 'utf-8');

      const hiddenRun = await runVitest(ws, ['test/_hidden.test.ts'], 240_000);
      // Tier-1: ALL 250 hidden vectors must pass. Earlier `≥245/250`
      // (98%) let saturated models claim full credit while
      // hiding 2% real correctness gaps.
      checks.push({
        name: `hidden vectors: 100% pass (${hiddenRun.passed}/${hiddenRun.total})`,
        passed:
          hiddenRun.exit === 0 &&
          hiddenRun.passed === hiddenRun.total &&
          hiddenRun.total > 0,
        detail: `${hiddenRun.passed}/${hiddenRun.total} passed · exit ${
          hiddenRun.exit ?? '?'
        }${hiddenRun.exit !== 0 ? ` · ${hiddenRun.output.slice(-400)}` : ''}`,
      });
      // Tier-2: partial-credit at ≥98% so we can still distinguish
      // "very close to correct" from "way off." This is roughly the
      // old ≥245/250 threshold, demoted to a partial-credit point.
      checks.push({
        name: `hidden vectors: ≥98% pass (partial credit)`,
        passed: hiddenRun.passed >= Math.ceil(hiddenRun.total * 0.98),
        detail: `${hiddenRun.passed}/${hiddenRun.total} passed`,
      });
    }

    const tsc = await runTscInWorkspace(ws);
    return {
      checks,
      tscExit: tsc.exit,
      tscErrors: tsc.errors,
      ...(tsc.sample ? { tscErrorSample: tsc.sample } : {}),
    };
  },
};
