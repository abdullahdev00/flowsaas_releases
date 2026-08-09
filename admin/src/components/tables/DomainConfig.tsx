import { useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import type { MockupConfig } from './types';
import { Globe, Loader2, Save } from 'lucide-react';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import axios from 'axios';

interface DomainConfigProps {
    baseDomain: string;
    setBaseDomain: (val: string) => void;
    mockupConfig: MockupConfig | null;
    businessId?: string | null;
    isFirebaseLegacy?: boolean;
    setMockupConfig: (config: MockupConfig) => void;
}

export default function DomainConfig({ baseDomain, setBaseDomain, mockupConfig, businessId, isFirebaseLegacy, setMockupConfig }: DomainConfigProps) {
    const [isSaving, setIsSaving] = useState(false);

    const handleSaveDomain = async () => {
        setIsSaving(true);
        try {
            const updateData = { ...mockupConfig, baseDomain } as MockupConfig;
            const existingId = mockupConfig?._docId || 'default_mockup';

            const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled } = useLocalServerStore.getState();
            const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);

            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../../services/sqliteService');
                    await sqliteService.initialize();
                    await sqliteService.run(
                        'INSERT INTO settings (id, data, updatedAt) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt',
                        ['qr_mockup', JSON.stringify(updateData), new Date().toISOString()]
                    );
                } catch (sqliteErr) {
                    console.error('SQLite domain save failed:', sqliteErr);
                }
            }

            if (isMongoLocalEnabled) {
                try {
                    if (isTauri) {
                        const { mongoService } = await import('../../services/mongoService');
                        await mongoService.updateOne('qrmockups', { id: existingId }, {
                            id: existingId,
                            ...updateData,
                            businessId: isFirebaseLegacy ? null : businessId
                        }, true);
                    } else {
                        const activeIp = mongoIp || '127.0.0.1';
                        const targetIp = (activeIp === 'localhost' || activeIp === '127.0.0.1') ? '127.0.0.1' : activeIp;
                        await axios.post(`http://${targetIp}:3001/api/qrmockups`, {
                            id: existingId,
                            ...updateData,
                            businessId: isFirebaseLegacy ? null : businessId
                        });
                    }
                } catch (mongoErr) {
                    console.error('Mongo domain save failed:', mongoErr);
                }
            }

            if (!isMongoLocalEnabled && !isSqliteLocalEnabled) {
                if (mockupConfig?._docId) {
                    await setDoc(doc(db, 'qrMockups', mockupConfig._docId), updateData, { merge: true });
                } else {
                    const { addDoc, collection } = await import('firebase/firestore');
                    const newDoc = await addDoc(collection(db, 'qrMockups'), {
                        ...updateData,
                        businessId: isFirebaseLegacy ? null : businessId
                    });
                    updateData._docId = newDoc.id;
                }
            }

            // Always save to localStorage cache & update React state
            localStorage.setItem('qr_mockup_cache', JSON.stringify(updateData));
            setMockupConfig({ ...updateData, _docId: existingId });
        } catch (err) {
            console.error('Domain save error:', err);
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="flex items-center gap-2 bg-surface h-10 pl-4 pr-1 rounded-xl border border-border-subtle">
            <div className="flex items-center gap-2">
                <Globe className="text-text-muted" size={16} />
                <input
                    type="text"
                    value={baseDomain}
                    onChange={e => setBaseDomain(e.target.value)}
                    placeholder="https://..."
                    className="bg-transparent border-none outline-none text-text-main text-[10px] font-bold w-48 placeholder:text-text-muted"
                />
            </div>
            <button
                onClick={handleSaveDomain}
                disabled={isSaving}
                className="flex items-center gap-1 bg-primary/10 hover:bg-primary/20 text-primary h-8 px-3 rounded-lg transition-all border border-primary/20 cursor-pointer disabled:opacity-50"
            >
                <span className={`text-sm ${isSaving ? 'animate-spin' : ''}`}>
                    {isSaving ? <Loader2 size={14} /> : <Save size={14} />}
                </span>
                <span className="text-[9px] font-black uppercase tracking-widest whitespace-nowrap">
                    {isSaving ? '...' : 'Fix'}
                </span>
            </button>
        </div>
    );
}
