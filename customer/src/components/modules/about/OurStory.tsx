export default function OurStory() {
    return (
        <section className="w-full flex justify-center px-6 md:px-12 lg:px-20 py-20 md:py-32 bg-dark relative table-fixed">
            <div className="absolute top-0 left-0 w-full h-px bg-gradient-to-r from-transparent via-primary/20 to-transparent"></div>
            <div className="w-full max-w-[1280px]">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 lg:gap-24 items-center">

                    <div className="flex flex-col gap-8">
                        <div className="flex flex-col gap-4">
                            <div className="flex items-center gap-3">
                                <span className="h-px w-8 bg-primary"></span>
                                <span className="text-primary font-bold tracking-wider uppercase text-sm">Our Story</span>
                            </div>
                            <h2 className="text-white text-4xl md:text-5xl font-bold leading-tight">
                                Passion on a Plate, <br /> Crafted with <span className="text-primary italic font-serif">Love</span>
                            </h2>
                            <p className="text-gray-400 text-lg font-light leading-relaxed">
                                Founded in 2015, we started with a simple mission: to bring authentic flavors to your neighborhood using only the freshest local ingredients. What began as a small family kitchen has grown into a community staple.
                            </p>
                            <p className="text-gray-400 text-lg font-light leading-relaxed">
                                Every dish tells a story of passion and culinary excellence. We believe that food is more than just sustenance—it's an experience that brings people together. Our chefs work tirelessly to innovate while respecting the traditions that inspire us.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4">
                            <div className="flex items-start gap-4 p-4 rounded-xl border border-white/5 bg-white/5 hover:border-primary/30 transition-colors">
                                <div className="p-2.5 rounded-full bg-primary/10 text-primary shrink-0">
                                    <span className="material-symbols-outlined">eco</span>
                                </div>
                                <div>
                                    <h4 className="font-bold text-white mb-1">Fresh Ingredients</h4>
                                    <p className="text-sm text-gray-400">Sourced daily from local premium farms.</p>
                                </div>
                            </div>
                            <div className="flex items-start gap-4 p-4 rounded-xl border border-white/5 bg-white/5 hover:border-primary/30 transition-colors">
                                <div className="p-2.5 rounded-full bg-primary/10 text-primary shrink-0">
                                    <span className="material-symbols-outlined">restaurant_menu</span>
                                </div>
                                <div>
                                    <h4 className="font-bold text-white mb-1">Authentic Recipes</h4>
                                    <p className="text-sm text-gray-400">Passed down through generations of chefs.</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="relative w-full aspect-square md:aspect-[4/3] lg:aspect-square">
                        <div className="absolute -inset-4 bg-gradient-to-tr from-primary/10 to-transparent rounded-[2.5rem] -z-10 blur-xl opacity-50"></div>
                        <div className="w-full h-full gap-4 grid grid-cols-2 grid-rows-2">
                            <div className="col-span-2 row-span-1 rounded-2xl overflow-hidden relative group">
                                <div className="absolute inset-0 bg-black/20 group-hover:bg-transparent transition-all duration-500 z-10"></div>
                                <div className="w-full h-full bg-center bg-no-repeat bg-cover transform group-hover:scale-105 transition-transform duration-700" style={{ backgroundImage: 'url("https://lh3.googleusercontent.com/aida-public/AB6AXuDR2m1WlWv3phqbLvRCGCIkOtRVcIjQ3OW_zE6-XOXwKcLfLbIXztmwqeiXCRgz3K5BKpOKJdj1XrF8xdgmHNWEOHYuyh70b3wLDdbAl7RK-ZNYrWp3in9_sDD4eNGjXPAW6S1vDpehqye7IxnJhSvWHFc15ke06o0XyunOGe5raj2uHjAF1UwkmDCetGNgQTj7UitLTSMtr2N7ty4CSKDmC7h5wp8xCrid1_Vhp9VVVbeSManPS9QXUIm-37dldCBCVWuRqcBXtY8")' }}></div>
                            </div>
                            <div className="col-span-1 row-span-1 rounded-2xl overflow-hidden relative group">
                                <div className="absolute inset-0 bg-black/20 group-hover:bg-transparent transition-all duration-500 z-10"></div>
                                <div className="w-full h-full bg-center bg-no-repeat bg-cover transform group-hover:scale-105 transition-transform duration-700" style={{ backgroundImage: 'url("https://lh3.googleusercontent.com/aida-public/AB6AXuAVe0r9A-w_XqiBN7gYUJZHvKJKfkZK5kMy75CVqwwQUuKOJJzMOWx_17A4e3hYY-ipWbU8gYfCEUJEIyD68wLoMS9zT2q9FTK2YJ-2KJc7ZiLCQn7TMMywvSo1QQS0uzCPtIf2y8QfDTaz8kHIbTBQp42z6jzMGZZ7d7Dyd7LbfgI_8_fWxiqppA9Z3Gon1F-XTHdja8Y1H-eSbDgaxUm93NuUvriu70sdkOitOLBvLOp2QxZGqN8WLOru5o-eA0Oog2bdtPoSRyE")' }}></div>
                            </div>
                            <div className="col-span-1 row-span-1 rounded-2xl overflow-hidden relative group">
                                <div className="absolute inset-0 bg-black/20 group-hover:bg-transparent transition-all duration-500 z-10"></div>
                                <div className="w-full h-full bg-center bg-no-repeat bg-cover transform group-hover:scale-105 transition-transform duration-700" style={{ backgroundImage: 'url("https://lh3.googleusercontent.com/aida-public/AB6AXuBeFjmwb-6MLJb_7K3owUxllQ_guVrxqandsAHHPjsyV7oTkBRwTjuwz3aSswCdK9v0Ts4qWOlBfyfibHW_VUieJo7FG_CHrk_JLeDzlGho6iAK9fIoBRycuUlgqxL8JKXAqZAKZqc6-d7DLYmuQKwXZR0E_ob65Amj2gm4GT7EubnLeqgyBIwfS78XxKczka12La_-Ds8aufVJe88X_vvBUdlkPQBGX5bUCo7jHJQrxmAk9AcIFzhla9_qLNv5MXkx1YG0SbffyNw")' }}></div>
                            </div>
                        </div>
                    </div>

                </div>
            </div>
        </section>
    );
}
