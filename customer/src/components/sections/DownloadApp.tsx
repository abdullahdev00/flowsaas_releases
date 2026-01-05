import { usePWAStore } from '../../store/usePWAStore';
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

    // If it's already installed or not supported, we can still show instructions
    // but we'll prioritize the direct install button if available

    return (
        <section className="py-20 px-4 md:px-10 lg:px-40 bg-darker overflow-hidden relative">
            <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_30%_50%,rgba(184,134,11,0.05),transparent_70%)]"></div>

            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
                <div className="flex flex-col gap-6">
                    <div className="flex items-center gap-2 bg-primary/10 border border-primary/20 w-fit px-3 py-1 rounded-full">
                        <span className="material-symbols-outlined text-primary text-sm">install_mobile</span>
                        <span className="text-[10px] font-black text-primary uppercase tracking-widest">Mobile Experience</span>
                    </div>

                    <h2 className="text-4xl md:text-5xl font-black text-white leading-tight">
                        Experience <span className="text-primary italic">{branding.restaurantName}</span> <br />
                        directly on your phone.
                    </h2>

                    <p className="text-muted text-lg leading-relaxed max-w-xl">
                        Install our app for a faster, smoother, and more personalized ordering experience. Get instant access to your order history, exclusive deals, and offline browsing.
                    </p>

                    <div className="flex flex-wrap gap-4 mt-4">
                        {isInstallable ? (
                            <button
                                onClick={handleInstall}
                                className="h-16 px-8 bg-primary hover:bg-primary-light text-white rounded-2xl font-black uppercase tracking-widest flex items-center gap-3 shadow-lg shadow-primary/20 transition-all hover:-translate-y-1 active:scale-95 group"
                            >
                                <span className="material-symbols-outlined text-2xl group-hover:animate-bounce">download</span>
                                Install Now
                            </button>
                        ) : (
                            <div className="flex flex-col gap-3">
                                <p className="text-sm font-bold text-primary/80 uppercase tracking-tighter">Already Installed or Browser not supported?</p>
                                <div className="flex gap-4">
                                    <div className="flex items-center gap-2 bg-dark border border-white/5 p-4 rounded-2xl">
                                        <span className="material-symbols-outlined text-primary text-3xl">add_to_home_screen</span>
                                        <div className="flex flex-col">
                                            <span className="text-xs font-bold text-white leading-none">iOS Install</span>
                                            <span className="text-[10px] text-muted">Tap Share &gt; Add to Home Screen</span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 bg-dark border border-white/5 p-4 rounded-2xl">
                                        <span className="material-symbols-outlined text-primary text-3xl">devices_fold</span>
                                        <div className="flex flex-col">
                                            <span className="text-xs font-bold text-white leading-none">Desktop</span>
                                            <span className="text-[10px] text-muted">Click the Install icon in Address Bar</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="flex items-center gap-6 mt-6 border-t border-white/5 pt-8">
                        <div className="flex flex-col">
                            <span className="text-2xl font-black text-white">4.9/5</span>
                            <span className="text-[10px] uppercase font-bold text-muted tracking-widest">User Rating</span>
                        </div>
                        <div className="w-px h-10 bg-white/10"></div>
                        <div className="flex flex-col">
                            <span className="text-2xl font-black text-white">10k+</span>
                            <span className="text-[10px] uppercase font-bold text-muted tracking-widest">Happy Customers</span>
                        </div>
                        <div className="w-px h-10 bg-white/10"></div>
                        <div className="flex flex-col">
                            <span className="text-2xl font-black text-white">Light</span>
                            <span className="text-[10px] uppercase font-bold text-muted tracking-widest">App Size</span>
                        </div>
                    </div>
                </div>

                <div className="relative flex justify-center lg:justify-end">
                    {/* Mockup or App Icon Display */}
                    <div className="relative group">
                        <div className="absolute -inset-4 bg-primary/20 blur-3xl rounded-full opacity-50 group-hover:opacity-70 transition-opacity"></div>
                        <div className="size-64 md:size-80 bg-gradient-to-br from-dark to-black rounded-[3rem] border border-white/10 p-6 flex items-center justify-center relative z-10 shadow-2xl rotate-3 group-hover:rotate-0 transition-transform duration-700">
                            <div className="size-full rounded-[2rem] border border-primary/20 flex flex-col items-center justify-center gap-4 bg-surface/50 backdrop-blur-sm">
                                <img src="/pwa-512x512.png" alt={`${branding.restaurantName} App`} className="size-32 object-contain drop-shadow-2xl" />
                                <div className="text-center">
                                    <h3 className="font-black text-white uppercase tracking-widest">{branding.restaurantName}</h3>
                                    <p className="text-[10px] text-primary/80 font-bold uppercase">Ready for Installation</p>
                                </div>
                            </div>
                        </div>

                        {/* Secondary floating element */}
                        <div className="absolute -bottom-6 -left-10 bg-surface border border-primary/20 p-4 rounded-2xl shadow-xl z-20 animate-bounce cursor-default max-w-[150px]">
                            <div className="flex items-center gap-2">
                                <span className="material-symbols-outlined text-green-500">check_circle</span>
                                <span className="text-[10px] font-black text-main uppercase">Verified PWA</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
