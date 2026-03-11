import { useSettingsStore } from '../../../store/useSettingsStore';
import { RESTAURANT_CONFIG } from '../../../config/restaurant';
import { useCachedImage } from '../../../hooks/useCachedImage';
import { MapPin, Map, ArrowRight, Clock, Phone } from 'lucide-react';
import { useConfig } from '../../../context/ConfigContext';
import { useBranchStore } from '../../../store/useBranchStore';

export default function LocationContact() {
    const { settings } = useSettingsStore();
    const { branding } = useConfig();
    const { selectedBranch } = useBranchStore();
    const { cachedUrl: mapImage } = useCachedImage(RESTAURANT_CONFIG.about.locationMapImage);

    const formatTime = (time: string) => {
        if (!time) return '';
        const [hours, minutes] = time.split(':');
        const h = parseInt(hours);
        const ampm = h >= 12 ? 'PM' : 'AM';
        const formattedH = h % 12 || 12;
        return `${formattedH}:${minutes}${ampm}`;
    };

    const days = [
        { key: 'monday', label: 'Mon' },
        { key: 'tuesday', label: 'Tue' },
        { key: 'wednesday', label: 'Wed' },
        { key: 'thursday', label: 'Thu' },
        { key: 'friday', label: 'Fri' },
        { key: 'saturday', label: 'Sat' },
        { key: 'sunday', label: 'Sun' },
    ];

    const getGroupedHours = () => {
        if (!settings?.operatingDays) return [];
        const groups: { startLabel: string; endLabel: string; hours: string; isOpen: boolean }[] = [];
        let currentGroup: { startLabel: string; endLabel: string; hours: string; isOpen: boolean } | null = null;

        days.forEach((day, index) => {
            const h = settings.operatingDays[day.key];
            const timeStr = h?.isOpen ? `${formatTime(h.openingTime)} - ${formatTime(h.closingTime)}` : 'Closed';

            if (!currentGroup || currentGroup.hours !== timeStr) {
                if (currentGroup) groups.push(currentGroup);
                currentGroup = { startLabel: day.label, endLabel: day.label, hours: timeStr, isOpen: h?.isOpen || false };
            } else {
                currentGroup.endLabel = day.label;
            }

            if (index === days.length - 1 && currentGroup) {
                groups.push(currentGroup);
            }
        });
        return groups;
    };

    const groupedHours = getGroupedHours();

    return (
        <section className="w-full flex justify-center bg-surface px-6 md:px-12 lg:px-20 py-24 border-y border-dark/10">
            <div className="w-full max-w-[1280px] flex flex-col gap-16">
                <div className="flex flex-col gap-4 items-center text-center">
                    <span className="text-primary font-bold tracking-[0.2em] uppercase text-xs">Location & Contact</span>
                    <h2 className="text-main text-4xl md:text-5xl font-bold leading-tight">Visit Us Today</h2>
                    <div className="h-1 w-20 bg-primary rounded-full my-2"></div>
                    <p className="text-muted max-w-lg text-lg">
                        We'd love to see you. Stop by for a meal, or reach out to us for reservations and catering inquiries.
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                    {/* Map/Location Card */}
                    <div className="flex flex-col rounded-[1.5rem] bg-darker border border-dark/10 overflow-hidden group hover:border-primary/50 transition-all duration-300 hover:shadow-lg">
                        <div
                            className="h-48 w-full bg-cover bg-center relative"
                            style={{ backgroundImage: `url("${mapImage}")` }}
                        >
                            <div className="absolute inset-0 bg-black/10 flex items-center justify-center group-hover:bg-black/20 transition-all">
                                <div className="size-12 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center border border-white/20">
                                    <MapPin size={30} className="text-primary drop-shadow-md" />
                                </div>
                            </div>
                        </div>
                        <div className="p-8 flex flex-col gap-6 flex-1">
                            <div className="flex items-center gap-3">
                                <Map className="text-primary" />
                                <h3 className="text-xl font-bold text-main">{selectedBranch ? selectedBranch.name : 'Our Location'}</h3>
                            </div>
                            <address className="not-italic text-muted leading-relaxed text-base border-l-2 border-primary/20 pl-4 font-medium whitespace-pre-line">
                                {selectedBranch?.address || settings?.address || '123 Culinary Avenue,\nFlavor District, New York'}
                            </address>
                            <div className="mt-auto pt-4">
                                <a
                                    className="text-sm font-bold text-primary hover:text-primary-light transition-colors flex items-center gap-2 group/link cursor-pointer"
                                    href={selectedBranch?.googleMapUrl || branding.googleMapUrl || '#'}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    Get Directions <ArrowRight size={14} className="group-hover/link:translate-x-1 transition-transform" />
                                </a>
                            </div>
                        </div>
                    </div>

                    {/* Hours Card */}
                    <div className="flex flex-col rounded-[1.5rem] bg-darker border border-dark/10 p-8 group hover:border-primary/50 transition-all duration-300 hover:shadow-lg relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 rounded-full blur-2xl -translate-y-1/2 translate-x-1/2"></div>
                        <div className="flex items-center gap-3 mb-8 relative z-10">
                            <Clock className="text-primary" />
                            <h3 className="text-xl font-bold text-main">Opening Hours</h3>
                        </div>
                        <ul className="flex flex-col gap-5 text-muted relative z-10 w-full font-medium">
                            {groupedHours.map((group, idx) => (
                                <li key={idx} className="flex justify-between items-center border-b border-dashed border-dark/10 pb-3">
                                    <span className={group.isOpen ? "text-primary font-bold" : ""}>
                                        {group.startLabel === group.endLabel ? group.startLabel : `${group.startLabel} - ${group.endLabel}`}
                                    </span>
                                    <span className={`font-bold ${group.isOpen ? "text-primary" : "text-main"}`}>
                                        {group.hours}
                                    </span>
                                </li>
                            ))}
                        </ul>
                        <div className="mt-auto pt-8">
                            <p className="text-xs text-muted italic font-medium">* Kitchen closes 30 mins prior to closing</p>
                        </div>
                    </div>

                    {/* Contact Card */}
                    <div className="flex flex-col rounded-[1.5rem] bg-darker border border-dark/10 p-8 group hover:border-primary/50 transition-all duration-300 hover:shadow-lg relative overflow-hidden">
                        <div className="absolute bottom-0 left-0 w-32 h-32 bg-primary/5 rounded-full blur-2xl translate-y-1/2 -translate-x-1/2"></div>
                        <div className="flex items-center gap-3 mb-8 relative z-10">
                            <Phone className="text-primary" />
                            <h3 className="text-xl font-bold text-main">Contact Us</h3>
                        </div>
                        <div className="flex flex-col gap-8 relative z-10">
                            <div className="flex flex-col gap-2">
                                <span className="text-xs uppercase tracking-wider text-muted font-bold">Phone</span>
                                <a className="text-2xl font-serif text-main font-bold hover:text-primary transition-colors cursor-pointer" href={`tel:${selectedBranch?.phone || settings?.phone}`}>
                                    {selectedBranch?.phone || settings?.phone || '(555) 123-4567'}
                                </a>
                            </div>
                            <div className="flex flex-col gap-2">
                                <span className="text-xs uppercase tracking-wider text-muted font-bold">Email</span>
                                <a className="text-lg font-bold text-main hover:text-primary transition-colors border-b border-transparent hover:border-primary w-fit cursor-pointer" href={`mailto:${settings?.email}`}>
                                    {settings?.email || 'hello@restaurant.com'}
                                </a>
                            </div>
                            <div className="flex flex-col gap-4 pt-4 border-t border-dark/5">
                                <span className="text-xs uppercase tracking-wider text-muted font-bold">Follow Us</span>
                                <div className="flex gap-4">
                                    {branding.socials?.facebook && (
                                        <a href={branding.socials.facebook} target="_blank" rel="noopener noreferrer" className="size-10 rounded-xl bg-surface flex items-center justify-center text-main hover:bg-[#1877F2] hover:text-white transition-all shadow-sm cursor-pointer border border-dark/10 group" title="Facebook">
                                            <svg className="size-5 fill-current" viewBox="0 0 24 24">
                                                <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                                            </svg>
                                        </a>
                                    )}
                                    {branding.socials?.instagram && (
                                        <a href={branding.socials.instagram} target="_blank" rel="noopener noreferrer" className="size-10 rounded-xl bg-surface flex items-center justify-center text-main hover:bg-[#E4405F] hover:text-white transition-all shadow-sm cursor-pointer border border-dark/10 group" title="Instagram">
                                            <svg className="size-5 fill-current" viewBox="0 0 24 24">
                                                <path d="M12 2.163c3.204 0 3.584.012 4.85.07 1.17.054 1.805.249 2.227.415.562.217.96.477 1.382.896.419.42.679.819.896 1.381.164.422.36 1.057.413 2.227.057 1.266.07 1.646.07 4.85s-.015 3.585-.074 4.85c-.061 1.17-.256 1.805-.421 2.227-.218.562-.478.96-.897 1.382-.419.419-.818.679-1.381.896-.422.165-1.056.361-2.227.413-1.266.059-1.646.072-4.85.072s-3.585-.013-4.85-.072c-1.17-.052-1.805-.248-2.227-.413-.562-.217-.96-.477-1.382-.896-.418-.419-.679-.819-.896-1.381-.164-.422-.36-1.057-.413-2.227-.058-1.265-.07-1.646-.07-4.85s.012-3.585.07-4.85c.054-1.17.249-1.805.415-2.227.217-.562.477-.96.896-1.382.419-.419.819-.679 1.381-.896.422-.165 1.057-.361 2.227-.413 1.286-.058 1.645-.07 4.85-.07zM12 0C8.741 0 8.333.012 7.053.07 5.776.128 4.904.33 4.14.63c-.789.306-1.459.717-2.126 1.384s-1.078 1.335-1.384 2.126C.33 4.904.128 5.776.07 7.053.012 8.333 0 8.741 0 12s.012 3.667.07 4.947c.058 1.277.26 2.148.556 2.913.306.788.717 1.459 1.384 2.126.667.667 1.335 1.078 2.126 1.384.766.296 1.637.499 2.913.556C8.333 23.988 8.741 24 12 24s3.667-.012 4.947-.07c1.277-.058 2.148-.26 2.913-.556.788-.306 1.459-.717 2.126-1.384s1.078-1.335 1.384-2.126c.296-.765.499-1.636.556-2.913.058-1.28.07-1.687.07-4.947s-.012-3.667-.07-4.947c-.058-1.277-.26-2.148-.556-2.913-.306-.788-.717-1.459-1.384-2.126s-1.335-1.078-2.126-1.384c-.765-.296-1.636-.499-2.913-.556C15.667.012 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-9.145a1.44 1.44 0 100-2.88 1.44 1.44 0 000 2.88z" />
                                            </svg>
                                        </a>
                                    )}
                                    {branding.socials?.tiktok && (
                                        <a href={branding.socials.tiktok} target="_blank" rel="noopener noreferrer" className="size-10 rounded-xl bg-surface flex items-center justify-center text-main hover:bg-[#000000] hover:text-white transition-all shadow-sm cursor-pointer border border-dark/10 group" title="TikTok">
                                            <svg className="size-5 fill-current" viewBox="0 0 24 24">
                                                <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 3 15.68 6.32 6.32 0 0 0 9.33 22a6.32 6.32 0 0 0 6.33-6.06V8.5a10.82 10.82 0 0 0 3.93 1.1V6.69z" />
                                            </svg>
                                        </a>
                                    )}
                                    {branding.socials?.youtube && (
                                        <a href={branding.socials.youtube} target="_blank" rel="noopener noreferrer" className="size-10 rounded-xl bg-surface flex items-center justify-center text-main hover:bg-[#FF0000] hover:text-white transition-all shadow-sm cursor-pointer border border-dark/10 group" title="YouTube">
                                            <svg className="size-5 fill-current" viewBox="0 0 24 24">
                                                <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                                            </svg>
                                        </a>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
