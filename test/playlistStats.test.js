const test = require('node:test');
const assert = require('node:assert/strict');

const {
  computePlaylistStats,
  exportItemsToCsv,
  exportItemsToMarkdown,
  filterAndSortPlaylistItems,
  formatDuration,
  formatVideoDuration,
  isVideoUnavailable,
  parseIsoDuration,
} = require('../lib/playlistStats');

test('parseIsoDuration parses YouTube ISO-8601 durations accurately', () => {
  assert.equal(parseIsoDuration('PT4M13S'), 253);
  assert.equal(parseIsoDuration('PT1H2M10S'), 3730);
  assert.equal(parseIsoDuration('PT45S'), 45);
  assert.equal(parseIsoDuration('PT2H'), 7200);
  assert.equal(parseIsoDuration('P1DT2H3M4S'), 93784);
  assert.equal(parseIsoDuration('PT0S'), 0);
  assert.equal(parseIsoDuration('PT'), null);
  assert.equal(parseIsoDuration('invalid'), null);
  assert.equal(parseIsoDuration(null), null);
});

test('formatDuration formats playlist totals and video timestamps cleanly', () => {
  assert.equal(formatDuration(4 * 3600 + 18 * 60), '4h 18m');
  assert.equal(formatDuration(3600), '1h 0m');
  assert.equal(formatDuration(253), '4m 13s');
  assert.equal(formatDuration(120), '2m');
  assert.equal(formatDuration(45), '45s');
  assert.equal(formatDuration(0), '0m');

  assert.equal(formatVideoDuration(253), '4:13');
  assert.equal(formatVideoDuration(3725), '1:02:05');
  assert.equal(formatVideoDuration(45), '0:45');
  assert.equal(formatVideoDuration(null), null);
});

test('isVideoUnavailable distinguishes deleted/private entries from normal videos', () => {
  assert.equal(
    isVideoUnavailable({
      id: 'm1',
      snippet: {
        title: 'How to recover a deleted video',
        videoOwnerChannelTitle: 'Creator Lab',
        resourceId: { videoId: 'vid-1' },
      },
      status: { privacyStatus: 'public' },
    }),
    false
  );

  assert.equal(
    isVideoUnavailable({
      id: 'm2',
      snippet: {
        title: 'Private video',
        resourceId: { videoId: 'vid-2' },
      },
    }),
    true
  );

  assert.equal(
    isVideoUnavailable({
      id: 'm3',
      snippet: {
        title: 'Deleted video',
        resourceId: { videoId: 'vid-3' },
      },
      status: { privacyStatus: 'privacyStatusUnspecified' },
    }),
    true
  );

  assert.equal(
    isVideoUnavailable({
      id: 'm4',
      snippet: { title: 'No video ID' },
    }),
    true
  );
});

const sampleItems = [
  {
    id: 'm1',
    snippet: {
      title: 'Intro to Systems',
      description: 'Overview video',
      videoOwnerChannelTitle: 'Studio Alpha',
      publishedAt: '2026-01-01T00:00:00Z',
      position: 0,
      resourceId: { videoId: 'vid-dup' },
    },
    contentDetails: {
      videoPublishedAt: '2024-05-01T00:00:00Z',
      duration: 'PT1H0M0S',
    },
    status: { privacyStatus: 'public' },
  },
  {
    id: 'm2',
    snippet: {
      title: 'Intro to Systems',
      description: 'Duplicate entry',
      videoOwnerChannelTitle: 'Studio Alpha',
      publishedAt: '2026-01-02T00:00:00Z',
      position: 1,
      resourceId: { videoId: 'vid-dup' },
    },
    contentDetails: {
      videoPublishedAt: '2024-05-01T00:00:00Z',
      duration: 'PT1H0M0S',
    },
    status: { privacyStatus: 'public' },
  },
  {
    id: 'm3',
    snippet: {
      title: 'Quick Tip',
      description: 'Short clip',
      videoOwnerChannelTitle: 'Beta Channel',
      publishedAt: '2026-01-03T00:00:00Z',
      position: 2,
      resourceId: { videoId: 'vid-short' },
    },
    contentDetails: {
      videoPublishedAt: '2025-11-10T00:00:00Z',
      duration: 'PT2M30S',
    },
    status: { privacyStatus: 'public' },
  },
  {
    id: 'm4',
    snippet: {
      title: 'Deleted video',
      description: '',
      publishedAt: '2026-01-04T00:00:00Z',
      position: 3,
      resourceId: { videoId: 'vid-gone' },
    },
    status: { privacyStatus: 'privacyStatusUnspecified' },
  },
];

test('computePlaylistStats aggregates counts, total duration, duplicates, unavailable, and top creators', () => {
  const stats = computePlaylistStats(sampleItems);

  assert.equal(stats.totalCount, 4);
  assert.equal(stats.totalDurationSeconds, 7350);
  assert.equal(stats.knownDurationCount, 3);
  assert.equal(stats.formattedDuration, '2h 2m');
  assert.equal(stats.duplicateCount, 2);
  assert.equal(stats.extraDuplicateCount, 1);
  assert.equal(stats.duplicateGroupCount, 1);
  assert.deepEqual(stats.duplicateVideoIds, ['vid-dup']);
  assert.equal(stats.unavailableCount, 1);
  assert.deepEqual(stats.topCreators, [
    { name: 'Studio Alpha', count: 2 },
    { name: 'Beta Channel', count: 1 },
  ]);
});

test('filterAndSortPlaylistItems supports filter pills and sort orders cleanly', () => {
  const duplicates = filterAndSortPlaylistItems(sampleItems, { filter: 'duplicates' });
  assert.deepEqual(duplicates.map((v) => v.id), ['m1', 'm2']);

  const unavailable = filterAndSortPlaylistItems(sampleItems, { filter: 'unavailable' });
  assert.deepEqual(unavailable.map((v) => v.id), ['m4']);

  const shortest = filterAndSortPlaylistItems(sampleItems, { sort: 'shortest' });
  assert.deepEqual(shortest.map((v) => v.id), ['m3', 'm1', 'm2', 'm4']);

  const longest = filterAndSortPlaylistItems(sampleItems, { sort: 'longest' });
  assert.deepEqual(longest.map((v) => v.id), ['m1', 'm2', 'm3', 'm4']);

  const newest = filterAndSortPlaylistItems(sampleItems, { sort: 'newest' });
  assert.deepEqual(newest.map((v) => v.id), ['m3', 'm1', 'm2', 'm4']);

  const oldest = filterAndSortPlaylistItems(sampleItems, { sort: 'oldest' });
  assert.deepEqual(oldest.map((v) => v.id), ['m1', 'm2', 'm3', 'm4']);
});

test('exportItemsToCsv and exportItemsToMarkdown produce valid exports', () => {
  const csv = exportItemsToCsv(sampleItems);
  const csvLines = csv.split('\r\n');
  assert.equal(csvLines.length, 5);
  assert.match(csvLines[0], /^Position,Title,Channel,Duration/);
  assert.match(csvLines[1], /Intro to Systems,Studio Alpha,1:00:00,3600/);
  assert.match(csvLines[4], /unavailable/);

  const md = exportItemsToMarkdown(sampleItems, { playlistId: 'PL_test_123' });
  assert.match(md, /# YouTube Playlist Export \(PL_test_123\)/);
  assert.match(md, /Total duration: 2h 2m/);
  assert.match(md, /\[Intro to Systems\]\(https:\/\/www\.youtube\.com\/watch\?v=vid-dup\)/);
  assert.match(md, /Duplicate/);
  assert.match(md, /Unavailable/);
});
