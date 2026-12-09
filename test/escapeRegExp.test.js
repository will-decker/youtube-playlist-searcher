const test = require('node:test');
const assert = require('node:assert/strict');

const escapeRegExp = require('../lib/escapeRegExp');

test('escapes user search text before building a regular expression', () => {
  const searchText = 'playlist (v2) [draft]?';
  const expression = new RegExp(`(${escapeRegExp(searchText)})`, 'gi');

  assert.deepEqual('A playlist (v2) [draft]? note'.split(expression), [
    'A ',
    'playlist (v2) [draft]?',
    ' note',
  ]);
});
