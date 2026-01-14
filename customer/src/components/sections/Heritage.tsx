import { ArrowRight } from 'lucide-react';
import { useConfig } from '../../context/ConfigContext';

export default function Heritage() {
    const { branding } = useConfig();
    return (
        <div className="w-full max-w-[1400px] mx-auto px-4 md:px-10 lg:px-40 py-24">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-0 lg:gap-0 rounded-3xl overflow-hidden bg-surface border border-white/10 shadow-2xl">
                <div
                    className="h-[400px] lg:h-[600px] w-full bg-cover bg-center relative"
                    style={{ backgroundImage: 'url("https://lh3.googleusercontent.com/aida-public/AB6AXuCxNHlm7o1RERoiXcSvvQbpPz5j8fyKDXyWU_1DPigymcvZgW3Ylpkaq168kSmK8xOBRKoimD4pFwZ18A8HzE9IdgSB-oImvk2VtbFwRoREhGkMxof4PU5xUV1J0aGdelN1B4wEYU4mVP2ScCJsnCHoXRIp18pYU8bQTiAVzfdEBHaX3Ik9Waa_VjI5zIw9gO_c_YUcxf9QKAVsDtlWWlBvk212JPQb8O1RyZ1TiIdm1ZQBrMVCW0F5EfXXQz7AY4Jn79s98BzmeFI")' }}
                >
                    <div className="absolute inset-0 bg-black/20"></div>
                </div>
                <div className="p-8 lg:p-20 flex flex-col justify-center gap-8 bg-surface">
                    <div className="flex items-center gap-3 text-primary font-bold uppercase tracking-wider text-xs">
                        <span className="w-12 h-[1px] bg-primary"></span>
                        Our Heritage
                    </div>
                    <h2 className="text-3xl md:text-5xl font-black leading-tight text-main">
                        Design Meets <br /><span className="text-muted">Flavor.</span>
                    </h2>
                    <div className="space-y-6">
                        <p className="text-muted text-lg leading-relaxed">
                            {branding.restaurantName} wasn't built to be just another restaurant. We created a sanctuary of taste where the ambiance is as meticulously crafted as the cuisine.
                        </p>
                        <p className="text-muted text-lg leading-relaxed">
                            With a darker, more intimate atmosphere, we invite you to focus on what matters most: the company you keep and the food you enjoy.
                        </p>
                    </div>
                    <div className="pt-4">
                        <a href="#" className="inline-flex items-center gap-3 font-bold text-main hover:text-primary transition-colors group">
                            Read our full story <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
                        </a>
                    </div>
                </div>
            </div>
        </div>
    );
}
