import { RESTAURANT_CONFIG } from '../../../config/restaurant';
import { useCachedImage } from '../../../hooks/useCachedImage';

export default function OurStory() {
    const { cachedUrl: img1 } = useCachedImage(RESTAURANT_CONFIG.about.storyImages[0]);
    const { cachedUrl: img2 } = useCachedImage(RESTAURANT_CONFIG.about.storyImages[1]);
    const { cachedUrl: img3 } = useCachedImage(RESTAURANT_CONFIG.about.storyImages[2]);
    return (
        <section className="w-full flex justify-center px-6 md:px-12 lg:px-20 py-20 md:py-32 bg-surface relative table-fixed">
            <div className="absolute top-0 left-0 w-full h-px bg-gradient-to-r from-transparent via-primary/10 to-transparent"></div>
            <div className="w-full max-w-[1280px]">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 lg:gap-24 items-center">

                    <div className="flex flex-col gap-8">
                        <div className="flex flex-col gap-4">
                            <div className="flex items-center gap-3">
                                <span className="h-px w-8 bg-primary"></span>
                                <span className="text-primary font-bold tracking-wider uppercase text-sm">Our Story</span>
                            </div>
                            <h2 className="text-main text-4xl md:text-5xl font-bold leading-tight">
                                Passion on a Plate, <br /> Crafted with <span className="text-primary italic font-serif">Love</span>
                            </h2>
                            <p className="text-muted text-lg font-light leading-relaxed">
                                Founded in {RESTAURANT_CONFIG.about.establishedYear}, we started with a simple mission: to bring authentic flavors to your neighborhood using only the freshest local ingredients. What began as a small family kitchen has grown into a community staple.
                            </p>
                            <p className="text-muted text-lg font-light leading-relaxed">
                                Every dish tells a story of passion and culinary excellence. We believe that food is more than just sustenance—it's an experience that brings people together. Our chefs work tirelessly to innovate while respecting the traditions that inspire us.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4">
                            <div className="flex items-start gap-4 p-4 rounded-xl border border-dark/10 bg-dark/5 hover:border-primary/30 transition-all shadow-sm">
                                <div className="p-2.5 rounded-full bg-primary/10 text-primary shrink-0">
                                    <span className="material-symbols-outlined">eco</span>
                                </div>
                                <div>
                                    <h4 className="font-bold text-main mb-1">Fresh Ingredients</h4>
                                    <p className="text-sm text-muted">Sourced daily from local premium farms.</p>
                                </div>
                            </div>
                            <div className="flex items-start gap-4 p-4 rounded-xl border border-dark/10 bg-dark/5 hover:border-primary/30 transition-all shadow-sm">
                                <div className="p-2.5 rounded-full bg-primary/10 text-primary shrink-0">
                                    <span className="material-symbols-outlined">restaurant_menu</span>
                                </div>
                                <div>
                                    <h4 className="font-bold text-main mb-1">Authentic Recipes</h4>
                                    <p className="text-sm text-muted">Passed down through generations of chefs.</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="relative w-full aspect-square md:aspect-[4/3] lg:aspect-square">
                        <div className="absolute -inset-4 bg-gradient-to-tr from-primary/10 to-transparent rounded-[2.5rem] -z-10 blur-xl opacity-50"></div>
                        <div className="w-full h-full gap-4 grid grid-cols-2 grid-rows-2">
                            <div className="col-span-2 row-span-1 rounded-2xl overflow-hidden relative group">
                                <div className="absolute inset-0 bg-black/20 group-hover:bg-transparent transition-all duration-500 z-10"></div>
                                <div className="w-full h-full bg-center bg-no-repeat bg-cover transform group-hover:scale-105 transition-transform duration-700" style={{ backgroundImage: `url("${img1}")` }}></div>
                            </div>
                            <div className="col-span-1 row-span-1 rounded-2xl overflow-hidden relative group">
                                <div className="absolute inset-0 bg-black/20 group-hover:bg-transparent transition-all duration-500 z-10"></div>
                                <div className="w-full h-full bg-center bg-no-repeat bg-cover transform group-hover:scale-105 transition-transform duration-700" style={{ backgroundImage: `url("${img2}")` }}></div>
                            </div>
                            <div className="col-span-1 row-span-1 rounded-2xl overflow-hidden relative group">
                                <div className="absolute inset-0 bg-black/20 group-hover:bg-transparent transition-all duration-500 z-10"></div>
                                <div className="w-full h-full bg-center bg-no-repeat bg-cover transform group-hover:scale-105 transition-transform duration-700" style={{ backgroundImage: `url("${img3}")` }}></div>
                            </div>
                        </div>
                    </div>

                </div>
            </div>
        </section>
    );
}
