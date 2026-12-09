const test = require('node:test');
const assert = require('node:assert/strict');

const { createPlaylistHandler } = require('../lib/playlistApi');

const silentLogger = {
  error() {},
};

test('requests publication and availability metadata and preserves membership identities', async () => {
  const items = [{ id: 'membership-one', snippet: { resourceId: { videoId: 'same-video' } } }, { id: 'membership-two', snippet: { resourceId: { videoId: 'same-video' } } }];
  const handler = createPlaylistHandler({
    env: { YOUTUBE_API_KEY: 'test-key' }, logger: silentLogger,
    fetch: async value => {
      const url = new URL(value);
      assert.equal(url.searchParams.get('part'), 'snippet,contentDetails,status');
      assert.equal(url.searchParams.get('pageToken'), 'page-two');
      return { ok: true, json: async () => ({ items }) };
    },
  });
  const res = createResponse();
  await handler({ method: 'GET', query: { playlistId: 'PLabc123_DEF-456', pageToken: 'page-two' } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.items, items);
});

function createResponse() {
  return {
    statusCode: undefined,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test('returns 400 and skips YouTube when playlist input is invalid', async () => {
  let fetchCalled = false;
  const handler = createPlaylistHandler({
    env: { YOUTUBE_API_KEY: 'test-key' },
    logger: silentLogger,
    fetch: async () => {
      fetchCalled = true;
    },
  });
  const res = createResponse();

  await handler({ method: 'GET', query: { playlistId: 'not a playlist id' } }, res);

  assert.equal(res.statusCode, 400);
  assert.equal(fetchCalled, false);
  assert.match(res.body.error, /playlist ids/i);
});

test('returns 503 and skips YouTube when the API key is missing', async () => {
  let fetchCalled = false;
  const handler = createPlaylistHandler({
    env: {},
    logger: silentLogger,
    fetch: async () => {
      fetchCalled = true;
    },
  });
  const res = createResponse();

  await handler({ method: 'GET', query: { playlistId: 'PLabc123_DEF-456' } }, res);

  assert.equal(res.statusCode, 503);
  assert.equal(fetchCalled, false);
  assert.match(res.body.error, /YOUTUBE_API_KEY/);
});

test('maps YouTube error responses without leaking the API key', async () => {
  const handler = createPlaylistHandler({
    env: { YOUTUBE_API_KEY: 'secret-key' },
    logger: silentLogger,
    fetch: async (url) => {
      assert.equal(url.includes('key=secret-key'), true);
      return {
        ok: false,
        status: 403,
        json: async () => ({ error: { message: 'The request cannot be completed.' } }),
      };
    },
  });
  const res = createResponse();

  await handler({ method: 'GET', query: { playlistId: 'PLabc123_DEF-456' } }, res);

  assert.equal(res.statusCode, 502);
  assert.equal(res.body.error, 'The request cannot be completed.');
  assert.equal(JSON.stringify(res.body).includes('secret-key'), false);
});

test('rejects malformed YouTube success payloads', async () => {
  const handler = createPlaylistHandler({
    env: { YOUTUBE_API_KEY: 'test-key' },
    logger: silentLogger,
    fetch: async () => ({
      ok: true,
      json: async () => ({ nextPageToken: 'abc' }),
    }),
  });
  const res = createResponse();

  await handler({ method: 'GET', query: { playlistId: 'PLabc123_DEF-456' } }, res);

  assert.equal(res.statusCode, 502);
  assert.match(res.body.error, /unexpected response/i);
});
