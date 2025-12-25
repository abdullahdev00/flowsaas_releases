import { useSettingsStore } from '../../store/useSettingsStore';
import { RESTAURANT_CONFIG } from '../../config/restaurant';

export default function Footer() {
    const { settings } = useSettingsStore();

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

    // Grouping logic for cleaner display if multiple days have same hours
    const getGroupedHours = () => {
        if (!settings?.operatingDays) return [];

        const groups: { startLabel: string; endLabel: string; hours: string }[] = [];
        let currentGroup: { startLabel: string; endLabel: string; hours: string } | null = null;

        days.forEach((day, index) => {
            const h = settings.operatingDays[day.key];
            const timeStr = h?.isOpen ? `${formatTime(h.openingTime)} - ${formatTime(h.closingTime)}` : 'Closed';

            if (!currentGroup || currentGroup.hours !== timeStr) {
                if (currentGroup) groups.push(currentGroup);
                currentGroup = { startLabel: day.label, endLabel: day.label, hours: timeStr };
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
        <footer className="w-full bg-surface text-body pt-24 pb-12 border-t border-dark/10">
            <div className="max-w-[1400px] mx-auto px-6 md:px-10 lg:px-40">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-12 lg:gap-24 border-b border-dark/10 pb-16">
                    {/* Brand */}
                    <div className="col-span-1 md:col-span-1 flex flex-col gap-8">
                        <div className="flex items-center gap-4 text-main">
                            <img src="/pwa-192x192.png" alt="Brand Logo" className="size-14 rounded-full object-cover shrink-0 border-0 ring-0 shadow-none outline-none p-0 m-0" />
                            <span className="font-black text-2xl uppercase tracking-widest leading-none">
                                {settings?.restaurantName.split(' ')[0] || 'Bistro'}<br />
                                <span className="text-primary">{settings?.restaurantName.split(' ')[1] || 'Moderne'}</span>
                            </span>
                        </div>
                        <p className="text-muted text-base leading-relaxed max-w-xs">
                            Experience the art of fine dining. We blend modern flavors with timeless luxury to create unforgettable culinary moments.
                        </p>
                        <div className="flex gap-4">
                            <a href={RESTAURANT_CONFIG.social.facebook} target="_blank" rel="noopener noreferrer" className="size-10 rounded-xl bg-dark/5 flex items-center justify-center text-main hover:bg-primary hover:text-white transition-all shadow-sm cursor-pointer">
                                <span className="material-symbols-outlined text-lg">public</span>
                            </a>
                            <a href={RESTAURANT_CONFIG.social.instagram} target="_blank" rel="noopener noreferrer" className="size-10 rounded-xl bg-dark/5 flex items-center justify-center text-main hover:bg-primary hover:text-white transition-all shadow-sm cursor-pointer">
                                <span className="material-symbols-outlined text-lg">alternate_email</span>
                            </a>
                        </div>
                    </div>

                    {/* Explore */}
                    <div className="flex flex-col gap-8">
                        <h4 className="font-black text-main text-lg uppercase tracking-wider">Explore</h4>
                        <ul className="flex flex-col gap-4 text-sm font-medium">
                            {RESTAURANT_CONFIG.navigation.map((item) => (
                                <li key={item.label}>
                                    <a href={item.href} className="text-muted hover:text-primary transition-colors flex items-center gap-3 group">
                                        <span className="w-1.5 h-1.5 bg-primary/40 group-hover:bg-primary rounded-full transition-colors"></span> {item.label}
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* Visit Us */}
                    <div className="flex flex-col gap-8">
                        <h4 className="font-black text-main text-lg uppercase tracking-wider">Visit Us</h4>
                        <div className="flex flex-col gap-4 text-sm text-muted font-medium">
                            <div className="flex gap-3">
                                <span className="material-symbols-outlined text-primary text-xl">location_on</span>
                                <p className="leading-relaxed">{settings?.address || '123 Culinary Avenue\nMetro City, ST 90210'}</p>
                            </div>
                            <p className="mt-2"><a href={RESTAURANT_CONFIG.links.directions} target="_blank" rel="noopener noreferrer" className="text-primary hover:text-primary-light font-bold flex items-center gap-2 underline underline-offset-4 cursor-pointer">
                                Get Directions <span className="material-symbols-outlined text-sm">arrow_forward</span>
                            </a></p>
                        </div>
                    </div>

                    {/* Hours */}
                    <div className="flex flex-col gap-8">
                        <h4 className="font-black text-main text-lg uppercase tracking-wider">Hours</h4>
                        <ul className="flex flex-col gap-5 text-sm font-medium w-full">
                            {groupedHours.map((group, idx) => (
                                <li key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-dark/5 pb-3 sm:pb-2 gap-1 sm:gap-4">
                                    <span className="text-[10px] font-black uppercase tracking-[0.2em] text-primary shrink-0">
                                        {group.startLabel === group.endLabel
                                            ? group.startLabel
                                            : `${group.startLabel} - ${group.endLabel}`}
                                    </span>
                                    <span className="text-xs sm:text-sm text-main font-bold whitespace-nowrap">
                                        {group.hours}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>

                <div className="flex flex-col md:flex-row justify-between items-center pt-10 gap-6">
                    <p className="text-sm text-muted font-medium">© {new Date().getFullYear()} {settings?.restaurantName || 'Bistro Moderne'}. Handcrafted for excellence.</p>
                </div>
            </div>
        </footer>
    );
}
