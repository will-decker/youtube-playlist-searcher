const test = require('node:test');
const assert = require('node:assert/strict');
const { getPlaylistMetadata } = require('../lib/playlistMetadata');

test('keeps membership identity, upload date, added date, and uploader distinct', () => {
  const metadata = getPlaylistMetadata({
    id: 'membership-1',
    snippet: {
      title: 'Foundational tutorial',
      channelTitle: 'Playlist Owner',
      videoOwnerChannelTitle: 'Video Uploader',
      publishedAt: '2026-10-30T00:00:00Z',
      position: 0,
      resourceId: { videoId: 'video-1' },
    },
    contentDetails: { videoPublishedAt: '2018-01-01T00:00:00Z' },
  });
  assert.equal(metadata.playlistItemId, 'membership-1');
  assert.equal(metadata.videoId, 'video-1');
  assert.equal(metadata.uploader, 'Video Uploader');
  assert.equal(metadata.addedAt, '2026-10-30T00:00:00Z');
  assert.equal(metadata.publishedAt, '2018-01-01T00:00:00Z');
  assert.equal(metadata.position, 0);
});

test('does not substitute the playlist owner or added date for missing video metadata', () => {
  const metadata = getPlaylistMetadata({
    id: 'unavailable-membership',
    snippet: { channelTitle: 'Playlist Owner', publishedAt: '2026-10-30T00:00:00Z' },
  });
  assert.equal(metadata.playlistItemId, 'unavailable-membership');
  assert.equal(metadata.uploader, '');
  assert.equal(metadata.publishedAt, null);
});
