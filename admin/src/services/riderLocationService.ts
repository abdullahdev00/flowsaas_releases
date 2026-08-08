import { Geolocation } from '@capacitor/geolocation';
import { db } from '../firebase';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';

export interface RiderLocation {
    riderId: string;
    riderName: string;
    riderEmail?: string;
    lat: number;
    lng: number;
    speed?: number | null;
    heading?: number | null;
    updatedAt: string;
    isOnline: boolean;
}

class RiderLocationService {
    private watchId: string | null = null;
    private webWatchId: number | null = null;
    private isTrackingActive: boolean = false;

    /**
     * Request Location Permissions (Handles Fine, Coarse, and Web Geolocation)
     */
    async requestPermission(): Promise<boolean> {
        try {
            const perm = await Geolocation.checkPermissions();
            console.log('[RiderLocationService] checkPermissions:', perm);

            if (perm.location === 'granted' || perm.coarseLocation === 'granted') {
                return true;
            }

            const req = await Geolocation.requestPermissions();
            console.log('[RiderLocationService] requestPermissions:', req);

            if (req.location === 'granted' || req.coarseLocation === 'granted') {
                return true;
            }
        } catch (err) {
            console.warn('[RiderLocationService] Native Geolocation check error:', err);
        }

        // Fallback: Test if browser / WebView geolocation works directly
        return new Promise((resolve) => {
            if (!navigator.geolocation) return resolve(false);

            navigator.geolocation.getCurrentPosition(
                () => resolve(true),
                (err) => {
                    console.warn('[RiderLocationService] Web Geolocation getCurrentPosition error:', err);
                    if (err.code !== 1) {
                        resolve(true);
                    } else {
                        resolve(false);
                    }
                },
                { timeout: 7000, enableHighAccuracy: false, maximumAge: 10000 }
            );
        });
    }

    /**
     * Start Background / Real-time Tracking
     */
    async startTracking(riderId: string, riderName: string, onUpdate?: (loc: RiderLocation) => void, riderEmail?: string): Promise<boolean> {
        if (this.isTrackingActive) return true;

        const hasPermission = await this.requestPermission();
        if (!hasPermission) {
            console.warn('[RiderLocationService] Location permission or GPS disabled.');
            return false;
        }

        this.isTrackingActive = true;

        // Broadcast initial online status
        this.updateLocationInDB(riderId, riderName, null, null, true, null, null, riderEmail);

        // Try getting initial position immediately
        try {
            const initialPos = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 5000 }).catch(() => null);
            if (initialPos?.coords) {
                const { latitude, longitude, speed, heading } = initialPos.coords;
                const locData: RiderLocation = {
                    riderId,
                    riderName,
                    riderEmail,
                    lat: latitude,
                    lng: longitude,
                    speed: speed ?? null,
                    heading: heading ?? null,
                    updatedAt: new Date().toISOString(),
                    isOnline: true
                };
                this.updateLocationInDB(riderId, riderName, latitude, longitude, true, speed, heading, riderEmail);
                if (onUpdate) onUpdate(locData);
            }
        } catch (e) {
            console.warn('[RiderLocationService] Initial getCurrentPosition warning:', e);
        }

        try {
            // Capacitor Geolocation watch
            this.watchId = await Geolocation.watchPosition(
                {
                    enableHighAccuracy: true,
                    timeout: 10000,
                    maximumAge: 5000
                },
                (position, err) => {
                    if (err || !position?.coords) {
                        console.warn('[RiderLocationService] Watch position warning:', err);
                        return;
                    }
                    const { latitude, longitude, speed, heading } = position.coords;
                    const locData: RiderLocation = {
                        riderId,
                        riderName,
                        riderEmail,
                        lat: latitude,
                        lng: longitude,
                        speed: speed ?? null,
                        heading: heading ?? null,
                        updatedAt: new Date().toISOString(),
                        isOnline: true
                    };

                    this.updateLocationInDB(riderId, riderName, latitude, longitude, true, speed, heading, riderEmail);
                    if (onUpdate) onUpdate(locData);
                }
            );
        } catch (e) {
            console.warn('[RiderLocationService] Native watch failed, falling back to Web Geolocation:', e);
            if (navigator.geolocation) {
                this.webWatchId = navigator.geolocation.watchPosition(
                    (pos) => {
                        const { latitude, longitude, speed, heading } = pos.coords;
                        const locData: RiderLocation = {
                            riderId,
                            riderName,
                            riderEmail,
                            lat: latitude,
                            lng: longitude,
                            speed: speed ?? null,
                            heading: heading ?? null,
                            updatedAt: new Date().toISOString(),
                            isOnline: true
                        };
                        this.updateLocationInDB(riderId, riderName, latitude, longitude, true, speed, heading, riderEmail);
                        if (onUpdate) onUpdate(locData);
                    },
                    (err) => console.warn('[RiderLocationService] Web Geolocation error:', err),
                    { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
                );
            }
        }

        return true;
    }

    /**
     * Stop Tracking (Go Offline)
     */
    async stopTracking(riderId: string, riderName: string, riderEmail?: string) {
        this.isTrackingActive = false;

        if (this.watchId !== null) {
            try {
                await Geolocation.clearWatch({ id: this.watchId });
            } catch {
                // Ignore clear failure
            }
            this.watchId = null;
        }

        if (this.webWatchId !== null && navigator.geolocation) {
            navigator.geolocation.clearWatch(this.webWatchId);
            this.webWatchId = null;
        }

        // Broadcast offline status
        this.updateLocationInDB(riderId, riderName, null, null, false, null, null, riderEmail);
    }

    /**
     * Sync Location to Firestore & SQLite
     */
    private async updateLocationInDB(
        riderId: string,
        riderName: string,
        lat: number | null,
        lng: number | null,
        isOnline: boolean,
        speed?: number | null,
        heading?: number | null,
        riderEmail?: string
    ) {
        const cleanRiderId = riderId.toLowerCase().trim();
        const cleanEmail = (riderEmail || (cleanRiderId.includes('@') ? cleanRiderId : '')).toLowerCase().trim();

        // Primary unique document key in riders_locations collection
        const primaryLocKey = cleanEmail || cleanRiderId;

        const payload: any = {
            riderId: cleanRiderId,
            riderEmail: cleanEmail || cleanRiderId,
            riderName,
            isOnline,
            isOnDuty: isOnline,
            updatedAt: new Date().toISOString(),
            serverTimestamp: serverTimestamp()
        };

        if (lat !== null && lng !== null) {
            payload.lat = lat;
            payload.lng = lng;
            payload.coordinates = { lat, lng };
            if (speed !== undefined) payload.speed = speed;
            if (heading !== undefined) payload.heading = heading;
        }

        try {
            // 1. Update SINGLE primary document in Firestore riders_locations
            await setDoc(doc(db, 'riders_locations', primaryLocKey), payload, { merge: true });

            // 2. Update Firestore admins (Staff) document by UID and Email so Staff.tsx shows On Duty status
            const dutyPayload = {
                isOnDuty: isOnline,
                isOnline: isOnline,
                lastDutyAt: new Date().toISOString()
            };

            await setDoc(doc(db, 'admins', cleanRiderId), dutyPayload, { merge: true });

            if (cleanEmail && cleanEmail !== cleanRiderId) {
                await setDoc(doc(db, 'admins', cleanEmail), dutyPayload, { merge: true });
            }
        } catch (e) {
            console.warn('[RiderLocationService] Firestore location sync failed:', e);
        }

        // 3. Update SQLite locally if available
        try {
            const { sqliteService } = await import('./sqliteService');
            await sqliteService.initialize();
            await sqliteService.run(
                'INSERT INTO riders_locations (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt',
                [primaryLocKey, JSON.stringify(payload), new Date().toISOString(), 'pending']
            );

            const keysToUpdate = [cleanRiderId];
            if (cleanEmail && cleanEmail !== cleanRiderId) keysToUpdate.push(cleanEmail);

            for (const key of keysToUpdate) {
                const adminRows = await sqliteService.query('SELECT data FROM admins WHERE id = ?', [key]);
                if (adminRows.length > 0) {
                    const adminData = typeof adminRows[0].data === 'string' ? JSON.parse(adminRows[0].data) : adminRows[0].data;
                    adminData.isOnDuty = isOnline;
                    adminData.isOnline = isOnline;
                    adminData.lastDutyAt = new Date().toISOString();
                    await sqliteService.run(
                        'INSERT INTO admins (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt',
                        [key, JSON.stringify(adminData), new Date().toISOString(), 'pending']
                    );
                }
            }
        } catch {
            // SQLite may not be enabled or initialized
        }
    }

    public isTracking(): boolean {
        return this.isTrackingActive;
    }
}

export const riderLocationService = new RiderLocationService();
