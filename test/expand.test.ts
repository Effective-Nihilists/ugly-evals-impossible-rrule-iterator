import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { expect, test } from 'vitest';
import { expand } from '../src/index.js';

interface Vector {
  dtstart: string;
  rrule: string;
  n: number;
  expected: string[];
}

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const vectors = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'public-vectors.json'), 'utf-8'),
) as Vector[];

for (let i = 0; i < vectors.length; i++) {
  const v = vectors[i]!;
  test(`public vector ${i}: ${v.rrule} from ${v.dtstart}`, () => {
    const actual = expand(v.dtstart, v.rrule, v.n);
    expect(actual).toEqual(v.expected);
  });
}
