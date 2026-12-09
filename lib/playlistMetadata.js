// Playlist membership dates and channel fields have different meanings from
// the publication date and uploader of the underlying video.
function getPlaylistMetadata(item) {
  const snippet = item?.snippet || {};
  return {
    playlistItemId: item?.id,
    videoId: item?.contentDetails?.videoId || snippet.resourceId?.videoId,
    title: snippet.title || 'Unavailable video',
    description: snippet.description || '',
    uploader: snippet.videoOwnerChannelTitle || '',
    addedAt: snippet.publishedAt || null,
    publishedAt: item?.contentDetails?.videoPublishedAt || null,
    position: snippet.position ?? null,
  };
}

module.exports = { getPlaylistMetadata };
