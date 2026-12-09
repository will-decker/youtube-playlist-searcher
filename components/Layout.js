export default function Layout({ children }) {
    return (
        <div className="min-h-screen bg-[#ECECEC] p-4 sm:p-8 font-sans selection:bg-lime-400 selection:text-black">
            <div className="max-w-7xl mx-auto bg-white border-3 border-black shadow-neo min-h-[calc(100vh-4rem)] flex flex-col">
                <header className="border-b-3 border-black p-4 flex justify-between items-center">
                    <a href="/" className="font-display font-bold text-2xl uppercase tracking-tighter">
                        VidList<span className="text-lime-600">Pro</span>
                    </a>
                    <nav className="flex gap-4 font-bold text-sm uppercase">
                        <a href="/library" className="hover:underline decoration-lime-400">Library</a>
                        <a href="/search" className="hover:underline decoration-lime-400">Search</a>
                        <a href="/" className="hover:underline decoration-lime-400">Home</a>
                    </nav>
                </header>
                <main className="flex-1 p-6 sm:p-10">
                    {children}
                </main>
                <footer className="border-t-3 border-black p-4 text-center font-display font-bold">
                    VIDLIST_PRO v2.0
                </footer>
            </div>
        </div>
    );
}
