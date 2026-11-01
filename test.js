// node test.js — the only real logic that can be checked without VS Code running.
const assert = require('assert');
const shift = (o, c) => (o <= c.rangeOffset ? o
  : o >= c.rangeOffset + c.rangeLength ? o + c.text.length - c.rangeLength
    : c.rangeOffset);

const ins = { rangeOffset: 10, rangeLength: 0, text: 'abc' };
assert.equal(shift(5, ins), 5, 'before an insert: unmoved');
assert.equal(shift(20, ins), 23, 'after an insert: pushed right');

const del = { rangeOffset: 10, rangeLength: 5, text: '' };
assert.equal(shift(5, del), 5, 'before a delete: unmoved');
assert.equal(shift(20, del), 15, 'after a delete: pulled left');
assert.equal(shift(12, del), 10, 'inside a delete: collapses to the edit');

const rep = { rangeOffset: 10, rangeLength: 5, text: 'xxxxxxx' };
assert.equal(shift(20, rep), 22, 'after a longer replacement: pushed right');
console.log('ok');
