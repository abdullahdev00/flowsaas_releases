import { RESTAURANT_CONFIG } from '../../../config/restaurant';
import { useCachedImage } from '../../../hooks/useCachedImage';
import { ChevronDown } from 'lucide-react';

export default function AboutHero() {
    const { cachedUrl: bgImage } = useCachedImage(RESTAURANT_CONFIG.about.heroImage);

    return (
        <section className="w-full flex justify-center px-4 md:px-10 py-8 md:py-12">
            <div className="w-full max-w-[1280px]">
                <div
                    className="relative flex min-h-[500px] flex-col gap-6 bg-cover bg-center bg-no-repeat rounded-[2rem] items-center justify-center p-8 overflow-hidden shadow-2xl ring-1 ring-dark/5"
                    style={{ backgroundImage: `linear-gradient(rgba(0, 0, 0, 0.4) 0%, rgba(0, 0, 0, 0.7) 100%), url("${bgImage}")` }}
                >
                    <div className="absolute inset-0 border-[1px] border-primary/20 rounded-[2rem] m-4 pointer-events-none"></div>
                    <div className="flex flex-col gap-6 text-center max-w-3xl relative z-10">
                        <span className="text-primary font-bold tracking-[0.2em] uppercase text-xs md:text-sm">{RESTAURANT_CONFIG.about.badge}</span>
                        <h1 className="text-white text-5xl md:text-6xl lg:text-7xl font-bold leading-tight tracking-tight">
                            {RESTAURANT_CONFIG.about.title}
                        </h1>
                        <p className="text-gray-200 text-lg md:text-xl font-light leading-relaxed max-w-2xl mx-auto italic">
                            {RESTAURANT_CONFIG.about.subtitle}
                        </p>
                        <div className="pt-4">
                            <ChevronDown className="text-white/50 animate-bounce" size={24} />
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
