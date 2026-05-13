function filterVisibleVideos(videos, searchTerm) {
  const normalizedSearchTerm = searchTerm.toLowerCase();

  return videos.filter((video) => {
    const title = video.snippet.title.toLowerCase();
    const description = video.snippet.description?.toLowerCase() || '';
    const channelTitle = video.snippet.channelTitle?.toLowerCase() || '';

    return (
      (title.includes(normalizedSearchTerm) ||
        description.includes(normalizedSearchTerm) ||
        channelTitle.includes(normalizedSearchTerm)) &&
      !title.includes('deleted video') &&
      !title.includes('private video')
    );
  });
}

module.exports = filterVisibleVideos;
