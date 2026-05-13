import Button from './Button';

export default function Hero() {
    return (
        <section className="flex flex-col items-center justify-center py-20 md:py-32 text-center px-4 overflow-hidden relative">
            {/* Background decorative elements */}
            <div className="absolute top-10 left-10 w-16 h-16 bg-fuchsia-400 border-3 border-black shadow-neo hidden md:block animate-bounce duration-[3000ms]"></div>
            <div className="absolute bottom-20 right-20 w-24 h-24 bg-lime-400 border-3 border-black shadow-neo rounded-full hidden md:block animate-pulse"></div>

            <div className="relative z-10 max-w-4xl mx-auto">
                <h1 className="text-6xl md:text-8xl font-display font-bold uppercase leading-[0.9] tracking-tighter mb-6">
                    Stop <span className="text-white bg-black px-2">Scrolling</span>.<br />
                    Start <span className="bg-lime-400 px-2 shadow-neo-sm box-decoration-clone">Searching</span>.
                </h1>
                <p className="text-xl md:text-2xl font-medium text-gray-800 mb-10 max-w-2xl mx-auto border-l-4 border-black pl-6 text-left md:text-center md:border-l-0 md:pl-0">
                    The only tool that lets you full-text search your entire YouTube playlist history. Transcripts, descriptions, and more.
                </p>
                <div className="flex flex-col md:flex-row gap-4 justify-center items-center">
                    <Button
                        className="text-xl px-8 py-4 w-full md:w-auto transform hover:-translate-y-1"
                        onClick={() => window.location.href = '/search'}
                    >
                        TRY THE DEMO
                    </Button>
                    <Button
                        variant="secondary"
                        className="text-xl px-8 py-4 w-full md:w-auto"
                        onClick={() => document.getElementById('pricing').scrollIntoView({ behavior: 'smooth' })}
                    >
                        JOIN WAITLIST
                    </Button>
                </div>
                <div className="mt-8 text-sm font-bold uppercase tracking-widest text-gray-500">
                    Trusted by 0 people so far (Be the first)
                </div>
            </div>
        </section>
    );
}
