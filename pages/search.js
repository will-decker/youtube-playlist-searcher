import { useEffect, useRef, useState } from 'react';
import Layout from '../components/Layout';
import Button from '../components/Button';
import Input from '../components/Input';
import Card from '../components/Card';
import VideoModal from '../components/VideoModal';
import escapeRegExp from '../lib/escapeRegExp';
import filterVisibleVideos from '../lib/filterVisibleVideos';
const { parsePlaylistId } = require('../lib/playlistId');
const { getPlaylistMetadata } = require('../lib/playlistMetadata');

export default function Search() {
  const [playlistId, setPlaylistId] = useState('');
  const [loadedPlaylistId, setLoadedPlaylistId] = useState('');
  const request = useRef({ version: 0, controller: null });
  const [videos, setVideos] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [nextPageToken, setNextPageToken] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selectedVideo, setSelectedVideo] = useState(null);
  const filteredVideos = filterVisibleVideos(videos, searchTerm);
  useEffect(() => () => request.current.controller?.abort(), []);

  const beginRequest = () => {
    request.current.controller?.abort();
    const controller = new AbortController();
    const version = request.current.version + 1;
    request.current = { controller, version };
    return { controller, version };
  };
  const withMetadata = (item) => {
    const metadata = getPlaylistMetadata(item);
    return { ...item, snippet: { ...item.snippet, title: metadata.title, description: metadata.description }, url: metadata.videoId ? `https://www.youtube.com/watch?v=${metadata.videoId}` : null };
  };

  const handleSearch = async (event) => {
    event.preventDefault();
    const { controller, version } = beginRequest();
    setError(null);
    setVideos([]);
    setNextPageToken('');
    setLoadedPlaylistId('');
    setSelectedVideo(null);

    const parsedPlaylist = parsePlaylistId(playlistId);
    if (parsedPlaylist.error) {
      setError(parsedPlaylist.error);
      setVideos([]);
      setNextPageToken('');
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      const fetchURL = `/api/playlist?playlistId=${encodeURIComponent(parsedPlaylist.playlistId)}`;
      const response = await fetch(fetchURL, { signal: controller.signal });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error?.message || errData.error || 'Failed to fetch playlist items');
      }

      const data = await response.json();
      if (version !== request.current.version) return;
      const videosWithUrl = data.items.map(withMetadata);
      setVideos(videosWithUrl);
      setLoadedPlaylistId(parsedPlaylist.playlistId);
      setNextPageToken(data.nextPageToken || '');
    } catch (error) {
      if (controller.signal.aborted || version !== request.current.version) return;
      setError(error.message);
      setVideos([]);
    } finally {
      if (version === request.current.version) setIsLoading(false);
    }
  };

  const handleLoadMore = async () => {
    if (isLoading || !loadedPlaylistId || !nextPageToken) return;
    const { controller, version } = beginRequest();
    try {
      setError(null);
      setIsLoading(true);
      const response = await fetch(
        `/api/playlist?playlistId=${encodeURIComponent(loadedPlaylistId)}&pageToken=${encodeURIComponent(nextPageToken)}`,
        { signal: controller.signal }
      );
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error?.message || errData.error || 'Failed to fetch playlist items');
      }

      const data = await response.json();
      if (version !== request.current.version) return;
      const videosWithUrl = data.items.map(withMetadata);
      setVideos(previous => {
        const byMembership = new Map(previous.map(item => [item.id, item]));
        videosWithUrl.forEach(item => byMembership.set(item.id, item));
        return [...byMembership.values()];
      });
      setNextPageToken(data.nextPageToken || '');
    } catch (error) {
      if (controller.signal.aborted || version !== request.current.version) return;
      setError(error.message);
    } finally {
      if (version === request.current.version) setIsLoading(false);
    }
  };

  return (
    <Layout>
      <div className="flex flex-col items-center mb-12 animate-in fade-in slide-in-from-bottom-4 duration-700">
        <h1 className="text-5xl md:text-7xl font-display font-bold text-center mb-6 uppercase tracking-tighter">
          Unlock Your <br />
          <span className="bg-lime-400 px-2 shadow-neo-sm box-decoration-clone">Playlists</span>
        </h1>
        <p className="text-lg font-medium text-gray-600 mb-8 max-w-xl text-center">
          The power-tool for power users. Search, filter, and find any video in seconds.
        </p>

        <form onSubmit={handleSearch} className="w-full max-w-2xl flex flex-col md:flex-row gap-4">
          <Input
            value={playlistId}
            onChange={(e) => setPlaylistId(e.target.value)}
            placeholder="Paste YouTube Playlist URL or ID..."
            className="text-lg flex-grow"
          />
          <Button type="submit" disabled={isLoading}>
            {isLoading ? 'LOADING...' : 'SEARCH NOW'}
          </Button>
        </form>

        {error && (
          <div className="mt-6 w-full max-w-2xl bg-red-100 border-3 border-black p-4 text-red-600 font-bold shadow-neo">
            ERROR: {error}
          </div>
        )}
      </div>

      {videos.length > 0 && (
        <div className="animate-in fade-in duration-500">
          <div className="mb-8 p-4 bg-gray-50 border-3 border-black shadow-neo">
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter videos by title, description, or channel..."
              className="border-2 border-dashed border-gray-400 focus:border-black"
            />
          </div>

          <div className="mb-8 flex flex-col gap-3 border-3 border-black bg-lime-100 p-4 shadow-neo md:flex-row md:items-center md:justify-between">
            <p className="font-display text-lg font-bold uppercase tracking-tight">
              Showing {filteredVideos.length} of {videos.length} loaded videos
            </p>
            <p className="text-sm font-bold uppercase text-gray-700">
              {searchTerm ? `Matching "${searchTerm}"` : 'Ready to filter'}
            </p>
          </div>

          {filteredVideos.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {filteredVideos.map((video, index) => {
                // Helper for highlighting
                const highlightText = (text, term) => {
                  if (!term) return text;
                  const parts = text.split(new RegExp(`(${escapeRegExp(term)})`, 'gi'));
                  return parts.map((part, i) =>
                    part.toLowerCase() === term.toLowerCase()
                      ? <span key={i} className="bg-lime-400 text-black px-0.5">{part}</span>
                      : part
                  );
                };

                return (
                  <Card key={`${video.id}-${index}`} className="flex flex-col h-full hover:-translate-y-1 transition-transform duration-200">
                    <div className="block relative group overflow-hidden border-b-3 border-black -mx-4 -mt-4 mb-4 cursor-pointer" onClick={() => setSelectedVideo(video)}>
                      <div className="absolute inset-0 bg-lime-400 mix-blend-multiply opacity-0 group-hover:opacity-100 transition-opacity z-10"></div>
                      <img
                        src={video.snippet.thumbnails?.medium?.url ?? ''}
                        alt={video.snippet.title}
                        className="w-full aspect-video object-cover"
                      />
                      <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-20">
                        <span className="bg-black text-white px-4 py-2 font-display font-bold uppercase shadow-neo-sm transform -rotate-3">
                          Open Detail
                        </span>
                      </div>
                    </div>
                    <div className="flex-1 flex flex-col justify-between">
                      <div>
                        <h2
                          className="font-display font-bold text-lg leading-tight mb-2 line-clamp-2 cursor-pointer hover:underline decoration-lime-400"
                          title={video.snippet.title}
                          onClick={() => setSelectedVideo(video)}
                        >
                          {highlightText(video.snippet.title, searchTerm)}
                        </h2>
                        <p className="text-sm text-gray-600 font-medium mb-2">{getPlaylistMetadata(video).uploader || 'Uploader unknown'}</p>
                        <p className="text-xs text-gray-500 line-clamp-3 mb-3 border-l-2 border-gray-200 pl-2">
                          {highlightText(video.snippet.description, searchTerm)}
                        </p>
                      </div>
                      <div className="flex justify-between items-center mt-auto border-t-2 border-gray-100 pt-3">
                        <span className="text-xs font-mono bg-black text-white px-2 py-1">
                          {getPlaylistMetadata(video).videoId || 'Unavailable entry'}
                        </span>
                        <button
                          onClick={() => setSelectedVideo(video)}
                          className="text-sm font-bold uppercase underline decoration-2 decoration-lime-400 hover:bg-lime-400 transition-colors"
                        >
                          Transcript &rarr;
                        </button>
                      </div>
                    </div>
                  </Card>
                )
              })}
            </div>
          ) : (
            <div className="border-3 border-dashed border-black bg-white p-8 text-center shadow-neo">
              <p className="font-display text-2xl font-bold uppercase tracking-tight">
                No loaded videos match {searchTerm ? `"${searchTerm}"` : 'your current filter'}.
              </p>
              <p className="mt-3 text-sm font-medium text-gray-600">
                Try a broader title, description, or uploader keyword.
              </p>
            </div>
          )}

          <div className="mt-12 text-center">
            <Button
              onClick={handleLoadMore}
              disabled={isLoading || !nextPageToken}
              variant="secondary"
              className="w-full md:w-auto"
            >
              {isLoading ? 'LOADING...' : nextPageToken ? 'LOAD MORE VIDEOS' : 'END OF LIST'}
            </Button>
          </div>
        </div>
      )}

      {selectedVideo && (
        <VideoModal video={selectedVideo} onClose={() => setSelectedVideo(null)} />
      )}
    </Layout>
  );
}
