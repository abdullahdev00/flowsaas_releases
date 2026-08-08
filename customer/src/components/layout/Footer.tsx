import { Link } from 'react-router-dom';
import { useSettingsStore } from '../../store/useSettingsStore';
import { RESTAURANT_CONFIG } from '../../config/restaurant';
import { Phone, MapPin, ArrowRight } from 'lucide-react';
import { useConfig } from '../../context/ConfigContext';
import { useBranchStore } from '../../store/useBranchStore';

export default function Footer() {
    const { settings } = useSettingsStore();
    const { branding } = useConfig();
    const { selectedBranch } = useBranchStore();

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
                        <div className="flex items-center">
                            {/* Optimized for 600x200 Horizontal WebP Logo */}
                            <img
                                src={branding?.logoUrl || "/logo.jpeg"}
                                alt="Brand Logo"
                                className="h-16 md:h-20 w-auto object-contain shrink-0 border-0 ring-0 shadow-none outline-none p-0 m-0"
                                onError={(e) => (e.currentTarget.src = "/logo.jpeg")}
                            />
                        </div>
                        <p className="text-muted text-base leading-relaxed max-w-xs">
                            Experience the art of fine dining. We blend modern flavors with timeless luxury to create unforgettable culinary moments.
                        </p>
                        <div className="flex gap-4">
                            {branding.socials?.facebook && (
                                <a href={branding.socials.facebook} target="_blank" rel="noopener noreferrer" className="size-10 rounded-xl bg-dark/5 flex items-center justify-center text-main hover:bg-[#1877F2] hover:text-white transition-all shadow-sm cursor-pointer group" title="Facebook">
                                    <svg className="size-5 fill-current" viewBox="0 0 24 24">
                                        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                                    </svg>
                                </a>
                            )}
                            {branding.socials?.instagram && (
                                <a href={branding.socials.instagram} target="_blank" rel="noopener noreferrer" className="size-10 rounded-xl bg-dark/5 flex items-center justify-center text-main hover:bg-[#E4405F] hover:text-white transition-all shadow-sm cursor-pointer group" title="Instagram">
                                    <svg className="size-5 fill-current" viewBox="0 0 24 24">
                                        <path d="M12 2.163c3.204 0 3.584.012 4.85.07 1.17.054 1.805.249 2.227.415.562.217.96.477 1.382.896.419.42.679.819.896 1.381.164.422.36 1.057.413 2.227.057 1.266.07 1.646.07 4.85s-.015 3.585-.074 4.85c-.061 1.17-.256 1.805-.421 2.227-.218.562-.478.96-.897 1.382-.419.419-.818.679-1.381.896-.422.165-1.056.361-2.227.413-1.266.059-1.646.072-4.85.072s-3.585-.013-4.85-.072c-1.17-.052-1.805-.248-2.227-.413-.562-.217-.96-.477-1.382-.896-.418-.419-.679-.819-.896-1.381-.164-.422-.36-1.057-.413-2.227-.058-1.265-.07-1.646-.07-4.85s.012-3.585.07-4.85c.054-1.17.249-1.805.415-2.227.217-.562.477-.96.896-1.382.419-.419.819-.679 1.381-.896.422-.165 1.057-.361 2.227-.413 1.286-.058 1.645-.07 4.85-.07zM12 0C8.741 0 8.333.012 7.053.07 5.776.128 4.904.33 4.14.63c-.789.306-1.459.717-2.126 1.384s-1.078 1.335-1.384 2.126C.33 4.904.128 5.776.07 7.053.012 8.333 0 8.741 0 12s.012 3.667.07 4.947c.058 1.277.26 2.148.556 2.913.306.788.717 1.459 1.384 2.126.667.667 1.335 1.078 2.126 1.384.766.296 1.637.499 2.913.556C8.333 23.988 8.741 24 12 24s3.667-.012 4.947-.07c1.277-.058 2.148-.26 2.913-.556.788-.306 1.459-.717 2.126-1.384s1.078-1.335 1.384-2.126c.296-.765.499-1.636.556-2.913.058-1.28.07-1.687.07-4.947s-.012-3.667-.07-4.947c-.058-1.277-.26-2.148-.556-2.913-.306-.788-.717-1.459-1.384-2.126s-1.335-1.078-2.126-1.384c-.765-.296-1.636-.499-2.913-.556C15.667.012 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-9.145a1.44 1.44 0 100-2.88 1.44 1.44 0 000 2.88z" />
                                    </svg>
                                </a>
                            )}
                            {branding.socials?.tiktok && (
                                <a href={branding.socials.tiktok} target="_blank" rel="noopener noreferrer" className="size-10 rounded-xl bg-dark/5 flex items-center justify-center text-main hover:bg-[#000000] hover:text-white transition-all shadow-sm cursor-pointer group" title="TikTok">
                                    <svg className="size-5 fill-current" viewBox="0 0 24 24">
                                        <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 3 15.68 6.32 6.32 0 0 0 9.33 22a6.32 6.32 0 0 0 6.33-6.06V8.5a10.82 10.82 0 0 0 3.93 1.1V6.69z" />
                                    </svg>
                                </a>
                            )}
                            {branding.socials?.youtube && (
                                <a href={branding.socials.youtube} target="_blank" rel="noopener noreferrer" className="size-10 rounded-xl bg-dark/5 flex items-center justify-center text-main hover:bg-[#FF0000] hover:text-white transition-all shadow-sm cursor-pointer group" title="YouTube">
                                    <svg className="size-5 fill-current" viewBox="0 0 24 24">
                                        <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                                    </svg>
                                </a>
                            )}
                            {(selectedBranch?.phone || settings?.phone) && (
                                <a href={`tel:${selectedBranch?.phone || settings?.phone}`} className="size-10 rounded-xl bg-dark/5 flex items-center justify-center text-main hover:bg-primary hover:text-white transition-all shadow-sm cursor-pointer" title="Call Us">
                                    <Phone size={18} />
                                </a>
                            )}
                        </div>
                    </div>

                    {/* Explore */}
                    <div className="flex flex-col gap-8">
                        <h4 className="font-black text-main text-lg uppercase tracking-wider">Explore</h4>
                        <ul className="flex flex-col gap-4 text-sm font-medium">
                            {RESTAURANT_CONFIG.navigation.map((item) => {
                                const isExternal = item.href.startsWith('http') || item.href.startsWith('tel:');

                                // Ensure Contact Us always uses the latest phone from settings or branch
                                let href = item.href;
                                if (item.label === 'Contact Us') {
                                    const phoneCall = selectedBranch?.phone || settings?.phone;
                                    if (phoneCall) href = `tel:${phoneCall}`;
                                }

                                // Update directions link if available in branding/branch
                                if (item.label === 'Visit Us') {
                                    const mapUrl = selectedBranch?.googleMapUrl || branding.googleMapUrl;
                                    if (mapUrl) href = mapUrl;
                                }

                                return (
                                    <li key={item.label}>
                                        {isExternal ? (
                                            <a
                                                href={href}
                                                target={href.startsWith('http') ? "_blank" : undefined}
                                                rel={href.startsWith('http') ? "noopener noreferrer" : undefined}
                                                className="text-muted hover:text-primary transition-colors flex items-center gap-3 group"
                                            >
                                                <span className="w-1.5 h-1.5 bg-primary/40 group-hover:bg-primary rounded-full transition-colors"></span> {item.label}
                                            </a>
                                        ) : (
                                            <Link
                                                to={href}
                                                className="text-muted hover:text-primary transition-colors flex items-center gap-3 group"
                                            >
                                                <span className="w-1.5 h-1.5 bg-primary/40 group-hover:bg-primary rounded-full transition-colors"></span> {item.label}
                                            </Link>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    </div>

                    {/* Visit Us */}
                    <div className="flex flex-col gap-8">
                        <h4 className="font-black text-main text-lg uppercase tracking-wider">Visit Us</h4>
                        <div className="flex flex-col gap-4 text-sm text-muted font-medium">
                            <div className="flex gap-3">
                                <MapPin className="text-primary" size={20} />
                                <p className="leading-relaxed">{selectedBranch?.address || settings?.address || '123 Culinary Avenue\nMetro City, ST 90210'}</p>
                            </div>
                            <p className="mt-2"><a href={selectedBranch?.googleMapUrl || branding.googleMapUrl || '#'} target="_blank" rel="noopener noreferrer" className="text-primary hover:text-primary-light font-bold flex items-center gap-2 underline underline-offset-4 cursor-pointer">
                                Get Directions <ArrowRight size={14} />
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

                    {(RESTAURANT_CONFIG as any).developer && (
                        <a
                            href={(RESTAURANT_CONFIG as any).developer.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 group cursor-pointer"
                        >
                            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-muted group-hover:text-primary transition-colors">Developed By</span>
                            <span className="text-xs font-bold text-main border-b border-primary/20 group-hover:border-primary transition-all pb-0.5">
                                {(RESTAURANT_CONFIG as any).developer.name}
                            </span>
                        </a>
                    )}
                </div>
            </div>
        </footer>
    );
}
