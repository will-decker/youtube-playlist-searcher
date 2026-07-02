const test = require('node:test');
const assert = require('node:assert/strict');

const { parsePlaylistId } = require('../lib/playlistId');

test('parses playlist IDs from common YouTube URL shapes', () => {
  assert.equal(
    parsePlaylistId('https://www.youtube.com/playlist?list=PLabc123_DEF-456').playlistId,
    'PLabc123_DEF-456'
  );
  assert.equal(
    parsePlaylistId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLabc123_DEF-456').playlistId,
    'PLabc123_DEF-456'
  );
  assert.equal(
    parsePlaylistId('https://youtu.be/dQw4w9WgXcQ?list=PLabc123_DEF-456').playlistId,
    'PLabc123_DEF-456'
  );
});

test('accepts a trimmed bare playlist ID', () => {
  assert.equal(parsePlaylistId('  PLabc123_DEF-456  ').playlistId, 'PLabc123_DEF-456');
});

test('rejects empty input, video-only URLs, and malformed IDs', () => {
  assert.equal(parsePlaylistId('').error, 'Paste a YouTube playlist URL or playlist ID.');
  assert.equal(
    parsePlaylistId('https://www.youtube.com/watch?v=dQw4w9WgXcQ').error,
    'That YouTube URL does not include a playlist ID.'
  );
  assert.equal(
    parsePlaylistId('not a playlist id').error,
    'Playlist IDs can only contain letters, numbers, underscores, and hyphens.'
  );
});
