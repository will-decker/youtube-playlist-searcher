import Card from './Card';

export default function FeatureGrid() {
    const features = [
        {
            title: "Transcript Search",
            desc: "Instant Command+F for spoken words inside videos. Find exactly when they said 'Revenue'.",
            color: "bg-fuchsia-400"
        },
        {
            title: "Cross-Playlist",
            desc: "Search across 'Watch Later', 'Favorites', and 'Tech Talks' simultaneously. No more siloed tabs.",
            color: "bg-cyan-400"
        },
        {
            title: "Export & Sync",
            desc: "Select filtered results and export them to a new YouTube playlist or CSV in one click.",
            color: "bg-yellow-400"
        },
        {
            title: "Deep Filtering",
            desc: "Filter by duration, upload date, view count, and even sentiment analysis.",
            color: "bg-white"
        },
        {
            title: "Local Privacy",
            desc: "We index everything in your browser. Your watch history stays on your machine.",
            color: "bg-white"
        },
        {
            title: "Team Libraries",
            desc: "Curate shared video knowledge bases for your team. Onboarding made easy.",
            color: "bg-white"
        }
    ];

    return (
        <section className="py-20 px-4 bg-gray-50 border-y-3 border-black">
            <div className="max-w-7xl mx-auto">
                <h2 className="text-5xl font-display font-bold uppercase mb-16 text-center">
                    Why use <span className="underline decoration-wavy decoration-fuchsia-400">VidList Pro</span>?
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                    {features.map((f, i) => (
                        <Card key={i} className={`h-full flex flex-col hover:-translate-y-2 transition-transform duration-200 ${f.color !== 'bg-white' ? f.color : ''}`}>
                            <h3 className="text-2xl font-display font-bold mb-4 uppercase border-b-3 border-black pb-2 inline-block">
                                {f.title}
                            </h3>
                            <p className="text-lg font-medium leading-relaxed">
                                {f.desc}
                            </p>
                        </Card>
                    ))}
                </div>
            </div>
        </section>
    );
}
