import { RESTAURANT_CONFIG } from '../../../config/restaurant';
import { useCachedImage } from '../../../hooks/useCachedImage';

export default function MenuHero() {
    const { cachedUrl: bgImage } = useCachedImage(RESTAURANT_CONFIG.menu.heroImage);

    return (
        <div className="relative w-full h-[350px] md:h-[450px] flex items-center justify-center overflow-hidden">
            <div
                className="absolute inset-0 w-full h-full bg-cover bg-center"
                style={{ backgroundImage: `url("${bgImage}")` }}
            ></div>
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm"></div>
            <div className="relative z-10 text-center px-4 max-w-4xl">
                <span className="inline-block px-4 py-1.5 rounded-full bg-primary/20 text-primary text-xs font-bold uppercase tracking-widest mb-6 border border-primary/30 backdrop-blur-md">
                    {RESTAURANT_CONFIG.menu.badge}
                </span>
                <h1 className="text-white text-4xl md:text-7xl font-black mb-6 tracking-tight uppercase italic scale-in-center">
                    {RESTAURANT_CONFIG.menu.title}
                </h1>
                <p className="text-gray-300 text-sm md:text-xl font-light leading-relaxed max-w-2xl mx-auto italic opacity-80">
                    "{RESTAURANT_CONFIG.menu.subtitle}"
                </p>
            </div>
        </div>
    );
}
