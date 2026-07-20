import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Navigation, MapPin, Check, Loader2, Satellite } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Geolocation } from '@capacitor/geolocation';

// Fix default marker icon (Leaflet + bundler issue)
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: markerIcon2x,
    iconUrl: markerIcon,
    shadowUrl: markerShadow,
});

interface LocationPickerModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (coords: { lat: number; lng: number }) => void;
    initialCoords?: { lat: number; lng: number } | null;
}

export default function LocationPickerModal({
    isOpen,
    onClose,
    onConfirm,
    initialCoords
}: LocationPickerModalProps) {
    const mapContainerRef = useRef<HTMLDivElement>(null);
    const mapRef = useRef<L.Map | null>(null);
    const markerRef = useRef<L.Marker | null>(null);

    const streetLayerRef = useRef<L.TileLayer | null>(null);
    const satelliteLayerRef = useRef<L.TileLayer | null>(null);

    const [selectedCoords, setSelectedCoords] = useState<{ lat: number; lng: number } | null>(
        initialCoords || null
    );
    const [isLocating, setIsLocating] = useState(false);
    const [isSatellite, setIsSatellite] = useState(false);

    // Default center fallback (Pakistan)
    const defaultCenter: [number, number] = [31.5204, 74.3587];

    /**
     * Get GPS Location with Capacitor Native + Web Fallback
     */
    const getCurrentGPSLocation = async (): Promise<{ lat: number; lng: number }> => {
        try {
            const perm = await Geolocation.checkPermissions().catch(() => null);
            if (!perm || (perm.location !== 'granted' && perm.coarseLocation !== 'granted')) {
                await Geolocation.requestPermissions().catch(() => null);
            }
            const pos = await Geolocation.getCurrentPosition({
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 3000
            });
            if (pos?.coords?.latitude && pos?.coords?.longitude) {
                return { lat: pos.coords.latitude, lng: pos.coords.longitude };
            }
        } catch (err) {
            console.warn('[LocationPickerModal] Capacitor Geolocation error, trying web fallback:', err);
        }

        return new Promise((resolve, reject) => {
            if (!navigator.geolocation) {
                return reject(new Error('Geolocation is not supported by your device'));
            }
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    resolve({ lat: position.coords.latitude, lng: position.coords.longitude });
                },
                (error) => {
                    reject(error);
                },
                { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
            );
        });
    };

    const placeOrMoveMarker = (map: L.Map, lat: number, lng: number) => {
        if (markerRef.current) {
            markerRef.current.setLatLng([lat, lng]);
        } else {
            const marker = L.marker([lat, lng], { draggable: true }).addTo(map);
            marker.on('dragend', () => {
                const pos = marker.getLatLng();
                setSelectedCoords({ lat: pos.lat, lng: pos.lng });
            });
            markerRef.current = marker;
        }
    };

    useEffect(() => {
        if (!isOpen || !mapContainerRef.current) return;

        // Small delay to let the modal animate in before initializing Leaflet
        const timer = setTimeout(async () => {
            if (!mapContainerRef.current || mapRef.current) return;

            const center = initialCoords
                ? [initialCoords.lat, initialCoords.lng] as [number, number]
                : defaultCenter;

            const map = L.map(mapContainerRef.current, {
                zoomControl: false,
                attributionControl: false,
                maxZoom: 18,
            }).setView(center, initialCoords ? 15 : 6);

            const streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                maxZoom: 18,
            }).addTo(map);

            const satelliteLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
                maxZoom: 18,
            });

            streetLayerRef.current = streetLayer;
            satelliteLayerRef.current = satelliteLayer;

            L.control.zoom({ position: 'bottomright' }).addTo(map);

            // Invalidate size to ensure Leaflet renders correctly inside modal
            setTimeout(() => {
                if (mapRef.current) mapRef.current.invalidateSize();
            }, 200);

            // Place initial marker if coords exist
            if (initialCoords) {
                placeOrMoveMarker(map, initialCoords.lat, initialCoords.lng);
            } else {
                // Auto-locate user's GPS if no initial coords
                setIsLocating(true);
                try {
                    const gpsLoc = await getCurrentGPSLocation();
                    const activeMap = mapRef.current || map;
                    if (activeMap) {
                        activeMap.setView([gpsLoc.lat, gpsLoc.lng], 15, { animate: true });
                        placeOrMoveMarker(activeMap, gpsLoc.lat, gpsLoc.lng);
                        setSelectedCoords(gpsLoc);
                    }
                } catch {
                    // Silently fail to default center
                } finally {
                    setIsLocating(false);
                }
            }

            // Click to place/move marker
            map.on('click', (e: L.LeafletMouseEvent) => {
                const { lat, lng } = e.latlng;
                setSelectedCoords({ lat, lng });
                placeOrMoveMarker(map, lat, lng);
            });

            mapRef.current = map;
        }, 150);

        return () => {
            clearTimeout(timer);
            if (mapRef.current) {
                mapRef.current.remove();
                mapRef.current = null;
                markerRef.current = null;
                streetLayerRef.current = null;
                satelliteLayerRef.current = null;
            }
        };
    }, [isOpen]);

    const handleUseMyLocation = async () => {
        setIsLocating(true);
        try {
            const gpsLoc = await getCurrentGPSLocation();
            setSelectedCoords(gpsLoc);

            const activeMap = mapRef.current;
            if (activeMap) {
                activeMap.setView([gpsLoc.lat, gpsLoc.lng], 15, { animate: true });
                placeOrMoveMarker(activeMap, gpsLoc.lat, gpsLoc.lng);
            }
        } catch (error) {
            console.error('[LocationPickerModal] Location error:', error);
            alert('Unable to get your location. Please check your phone GPS & Location permissions.');
        } finally {
            setIsLocating(false);
        }
    };

    const handleToggleSatellite = () => {
        if (!mapRef.current || !streetLayerRef.current || !satelliteLayerRef.current) return;
        if (isSatellite) {
            mapRef.current.removeLayer(satelliteLayerRef.current);
            mapRef.current.addLayer(streetLayerRef.current);
        } else {
            mapRef.current.removeLayer(streetLayerRef.current);
            mapRef.current.addLayer(satelliteLayerRef.current);
        }
        setIsSatellite(!isSatellite);
    };

    const handleConfirm = () => {
        if (selectedCoords) {
            onConfirm(selectedCoords);
            onClose();
        }
    };

    if (!isOpen) return null;

    return createPortal(
        <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center pb-8 sm:pb-0 sm:p-4 animate-in fade-in duration-200">
            {/* Backdrop */}
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

            {/* Modal */}
            <div className="relative w-full sm:max-w-lg bg-surface border border-border-subtle sm:rounded-3xl rounded-t-2xl shadow-2xl overflow-hidden flex flex-col h-[85vh] sm:h-[80vh] max-h-[900px] animate-in zoom-in-95 duration-300">
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-border-subtle bg-surface-light">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-primary/10 rounded-xl border border-primary/20">
                            <MapPin className="size-4 text-primary" />
                        </div>
                        <div>
                            <h3 className="text-sm font-black text-text-main uppercase tracking-tight">Pick Delivery GPS Location</h3>
                            <p className="text-[9px] text-text-muted font-bold uppercase tracking-widest mt-0.5">Tap on the map or use device GPS</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="size-8 rounded-full flex items-center justify-center text-text-muted hover:text-text-main hover:bg-surface-lighter transition-all cursor-pointer border border-border-subtle"
                    >
                        <X className="size-4" />
                    </button>
                </div>

                {/* Map Container */}
                <div className="relative flex-1 min-h-0 bg-darker">
                    <div ref={mapContainerRef} className="absolute inset-0 z-0" />

                    {/* Top Controls */}
                    <div className="absolute top-4 left-4 right-4 z-[1000] flex items-center gap-2">
                        <button
                            onClick={handleUseMyLocation}
                            disabled={isLocating}
                            className="flex items-center gap-2 px-4 py-2.5 bg-surface/90 backdrop-blur-md border border-border-subtle rounded-xl shadow-lg text-[9px] font-black uppercase tracking-wider text-primary hover:bg-surface-lighter hover:text-primary-light transition-all cursor-pointer disabled:opacity-50"
                        >
                            {isLocating ? (
                                <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                                <Navigation className="size-3.5" />
                            )}
                            {isLocating ? 'Locating...' : 'My Current Location'}
                        </button>
                        <button
                            onClick={handleToggleSatellite}
                            className={`flex items-center gap-2 px-4 py-2.5 backdrop-blur-md border rounded-xl shadow-lg text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                                isSatellite
                                    ? 'bg-blue-600 border-blue-500 text-white shadow-blue-600/20'
                                    : 'bg-surface/90 text-text-muted border-border-subtle hover:bg-surface-lighter hover:text-text-main'
                            }`}
                        >
                            <Satellite className="size-3.5" />
                            {isSatellite ? 'Street Map' : 'Satellite View'}
                        </button>
                    </div>
                </div>

                {/* Footer */}
                <div className="px-6 py-4 bg-surface-light border-t border-border-subtle flex flex-col gap-3">
                    {selectedCoords && (
                        <div className="flex items-center gap-2 px-4 py-2.5 bg-surface rounded-xl border border-border-subtle">
                            <MapPin className="size-3.5 text-primary shrink-0" />
                            <span className="text-[10px] text-text-muted font-bold tracking-widest font-mono truncate uppercase">
                                Coords: {selectedCoords.lat.toFixed(6)}, {selectedCoords.lng.toFixed(6)}
                            </span>
                        </div>
                    )}
                    <div className="flex items-center gap-2.5">
                        <button
                            onClick={onClose}
                            className="flex-1 py-3.5 rounded-xl border border-border-subtle text-text-muted font-black text-[10px] uppercase tracking-widest hover:bg-surface hover:text-text-main transition-all cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={handleConfirm}
                            disabled={!selectedCoords}
                            className={`flex-1 py-3.5 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all flex items-center justify-center gap-2 cursor-pointer ${
                                selectedCoords
                                    ? 'bg-primary text-black shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98]'
                                    : 'bg-surface-lighter text-text-muted border border-border-subtle cursor-not-allowed opacity-50'
                            }`}
                        >
                            <Check className="size-4" />
                            Confirm Location
                        </button>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
}
