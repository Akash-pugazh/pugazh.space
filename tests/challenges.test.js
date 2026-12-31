const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buffer, delivery, agents } = require('../challenges');

test('UART receives before draining, reserves one slot and counts discarded bytes', () => {
  const result = buffer({ ring: 128, batch: 64 });
  assert.deepEqual(result.trace.slice(0, 4), [
    { peak: 72, lost: 0, left: 8 },
    { peak: 127, lost: 1, left: 127 },
    { peak: 127, lost: 96, left: 127 },
    { peak: 127, lost: 24, left: 63 },
  ]);
  assert.equal(result.ok, false);
});

test('UART needs both enough RAM for the peak and an empty queue by 120 ms', () => {
  const fit = buffer({ ring: 256, batch: 64 });
  assert.equal(fit.ok, true);
  assert.equal(fit.peak, 248);
  assert.equal(fit.ram, 320);
  assert.equal(fit.lost, 0);
  assert.equal(fit.left, 0);
  const slow = buffer({ ring: 224, batch: 48 });
  assert.ok(slow.left > 0 && slow.lost > 0 && !slow.ok);
  const large = buffer({ ring: 256, batch: 80 });
  assert.ok(large.ram > 320 && !large.lost && !large.ok);
});

const policy = { key: 'transfer', write: 'atomic', ttl: 60 };
const counts = (options) => delivery({ ...policy, ...options }).runs.map((run) => run.credits);

test('delivery replays a crash between durable writes, exposing both failure directions', () => {
  assert.deepEqual(counts({ write: 'credit' })[0], [2]);
  assert.deepEqual(counts({ write: 'receipt' })[0], [0]);
  assert.equal(delivery({ ...policy, write: 'credit' }).ok, false);
});

test('delivery distinguishes attempts, delayed duplicates and distinct transfers from one boat', () => {
  assert.deepEqual(counts({ key: 'attempt' })[1], [2]);
  assert.deepEqual(counts({ ttl: 45 })[2], [2]);
  assert.deepEqual(counts({ key: 'boat' })[3], [1, 0]);
  assert.deepEqual(counts(policy), [[1], [1], [1], [1, 1]]);
  assert.equal(delivery(policy).ok, true);
});

test('dispatch waits for prerequisites and the assigned worker, billing busy minutes only', () => {
  const result = agents({ A: 0, B: 1, C: 0, D: 1, E: 0, F: 1 });
  assert.deepEqual(
    result.timeline.map((job) => [job.id, job.start, job.finish]),
    [
      ['A', 0, 4],
      ['B', 4, 8],
      ['C', 4, 10],
      ['D', 8, 11],
      ['E', 10, 14],
      ['F', 14, 16],
    ],
  );
  assert.deepEqual(result.chain, ['A', 'C', 'E', 'F']);
  assert.equal(result.cost, 41);
  assert.equal(result.ok, true);
  assert.equal(agents({ A: 1, B: 1, C: 0, D: 1, E: 0, F: 0 }).ok, true);
});

test('dispatch rejects both serial baselines for different reasons', () => {
  const local = agents({ A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 });
  assert.deepEqual([local.minutes, local.cost, local.ok], [32, 32, false]);
  assert.deepEqual(local.chain, ['A', 'B', 'C', 'D', 'E', 'F']);
  const cloud = agents({ A: 1, B: 1, C: 1, D: 1, E: 1, F: 1 });
  assert.deepEqual([cloud.minutes, cloud.cost, cloud.ok], [16, 48, false]);
});

test('dispatch respects dependencies and resource limits for all 64 assignments', () => {
  const tasks = ['A', 'B', 'C', 'D', 'E', 'F'];
  const needs = { A: [], B: ['A'], C: ['A'], D: ['B'], E: ['B', 'C'], F: ['D', 'E'] };
  for (let mask = 0; mask < 64; mask++) {
    const plan = Object.fromEntries(tasks.map((id, i) => [id, (mask >> i) & 1]));
    const { timeline, minutes, cost, chain, ok } = agents(plan);
    const finish = {},
      free = [0, 0];
    let criticalTime = 0;
    for (const { id, worker, start, finish: end } of timeline) {
      assert.equal(worker, plan[id]);
      assert.equal(start, Math.max(free[worker], ...needs[id].map((parent) => finish[parent])));
      if (chain.includes(id)) criticalTime += end - start;
      free[worker] = finish[id] = end;
    }
    assert.equal(criticalTime, minutes);
    assert.equal(ok, minutes <= 16 && cost <= 41);
  }
});
