import { useState, useEffect, useRef } from 'react';
import { X, Navigation, MapPin, Check, Loader2, Satellite } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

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

        // Small delay to let the modal animate in before initializing
        const timer = setTimeout(() => {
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

            // Place initial marker if coords exist
            if (initialCoords) {
                placeOrMoveMarker(map, initialCoords.lat, initialCoords.lng);
            }

            // Auto-locate user's GPS if no initial coords
            if (!initialCoords && navigator.geolocation) {
                setIsLocating(true);
                navigator.geolocation.getCurrentPosition(
                    (position) => {
                        const { latitude, longitude } = position.coords;
                        map.setView([latitude, longitude], 15, { animate: true });
                        placeOrMoveMarker(map, latitude, longitude);
                        setSelectedCoords({ lat: latitude, lng: longitude });
                        setIsLocating(false);
                    },
                    () => {
                        // Silently fail — user stays on default center
                        setIsLocating(false);
                    },
                    { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
                );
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

    const handleUseMyLocation = () => {
        if (!navigator.geolocation) {
            alert('Geolocation is not supported by your browser');
            return;
        }
        setIsLocating(true);
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const { latitude, longitude } = position.coords;
                const coords = { lat: latitude, lng: longitude };
                setSelectedCoords(coords);

                if (mapRef.current) {
                    mapRef.current.setView([latitude, longitude], 15, { animate: true });

                    if (markerRef.current) {
                        markerRef.current.setLatLng([latitude, longitude]);
                    } else {
                        const marker = L.marker([latitude, longitude], { draggable: true }).addTo(mapRef.current);
                        marker.on('dragend', () => {
                            const pos = marker.getLatLng();
                            setSelectedCoords({ lat: pos.lat, lng: pos.lng });
                        });
                        markerRef.current = marker;
                    }
                }
                setIsLocating(false);
            },
            (error) => {
                console.error('Error getting location', error);
                alert('Unable to get your location. Please check permissions.');
                setIsLocating(false);
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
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

    return (
        <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center pb-8 sm:pb-0 sm:p-4 animate-in fade-in duration-200">
            {/* Backdrop */}
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

            {/* Modal */}
            <div className="relative w-full sm:max-w-lg bg-surface sm:rounded-2xl rounded-t-2xl border border-dark/10 shadow-2xl overflow-hidden flex flex-col h-[85vh] sm:h-[80vh] max-h-[900px] animate-in zoom-in-95 duration-300">
                {/* Header */}
                <div className="flex items-center justify-between px-4 py-3 border-b border-dark/10">
                    <div className="flex items-center gap-2.5">
                        <div className="p-1.5 bg-primary/10 rounded-full">
                            <MapPin className="size-4 text-primary" />
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-main">Pick Your Location</h3>
                            <p className="text-[10px] text-muted">Tap on the map or drag the pin</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-1.5 hover:bg-dark rounded-lg transition-colors cursor-pointer"
                    >
                        <X className="size-4 text-muted" />
                    </button>
                </div>

                {/* Map Container */}
                <div className="relative flex-1 min-h-0">
                    <div ref={mapContainerRef} className="absolute inset-0 z-0" />

                    {/* Top Controls */}
                    <div className="absolute top-2 left-2 right-2 z-[1000] flex items-center gap-1.5">
                        <button
                            onClick={handleUseMyLocation}
                            disabled={isLocating}
                            className="flex items-center gap-1.5 px-3 py-2 bg-surface/95 backdrop-blur-md border border-dark/10 rounded-lg shadow-lg text-[10px] font-bold text-primary hover:bg-dark transition-all cursor-pointer"
                        >
                            {isLocating ? (
                                <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                                <Navigation className="size-3.5" />
                            )}
                            <span className="hidden xs:inline">{isLocating ? 'Locating...' : 'My Location'}</span>
                            <span className="xs:hidden">{isLocating ? '...' : 'GPS'}</span>
                        </button>
                        <button
                            onClick={handleToggleSatellite}
                            className={`flex items-center gap-1.5 px-3 py-2 backdrop-blur-md border rounded-lg shadow-lg text-[10px] font-bold transition-all cursor-pointer ${
                                isSatellite
                                    ? 'bg-blue-500/90 text-white border-blue-400/30'
                                    : 'bg-surface/95 text-muted border-dark/10 hover:bg-dark'
                            }`}
                        >
                            <Satellite className="size-3.5" />
                            {isSatellite ? 'Street' : 'Satellite'}
                        </button>
                    </div>
                </div>

                {/* Footer */}
                <div className="px-3 py-2.5 border-t border-dark/10 flex flex-col gap-2">
                    {selectedCoords && (
                        <div className="flex items-center gap-2 px-2.5 py-1.5 bg-darker rounded-lg">
                            <MapPin className="size-3 text-primary shrink-0" />
                            <span className="text-[9px] text-muted font-mono truncate">
                                {selectedCoords.lat.toFixed(6)}, {selectedCoords.lng.toFixed(6)}
                            </span>
                        </div>
                    )}
                    <div className="flex items-center gap-2">
                    <button
                        onClick={onClose}
                        className="flex-1 py-2.5 rounded-xl border border-dark/10 text-muted font-bold text-[10px] uppercase tracking-wider hover:bg-dark transition-all cursor-pointer"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleConfirm}
                        disabled={!selectedCoords}
                        className={`flex-1 py-2.5 rounded-xl font-bold text-[10px] uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                            selectedCoords
                                ? 'bg-primary text-white shadow-lg shadow-primary/20 hover:bg-primary/90'
                                : 'bg-dark text-muted cursor-not-allowed'
                        }`}
                    >
                        <Check className="size-3.5" />
                        Confirm
                    </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
