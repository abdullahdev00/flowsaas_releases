import { Link } from 'react-router-dom';
import { useSettingsStore } from '../../store/useSettingsStore';
import { RESTAURANT_CONFIG } from '../../config/restaurant';
import { useCachedImage } from '../../hooks/useCachedImage';

export default function Hero() {
    const { settings, isLoading } = useSettingsStore();
    const { cachedUrl: bgImage } = useCachedImage(RESTAURANT_CONFIG.hero.backgroundImage);

    const currentDay = new Date().toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
    const todayHours = settings?.operatingDays?.[currentDay];

    const formatTime = (time: string) => {
        if (!time) return '';
        const [hours, minutes] = time.split(':');
        const h = parseInt(hours);
        const ampm = h >= 12 ? 'PM' : 'AM';
        const formattedH = h % 12 || 12;
        return `${formattedH}:${minutes}${ampm}`;
    };

    const timingDisplay = todayHours?.isOpen
        ? `Open Today: ${formatTime(todayHours.openingTime)} - ${formatTime(todayHours.closingTime)}`
        : 'Closed Today';

    if (isLoading && !settings) {
        return (
            <div className="w-full max-w-[1400px] px-4 md:px-10 lg:px-40 py-6 md:py-12 mx-auto">
                <div className="relative w-full overflow-hidden rounded-3xl bg-surface min-h-[600px] flex items-center justify-center p-8 lg:p-16 border border-white/5">
                    <div className="relative z-10 flex flex-col gap-8 text-center max-w-4xl items-center w-full">
                        <div className="h-6 w-48 rounded-full shimmer"></div>
                        <div className="space-y-4 w-full flex flex-col items-center">
                            <div className="h-16 md:h-24 w-3/4 rounded-2xl shimmer"></div>
                            <div className="h-16 md:h-24 w-1/2 rounded-2xl shimmer"></div>
                        </div>
                        <div className="h-6 w-2/3 rounded shimmer mt-4"></div>
                        <div className="flex flex-col sm:flex-row gap-5 mt-4 w-full sm:w-auto">
                            <div className="h-14 w-full sm:w-48 rounded-full shimmer"></div>
                            <div className="h-14 w-full sm:w-48 rounded-full shimmer"></div>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="w-full max-w-[1400px] px-4 md:px-10 lg:px-40 py-6 md:py-12 mx-auto">
            <div
                className="relative w-full overflow-hidden rounded-3xl bg-surface min-h-[600px] flex items-center justify-center p-8 lg:p-16 bg-cover bg-center shadow-2xl border border-white/5"
                style={{ backgroundImage: `linear-gradient(to top, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.4) 100%), url("${bgImage}")` }}
            >
                <div className="relative z-10 flex flex-col gap-8 text-center max-w-4xl items-center">
                    <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-black/60 text-primary border border-primary/30 text-xs font-bold uppercase tracking-[0.15em] backdrop-blur-md shadow-lg">
                        <span className={`w-2 h-2 rounded-full ${todayHours?.isOpen ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></span>
                        {timingDisplay}
                    </span>
                    <h1 className={`text-white font-black leading-[1.1] tracking-tight drop-shadow-xl max-w-4xl ${(settings?.restaurantName?.length || 0) > 25 ? 'text-4xl md:text-5xl lg:text-6xl' :
                        (settings?.restaurantName?.length || 0) > 15 ? 'text-5xl md:text-6xl lg:text-7xl' :
                            'text-5xl md:text-7xl lg:text-8xl'
                        }`}>
                        {(() => {
                            const name = settings?.restaurantName?.trim() || 'Modern Dining';
                            const words = name.split(' ');
                            if (words.length > 1) {
                                return (
                                    <>
                                        <span className="mr-3">{words[0]}</span>
                                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary via-primary-light to-primary">
                                            {words.slice(1).join(' ')}
                                        </span>
                                    </>
                                );
                            }
                            return (
                                <span className="text-white">
                                    {name}
                                </span>
                            );
                        })()}
                    </h1>
                    <p className="text-gray-300 text-lg md:text-xl font-light max-w-2xl leading-relaxed drop-shadow-md">
                        {RESTAURANT_CONFIG.hero.subtitle}
                    </p>
                    <div className="flex flex-col sm:flex-row gap-5 mt-4 w-full sm:w-auto">
                        <Link to="/menu" className="flex h-14 px-10 cursor-pointer items-center justify-center rounded-full bg-primary text-white text-base font-extrabold shadow-sm hover:bg-primary-light hover:scale-105 transition-all duration-300">
                            View Menu
                        </Link>
                        <Link to="/about" className="flex h-14 px-10 cursor-pointer items-center justify-center rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-white text-base font-bold hover:bg-white/20 hover:border-primary/50 hover:text-primary transition-all duration-300">
                            Our Story
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    );
}
