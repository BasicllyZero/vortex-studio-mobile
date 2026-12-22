// Run: node --test   (needs `npm install --no-save fzstd@0.1.1`)
const test = require('node:test');
const assert = require('node:assert');
const Vrtx = require('../app/src/main/assets/vrtx.js');
const { decompress } = require('fzstd');

function sample() {
  const name = Buffer.from('CenterBox');
  const data = Buffer.alloc(3 + 8 + name.length + 56 + 5);
  data.writeUInt32LE(name.length, 3);
  name.copy(data, 11);
  [1, 2, 3, 0, 0, 0, 1, 4, 5, 6, 1, 0, 0, 1].forEach((v, i) => data.writeFloatLE(v, 11 + name.length + i * 4));
  return new Uint8Array(data);
}

test('finds, patches and round-trips a part', () => {
  const data = sample();
  const [part] = Vrtx.findParts(data);
  assert.deepStrictEqual([part.name, part.pos, part.size], ['CenterBox', [1, 2, 3], [4, 5, 6]]);
  Vrtx.patch(data, part, 'pos', [10, 20, 30]);
  const again = Vrtx.parse(Vrtx.write(data), decompress);
  assert.deepStrictEqual(again.data, data);
  assert.deepStrictEqual(again.parts[0].pos, [10, 20, 30]);
});

test('round-trips data larger than one zstd block', () => {
  const data = new Uint8Array(300000).map((_, i) => i % 251);
  assert.deepStrictEqual(Vrtx.parse(Vrtx.write(data), decompress).data, data);
});
