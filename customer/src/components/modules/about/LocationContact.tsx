export default function LocationContact() {
    return (
        <section className="w-full flex justify-center bg-surface px-6 md:px-12 lg:px-20 py-24 border-y border-white/10">
            <div className="w-full max-w-[1280px] flex flex-col gap-16">
                <div className="flex flex-col gap-4 items-center text-center">
                    <span className="text-primary font-bold tracking-[0.2em] uppercase text-xs">Location & Contact</span>
                    <h2 className="text-white text-4xl md:text-5xl font-bold leading-tight">Visit Us Today</h2>
                    <div className="h-1 w-20 bg-primary rounded-full my-2"></div>
                    <p className="text-gray-400 max-w-lg text-lg">
                        We'd love to see you. Stop by for a meal, or reach out to us for reservations and catering inquiries.
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                    {/* Map/Location Card */}
                    <div className="flex flex-col rounded-[1.5rem] bg-dark border border-white/5 overflow-hidden group hover:border-primary/50 transition-all duration-300 hover:shadow-[0_0_30px_rgba(0,0,0,0.5)]">
                        <div
                            className="h-48 w-full bg-cover bg-center relative"
                            style={{ backgroundImage: 'url("https://lh3.googleusercontent.com/aida-public/AB6AXuCPEf5OeOz7UQkjb_RWVKFWLv-d_n8JtbOnHETWHY95kDbCpVImaDBjaaexsjUBgNpJUiGsnrmOgm5nvpXeL77VUG3LHp3RIB6UTu6VnSmX_oEhsNh-2J-Z3e7TfpPTB7q1P7ZI04RBBMV3Usijp5h0f6fkHHjXRJ_RlP8c3-vq9dpefQVg7T7dMKtkho54F9MQul1ucdoCxSJ_E7YuXhptSPMdqB__Skr52_bY-xkRsBVNzX1qGz66rk5hqsVYWdIkip5O2BmS4PQ")' }}
                        >
                            <div className="absolute inset-0 bg-black/40 flex items-center justify-center group-hover:bg-black/20 transition-all">
                                <div className="size-12 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center border border-white/20">
                                    <span className="material-symbols-outlined text-3xl text-primary drop-shadow-md">location_on</span>
                                </div>
                            </div>
                        </div>
                        <div className="p-8 flex flex-col gap-6 flex-1">
                            <div className="flex items-center gap-3">
                                <span className="material-symbols-outlined text-primary">map</span>
                                <h3 className="text-xl font-bold text-white">Our Location</h3>
                            </div>
                            <address className="not-italic text-gray-400 leading-loose text-base border-l-2 border-primary/20 pl-4">
                                123 Culinary Avenue,<br />
                                Flavor District, FD 90210<br />
                                New York, NY
                            </address>
                            <div className="mt-auto pt-4">
                                <a className="text-sm font-bold text-primary hover:text-white transition-colors flex items-center gap-2 group/link" href="#">
                                    Get Directions <span className="material-symbols-outlined text-sm group-hover/link:translate-x-1 transition-transform">arrow_forward</span>
                                </a>
                            </div>
                        </div>
                    </div>

                    {/* Hours Card */}
                    <div className="flex flex-col rounded-[1.5rem] bg-dark border border-white/5 p-8 group hover:border-primary/50 transition-all duration-300 hover:shadow-[0_0_30px_rgba(0,0,0,0.5)] relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 rounded-full blur-2xl -translate-y-1/2 translate-x-1/2"></div>
                        <div className="flex items-center gap-3 mb-8 relative z-10">
                            <span className="material-symbols-outlined text-primary">schedule</span>
                            <h3 className="text-xl font-bold text-white">Opening Hours</h3>
                        </div>
                        <ul className="flex flex-col gap-5 text-gray-400 relative z-10 w-full">
                            <li className="flex justify-between items-center border-b border-dashed border-white/10 pb-3">
                                <span>Mon - Thu</span>
                                <span className="text-white">11:00 AM - 10:00 PM</span>
                            </li>
                            <li className="flex justify-between items-center border-b border-dashed border-white/10 pb-3">
                                <span className="flex items-center gap-2 text-primary font-medium">Friday <span className="flex h-2 w-2 relative"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span><span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span></span></span>
                                <span className="text-primary font-bold">11:00 AM - 11:00 PM</span>
                            </li>
                            <li className="flex justify-between items-center border-b border-dashed border-white/10 pb-3">
                                <span>Saturday</span>
                                <span className="text-white">10:00 AM - 11:00 PM</span>
                            </li>
                            <li className="flex justify-between items-center pb-1">
                                <span>Sunday</span>
                                <span className="text-white">10:00 AM - 9:30 PM</span>
                            </li>
                        </ul>
                        <div className="mt-auto pt-8">
                            <p className="text-xs text-gray-500 italic">* Kitchen closes 30 mins prior to closing</p>
                        </div>
                    </div>

                    {/* Contact Card */}
                    <div className="flex flex-col rounded-[1.5rem] bg-dark border border-white/5 p-8 group hover:border-primary/50 transition-all duration-300 hover:shadow-[0_0_30px_rgba(0,0,0,0.5)] relative overflow-hidden">
                        <div className="absolute bottom-0 left-0 w-32 h-32 bg-primary/5 rounded-full blur-2xl translate-y-1/2 -translate-x-1/2"></div>
                        <div className="flex items-center gap-3 mb-8 relative z-10">
                            <span className="material-symbols-outlined text-primary">call</span>
                            <h3 className="text-xl font-bold text-white">Contact Us</h3>
                        </div>
                        <div className="flex flex-col gap-8 relative z-10">
                            <div className="flex flex-col gap-2">
                                <span className="text-xs uppercase tracking-wider text-gray-500 font-bold">Phone</span>
                                <a className="text-2xl font-serif text-white hover:text-primary transition-colors" href="tel:+15551234567">(555) 123-4567</a>
                            </div>
                            <div className="flex flex-col gap-2">
                                <span className="text-xs uppercase tracking-wider text-gray-500 font-bold">Email</span>
                                <a className="text-lg font-medium text-white hover:text-primary transition-colors border-b border-transparent hover:border-primary w-fit" href="mailto:hello@savoria.com">hello@savoria.com</a>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
