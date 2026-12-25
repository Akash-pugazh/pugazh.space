const { test } = require('node:test');
const assert = require('node:assert/strict');
const { decode, encode, toggle, firmware, busTime } = require('../frame.js');
const sample = '00 00 80 00 00 00 00 00 00 00 00 04 00 00 00 00 00';

test('wire bytes are low first per common, with a separate RAM pointer', () => {
  const words = new Uint16Array(8);
  toggle(words, 2, 5);
  toggle(words, 15, 0);
  assert.equal(encode(words), sample);
  toggle(words, 15, 0);
  assert.equal(words[0], 0);
  assert.deepEqual(
    [...decode(sample.replaceAll('00', '0x00,').replace(/,$/, ''))],
    [32768, 0, 0, 0, 0, 4, 0, 0],
  );
});
test('reject partial or misaligned writes instead of guessing', () => {
  for (const bad of [
    '00',
    sample + ' 00',
    sample.replace('04', 'GG'),
    sample.replace('00', '01'),
    sample.replace('04', '104'),
  ])
    assert.throws(() => decode(bad));
});
test('include the address and ACK bits, without counting bus stalls', () => {
  assert.equal(busTime(400), 405);
  assert.equal(busTime(100), 1620);
});
test('export retains the board config and the exact captured LED rows', () => {
  const src = firmware(decode(sample), 0x75, 100, 8);
  assert.match(src, /0x75/);
  assert.match(src, /100000/);
  assert.match(src, /0x8000, 0x0000, 0x0000, 0x0000, 0x0000, 0x0004/);
  assert.match(src, /ht16k33_set_brightness\(disp, 8\)/);
  assert.match(src, /ht16k33_flush\(disp\)/);
});
