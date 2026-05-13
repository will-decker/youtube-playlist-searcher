import { useState, useEffect } from 'react';
import Button from './Button';
import Input from './Input';

export default function VideoModal({ video, onClose }) {
    const [transcript, setTranscript] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [search, setSearch] = useState('');

    useEffect(() => {
        if (video) {
            fetchTranscript();
        }
    }, [video]);

    const fetchTranscript = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch(`/api/transcript?videoId=${video.snippet.resourceId.videoId}`);
            if (!res.ok) throw new Error('No transcript found');
            const data = await res.json();
            setTranscript(data);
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
        const parts = text.split(new RegExp(`(${term})`, 'gi'));
        return parts.map((part, i) =>
            part.toLowerCase() === term.toLowerCase()
                ? <span key={i} className="bg-lime-400 text-black px-0.5 font-bold">{part}</span>
                : part
        );
    };

    if (!video) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-300">
            <div className="bg-white border-3 border-black shadow-neo w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden relative">
                <button
                    onClick={onClose}
                    className="absolute top-4 right-4 bg-red-500 text-white font-bold w-8 h-8 flex items-center justify-center border-2 border-black shadow-neo-sm hover:translate-y-px hover:shadow-none transition-all z-10"
                >
                    X
                </button>

                <div className="flex flex-col md:flex-row h-full">
                    {/* Left: Video Player & Info */}
                    <div className="w-full md:w-1/2 p-6 border-b-3 md:border-b-0 md:border-r-3 border-black bg-gray-50 overflow-y-auto">
                        <div className="aspect-video bg-black border-3 border-black mb-4 shadow-neo-sm">
                            <iframe
                                width="100%"
                                height="100%"
                                src={`https://www.youtube.com/embed/${video.snippet.resourceId.videoId}`}
                                title="YouTube video player"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                allowFullScreen
                                className="w-full h-full"
                            ></iframe>
                        </div>
                        <h2 className="font-display font-bold text-2xl uppercase leading-tight mb-2">
                            {video.snippet.title}
                        </h2>
                        <p className="text-sm font-mono text-gray-500 mb-4">
                            {new Date(video.snippet.publishedAt).toLocaleDateString()}
                        </p>
                        <p className="text-gray-700 whitespace-pre-wrap text-sm border-l-4 border-lime-400 pl-4">
                            {video.snippet.description}
                        </p>
                    </div>

                    {/* Right: Transcript Search */}
                    <div className="w-full md:w-1/2 flex flex-col h-1/2 md:h-auto">
                        <div className="p-6 border-b-3 border-black bg-white">
                            <h3 className="font-display font-bold text-xl uppercase mb-4 flex items-center gap-2">
                                Full Transcript Search
                                <span className="text-xs bg-lime-400 text-black px-1 border border-black">BETA</span>
                            </h3>
                            <Input
                                placeholder="Search inside video..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="text-sm"
                            />
                        </div>

                        <div className="flex-1 overflow-y-auto p-6 bg-white space-y-2">
                            {loading && <div className="text-center font-bold animate-pulse">FETCHING TRANSCRIPT...</div>}
                            {error && (
                                <div className="text-center text-gray-400 p-8">
                                    <p className="font-bold mb-2">TRANSCRIPT UNAVAILABLE</p>
                                    <p className="text-xs">
                                        Transcripts could not be loaded for this video. <br />
                                        (YouTube API limitations or captions disabled)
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
