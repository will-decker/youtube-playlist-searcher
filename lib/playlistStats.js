const { getPlaylistMetadata } = require('./playlistMetadata');
const filterVisibleVideos = require('./filterVisibleVideos');

const ISO_DURATION_REGEX = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/;

function parseIsoDuration(iso) {
  if (typeof iso !== 'string') return null;
  const trimmed = iso.trim();
  if (!trimmed || trimmed === 'P' || trimmed === 'PT') return null;

  const match = trimmed.match(ISO_DURATION_REGEX);
  if (!match) return null;

  const [, daysStr, hoursStr, minutesStr, secondsStr] = match;
  if (!daysStr && !hoursStr && !minutesStr && !secondsStr) return null;

  const days = Number(daysStr || 0);
  const hours = Number(hoursStr || 0);
  const minutes = Number(minutesStr || 0);
  const seconds = Number(secondsStr || 0);

  return days * 86400 + hours * 3600 + minutes * 60 + seconds;
}

function formatDuration(totalSeconds) {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '0m';

  const whole = Math.floor(totalSeconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const seconds = whole % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  if (minutes > 0) {
    return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
  }
  return `${seconds}s`;
}

function formatVideoDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return null;

  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const secs = whole % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

function getVideoDurationSeconds(item) {
  if (!item || typeof item !== 'object') return null;

  if (typeof item.durationSeconds === 'number' && Number.isFinite(item.durationSeconds) && item.durationSeconds >= 0) {
    return Math.floor(item.durationSeconds);
  }
  if (typeof item.duration_seconds === 'number' && Number.isFinite(item.duration_seconds) && item.duration_seconds >= 0) {
    return Math.floor(item.duration_seconds);
  }
  if (typeof item.contentDetails?.duration === 'string') {
    return parseIsoDuration(item.contentDetails.duration);
  }
  return null;
}

function isVideoUnavailable(item) {
  if (!item || typeof item !== 'object') return true;
  if (item.availability === 'metadata_unavailable' || item.availability === 'unavailable') {
    return true;
  }

  const metadata = getPlaylistMetadata(item);
  if (!metadata.videoId) return true;

  const privacyStatus = item.status?.privacyStatus;
  if (privacyStatus === 'private' || privacyStatus === 'privacyStatusUnspecified') {
    return true;
  }

  const rawTitle = item.snippet?.title;
  if (!rawTitle) return true;

  const normalizedTitle = rawTitle.trim().toLowerCase();
  if ((normalizedTitle === 'private video' || normalizedTitle === 'deleted video') && !metadata.uploader) {
    return true;
  }

  return false;
}

function getDuplicateVideoIds(items) {
  const counts = new Map();
  if (!Array.isArray(items)) return new Set();

  for (const item of items) {
    const videoId = getPlaylistMetadata(item).videoId;
    if (!videoId) continue;
    counts.set(videoId, (counts.get(videoId) || 0) + 1);
  }

  const duplicates = new Set();
  for (const [videoId, count] of counts.entries()) {
    if (count > 1) duplicates.add(videoId);
  }
  return duplicates;
}

function computePlaylistStats(items, { topCreatorsLimit = 5 } = {}) {
  const list = Array.isArray(items) ? items : [];
  const videoCounts = new Map();
  const creatorCounts = new Map();

  let totalDurationSeconds = 0;
  let knownDurationCount = 0;
  let unavailableCount = 0;

  for (const item of list) {
    const metadata = getPlaylistMetadata(item);

    if (metadata.videoId) {
      videoCounts.set(metadata.videoId, (videoCounts.get(metadata.videoId) || 0) + 1);
    }

    const duration = getVideoDurationSeconds(item);
    if (duration !== null) {
      totalDurationSeconds += duration;
      knownDurationCount += 1;
    }

    if (isVideoUnavailable(item)) {
      unavailableCount += 1;
    } else if (metadata.uploader) {
      creatorCounts.set(metadata.uploader, (creatorCounts.get(metadata.uploader) || 0) + 1);
    }
  }

  let duplicateCount = 0;
  let duplicateGroupCount = 0;
  const duplicateVideoIds = [];

  for (const [videoId, count] of videoCounts.entries()) {
    if (count > 1) {
      duplicateCount += count;
      duplicateGroupCount += 1;
      duplicateVideoIds.push(videoId);
    }
  }

  const topCreators = [...creatorCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, topCreatorsLimit);

  return {
    totalCount: list.length,
    totalDurationSeconds,
    knownDurationCount,
    formattedDuration: knownDurationCount > 0 ? formatDuration(totalDurationSeconds) : '—',
    duplicateCount,
    extraDuplicateCount: duplicateCount - duplicateGroupCount,
    duplicateGroupCount,
    duplicateVideoIds,
    unavailableCount,
    topCreators,
  };
}

function parseTimestamp(value) {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function filterAndSortPlaylistItems(
  items,
  { searchTerm = '', filter = 'all', sort = 'playlist' } = {}
) {
  const list = Array.isArray(items) ? items : [];
  const duplicateIds = getDuplicateVideoIds(list);
  const indexMap = new Map(list.map((item, idx) => [item, idx]));

  let result = filterVisibleVideos(list, searchTerm);

  if (filter === 'duplicates') {
    result = result.filter((item) => {
      const videoId = getPlaylistMetadata(item).videoId;
      return Boolean(videoId && duplicateIds.has(videoId));
    });
  } else if (filter === 'unavailable') {
    result = result.filter((item) => isVideoUnavailable(item));
  }

  if (sort === 'playlist') {
    return result;
  }

  const sorted = [...result];

  if (sort === 'newest' || sort === 'oldest') {
    const direction = sort === 'newest' ? -1 : 1;
    sorted.sort((a, b) => {
      const metaA = getPlaylistMetadata(a);
      const metaB = getPlaylistMetadata(b);
      const timeA = isVideoUnavailable(a) ? null : parseTimestamp(metaA.publishedAt || metaA.addedAt);
      const timeB = isVideoUnavailable(b) ? null : parseTimestamp(metaB.publishedAt || metaB.addedAt);

      if (timeA === null && timeB === null) return (indexMap.get(a) || 0) - (indexMap.get(b) || 0);
      if (timeA === null) return 1;
      if (timeB === null) return -1;
      if (timeA !== timeB) return (timeA - timeB) * direction;
      return (indexMap.get(a) || 0) - (indexMap.get(b) || 0);
    });
  } else if (sort === 'shortest' || sort === 'longest') {
    const direction = sort === 'shortest' ? 1 : -1;
    sorted.sort((a, b) => {
      const durA = getVideoDurationSeconds(a);
      const durB = getVideoDurationSeconds(b);

      if (durA === null && durB === null) return (indexMap.get(a) || 0) - (indexMap.get(b) || 0);
      if (durA === null) return 1;
      if (durB === null) return -1;
      if (durA !== durB) return (durA - durB) * direction;
      return (indexMap.get(a) || 0) - (indexMap.get(b) || 0);
    });
  }

  return sorted;
}

function escapeCsvCell(value) {
  const str = value == null ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function exportItemsToCsv(items) {
  const list = Array.isArray(items) ? items : [];
  const duplicateIds = getDuplicateVideoIds(list);
  const headers = [
    'Position',
    'Title',
    'Channel',
    'Duration',
    'DurationSeconds',
    'PublishedAt',
    'AddedAt',
    'Status',
    'VideoId',
    'URL',
  ];

  const rows = list.map((item, idx) => {
    const meta = getPlaylistMetadata(item);
    const durationSeconds = getVideoDurationSeconds(item);
    const unavailable = isVideoUnavailable(item);
    const duplicate = Boolean(meta.videoId && duplicateIds.has(meta.videoId));
    const status = unavailable
      ? 'unavailable'
      : duplicate
        ? 'duplicate'
        : 'available';
    const url = meta.videoId ? `https://www.youtube.com/watch?v=${meta.videoId}` : '';

    return [
      meta.position !== null ? meta.position + 1 : idx + 1,
      meta.title,
      meta.uploader || '',
      durationSeconds !== null ? formatVideoDuration(durationSeconds) : '',
      durationSeconds !== null ? durationSeconds : '',
      meta.publishedAt || '',
      meta.addedAt || '',
      status,
      meta.videoId || '',
      url,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\r\n');
}

function escapeMarkdownText(text) {
  return String(text || '').replace(/[\r\n]+/g, ' ').replace(/([\[\]])/g, '\\$1');
}

function exportItemsToMarkdown(items, { playlistId = '', stats = null } = {}) {
  const list = Array.isArray(items) ? items : [];
  const computed = stats || computePlaylistStats(list);
  const duplicateIds = getDuplicateVideoIds(list);

  const lines = [];
  lines.push(playlistId ? `# YouTube Playlist Export (${playlistId})` : '# YouTube Playlist Export');
  lines.push('');

  const summaryParts = [`${list.length} video${list.length === 1 ? '' : 's'}`];
  if (computed.knownDurationCount > 0) {
    summaryParts.push(`Total duration: ${computed.formattedDuration}`);
  }
  if (computed.duplicateCount > 0) {
    summaryParts.push(`${computed.duplicateCount} duplicate entries`);
  }
  if (computed.unavailableCount > 0) {
    summaryParts.push(`${computed.unavailableCount} unavailable`);
  }
  lines.push(`> ${summaryParts.join(' · ')}`);
  lines.push('');

  list.forEach((item, idx) => {
    const meta = getPlaylistMetadata(item);
    const durationSeconds = getVideoDurationSeconds(item);
    const unavailable = isVideoUnavailable(item);
    const duplicate = Boolean(meta.videoId && duplicateIds.has(meta.videoId));
    const url = meta.videoId ? `https://www.youtube.com/watch?v=${meta.videoId}` : null;
    const title = escapeMarkdownText(meta.title);

    const titlePart = url ? `[${title}](${url})` : title;
    const details = [];
    if (meta.uploader) details.push(meta.uploader);
    if (durationSeconds !== null) details.push(formatVideoDuration(durationSeconds));
    if (duplicate) details.push('Duplicate');
    if (unavailable) details.push('Unavailable');

    const suffix = details.length > 0 ? ` — ${details.join(' · ')}` : '';
    lines.push(`${idx + 1}. ${titlePart}${suffix}`);
  });

  return lines.join('\n') + '\n';
}

module.exports = {
  computePlaylistStats,
  exportItemsToCsv,
  exportItemsToMarkdown,
  filterAndSortPlaylistItems,
  formatDuration,
  formatVideoDuration,
  getDuplicateVideoIds,
  getVideoDurationSeconds,
  isVideoUnavailable,
  parseIsoDuration,
};
