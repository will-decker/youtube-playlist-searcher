import Card from './Card';

export default function TestimonialCard() {
    const tweets = [
        {
            handle: "@10xDev",
            text: "I used to spend hours Ctrl+F'ing through my 'Watch Later' list. VidList Pro solved it in 5 seconds. Incredible.",
            date: "2h ago"
        },
        {
            handle: "@content_queen",
            text: "Finally a way to find that one marketing tip I heard in a 3 hour podcast last year. The transcript search is magic. ✨",
            date: "1d ago"
        }
    ];

    return (
        <section className="py-20 px-4 bg-fuchsia-400 border-b-3 border-black overflow-hidden">
            <div className="max-w-6xl mx-auto">
                <h2 className="text-4xl font-display font-bold uppercase mb-12 text-center text-white text-stroke-black">
                    The Internet is Talking
                </h2>
                <div className="flex flex-col md:flex-row gap-6 justify-center">
                    {tweets.map((t, i) => (
                        <Card key={i} className="max-w-md transform rotate-1 md:even:-rotate-1 hover:rotate-0 transition-transform duration-300">
                            <div className="flex justify-between items-center mb-4 border-b-3 border-gray-100 pb-2">
                                <span className="font-bold font-display text-lg">{t.handle}</span>
                                <span className="text-gray-500 text-sm font-mono">{t.date}</span>
                            </div>
                            <p className="text-lg font-medium leading-normal">
                                "{t.text}"
                            </p>
                        </Card>
                    ))}
                </div>
            </div>
        </section>
    );
}
