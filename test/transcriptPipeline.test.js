const test = require('node:test');
const assert = require('node:assert/strict');

const {
  getFallbackConfigStatus,
  normalizeTranscriptLines,
  resolveTranscript,
} = require('../lib/transcriptPipeline');

test('normalizes millisecond transcript offsets to seconds', () => {
  const lines = normalizeTranscriptLines([
    { text: 'Hello world', offset: 10349, duration: 1000, lang: 'en' },
  ]);

  assert.deepEqual(lines, [
    {
      text: 'Hello world',
      offset: 10,
      duration: 1,
      lang: 'en',
    },
  ]);
});

test('keeps second-based transcript offsets unchanged', () => {
  const lines = normalizeTranscriptLines([
    { text: 'Already seconds', offset: 61.45, duration: 4.2, lang: 'en' },
  ]);

  assert.deepEqual(lines, [
    {
      text: 'Already seconds',
      offset: 61,
      duration: 4,
      lang: 'en',
    },
  ]);
});

test('keeps long second-based segments (600s offset, 101s duration) in seconds', () => {
  const lines = normalizeTranscriptLines([
    { text: 'Intro', offset: 12, duration: 8, lang: 'en' },
    { text: 'Long chapter segment', offset: 600, duration: 101, lang: 'en' },
  ]);

  assert.deepEqual(lines, [
    { text: 'Intro', offset: 12, duration: 8, lang: 'en' },
    { text: 'Long chapter segment', offset: 600, duration: 101, lang: 'en' },
  ]);

  const singleLine = normalizeTranscriptLines([
    { text: 'Standalone long segment', offset: 600, duration: 101, lang: 'en' },
  ]);

  assert.deepEqual(singleLine, [
    { text: 'Standalone long segment', offset: 600, duration: 101, lang: 'en' },
  ]);
});

test('normalizes short-duration millisecond cues (61000ms offset, 80ms duration) to seconds', () => {
  const singleLine = normalizeTranscriptLines([
    { text: 'Quick cue', offset: 61000, duration: 80, lang: 'en' },
  ]);

  assert.deepEqual(singleLine, [
    { text: 'Quick cue', offset: 61, duration: 0, lang: 'en' },
  ]);

  const multiLine = normalizeTranscriptLines([
    { text: 'Regular ms cue', offset: 58000, duration: 2400, lang: 'en' },
    { text: 'Short ms cue', offset: 61000, duration: 80, lang: 'en' },
  ]);

  assert.deepEqual(multiLine, [
    { text: 'Regular ms cue', offset: 58, duration: 2, lang: 'en' },
    { text: 'Short ms cue', offset: 61, duration: 0, lang: 'en' },
  ]);
});

test('returns the public caption fast path when youtube-transcript has lines', async () => {
  const result = await resolveTranscript('abc123def45', {
    fetchPublicTranscript: async () => [
      { text: 'Fast caption', offset: 1500, duration: 1000, lang: 'en' },
    ],
  });

  assert.equal(result.status, 'ready');
  assert.equal(result.source, 'youtube-transcript');
  assert.deepEqual(result.transcript, [
    { text: 'Fast caption', offset: 1, duration: 1, lang: 'en' },
  ]);
});

test('skips OpenAI fallback with actionable config status when audio source is missing', async () => {
  const result = await resolveTranscript('abc123def45', {
    env: {
      OPENAI_API_KEY: 'present',
      TRANSCRIPT_FALLBACK_PROVIDER: 'openai',
    },
    fetchPublicTranscript: async () => [],
  });

  assert.equal(result.status, 'fallback_unconfigured');
  assert.equal(result.source, 'openai');
  assert.match(result.message, /audio source/i);
  assert.deepEqual(result.transcript, []);
});

test('uses OpenAI fallback when key and audio URL template are configured', async () => {
  const result = await resolveTranscript('abc123def45', {
    env: {
      OPENAI_API_KEY: 'present',
      TRANSCRIPT_FALLBACK_PROVIDER: 'openai',
      TRANSCRIPT_AUDIO_SOURCE_URL_TEMPLATE: 'https://audio.example.test/{videoId}.mp3',
    },
    fetchPublicTranscript: async () => [],
    transcribeWithOpenAI: async ({ audioUrl }) => {
      assert.equal(audioUrl, 'https://audio.example.test/abc123def45.mp3');
      return 'Fallback transcript text';
    },
  });

  assert.equal(result.status, 'ready');
  assert.equal(result.source, 'openai');
  assert.deepEqual(result.transcript, [
    {
      text: 'Fallback transcript text',
      offset: 0,
      duration: 0,
      lang: undefined,
    },
  ]);
});

test('reports missing OpenAI API key separately from missing audio source', () => {
  const status = getFallbackConfigStatus({
    TRANSCRIPT_FALLBACK_PROVIDER: 'openai',
    TRANSCRIPT_AUDIO_SOURCE_URL_TEMPLATE: 'https://audio.example.test/{videoId}.mp3',
  });

  assert.equal(status.ready, false);
  assert.match(status.message, /OPENAI_API_KEY/);
});
