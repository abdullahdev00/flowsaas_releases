import React, { useState } from 'react';
import { ShieldCheck, Hash, EyeOff, Eye, Save, Loader2 } from 'lucide-react';
import { db } from '../../firebase';
import { doc, setDoc, addDoc, collection, query, where, limit, getDocs, serverTimestamp } from 'firebase/firestore';
import { hashSecurityPin } from '../../utils/security';
import { useAuth } from '../../context/AuthContext';
import { useNotificationStore } from '../../store/useNotificationStore';
import { useLocalServerStore } from '../../store/useLocalServerStore';

interface MaintenanceProtocolProps {
    role: string;
    maintenancePin: string;
    setMaintenancePin: (pin: string) => void;
}

const MaintenanceProtocol: React.FC<MaintenanceProtocolProps> = ({ role, maintenancePin, setMaintenancePin }) => {
    const [showPin, setShowPin] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const { businessId } = useAuth();
    const addNotification = useNotificationStore(state => state.addNotification);

    if (role !== 'superadmin') return null;

    const handleSavePin = async () => {
        if (!maintenancePin || maintenancePin.length < 4) {
            addNotification({
                type: 'error',
                title: 'Invalid PIN',
                message: 'PIN must be at least 4 digits.'
            });
            return;
        }

        if (!businessId) {
            addNotification({
                type: 'error',
                title: 'Error',
                message: 'Business ID not found.'
            });
            return;
        }

        setIsSaving(true);
        try {
            const hashedPin = await hashSecurityPin(maintenancePin);
            const { isMongoLocalEnabled, localServerUrl } = useLocalServerStore.getState();

            // ⚡ LOCAL-FIRST
            if (isMongoLocalEnabled) {
                const docId = businessId;
                await fetch(`${localServerUrl}/api/security_configs/${docId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id: docId, businessId, pin: hashedPin, isHashed: true, updatedAt: new Date().toISOString() }),
                });
            } else {
                // ☁️ FIREBASE PATH
                const q = query(
                    collection(db, 'securityConfigs'),
                    where('businessId', '==', businessId),
                    limit(1)
                );
                const qSnap = await getDocs(q);

                const securityData = {
                    businessId,
                    pin: hashedPin,
                    updatedAt: serverTimestamp(),
                    isHashed: true
                };

                if (!qSnap.empty) {
                    await setDoc(doc(db, 'securityConfigs', qSnap.docs[0].id), securityData, { merge: true });
                } else {
                    await addDoc(collection(db, 'securityConfigs'), securityData);
                }
            }

            addNotification({
                type: 'success',
                title: 'PIN Updated',
                message: 'Maintenance PIN has been successfully updated.'
            });
            
            setMaintenancePin('');
        } catch (error) {
            addNotification({
                type: 'error',
                title: 'Update Failed',
                message: 'Could not update the Maintenance PIN.'
            });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="p-6 bg-red-500/5 rounded-2xl border border-red-500/10 space-y-6">
            <div className="flex items-center justify-between">
                <h3 className="text-red-500 font-black uppercase text-xs tracking-widest flex items-center gap-2">
                    <ShieldCheck className="size-4" />
                    Maintenance Protocol
                </h3>
                <div className="bg-red-500/10 text-red-500 text-[8px] font-black px-2 py-1 rounded-full border border-red-500/20 uppercase">
                    Superadmin Only
                </div>
            </div>

            <div className="space-y-4">
                <div className="space-y-2">
                    <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Master Security Pin</label>
                    <div className="flex flex-col sm:flex-row gap-3">
                        <div className="relative group flex-1">
                            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-text-muted group-focus-within:text-red-500 transition-colors">
                                <Hash size={16} />
                            </div>
                            <input
                                type={showPin ? "text" : "password"}
                                maxLength={6}
                                value={maintenancePin}
                                onChange={(e) => setMaintenancePin(e.target.value)}
                                placeholder="Enter New 4-6 Digit PIN"
                                className="w-full bg-surface border border-border-subtle rounded-xl py-4 pl-12 pr-12 text-text-main font-bold text-lg outline-none focus:border-red-500 transition-all placeholder:text-[10px] placeholder:font-black placeholder:uppercase placeholder:tracking-widest"
                            />
                            <button
                                type="button"
                                onClick={() => setShowPin(!showPin)}
                                className="absolute inset-y-0 right-0 pr-4 flex items-center text-text-muted hover:text-red-500 transition-colors cursor-pointer"
                            >
                                {showPin ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                        <button
                            onClick={handleSavePin}
                            disabled={isSaving || !maintenancePin || maintenancePin.length < 4}
                            className={`px-8 py-4 sm:py-0 rounded-xl font-black uppercase tracking-widest text-[10px] flex items-center justify-center gap-2 transition-all ${
                                isSaving || !maintenancePin || maintenancePin.length < 4
                                    ? 'bg-surface-light text-text-muted border border-border-subtle cursor-not-allowed'
                                    : 'bg-red-500 text-white hover:bg-red-600 active:scale-95 shadow-lg shadow-red-500/20 cursor-pointer'
                            }`}
                        >
                            {isSaving ? <Loader2 className="animate-spin size-4" /> : <Save className="size-4" />}
                            Update PIN
                        </button>
                    </div>
                    <p className="text-[9px] text-text-muted font-medium italic mt-1 px-1 leading-relaxed">
                        This PIN is required for critical operations like resetting counters, deleting logs, or changing sensitive terminal settings.
                    </p>
                </div>
            </div>
        </div>
    );
};

export default MaintenanceProtocol;
