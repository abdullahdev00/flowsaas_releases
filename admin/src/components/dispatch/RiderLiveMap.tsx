import { useEffect, useState, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { db } from '../../firebase';
import { collection, onSnapshot } from 'firebase/firestore';
import { Navigation, MapPin, RefreshCw, ShieldAlert, List } from 'lucide-react';

// Fix default Leaflet icon paths in Vite bundle
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
    iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
    shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

interface RiderLiveLocation {
    riderId: string;
    riderName: string;
    riderEmail?: string;
    lat?: number;
    lng?: number;
    coordinates?: { lat: number; lng: number };
    isOnline: boolean;
    updatedAt?: string;
    speed?: number;
}

interface OrderItem {
    id: string;
    orderNumber?: string | number;
    riderId?: string;
    riderName?: string;
    status: string;
    contactInfo?: {
        fullName?: string;
        phoneNumber?: string;
        address?: string;
    };
    deliveryAddress?: string;
    coordinates?: {
        lat: number;
        lng: number;
    };
}

interface RiderLiveMapProps {
    orders: OrderItem[];
    activeBranchCoordinates?: { lat: number; lng: number };
    enabled?: boolean;
    onCloseMap?: () => void;
}

export function RiderLiveMap({ orders, activeBranchCoordinates, enabled = true, onCloseMap }: RiderLiveMapProps) {
    const mapRef = useRef<L.Map | null>(null);
    const mapContainerRef = useRef<HTMLDivElement | null>(null);
    const markersRef = useRef<{ [key: string]: L.Marker }>({});
    const linesRef = useRef<{ [key: string]: L.Polyline }>({});

    const [riders, setRiders] = useState<RiderLiveLocation[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedRiderId, setSelectedRiderId] = useState<string | null>(null);

    // Default center: Branch Coords or Lahore City Center default
    const defaultLat = activeBranchCoordinates?.lat || 31.5204;
    const defaultLng = activeBranchCoordinates?.lng || 74.3587;

    // 1. Listen to Realtime Riders Locations from Firestore (Only if enabled)
    useEffect(() => {
        if (!enabled) {
            setRiders([]);
            setLoading(false);
            return;
        }

        setLoading(true);
        const unsubscribe = onSnapshot(
            collection(db, 'riders_locations'),
            (snapshot) => {
                const liveRidersMap: Record<string, RiderLiveLocation> = {};
                snapshot.forEach((doc) => {
                    const data = doc.data() as RiderLiveLocation;
                    const key = (data.riderEmail || data.riderName || doc.id).toLowerCase().trim();

                    if (!liveRidersMap[key]) {
                        liveRidersMap[key] = {
                            ...data,
                            riderId: doc.id
                        };
                    } else {
                        const existingTime = liveRidersMap[key].updatedAt ? new Date(liveRidersMap[key].updatedAt!).getTime() : 0;
                        const newTime = data.updatedAt ? new Date(data.updatedAt).getTime() : 0;
                        if (newTime >= existingTime) {
                            liveRidersMap[key] = {
                                ...data,
                                riderId: doc.id
                            };
                        }
                    }
                });
                setRiders(Object.values(liveRidersMap));
                setLoading(false);
            },
            (error) => {
                console.warn('[RiderLiveMap] Firestore real-time listener error:', error);
                setLoading(false);
            }
        );

        return () => unsubscribe();
    }, [enabled]);

    // 2. Initialize Leaflet Map
    useEffect(() => {
        if (!mapContainerRef.current || mapRef.current) return;

        const map = L.map(mapContainerRef.current, {
            center: [defaultLat, defaultLng],
            zoom: 13,
            zoomControl: false
        });

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
            maxZoom: 19
        }).addTo(map);

        L.control.zoom({ position: 'topright' }).addTo(map);

        mapRef.current = map;

        return () => {
            if (mapRef.current) {
                mapRef.current.remove();
                mapRef.current = null;
            }
        };
    }, [defaultLat, defaultLng]);

    // 3. Render / Update Markers & Route Poly-lines
    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;

        // Clear existing markers & polylines
        Object.values(markersRef.current).forEach((m) => m.remove());
        Object.values(linesRef.current).forEach((l) => l.remove());
        markersRef.current = {};
        linesRef.current = {};

        const bounds = L.latLngBounds([]);

        // Custom Rider Marker Icon
        const createRiderIcon = (name: string, isOnline: boolean) =>
            L.divIcon({
                className: 'custom-rider-marker',
                html: `
                    <div class="relative flex items-center justify-center">
                        <div class="w-10 h-10 rounded-full bg-slate-900 border-2 ${isOnline ? 'border-emerald-500 shadow-emerald-500/50' : 'border-amber-500 shadow-amber-500/50'} shadow-lg flex items-center justify-center text-white font-bold text-xs transform hover:scale-110 transition-transform">
                            🛵
                        </div>
                        <div class="absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap bg-slate-950/90 text-white text-[10px] px-2 py-0.5 rounded-full border border-slate-700 font-medium">
                            ${name.split(' ')[0]}
                        </div>
                    </div>
                `,
                iconSize: [40, 40],
                iconAnchor: [20, 20]
            });

        // Custom Order Customer Destination Marker Icon
        const createOrderIcon = (orderNumber: string | number) =>
            L.divIcon({
                className: 'custom-order-marker',
                html: `
                    <div class="relative flex items-center justify-center">
                        <div class="w-8 h-8 rounded-full bg-rose-600 border-2 border-white shadow-md flex items-center justify-center text-white font-bold text-[11px]">
                            📍
                        </div>
                        <div class="absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap bg-rose-950/90 text-rose-200 text-[9px] px-1.5 py-0.5 rounded border border-rose-700 font-semibold">
                            #${orderNumber}
                        </div>
                    </div>
                `,
                iconSize: [32, 32],
                iconAnchor: [16, 16]
            });

        // Render Rider Markers
        riders.forEach((rider) => {
            const lat = rider.lat || rider.coordinates?.lat;
            const lng = rider.lng || rider.coordinates?.lng;

            if (lat && lng && !isNaN(lat) && !isNaN(lng)) {
                const latLng = L.latLng(lat, lng);
                bounds.extend(latLng);

                const marker = L.marker(latLng, {
                    icon: createRiderIcon(rider.riderName || 'Rider', rider.isOnline)
                }).addTo(map);

                marker.bindPopup(`
                    <div class="p-2 min-w-[160px]">
                        <div class="flex items-center gap-2 mb-1.5">
                            <span class="w-2.5 h-2.5 rounded-full ${rider.isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}"></span>
                            <span class="font-bold text-slate-800 text-sm">${rider.riderName}</span>
                        </div>
                        <p class="text-xs text-slate-500 mb-1 font-mono">ID: ${rider.riderId}</p>
                        <div class="text-[11px] text-slate-600 space-y-0.5 border-t border-slate-100 pt-1.5">
                            <p>Status: <strong class="${rider.isOnline ? 'text-emerald-600' : 'text-amber-600'}">${rider.isOnline ? 'On Duty (Online)' : 'Offline'}</strong></p>
                            ${rider.speed ? `<p>Speed: <strong>${Math.round(rider.speed * 3.6)} km/h</strong></p>` : ''}
                            <p class="text-[10px] text-slate-400 mt-1">Updated: ${rider.updatedAt ? new Date(rider.updatedAt).toLocaleTimeString() : 'Just now'}</p>
                        </div>
                    </div>
                `);

                markersRef.current[`rider_${rider.riderId}`] = marker;
            }
        });

        // Render Active Orders Destinations & Connecting Routes
        orders.forEach((order) => {
            if (order.coordinates && order.coordinates.lat && order.coordinates.lng) {
                const custLatLng = L.latLng(order.coordinates.lat, order.coordinates.lng);
                bounds.extend(custLatLng);

                const marker = L.marker(custLatLng, {
                    icon: createOrderIcon(order.orderNumber || order.id.slice(-4))
                }).addTo(map);

                marker.bindPopup(`
                    <div class="p-2 min-w-[180px]">
                        <p class="font-bold text-rose-600 text-sm mb-1">Order #${order.orderNumber || order.id.slice(-6).toUpperCase()}</p>
                        <p class="text-xs font-semibold text-slate-800">${order.contactInfo?.fullName || 'Customer'}</p>
                        <p class="text-xs text-slate-600 mt-0.5">${order.deliveryAddress || order.contactInfo?.address || 'No address'}</p>
                        ${order.riderName ? `<p class="text-xs text-indigo-600 font-medium mt-1.5 border-t pt-1">Rider: ${order.riderName}</p>` : ''}
                    </div>
                `);

                markersRef.current[`order_${order.id}`] = marker;

                // If this order is assigned to a rider, draw route polyline
                if (order.riderId) {
                    const assignedRider = riders.find(
                        (r) => r.riderId.toLowerCase() === order.riderId?.toLowerCase()
                    );
                    const rLat = assignedRider?.lat || assignedRider?.coordinates?.lat;
                    const rLng = assignedRider?.lng || assignedRider?.coordinates?.lng;

                    if (rLat && rLng) {
                        const riderLatLng = L.latLng(rLat, rLng);
                        const polyline = L.polyline([riderLatLng, custLatLng], {
                            color: '#3b82f6',
                            weight: 3,
                            dashArray: '6, 8',
                            opacity: 0.8
                        }).addTo(map);

                        linesRef.current[`route_${order.id}`] = polyline;
                    }
                }
            }
        });

        // Auto-fit bounds if markers exist
        if (bounds.isValid()) {
            map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
        }
    }, [riders, orders]);

    const handleCenterMap = () => {
        if (mapRef.current) {
            mapRef.current.setView([defaultLat, defaultLng], 13);
        }
    };

    const activeOnlineRidersCount = riders.filter((r) => r.isOnline).length;

    return (
        <div className="relative w-full h-[calc(100vh-100px)] min-h-[500px] bg-surface rounded-3xl overflow-hidden border border-border-subtle shadow-2xl">
            {/* Top Info & Floating Navigation Overlay */}
            <div className="absolute top-4 left-4 z-[1000] flex flex-wrap items-center gap-2">
                {onCloseMap && (
                    <button
                        onClick={onCloseMap}
                        className="bg-primary hover:opacity-90 text-black px-4 py-2.5 rounded-2xl font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-2xl transition-all cursor-pointer hover:scale-105 active:scale-95"
                    >
                        <List className="w-4 h-4" />
                        <span>Orders Grid</span>
                    </button>
                )}

                <div className="bg-surface/90 backdrop-blur-md px-3.5 py-2.5 rounded-2xl border border-border-subtle text-xs text-text-main flex items-center gap-2 shadow-lg">
                    <span className="relative flex h-2.5 w-2.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                    </span>
                    <span className="font-bold uppercase tracking-wider text-[10px]">{activeOnlineRidersCount} Riders Online</span>
                </div>

                <button
                    onClick={handleCenterMap}
                    className="bg-surface/90 hover:bg-surface-light backdrop-blur-md p-2.5 rounded-2xl border border-border-subtle text-text-muted hover:text-text-main transition-colors shadow-lg cursor-pointer"
                    title="Center Map"
                >
                    <Navigation className="w-4 h-4" />
                </button>
            </div>

            {/* Loading Overlay */}
            {loading && (
                <div className="absolute inset-0 z-[1001] bg-surface/70 backdrop-blur-xs flex items-center justify-center text-text-main gap-2">
                    <RefreshCw className="w-5 h-5 animate-spin text-primary" />
                    <span className="text-xs font-bold uppercase tracking-wider">Syncing Live Rider Locations...</span>
                </div>
            )}

            {/* Map Canvas */}
            <div ref={mapContainerRef} className="w-full h-full z-10" />

            {/* Bottom Rider Quick Bar */}
            <div className="absolute bottom-4 left-4 right-4 z-[1000] flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                {riders.length === 0 ? (
                    <div className="bg-surface/90 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-border-subtle text-xs text-text-muted flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 text-amber-400" />
                        <span>No riders currently broadcasting live GPS location</span>
                    </div>
                ) : (
                    riders.map((r) => (
                        <button
                            key={r.riderId}
                            onClick={() => {
                                setSelectedRiderId(r.riderId);
                                const lat = r.lat || r.coordinates?.lat;
                                const lng = r.lng || r.coordinates?.lng;
                                if (lat && lng && mapRef.current) {
                                    mapRef.current.setView([lat, lng], 16, { animate: true });
                                }
                            }}
                            className={`flex-shrink-0 bg-surface/90 hover:bg-surface-light backdrop-blur-md px-3.5 py-2 rounded-2xl border transition-all text-left cursor-pointer ${
                                selectedRiderId === r.riderId
                                    ? 'border-primary ring-2 ring-primary/20'
                                    : 'border-border-subtle'
                            }`}
                        >
                            <div className="flex items-center gap-2">
                                <span
                                    className={`w-2 h-2 rounded-full ${
                                        r.isOnline ? 'bg-emerald-500 shadow-xs shadow-emerald-500' : 'bg-amber-500'
                                    }`}
                                ></span>
                                <span className="text-xs font-black text-text-main uppercase tracking-tight">{r.riderName}</span>
                            </div>
                            <div className="text-[10px] text-text-muted mt-0.5 flex items-center gap-1 font-medium">
                                <MapPin className="w-3 h-3 text-text-muted" />
                                <span>{r.isOnline ? 'Active Tracking' : 'Offline'}</span>
                            </div>
                        </button>
                    ))
                )}
            </div>
        </div>
    );
}
