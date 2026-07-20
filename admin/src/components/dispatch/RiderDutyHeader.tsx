import { useState, useEffect } from 'react';
import { riderLocationService } from '../../services/riderLocationService';
import { Power, VolumeX } from 'lucide-react';
import { stopContinuousOrderAlarm, isAlarmRinging } from '../../utils/alertSound';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase';
import { doc, onSnapshot } from 'firebase/firestore';

interface RiderDutyHeaderProps {
    riderId: string;
    riderName?: string;
    activeOrdersCount?: number;
    latestAssignedOrder?: any;
}

export function RiderDutyHeader({ riderId, riderName }: RiderDutyHeaderProps) {
    const { user } = useAuth();
    const [isOnline, setIsOnline] = useState<boolean>(() => riderLocationService.isTracking());
    const [isActivating, setIsActivating] = useState<boolean>(false);
    const [alarmActive, setAlarmActive] = useState<boolean>(false);

    // 1. Sync On Duty Status with Firestore DB in Realtime on Mount
    useEffect(() => {
        if (!riderId) return;

        const cleanId = riderId.toLowerCase().trim();
        const cleanEmail = (user?.email || '').toLowerCase().trim();

        const processDutyState = (data: any) => {
            if (!data) return;
            const onlineInDB = data.isOnline === true || data.isOnDuty === true;
            setIsOnline(onlineInDB);

            // Auto-resume tracking if DB says online but JS thread was restarted
            if (onlineInDB && !riderLocationService.isTracking()) {
                riderLocationService.startTracking(
                    riderId,
                    riderName || 'Rider',
                    undefined,
                    user?.email || undefined
                );
            }
        };

        const unsubLocId = onSnapshot(doc(db, 'riders_locations', cleanId), (snap) => {
            if (snap.exists()) processDutyState(snap.data());
        }, (err) => console.warn('Loc ID snapshot error:', err));

        let unsubLocEmail: (() => void) | null = null;
        if (cleanEmail && cleanEmail !== cleanId) {
            unsubLocEmail = onSnapshot(doc(db, 'riders_locations', cleanEmail), (snap) => {
                if (snap.exists()) processDutyState(snap.data());
            }, (err) => console.warn('Loc Email snapshot error:', err));
        }

        const unsubAdminId = onSnapshot(doc(db, 'admins', cleanId), (snap) => {
            if (snap.exists()) processDutyState(snap.data());
        }, (err) => console.warn('Admin ID snapshot error:', err));

        let unsubAdminEmail: (() => void) | null = null;
        if (cleanEmail && cleanEmail !== cleanId) {
            unsubAdminEmail = onSnapshot(doc(db, 'admins', cleanEmail), (snap) => {
                if (snap.exists()) processDutyState(snap.data());
            }, (err) => console.warn('Admin Email snapshot error:', err));
        }

        return () => {
            unsubLocId();
            if (unsubLocEmail) unsubLocEmail();
            unsubAdminId();
            if (unsubAdminEmail) unsubAdminEmail();
        };
    }, [riderId, riderName, user?.email]);

    // 2. Check if alarm is actively ringing
    useEffect(() => {
        const timer = setInterval(() => {
            setAlarmActive(isAlarmRinging());
        }, 500);
        return () => clearInterval(timer);
    }, []);

    const handleToggleDuty = async () => {
        setIsActivating(true);
        const userEmail = user?.email || undefined;
        const currentRiderName = riderName || 'Rider';

        if (isOnline) {
            await riderLocationService.stopTracking(riderId, currentRiderName, userEmail);
            setIsOnline(false);
        } else {
            const success = await riderLocationService.startTracking(
                riderId,
                currentRiderName,
                undefined,
                userEmail
            );
            if (success) {
                setIsOnline(true);
            } else {
                alert('GPS / Location Services is OFF or denied on your mobile phone. Please enable Location (GPS) in your phone quick settings to go On Duty.');
            }
        }
        setIsActivating(false);
    };

    const handleStopAlarm = () => {
        stopContinuousOrderAlarm();
        setAlarmActive(false);
    };

    return (
        <div className="mb-4 bg-surface border border-border-subtle rounded-2xl p-3.5 shadow-xl flex items-center justify-between gap-3">
            {/* Minimal Duty Toggle Button */}
            <button
                onClick={handleToggleDuty}
                disabled={isActivating}
                className={`flex items-center gap-3 px-5 py-3 rounded-xl transition-all cursor-pointer shadow-md font-black text-xs uppercase tracking-wider ${
                    isOnline
                        ? 'bg-emerald-500 hover:bg-emerald-600 text-black shadow-emerald-500/20 ring-2 ring-emerald-500/30'
                        : 'bg-surface-light hover:bg-surface-lighter text-text-muted border border-border-subtle'
                }`}
            >
                <Power className={`w-4 h-4 ${isActivating ? 'animate-spin' : ''}`} />
                <span>{isOnline ? 'On Duty (Online)' : 'Off Duty (Offline)'}</span>
                <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-black animate-pulse' : 'bg-text-muted'}`}></span>
            </button>

            {/* Alarm Stop Button (Appears when order alarm is ringing) */}
            {alarmActive && (
                <button
                    onClick={handleStopAlarm}
                    className="bg-rose-600 hover:bg-rose-500 text-white px-5 py-3 rounded-xl font-black text-xs uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer shadow-xl shadow-rose-600/40 animate-bounce"
                >
                    <VolumeX className="w-4 h-4" />
                    <span>ACCEPT / STOP ALARM</span>
                </button>
            )}
        </div>
    );
}
