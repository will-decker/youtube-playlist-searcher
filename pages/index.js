import Head from 'next/head';
import Layout from '../components/Layout';
import Hero from '../components/Hero';
import FeatureGrid from '../components/FeatureGrid';
import TestimonialCard from '../components/TestimonialCard';
import PricingCard from '../components/PricingCard';

export default function Landing() {
    return (
        <div className="min-h-screen bg-white font-sans text-black selection:bg-lime-400 selection:text-black">
            <Head>
                <title>VidList Pro | Unlock Youtube Playlists</title>
                <meta name="description" content="Search transcripts, find videos, and manage your YouTube knowledge base." />
            </Head>

            <nav className="fixed top-0 w-full bg-white/90 backdrop-blur-sm border-b-3 border-black z-50 px-4 py-3 flex justify-between items-center">
                <div className="font-display font-bold text-xl uppercase tracking-tighter">
                    VidList<span className="text-lime-600">Pro</span>
                </div>
                <div>
                    <a href="/search" className="font-bold hover:underline decoration-2 decoration-lime-400 underline-offset-4">
                        Search App
                    </a>
                </div>
            </nav>

            <main className="pt-16">
                <Hero />
                <FeatureGrid />
                <TestimonialCard />
                <PricingCard />
            </main>

            <footer className="bg-black text-white py-12 px-4 text-center border-t-3 border-lime-400">
                <div className="font-display font-bold text-2xl mb-4">VIDLIST PRO</div>
                <p className="text-gray-400 mb-8">© 2024. Built for builders.</p>
                <div className="flex justify-center gap-6 font-bold text-sm uppercase tracking-widest text-lime-400">
                    <a href="#" className="hover:text-white transition-colors">Twitter</a>
                    <a href="#" className="hover:text-white transition-colors">GitHub</a>
                    <a href="#" className="hover:text-white transition-colors">Terms</a>
                </div>
            </footer>
        </div>
    );
}
