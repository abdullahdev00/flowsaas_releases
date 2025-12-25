import { useSettingsStore } from '../../../store/useSettingsStore';
import { RESTAURANT_CONFIG } from '../../../config/restaurant';
import { useCachedImage } from '../../../hooks/useCachedImage';

export default function LocationContact() {
    const { settings } = useSettingsStore();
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
                                    <span className="material-symbols-outlined text-3xl text-primary drop-shadow-md">location_on</span>
                                </div>
                            </div>
                        </div>
                        <div className="p-8 flex flex-col gap-6 flex-1">
                            <div className="flex items-center gap-3">
                                <span className="material-symbols-outlined text-primary">map</span>
                                <h3 className="text-xl font-bold text-main">Our Location</h3>
                            </div>
                            <address className="not-italic text-muted leading-relaxed text-base border-l-2 border-primary/20 pl-4 font-medium whitespace-pre-line">
                                {settings?.address || '123 Culinary Avenue,\nFlavor District, New York'}
                            </address>
                            <div className="mt-auto pt-4">
                                <a
                                    className="text-sm font-bold text-primary hover:text-primary-light transition-colors flex items-center gap-2 group/link cursor-pointer"
                                    href={RESTAURANT_CONFIG.links.directions}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    Get Directions <span className="material-symbols-outlined text-sm group-hover/link:translate-x-1 transition-transform">arrow_forward</span>
                                </a>
                            </div>
                        </div>
                    </div>

                    {/* Hours Card */}
                    <div className="flex flex-col rounded-[1.5rem] bg-darker border border-dark/10 p-8 group hover:border-primary/50 transition-all duration-300 hover:shadow-lg relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 rounded-full blur-2xl -translate-y-1/2 translate-x-1/2"></div>
                        <div className="flex items-center gap-3 mb-8 relative z-10">
                            <span className="material-symbols-outlined text-primary">schedule</span>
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
                            <span className="material-symbols-outlined text-primary">call</span>
                            <h3 className="text-xl font-bold text-main">Contact Us</h3>
                        </div>
                        <div className="flex flex-col gap-8 relative z-10">
                            <div className="flex flex-col gap-2">
                                <span className="text-xs uppercase tracking-wider text-muted font-bold">Phone</span>
                                <a className="text-2xl font-serif text-main font-bold hover:text-primary transition-colors cursor-pointer" href={`tel:${settings?.phone}`}>
                                    {settings?.phone || '(555) 123-4567'}
                                </a>
                            </div>
                            <div className="flex flex-col gap-2">
                                <span className="text-xs uppercase tracking-wider text-muted font-bold">Email</span>
                                <a className="text-lg font-bold text-main hover:text-primary transition-colors border-b border-transparent hover:border-primary w-fit cursor-pointer" href={`mailto:${settings?.email}`}>
                                    {settings?.email || 'hello@restaurant.com'}
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
