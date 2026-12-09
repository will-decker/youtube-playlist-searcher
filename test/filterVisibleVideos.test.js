const test = require('node:test');
const assert = require('node:assert/strict');

const filterVisibleVideos = require('../lib/filterVisibleVideos');

const videos = [
  {
    snippet: {
      title: 'React Hooks Deep Dive',
      description: 'A closer look at custom hooks.',
      channelTitle: 'Playlist Owner',
      videoOwnerChannelTitle: 'Frontend Lab',
    },
  },
  {
    snippet: {
      title: 'Serverless Notes',
      description: 'Transcript search workflows for creators.',
      channelTitle: 'Playlist Owner',
      videoOwnerChannelTitle: 'Build Better',
    },
  },
  {
    snippet: {
      title: 'Private video',
      description: '',
      channelTitle: '',
    },
  },
  {
    snippet: {
      title: 'Deleted video',
      description: '',
      channelTitle: '',
    },
  },
];

test('matches visible videos by title, description, and channel', () => {
  assert.deepEqual(filterVisibleVideos(videos, 'react'), [videos[0]]);
  assert.deepEqual(filterVisibleVideos(videos, 'transcript'), [videos[1]]);
  assert.deepEqual(filterVisibleVideos(videos, 'frontend'), [videos[0]]);
});

test('keeps unavailable memberships visible for cleanup', () => {
  assert.deepEqual(filterVisibleVideos(videos, ''), videos);
});

test('searches the uploader rather than the playlist owner', () => {
  assert.deepEqual(filterVisibleVideos(videos, 'playlist owner'), []);
  assert.deepEqual(filterVisibleVideos(videos, 'build better'), [videos[1]]);
});

test('preserves legitimate titles mentioning private or deleted videos', () => {
  const entries = ['How to recover a deleted video', 'Share a private video'].map(title => ({ snippet: { title } }));
  assert.deepEqual(filterVisibleVideos(entries, ''), entries);
});

test('handles unavailable metadata without dropping the membership', () => {
  const entries = [{ id: 'missing-snippet' }];
  assert.deepEqual(filterVisibleVideos(entries, ''), entries);
});
