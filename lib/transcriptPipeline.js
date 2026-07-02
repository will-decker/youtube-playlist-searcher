const { YoutubeTranscript } = require('youtube-transcript');
const OpenAI = require('openai');
const { toFile } = require('openai');

const DEFAULT_TRANSCRIPTION_MODEL = 'gpt-4o-mini-transcribe';

function roundSeconds(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

function normalizeTranscriptLines(lines) {
  if (!Array.isArray(lines)) return [];

  return lines
    .filter((line) => line && typeof line.text === 'string' && line.text.trim())
    .map((line) => {
      const offset = Number(line.offset);
      const duration = Number(line.duration);
      const valuesLookLikeMs = duration > 100;

      return {
        text: line.text.trim(),
        offset: roundSeconds(valuesLookLikeMs ? offset / 1000 : offset),
        duration: roundSeconds(valuesLookLikeMs ? duration / 1000 : duration),
        lang: line.lang,
      };
    });
}

function getFallbackConfigStatus(env = process.env) {
  const provider = (env.TRANSCRIPT_FALLBACK_PROVIDER || '').toLowerCase();

  if (provider !== 'openai') {
    return {
      ready: false,
      provider: provider || 'disabled',
      message: 'OpenAI fallback is disabled. Set TRANSCRIPT_FALLBACK_PROVIDER=openai to enable it.',
    };
  }

  if (!env.OPENAI_API_KEY) {
    return {
      ready: false,
      provider: 'openai',
      message: 'OpenAI fallback is enabled, but OPENAI_API_KEY is not configured.',
    };
  }

  if (!env.TRANSCRIPT_AUDIO_SOURCE_URL_TEMPLATE) {
    return {
      ready: false,
      provider: 'openai',
      message:
        'OpenAI fallback is enabled, but no audio source is configured. Set TRANSCRIPT_AUDIO_SOURCE_URL_TEMPLATE with a {videoId} placeholder.',
    };
  }

  if (!env.TRANSCRIPT_AUDIO_SOURCE_URL_TEMPLATE.includes('{videoId}')) {
    return {
      ready: false,
      provider: 'openai',
      message: 'TRANSCRIPT_AUDIO_SOURCE_URL_TEMPLATE must include a {videoId} placeholder.',
    };
  }

  return {
    ready: true,
    provider: 'openai',
    message: 'OpenAI fallback is configured.',
  };
}

function buildAudioUrl(videoId, env = process.env) {
  return env.TRANSCRIPT_AUDIO_SOURCE_URL_TEMPLATE.replace(
    '{videoId}',
    encodeURIComponent(videoId)
  );
}

function linesFromPlainText(text, lang) {
  const cleanText = typeof text === 'string' ? text.trim() : '';
  if (!cleanText) return [];

  return [
    {
      text: cleanText,
      offset: 0,
      duration: 0,
      lang,
    },
  ];
}

async function transcribeWithOpenAI({ audioUrl, env = process.env, fetchImpl = fetch }) {
  const response = await fetchImpl(audioUrl);

  if (!response.ok) {
    throw new Error(`Audio source returned ${response.status}`);
  }

  const contentType = response.headers.get('content-type') || 'audio/mpeg';
  const extension = contentType.includes('webm')
    ? 'webm'
    : contentType.includes('mp4')
      ? 'mp4'
      : contentType.includes('wav')
        ? 'wav'
        : contentType.includes('mpeg') || contentType.includes('mp3')
          ? 'mp3'
          : 'mp3';
  const buffer = Buffer.from(await response.arrayBuffer());
  const file = await toFile(buffer, `youtube-audio.${extension}`, { type: contentType });
  const client = new OpenAI({ apiKey: env.OPENAI_API_KEY });

  const transcript = await client.audio.transcriptions.create({
    file,
    model: env.OPENAI_TRANSCRIBE_MODEL || DEFAULT_TRANSCRIPTION_MODEL,
  });

  return transcript.text || '';
}

async function resolveTranscript(videoId, options = {}) {
  const env = options.env || process.env;
  const fetchPublicTranscript =
    options.fetchPublicTranscript ||
    ((id) => YoutubeTranscript.fetchTranscript(id, { lang: env.TRANSCRIPT_LANGUAGE || 'en' }));
  const transcribeFallback = options.transcribeWithOpenAI || transcribeWithOpenAI;

  try {
    const publicTranscript = normalizeTranscriptLines(await fetchPublicTranscript(videoId));

    if (publicTranscript.length > 0) {
      return {
        status: 'ready',
        source: 'youtube-transcript',
        transcript: publicTranscript,
        message: 'Public captions loaded.',
      };
    }
  } catch (error) {
    console.warn('Public transcript fetch failed:', error.message);
  }

  const fallbackStatus = getFallbackConfigStatus(env);

  if (!fallbackStatus.ready) {
    return {
      status: 'fallback_unconfigured',
      source: fallbackStatus.provider,
      transcript: [],
      message: fallbackStatus.message,
    };
  }

  try {
    const text = await transcribeFallback({
      audioUrl: buildAudioUrl(videoId, env),
      env,
      fetchImpl: options.fetchImpl,
      videoId,
    });
    const transcript = normalizeTranscriptLines(
      linesFromPlainText(text, env.TRANSCRIPT_LANGUAGE || undefined)
    );

    if (transcript.length > 0) {
      return {
        status: 'ready',
        source: 'openai',
        transcript,
        message: 'Transcript generated with OpenAI fallback.',
      };
    }

    return {
      status: 'unavailable',
      source: 'openai',
      transcript: [],
      message: 'OpenAI fallback completed but returned no transcript text.',
    };
  } catch (error) {
    console.warn('OpenAI transcript fallback failed:', error.message);

    return {
      status: 'error',
      source: 'openai',
      transcript: [],
      message: 'OpenAI fallback failed while generating the transcript.',
    };
  }
}

module.exports = {
  DEFAULT_TRANSCRIPTION_MODEL,
  buildAudioUrl,
  getFallbackConfigStatus,
  linesFromPlainText,
  normalizeTranscriptLines,
  resolveTranscript,
  transcribeWithOpenAI,
};
