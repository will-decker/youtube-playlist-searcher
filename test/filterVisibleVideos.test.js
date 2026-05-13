const test = require('node:test');
const assert = require('node:assert/strict');

const filterVisibleVideos = require('../lib/filterVisibleVideos');

const videos = [
  {
    snippet: {
      title: 'React Hooks Deep Dive',
      description: 'A closer look at custom hooks.',
      channelTitle: 'Frontend Lab',
    },
  },
  {
    snippet: {
      title: 'Serverless Notes',
      description: 'Transcript search workflows for creators.',
      channelTitle: 'Build Better',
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

test('returns visible loaded videos for an empty search term', () => {
  assert.deepEqual(filterVisibleVideos(videos, ''), [videos[0], videos[1]]);
});
