import { useState } from 'react';
import Button from './Button';
import Card from './Card';

export default function PricingCard() {
    const [email, setEmail] = useState('');
    const [isSubmitted, setIsSubmitted] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (email) {
            try {
                const response = await fetch('/api/waitlist', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ email }),
                });

                if (response.ok) {
                    setIsSubmitted(true);
                } else {
                    // Handle error (optional: add error state)
                    console.error('Waitlist submission failed');
                }
            } catch (error) {
                console.error('Waitlist error:', error);
            }
        }
    };

    return (
        <section id="pricing" className="py-20 px-4 flex flex-col items-center">
            <h2 className="text-5xl font-display font-bold uppercase mb-4 text-center">
                Early Access
            </h2>
            <p className="text-xl font-medium mb-12 text-center max-w-lg">
                We are building the ultimate automated video knowledge base. Lock in early pricing now.
            </p>

            <div className="max-w-md w-full relative">
                <div className="absolute -inset-2 bg-black opacity-100 rounded-lg transform translate-x-3 translate-y-3"></div>
                <Card className="relative bg-white flex flex-col items-center text-center p-8 border-3 border-black">
                    <div className="absolute -top-6 bg-lime-400 border-3 border-black px-4 py-1 font-bold font-display uppercase tracking-widest shadow-neo-sm transform -rotate-2 text-sm md:text-base">
                        Founding Member
                    </div>

                    {isSubmitted ? (
                        <div className="py-12 animate-in fade-in zoom-in duration-500">
                            <div className="text-4xl mb-4">🚀</div>
                            <h3 className="text-3xl font-display font-bold mb-2 uppercase">YOU'RE IN!</h3>
                            <p className="font-medium">Check your inbox for the welcome pack soon.</p>
                        </div>
                    ) : (
                        <>
                            <h3 className="text-6xl font-display font-bold mt-4 mb-2">
                                $5<span className="text-2xl text-gray-500 font-sans">/mo</span>
                            </h3>
                            <p className="text-gray-500 font-medium mb-8 uppercase tracking-tighter">Billed annually ($60/yr)</p>

                            <ul className="text-left w-full space-y-4 mb-10 font-medium">
                                <li className="flex items-center">
                                    <span className="w-6 h-6 bg-black text-white flex items-center justify-center mr-3 font-bold text-xs shadow-[2px_2px_0px_0px_#BEF264]">✓</span>
                                    Unlimited Playlist Indexing
                                </li>
                                <li className="flex items-center">
                                    <span className="w-6 h-6 bg-black text-white flex items-center justify-center mr-3 font-bold text-xs shadow-[2px_2px_0px_0px_#BEF264]">✓</span>
                                    Full Transcript Search
                                </li>
                                <li className="flex items-center">
                                    <span className="w-6 h-6 bg-black text-white flex items-center justify-center mr-3 font-bold text-xs shadow-[2px_2px_0px_0px_#BEF264]">✓</span>
                                    Cross-Playlist Sync
                                </li>
                                <li className="flex items-center">
                                    <span className="w-6 h-6 bg-black text-white flex items-center justify-center mr-3 font-bold text-xs shadow-[2px_2px_0px_0px_#BEF264]">✓</span>
                                    Priority Support
                                </li>
                            </ul>

                            <form onSubmit={handleSubmit} className="w-full space-y-4 font-bold flex flex-col">
                                <input
                                    type="email"
                                    required
                                    placeholder="your@email.com"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="w-full border-3 border-black p-4 focus:outline-none focus:shadow-neo transition-shadow font-sans"
                                />
                                <Button className="w-full text-xl py-4" type="submit">
                                    JOIN THE CLUB
                                </Button>
                            </form>
                        </>
                    )}

                    <p className="mt-4 text-xs font-bold text-gray-400 uppercase">
                        No credit card required
                    </p>
                </Card>
            </div>
        </section>
    );
}
