import { useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import type { MockupConfig } from './types';
import { Globe, Loader2, Save } from 'lucide-react';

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
            const existingId = mockupConfig?._docId;
            
            if (existingId) {
                await setDoc(doc(db, 'qrMockups', existingId), updateData, { merge: true });
                setMockupConfig({ ...updateData, _docId: existingId });
            } else {
                const { addDoc, collection } = await import('firebase/firestore');
                const newDoc = await addDoc(collection(db, 'qrMockups'), {
                    ...updateData,
                    businessId: isFirebaseLegacy ? null : businessId
                });
                setMockupConfig({ ...updateData, _docId: newDoc.id });
            }
        } catch (err) {
            console.error(err);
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
