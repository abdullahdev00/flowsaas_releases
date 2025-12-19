export default function Features() {
    return (
        <div className="w-full bg-[#0a0a0a] border-y border-white/5 py-20 md:py-28 relative overflow-hidden">
            <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-primary/5 rounded-full blur-[100px] pointer-events-none"></div>
            <div className="w-full max-w-[1100px] mx-auto px-4 md:px-10">
                <div className="flex flex-col md:flex-row gap-16 items-center">
                    <div className="flex flex-col gap-6 flex-1 relative z-10">
                        <span className="text-primary font-bold uppercase tracking-widest text-xs">Seamless Experience</span>
                        <h2 className="text-4xl lg:text-5xl font-black leading-tight tracking-tight text-white">
                            Golden Standard <br /> <span className="text-gray-500">Service.</span>
                        </h2>
                        <p className="text-gray-400 text-lg leading-relaxed max-w-md">
                            We've redefined the delivery experience. From our kitchen to your table, expect nothing less than perfection.
                        </p>
                        <div className="mt-4">
                            <a href="#" className="inline-flex items-center justify-center h-12 px-6 rounded-lg border border-white/20 hover:border-primary hover:text-primary text-white transition-all text-sm font-bold">
                                Start Your Order
                            </a>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 flex-[1.4] w-full relative z-10">
                        <FeatureCard icon="restaurant" title="Curated Menu" desc="Browse our chef-curated menu of seasonal favorites." />
                        <FeatureCard icon="verified_user" title="Secure & Fast" desc="Encrypted checkout with Apple Pay and Google Pay." />
                        <FeatureCard icon="rocket_launch" title="Premium Delivery" desc="Hot, fresh, and delivered with care right to your doorstep in premium packaging." className="sm:col-span-2" />
                    </div>
                </div>
            </div>
        </div>
    );
}

function FeatureCard({ icon, title, desc, className = "" }: { icon: string, title: string, desc: string, className?: string }) {
    return (
        <div className={`flex flex-col gap-4 rounded-xl bg-surface p-8 border border-white/5 hover:border-primary/20 transition-all hover:bg-surface-light group ${className}`}>
            <div className="size-12 rounded-lg bg-black text-primary flex items-center justify-center border border-primary/20 group-hover:scale-110 transition-transform">
                <span className="material-symbols-outlined">{icon}</span>
            </div>
            <div>
                <h3 className="text-lg font-bold text-white mb-2">{title}</h3>
                <p className="text-sm text-gray-500">{desc}</p>
            </div>
        </div>
    );
}
