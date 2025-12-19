export default function Footer() {
    return (
        <footer className="w-full bg-[#020202] text-white pt-20 pb-10 border-t border-white/10">
            <div className="max-w-[1400px] mx-auto px-4 md:px-10 lg:px-40">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-12 lg:gap-20 border-b border-white/10 pb-12">
                    {/* Brand */}
                    <div className="col-span-1 md:col-span-1 flex flex-col gap-6">
                        <div className="flex items-center gap-2 text-white">
                            <span className="material-symbols-outlined text-primary text-3xl">restaurant_menu</span>
                            <span className="font-bold text-xl uppercase tracking-widest">Bistro Moderne</span>
                        </div>
                        <p className="text-gray-500 text-sm leading-relaxed">
                            Serving modern classics with a luxurious twist since 2018. Come for the food, stay for the golden vibes.
                        </p>
                        <div className="flex gap-4 mt-2">
                            <a href="#" className="size-8 rounded-full bg-white/5 flex items-center justify-center text-gray-400 hover:bg-primary hover:text-black transition-all">
                                <span className="material-symbols-outlined text-sm">public</span>
                            </a>
                            <a href="#" className="size-8 rounded-full bg-white/5 flex items-center justify-center text-gray-400 hover:bg-primary hover:text-black transition-all">
                                <span className="material-symbols-outlined text-sm">alternate_email</span>
                            </a>
                        </div>
                    </div>

                    {/* Explore */}
                    <div className="flex flex-col gap-6">
                        <h4 className="font-bold text-white text-lg">Explore</h4>
                        <ul className="flex flex-col gap-3 text-sm text-gray-400">
                            {['Our Menu', 'Reservations', 'Private Events', 'Gift Cards'].map((item) => (
                                <li key={item}>
                                    <a href="#" className="hover:text-primary transition-colors flex items-center gap-2">
                                        <span className="w-1 h-1 bg-primary rounded-full"></span> {item}
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* Visit Us */}
                    <div className="flex flex-col gap-6">
                        <h4 className="font-bold text-white text-lg">Visit Us</h4>
                        <div className="flex flex-col gap-3 text-sm text-gray-400">
                            <p>123 Culinary Avenue</p>
                            <p>Metro City, ST 90210</p>
                            <p className="mt-2"><a href="#" className="text-primary hover:text-white underline decoration-primary/50">Get Directions</a></p>
                        </div>
                    </div>

                    {/* Hours */}
                    <div className="flex flex-col gap-6">
                        <h4 className="font-bold text-white text-lg">Opening Hours</h4>
                        <ul className="flex flex-col gap-3 text-sm text-gray-400 w-full">
                            <li className="flex justify-between border-b border-white/5 pb-2"><span>Mon - Thu</span> <span className="text-white">11am - 10pm</span></li>
                            <li className="flex justify-between border-b border-white/5 pb-2"><span>Fri - Sat</span> <span className="text-white">11am - 11pm</span></li>
                            <li className="flex justify-between"><span>Sunday</span> <span className="text-white">10am - 9pm</span></li>
                        </ul>
                    </div>
                </div>

                <div className="flex flex-col md:flex-row justify-between items-center pt-8 gap-4">
                    <p className="text-xs text-gray-600">© 2023 Bistro Moderne. All rights reserved.</p>
                    <div className="flex gap-6">
                        <a href="#" className="text-gray-600 hover:text-white transition-colors text-xs">Privacy Policy</a>
                        <a href="#" className="text-gray-600 hover:text-white transition-colors text-xs">Terms of Service</a>
                    </div>
                </div>
            </div>
        </footer>
    );
}
