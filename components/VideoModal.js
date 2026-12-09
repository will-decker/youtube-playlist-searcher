import { useState, useEffect } from 'react';
import Button from './Button';
import Input from './Input';
import escapeRegExp from '../lib/escapeRegExp';
import { getPlaylistMetadata } from '../lib/playlistMetadata';

export default function VideoModal({ video, onClose }) {
    const metadata = getPlaylistMetadata(video);
    const [transcript, setTranscript] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [transcriptStatus, setTranscriptStatus] = useState(null);
    const [search, setSearch] = useState('');

    useEffect(() => {
        if (video) {
            fetchTranscript();
        }
    }, [video]);

    const fetchTranscript = async () => {
        setLoading(true);
        setError(null);
        setTranscript([]);
        setTranscriptStatus(null);
        if (!metadata.videoId) {
            setLoading(false);
            setTranscriptStatus({ status: 'unavailable', message: 'No video ID is available for this entry.' });
            return;
        }
        try {
            const res = await fetch(`/api/transcript?videoId=${encodeURIComponent(metadata.videoId)}`);
            const data = await res.json();
            if (!res.ok) throw new Error(data.message || data.error || 'Transcript lookup failed');

            if (Array.isArray(data)) {
                setTranscript(data);
                setTranscriptStatus({
                    status: data.length > 0 ? 'ready' : 'unavailable',
                    source: 'youtube-transcript',
                    message: data.length > 0 ? 'Public captions loaded.' : 'No transcript lines were returned.',
                });
                return;
            }

            setTranscript(data.transcript || []);
            setTranscriptStatus({
                status: data.status,
                source: data.source,
                message: data.message,
            });
        } catch (e) {
            setError(e.message);
        } finally {
            setLoading(false);
        }
    };

    const filteredTranscript = transcript.filter(line =>
        line.text.toLowerCase().includes(search.toLowerCase())
    );

    const highlightText = (text, term) => {
        if (!term) return text;
        const parts = text.split(new RegExp(`(${escapeRegExp(term)})`, 'gi'));
        return parts.map((part, i) =>
            part.toLowerCase() === term.toLowerCase()
                ? <span key={i} className="bg-lime-400 text-black px-0.5 font-bold">{part}</span>
                : part
        );
    };

    if (!video) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-300">
            <div className="bg-white border-3 border-black shadow-neo w-full max-w-4xl h-[90vh] flex flex-col overflow-hidden relative">
                <button
                    onClick={onClose}
                    className="absolute top-4 right-4 bg-red-500 text-white font-bold w-8 h-8 flex items-center justify-center border-2 border-black shadow-neo-sm hover:translate-y-px hover:shadow-none transition-all z-10"
                >
                    X
                </button>

                <div className="flex min-h-0 flex-1 flex-col md:flex-row">
                    {/* Left: Video Player & Info */}
                    <div className="h-[42%] w-full shrink-0 md:h-auto md:w-1/2 md:shrink md:min-h-0 p-6 border-b-3 md:border-b-0 md:border-r-3 border-black bg-gray-50 overflow-y-auto">
                        <div className="aspect-video bg-black border-3 border-black mb-4 shadow-neo-sm">
                            {metadata.videoId ? <iframe
                                width="100%"
                                height="100%"
                                src={`https://www.youtube.com/embed/${encodeURIComponent(metadata.videoId)}`}
                                title="YouTube video player"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                allowFullScreen
                                className="w-full h-full"
                            ></iframe> : <p className="p-4 text-white">Video unavailable</p>}
                        </div>
                        <h2 className="font-display font-bold text-2xl uppercase leading-tight mb-2">
                            {video.snippet.title}
                        </h2>
                        <p className="text-sm font-mono text-gray-500 mb-4">
                            Published: {metadata.publishedAt ? new Date(metadata.publishedAt).toLocaleDateString() : 'Unknown'}
                            <br />
                            Added to playlist: {metadata.addedAt ? new Date(metadata.addedAt).toLocaleDateString() : 'Unknown'}
                        </p>
                        <p className="text-gray-700 whitespace-pre-wrap text-sm border-l-4 border-lime-400 pl-4">
                            {video.snippet.description}
                        </p>
                    </div>

                    {/* Right: Transcript Search */}
                    <div className="w-full md:w-1/2 flex min-h-0 flex-1 flex-col">
                        <div className="shrink-0 p-6 border-b-3 border-black bg-white">
                            <h3 className="font-display font-bold text-xl uppercase mb-4 flex items-center gap-2">
                                Full Transcript Search
                                <span className="text-xs bg-lime-400 text-black px-1 border border-black">
                                    {transcriptStatus?.source === 'openai' ? 'AI FALLBACK' : 'BETA'}
                                </span>
                            </h3>
                            {!loading && transcriptStatus?.message && (
                                <p className="mb-3 text-xs font-bold uppercase text-gray-500">
                                    {transcriptStatus.message}
                                </p>
                            )}
                            <Input
                                placeholder="Search inside video..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="text-sm"
                            />
                        </div>

                        <div className="min-h-0 flex-1 overflow-y-auto p-6 bg-white space-y-2">
                            {loading && <div className="text-center font-bold animate-pulse">FETCHING TRANSCRIPT...</div>}
                            {error && (
                                <div className="text-center text-gray-400 p-8">
                                    <p className="font-bold mb-2">TRANSCRIPT UNAVAILABLE</p>
                                    <p className="text-xs">
                                        {error}
                                    </p>
                                </div>
                            )}

                            {!loading && !error && transcript.length === 0 && transcriptStatus && (
                                <div className="text-center text-gray-500 p-8 border-2 border-dashed border-gray-300">
                                    <p className="font-bold mb-2 uppercase">
                                        {transcriptStatus.status === 'fallback_unconfigured'
                                            ? 'Fallback Not Configured'
                                            : 'Transcript Unavailable'}
                                    </p>
                                    <p className="text-xs">
                                        {transcriptStatus.message ||
                                            'No searchable transcript could be loaded for this video.'}
                                    </p>
                                </div>
                            )}

                            {!loading && !error && transcript.length > 0 && (
                                filteredTranscript.length > 0 ? (
                                    filteredTranscript.map((line, i) => (
                                        <div key={i} className="group hover:bg-lime-50 p-2 border-l-2 border-transparent hover:border-lime-400 transition-colors cursor-pointer"
                                            onClick={() => {
                                                // Optional: Seek video logic could go here
                                            }}
                                        >
                                            <span className="text-xs font-mono text-gray-400 mr-2 select-none">
                                                {Math.floor(line.offset / 60)}:{(line.offset % 60).toString().padStart(2, '0')}
                                            </span>
                                            <span className="text-sm font-medium">
                                                {highlightText(line.text, search)}
                                            </span>
                                        </div>
                                    ))
                                ) : (
                                    <div className="text-center text-gray-500 italic">No matches found.</div>
                                )
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
