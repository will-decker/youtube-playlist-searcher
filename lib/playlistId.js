const PLAYLIST_ID_PATTERN = /^[A-Za-z0-9_-]{10,}$/;

function firstValue(value) {
  return Array.isArray(value) ? value[0] : value;
}

function validatePlaylistId(value) {
  if (!PLAYLIST_ID_PATTERN.test(value)) {
    return {
      error: 'Playlist IDs can only contain letters, numbers, underscores, and hyphens.',
    };
  }

  return { playlistId: value };
}

function parsePlaylistId(input) {
  const rawInput = firstValue(input);
  const trimmedInput = typeof rawInput === 'string' ? rawInput.trim() : '';

  if (!trimmedInput) {
    return { error: 'Paste a YouTube playlist URL or playlist ID.' };
  }

  try {
    const parsedUrl = new URL(trimmedInput);
    const listParam = parsedUrl.searchParams.get('list');

    if (listParam) {
      return validatePlaylistId(listParam.trim());
    }

    const playlistPathMatch = parsedUrl.pathname.match(/\/playlist\/([^/?#]+)/);
    if (playlistPathMatch) {
      return validatePlaylistId(decodeURIComponent(playlistPathMatch[1]).trim());
    }

    return { error: 'That YouTube URL does not include a playlist ID.' };
  } catch (error) {
    if (trimmedInput.includes('list=')) {
      const searchParams = new URLSearchParams(trimmedInput.split('?').pop());
      const listParam = searchParams.get('list');

      if (listParam) {
        return validatePlaylistId(listParam.trim());
      }
    }

    return validatePlaylistId(trimmedInput);
  }
}

module.exports = {
  parsePlaylistId,
};
