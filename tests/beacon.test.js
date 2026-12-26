const { test } = require('node:test');
const assert = require('node:assert/strict');
const beacon = require('../beacon');

test('repair requires the three changed LED bytes in either order and never changes initial RAM', () => {
  const source = beacon.initial();
  const before = source.slice();
  const result = beacon.patch(source, '0B 03\n04 A4\n09 03');
  assert.deepEqual(source, before);
  assert.equal(result.errors.length, 0);
  assert.deepEqual(result.words, beacon.target);
  assert.deepEqual(
    beacon.patch(source, '04 A4').errors.map((e) => e.com),
    [4, 5],
  );
});
test('RAM patch validates address space, wire bytes, duplicate addresses and the write budget', () => {
  const ram = beacon.initial();
  for (const input of ['10 00', 'AG 01', '00 012', '0B 03\n0b 03', '00 00\n01 01\n02 00\n03 00', ''])
    assert.throws(() => beacon.patch(ram, input));
  assert.equal(beacon.patch(ram, '0A FE').words[5] & 255, 254);
});
