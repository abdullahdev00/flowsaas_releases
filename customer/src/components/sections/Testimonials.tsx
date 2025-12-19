export default function Testimonials() {
    return (
        <div className="w-full py-20 text-center px-4 bg-gradient-to-b from-dark to-[#0a0a0a] border-t border-white/5">
            <div className="max-w-3xl mx-auto flex flex-col items-center gap-8">
                <div className="flex gap-1.5 text-primary">
                    {[1, 2, 3, 4, 5].map((star) => (
                        <span key={star} className="material-symbols-outlined fill-current text-2xl">star</span>
                    ))}
                </div>
                <h3 className="text-2xl md:text-4xl font-serif italic leading-snug text-gray-200">
                    "An absolute triumph of taste and aesthetics. The black truffle burger redefines comfort food, served with an elegance unmatched in the city."
                </h3>
                <div className="flex flex-col items-center gap-3">
                    <div className="size-16 rounded-full bg-gray-800 bg-cover bg-center border-2 border-primary/50 p-1">
                        <div
                            className="w-full h-full rounded-full bg-cover bg-center"
                            style={{ backgroundImage: 'url("https://lh3.googleusercontent.com/aida-public/AB6AXuApk_g9vrpipNhEU554cVO-qgxE8LlIOmP_7nP2Iv20SD3jyRs0JPa2qX4sOPusZRPoElHY-C6827_PdV4fWQXqT4yP-nuxwHNcBPHCr0xhfgJIQsKBmqhXfBHUOM8I_ZUwBbpvGIBrB4Sm-WGI_ycQiboVDzWE9FzRVpN1AB5LON8tA1Qe206hXwzlo-M7EvTekA_pD2WGWrYcCBKTjPLpbIN5F704fnCbf255XEDls3HXuAt5Y5hEeTL_DRCbi_FhDK2cVZAFFz4")' }}
                        ></div>
                    </div>
                    <div className="text-base">
                        <p className="font-bold text-white">Sarah Jenkins</p>
                        <p className="text-primary text-sm uppercase tracking-wide font-medium">Culinary Critic</p>
                    </div>
                </div>
            </div>
        </div>
    );
}
