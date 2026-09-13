/**
 * Benchmark: the per-keystroke write pipeline (not part of the unit
 * suite; run with `npx vitest bench --run test/bench/writePath.bench.ts`).
 *
 * What one keystroke costs a mounted form beyond the DOM: the leaf write
 * plus the state reads a `useFormState` consumer performs on the same
 * event (`isDirty`, `getDirtyFields`, `getTouchedFields`, `getValues`) —
 * the write-path scans and the dirty recompute the 2026-09 perf round
 * trimmed (equal-write bailout in `setValueByPath`, shared dirty walk,
 * touched memo). Two rows: a real write (fresh value per iteration, the
 * full pipeline) and an Object.is-identical rewrite (the bailout path —
 * near-constant cost regardless of field count).
 */
import {test, expect} from 'vitest';
import createForm, {
  getDirtyFields,
  getTouchedFields,
  getValues,
  isDirty,
  setValue
} from '../../src/form';
import type {Form} from '../../src/form';

const COUNT = 200;
const NAMES = Array.from({length: COUNT}, (_, i) => `f${i}`);
const INITIAL: Record<string, string> = {};
for (let i = 0; i < COUNT; i++) INITIAL[`f${i}`] = `v${i}`;

const form: Form<Record<string, string>> = createForm({initialValues: INITIAL});

/** Longer time/warmup than the tinybench defaults to keep rme < 5%. */
const RUN_OPTIONS = {time: 2000, warmupTime: 1000};

/** CI regression bound, activated by BENCH_ASSERT=1 (ci.yml bench job).
 * Bounds carry ~8x headroom over the local 2026-09 means so shared
 * GitHub runners don't flake — they catch order-of-magnitude regressions,
 * not noise. Mean is in ms. */
const assertBound = (result: {latency: {mean: number}}, maxMs: number) => {
  if (process.env.BENCH_ASSERT) {
    expect(result.latency.mean).toBeLessThan(maxMs);
  }
};

test('keystroke - 200 live fields', async ({bench}) => {
  // Local aliases: the module runner instruments imported bindings with
  // getters, and hot-loop access through them distorts timings.
  const setValueLocal = setValue;
  const isDirtyLocal = isDirty;
  const getDirtyFieldsLocal = getDirtyFields;
  const getTouchedFieldsLocal = getTouchedFields;
  const getValuesLocal = getValues;
  let i = 0;
  const keystroke = () => {
    setValueLocal(form, NAMES[(i * 7) % COUNT], `w${i++}`);
    isDirtyLocal(form);
    getDirtyFieldsLocal(form);
    getTouchedFieldsLocal(form);
    getValuesLocal(form);
  };
  await bench('leaf write + formState wake', keystroke).run(RUN_OPTIONS);
  const result = await bench('leaf write + formState wake', keystroke).run(
    RUN_OPTIONS
  );
  // Local mean 0.158ms (2026-09); bound ~8x headroom for shared runners.
  assertBound(result, 1.3);
});

test('equal write - bailout path', async ({bench}) => {
  const setValueLocal = setValue;
  const isDirtyLocal = isDirty;
  const getDirtyFieldsLocal = getDirtyFields;
  const getTouchedFieldsLocal = getTouchedFields;
  const getValuesLocal = getValues;
  setValueLocal(form, 'f0', 'stable');
  const rewrite = () => {
    setValueLocal(form, 'f0', 'stable');
    isDirtyLocal(form);
    getDirtyFieldsLocal(form);
    getTouchedFieldsLocal(form);
    getValuesLocal(form);
  };
  await bench('equal rewrite + formState wake', rewrite).run(RUN_OPTIONS);
  const result = await bench('equal rewrite + formState wake', rewrite).run(
    RUN_OPTIONS
  );
  // Local mean 0.00075ms (2026-09); bound catches a removed bailout (the
  // full pipeline costs ~0.16ms) while absorbing shared-runner noise.
  assertBound(result, 0.05);
});
