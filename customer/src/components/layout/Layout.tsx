import React from 'react';
import { Gavel, Phone } from 'lucide-react';
import Navbar from './Navbar';
import Footer from './Footer';
import { useAuthStore } from '../../store/useAuthStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useConfig } from '../../context/ConfigContext';
import QRFloatingButton from '../modules/qr/QRFloatingButton';
import { useCartStore } from '../../store/useCartStore';
import { useEffect } from 'react';
import OfflineOverlay from '../ui/OfflineOverlay';
import BottomNav from './BottomNav';

export default function Layout({ children }: { children: React.ReactNode }) {
    const isBlocked = useAuthStore(state => state.isBlocked);
    const settings = useSettingsStore(state => state.settings);
    const { branding } = useConfig();
    const tableNumber = useCartStore(state => state.tableNumber);
    const tableTimestamp = useCartStore(state => state.tableTimestamp);
    const setTableNumber = useCartStore(state => state.setTableNumber);

    // Auto-expire table mode after 30 minutes
    useEffect(() => {
        if (!tableNumber || !tableTimestamp) return;

        const checkExpiration = () => {
            const now = Date.now();
            const diffInMinutes = (now - tableTimestamp) / (1000 * 60);

            if (diffInMinutes >= 30) {
                console.log('Dine-in session expired. Clearing table...');
                setTableNumber(null);
            }
        };

        // Check on mount
        checkExpiration();

        // Check every minute
        const interval = setInterval(checkExpiration, 60000);
        return () => clearInterval(interval);
    }, [tableNumber, tableTimestamp, setTableNumber]);

    // Dynamically manage canonical link for SEO optimization
    useEffect(() => {
        let canonicalLink = document.querySelector('link[rel="canonical"]') as HTMLLinkElement;
        if (!canonicalLink) {
            canonicalLink = document.createElement('link');
            canonicalLink.rel = 'canonical';
            document.head.appendChild(canonicalLink);
        }
        // Normalize canonical link to use current origin and path without trailing slashes or query parameters
        const cleanPath = window.location.pathname.replace(/\/$/, "");
        canonicalLink.href = window.location.origin + (cleanPath || "/");
    }, [window.location.pathname]);

    return (
        <div className="relative flex min-h-screen w-full flex-col overflow-x-hidden bg-dark font-display text-body antialiased selection:bg-primary selection:text-white">
            <Navbar />
            <main className="flex-1 flex flex-col items-center w-full pt-20 md:pt-28 pb-24 md:pb-0">
                {children}
            </main>
            <Footer />
            <BottomNav />
            <QRFloatingButton />
            <OfflineOverlay />

            {/* Blocked Account Modal */}
            {isBlocked && (
                <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/95 backdrop-blur-xl animate-in fade-in duration-500" />

                    <div className="relative bg-surface border border-white/5 rounded-[2.5rem] w-full max-w-md p-10 shadow-2xl animate-in zoom-in-95 duration-500 text-center">
                        <div className="size-24 rounded-full bg-danger/10 flex items-center justify-center text-danger mx-auto mb-8 animate-pulse">
                            <Gavel size={20} />
                        </div>

                        <div className="space-y-4">
                            <h2 className="text-3xl font-black text-white uppercase tracking-tighter">Account Suspended</h2>
                            <p className="text-muted text-lg font-light leading-relaxed">
                                SECURITY PROTOCOL: Your account has been suspended by administration.
                                <br />
                                <span className="text-xs mt-4 block text-danger/50 font-bold uppercase tracking-widest">Termination in progress...</span>
                            </p>
                        </div>

                        <div className="mt-8 flex flex-col gap-4">
                            <a
                                href={`tel:${settings?.phone || ''}`}
                                className="w-full py-4 bg-white/5 border border-white/10 rounded-2xl text-white font-black uppercase tracking-widest hover:bg-white/10 transition-all flex items-center justify-center gap-3 cursor-pointer"
                            >
                                <Phone size={20} />
                                Call Administration
                            </a>

                            <div className="mt-6 pt-6 border-t border-white/5">
                                <div className="size-8 border-2 border-primary/20 border-t-primary rounded-full animate-spin mx-auto" />
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Structured Data (JSON-LD) for Local Business SEO */}
            {settings && (
                <script type="application/ld+json">
                    {JSON.stringify({
                        "@context": "https://schema.org",
                        "@type": "Restaurant",
                        "name": settings.restaurantName || branding?.restaurantName || "Pizza Route 88",
                        "image": branding?.logoUrl || "/pwa-512x512.webp",
                        "@id": window.location.origin,
                        "url": window.location.origin,
                        "telephone": settings.phone || "",
                        "address": {
                            "@type": "PostalAddress",
                            "streetAddress": settings.address || "",
                            "addressCountry": "PK"
                        },
                        "priceRange": "$$",
                        "servesCuisine": "Pizza, Fast Food",
                        "openingHoursSpecification": settings.operatingDays 
                            ? Object.entries(settings.operatingDays).map(([day, hours]) => ({
                                "@type": "OpeningHoursSpecification",
                                "dayOfWeek": day.charAt(0).toUpperCase() + day.slice(1),
                                "opens": (hours as any).openingTime || settings.openingTime || "12:00",
                                "closes": (hours as any).closingTime || settings.closingTime || "23:00"
                            }))
                            : []
                    })}
                </script>
            )}
        </div>
    );
}
