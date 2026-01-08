import { Utensils, ShieldCheck, Rocket } from 'lucide-react';

export default function Features() {
    return (
        <div className="w-full bg-dark border-y border-white/5 py-20 md:py-28 relative overflow-hidden">
            <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-primary/5 rounded-full blur-[100px] pointer-events-none"></div>
            <div className="w-full max-w-[1100px] mx-auto px-4 md:px-10">
                <div className="flex flex-col md:flex-row gap-16 items-center">
                    <div className="flex flex-col gap-6 flex-1 relative z-10">
                        <span className="text-primary font-bold uppercase tracking-widest text-xs">Seamless Experience</span>
                        <h2 className="text-4xl lg:text-5xl font-black leading-tight tracking-tight text-main">
                            Golden Standard <br /> <span className="text-muted">Service.</span>
                        </h2>
                        <p className="text-gray-400 text-lg leading-relaxed max-w-md">
                            We've redefined the delivery experience. From our kitchen to your table, expect nothing less than perfection.
                        </p>
                        <div className="mt-4">
                            <a href="#" className="inline-flex items-center justify-center h-12 px-6 rounded-lg border border-dark/10 hover:border-primary hover:text-primary text-main transition-all text-sm font-bold">
                                Start Your Order
                            </a>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 flex-[1.4] w-full relative z-10">
                        <FeatureCard icon={<Utensils size={24} />} title="Curated Menu" desc="Browse our chef-curated menu of seasonal favorites." />
                        <FeatureCard icon={<ShieldCheck size={24} />} title="Secure & Fast" desc="Encrypted checkout with Apple Pay and Google Pay." />
                        <FeatureCard icon={<Rocket size={24} />} title="Premium Delivery" desc="Hot, fresh, and delivered with care right to your doorstep in premium packaging." className="sm:col-span-2" />
                    </div>
                </div>
            </div>
        </div>
    );
}

function FeatureCard({ icon, title, desc, className = "" }: { icon: React.ReactNode, title: string, desc: string, className?: string }) {
    return (
        <div className={`flex flex-col gap-4 rounded-xl bg-darker p-8 border border-dark/5 hover:border-primary/20 transition-all hover:bg-surface-light group ${className}`}>
            <div className="size-12 rounded-lg bg-primary/10 text-primary flex items-center justify-center border border-primary/20 group-hover:scale-110 transition-transform">
                {icon}
            </div>
            <div>
                <h3 className="text-lg font-bold text-main mb-2">{title}</h3>
                <p className="text-sm text-muted">{desc}</p>
            </div>
        </div>
    );
}
