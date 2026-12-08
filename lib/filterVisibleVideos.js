const { getPlaylistMetadata } = require('./playlistMetadata');

function filterVisibleVideos(videos, searchTerm = '') {
  const normalizedSearchTerm = searchTerm.trim().toLowerCase();

  return videos.filter((video) => {
    const metadata = getPlaylistMetadata(video);

    return (
      metadata.title.toLowerCase().includes(normalizedSearchTerm) ||
      metadata.description.toLowerCase().includes(normalizedSearchTerm) ||
      metadata.uploader.toLowerCase().includes(normalizedSearchTerm)
    );
  });
}

module.exports = filterVisibleVideos;
