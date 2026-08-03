import { usePWAStore } from '../../store/usePWAStore';
import { Smartphone, Download, Share, Laptop, CheckCircle, Star } from 'lucide-react';
import { useConfig } from '../../context/ConfigContext';

export default function DownloadApp() {
    const { branding } = useConfig();
    const isInstallable = usePWAStore(state => state.isInstallable);
    const deferredPrompt = usePWAStore(state => state.deferredPrompt);
    const clearPrompt = usePWAStore(state => state.clearPrompt);

    const handleInstall = async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') {
            clearPrompt();
        }
    };

    return (
        <section className="py-24 w-full bg-darker overflow-hidden relative border-y border-white/5">
            {/* Dynamic Background Elements */}
            <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_30%_50%,rgba(212,175,55,0.08),transparent_70%)]"></div>
            <div className="absolute -bottom-24 -right-24 size-96 bg-primary/5 rounded-full blur-[120px]"></div>

            <div className="max-w-screen-2xl mx-auto px-6 md:px-10 lg:px-20 relative z-10">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-16 items-center">

                    {/* Text Content - Spans 7 columns on large screens */}
                    <div className="lg:col-span-7 flex flex-col gap-8 order-2 lg:order-1 text-center lg:text-left items-center lg:items-start">
                        <div className="flex items-center gap-2 bg-primary/10 border border-primary/20 w-fit px-4 py-1.5 rounded-full shadow-lg shadow-primary/5">
                            <Smartphone size={16} className="text-primary" />
                            <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Mobile Experience</span>
                        </div>

                        <h2 className="text-4xl md:text-6xl font-black text-main leading-[1.1] tracking-tight">
                            Your Favorite Food, <br />
                            <span className="text-primary italic">Just a Tap Away.</span>
                        </h2>

                        <p className="text-muted text-lg md:text-xl leading-relaxed max-w-2xl font-light">
                            Experience the future of dining. Our Progressive Web App brings you a seamless, lightning-fast ordering experience without the need for an App Store download.
                        </p>

                        <div className="flex flex-wrap gap-5 justify-center lg:justify-start">
                            {isInstallable ? (
                                <button
                                    onClick={handleInstall}
                                    className="h-16 px-10 bg-primary hover:bg-primary-light text-darkier rounded-[1.25rem] font-black uppercase tracking-widest flex items-center gap-4 shadow-2xl shadow-primary/20 transition-all hover:-translate-y-1 active:scale-95 group cursor-pointer"
                                >
                                    <Download className="group-hover:animate-bounce" size={24} />
                                    Install Now
                                </button>
                            ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full sm:w-auto">
                                    <div className="flex items-center gap-4 bg-white/5 border border-white/10 p-5 rounded-2xl hover:bg-white/10 transition-colors cursor-default">
                                        <div className="size-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                                            <Share size={24} />
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-xs font-black text-main uppercase tracking-wider">iOS User</span>
                                            <span className="text-[10px] text-muted font-bold uppercase tracking-tighter">Share &gt; Add to Home</span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-4 bg-white/5 border border-white/10 p-5 rounded-2xl hover:bg-white/10 transition-colors cursor-default">
                                        <div className="size-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                                            <Laptop size={24} />
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-xs font-black text-main uppercase tracking-wider">Desktop</span>
                                            <span className="text-[10px] text-muted font-bold uppercase tracking-tighter">Click Install in URL Bar</span>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Trust Badges */}
                        <div className="flex flex-wrap items-center justify-center lg:justify-start gap-8 md:gap-12 mt-4 pt-8 border-t border-white/5 w-full lg:w-fit">
                            <div className="flex flex-col gap-1">
                                <div className="flex items-center gap-1.5">
                                    <span className="text-2xl font-black text-main leading-none">4.9</span>
                                    <div className="flex gap-0.5 text-primary">
                                        <Star size={12} fill="currentColor" />
                                        <Star size={12} fill="currentColor" />
                                        <Star size={12} fill="currentColor" />
                                        <Star size={12} fill="currentColor" />
                                        <Star size={12} fill="currentColor" />
                                    </div>
                                </div>
                                <span className="text-[10px] uppercase font-bold text-muted tracking-widest leading-none">Global Rating</span>
                            </div>
                            <div className="flex flex-col gap-1">
                                <span className="text-2xl font-black text-main leading-none">10k+</span>
                                <span className="text-[10px] uppercase font-bold text-muted tracking-widest leading-none">Active Users</span>
                            </div>
                            <div className="flex flex-col gap-1">
                                <div className="flex items-center gap-2">
                                    <CheckCircle size={18} className="text-green-500" />
                                    <span className="text-2xl font-black text-main leading-none">0MB</span>
                                </div>
                                <span className="text-[10px] uppercase font-bold text-muted tracking-widest leading-none">PWA Efficiency</span>
                            </div>
                        </div>
                    </div>

                    {/* Premium Mobile Mockup - Spans 5 columns */}
                    <div className="lg:col-span-5 flex justify-center order-1 lg:order-2">
                        <div className="relative group">
                            {/* Realistic Phone Frame */}
                            <div className="relative w-[280px] h-[580px] md:w-[320px] md:h-[650px] bg-black rounded-[3rem] border-[8px] border-surface shadow-[0_50px_100px_rgba(0,0,0,0.6)] flex items-center justify-center overflow-hidden transform perspective-1000 rotate-y-[-10deg] rotate-x-[5deg] group-hover:rotate-0 transition-transform duration-1000 group-hover:shadow-primary/10">

                                {/* Screen Content */}
                                <div className="w-full h-full bg-dark relative flex flex-col items-center justify-center p-6 text-center">
                                    <div className="absolute top-0 left-0 w-full h-1/2 bg-gradient-to-b from-primary/20 to-transparent opacity-30"></div>

                                    {/* App Icon Glow */}
                                    <div className="absolute inset-0 flex items-center justify-center">
                                        <div className="size-48 bg-primary/10 rounded-full blur-[40px] animate-pulse"></div>
                                    </div>

                                    <img
                                        src={branding?.logoUrl || "/logo.jpeg"}
                                        alt="App Icon"
                                        className="w-32 md:w-40 h-auto object-contain relative z-10 mb-8 drop-shadow-[0_20px_50px_rgba(212,175,55,0.4)]"
                                        onError={(e) => (e.currentTarget.src = "/logo.jpeg")}
                                    />

                                    <div className="relative z-10 flex flex-col gap-2">
                                       
                                        <div className="flex items-center justify-center gap-2 bg-primary/10 py-1 px-3 rounded-full border border-primary/20">
                                            <div className="size-2 rounded-full bg-primary animate-pulse"></div>
                                            <span className="text-[10px] font-black text-primary uppercase tracking-widest">Ready to Order</span>
                                        </div>
                                    </div>

                                    {/* UI Elements simulation */}
                                    <div className="absolute bottom-10 left-6 right-6 flex flex-col gap-3">
                                        <div className="h-2 w-full bg-white/5 rounded-full"></div>
                                        <div className="h-2 w-3/4 bg-white/5 rounded-full mx-auto"></div>
                                    </div>
                                </div>

                                {/* Notch */}
                                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-6 bg-surface rounded-b-2xl z-20"></div>
                            </div>

                            {/* Verified Floating Element */}
                            <div className="absolute -bottom-8 -left-8 md:-left-12 bg-surface/90 backdrop-blur-md border border-primary/20 p-5 rounded-[2rem] shadow-2xl z-20 flex flex-col gap-2 scale-in-center shadow-primary/5">
                                <div className="flex items-center gap-3">
                                    <div className="size-10 rounded-full bg-green-500/10 flex items-center justify-center text-green-500">
                                        <CheckCircle size={24} />
                                    </div>
                                    <div className="flex flex-col">
                                        <span className="text-xs font-black text-main uppercase tracking-wider">Premium PWA</span>
                                        <span className="text-[8px] font-bold text-muted uppercase tracking-widest">Installs in seconds</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                </div>
            </div>

            <style>{`
                .perspective-1000 {
                    perspective: 1000px;
                }
                .rotate-y-10 {
                    transform: rotateY(-10deg);
                }
                .rotate-x-5 {
                    transform: rotateX(5deg);
                }
            `}</style>
        </section>
    );
}
