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
    headers: {},
    setHeader(name, value) {
      this.headers[name] = value;
    },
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

test('enriches playlist items with durations from videos.list while preserving duplicate memberships', async () => {
  const playlistItems = [
    { id: 'member-1', snippet: { resourceId: { videoId: 'vid-a' } }, contentDetails: { videoPublishedAt: '2025-01-01T00:00:00Z' } },
    { id: 'member-2', snippet: { resourceId: { videoId: 'vid-a' } }, contentDetails: { videoPublishedAt: '2025-01-01T00:00:00Z' } },
    { id: 'member-3', snippet: { resourceId: { videoId: 'vid-b' } } },
  ];

  const requestedUrls = [];
  const handler = createPlaylistHandler({
    env: { YOUTUBE_API_KEY: 'test-key' },
    logger: silentLogger,
    fetch: async (rawUrl) => {
      requestedUrls.push(new URL(rawUrl));
      if (rawUrl.includes('/playlistItems')) {
        return { ok: true, json: async () => ({ items: playlistItems }) };
      }
      if (rawUrl.includes('/videos')) {
        return {
          ok: true,
          json: async () => ({
            items: [
              { id: 'vid-a', contentDetails: { duration: 'PT4M13S' } },
              { id: 'vid-b', contentDetails: { duration: 'PT1H0M0S' } },
            ],
          }),
        };
      }
      throw new Error(`Unexpected URL: ${rawUrl}`);
    },
  });

  const res = createResponse();
  await handler({ method: 'GET', query: { playlistId: 'PLabc123_DEF-456' } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(requestedUrls.length, 2);
  assert.equal(requestedUrls[1].searchParams.get('part'), 'contentDetails');
  assert.equal(requestedUrls[1].searchParams.get('id'), 'vid-a,vid-b');
  assert.equal(res.body.items.length, 3);
  assert.equal(res.body.items[0].id, 'member-1');
  assert.equal(res.body.items[0].durationSeconds, 253);
  assert.equal(res.body.items[0].contentDetails.duration, 'PT4M13S');
  assert.equal(res.body.items[0].contentDetails.videoPublishedAt, '2025-01-01T00:00:00Z');
  assert.equal(res.body.items[1].id, 'member-2');
  assert.equal(res.body.items[1].durationSeconds, 253);
  assert.equal(res.body.items[2].durationSeconds, 3600);
});

test('falls back gracefully when videos.list fails during duration enrichment', async () => {
  const playlistItems = [
    { id: 'member-1', snippet: { resourceId: { videoId: 'vid-a' } } },
  ];

  const handler = createPlaylistHandler({
    env: { YOUTUBE_API_KEY: 'test-key' },
    logger: silentLogger,
    fetch: async (rawUrl) => {
      if (rawUrl.includes('/playlistItems')) {
        return { ok: true, json: async () => ({ items: playlistItems }) };
      }
      return { ok: false, status: 500, json: async () => ({ error: { message: 'boom' } }) };
    },
  });

  const res = createResponse();
  await handler({ method: 'GET', query: { playlistId: 'PLabc123_DEF-456' } }, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.items, playlistItems);
});

test('rejects non-GET requests with 405 and Allow header', async () => {
  const handler = createPlaylistHandler({
    env: { YOUTUBE_API_KEY: 'test-key' },
    logger: silentLogger,
  });
  const res = createResponse();

  await handler({ method: 'POST', query: { playlistId: 'PLabc123_DEF-456' } }, res);

  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, 'GET');
});

test('rate limits excessive requests from the same IP with 429', async () => {
  const handler = createPlaylistHandler({
    env: { YOUTUBE_API_KEY: 'test-key' },
    logger: silentLogger,
    rateLimit: { maxRequests: 2, windowMs: 60_000 },
    fetch: async (rawUrl) => {
      if (rawUrl.includes('/playlistItems')) {
        return { ok: true, json: async () => ({ items: [] }) };
      }
      return { ok: true, json: async () => ({ items: [] }) };
    },
  });

  const req = {
    method: 'GET',
    headers: { 'x-forwarded-for': '203.0.113.10' },
    query: { playlistId: 'PLabc123_DEF-456' },
  };

  const res1 = createResponse();
  await handler(req, res1);
  assert.equal(res1.statusCode, 200);

  const res2 = createResponse();
  await handler(req, res2);
  assert.equal(res2.statusCode, 200);

  const res3 = createResponse();
  await handler(req, res3);
  assert.equal(res3.statusCode, 429);
  assert.ok(Number(res3.headers['Retry-After']) >= 1);
});
