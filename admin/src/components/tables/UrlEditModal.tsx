import { useState, useEffect } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { Link, Info } from 'lucide-react';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import { useMenuStore } from '../../store/useMenuStore';
import axios from 'axios';

interface UrlEditModalProps {
    isOpen: boolean;
    tableId: string;
    url: string;
    onClose: () => void;
}

export default function UrlEditModal({ isOpen, tableId, url, onClose }: UrlEditModalProps) {
    const [localUrl, setLocalUrl] = useState(url);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setLocalUrl(url);
        }
    }, [url, isOpen]);

    if (!isOpen) return null;

    const handleUpdateUrl = async () => {
        setIsSaving(true);
        const { isMongoLocalEnabled, mongoIp } = useLocalServerStore.getState();

        try {
            if (isMongoLocalEnabled) {
                try {
                    await axios.put(`http://${mongoIp}:3001/api/tables/${tableId}`, { qrUrl: localUrl });
                    
                    // Optimistic UI Update
                    const { tables } = useMenuStore.getState();
                    useMenuStore.setState({
                        tables: tables.map(t => t.id === tableId ? { ...t, qrUrl: localUrl } : t)
                    });
                    
                    onClose();
                    return;
                } catch (err) {
                    console.warn("Local server table URL update failed, falling back to Firebase", err);
                }
            }

            await updateDoc(doc(db, 'tables', tableId), { qrUrl: localUrl });
            onClose();
        } catch (err) {
            console.error(err);
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[250] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={onClose}></div>
            <div className="relative bg-surface border border-border-subtle w-full max-w-md rounded-2xl p-6 shadow-2xl animate-in zoom-in-95 duration-200">
                <div className="flex items-center gap-3 mb-5">
                    <div className="size-9 rounded-xl bg-primary/10 flex items-center justify-center border border-primary/20">
                        <Link className="text-primary" size={20} />
                    </div>
                    <div>
                        <h3 className="text-base font-black text-text-main uppercase tracking-tight leading-none mb-1">Edit Target URL</h3>
                        <p className="text-[9px] font-bold text-text-muted uppercase tracking-widest">Protocol Configuration</p>
                    </div>
                </div>

                <div className="space-y-4">
                    <div className="space-y-1.5">
                        <label className="text-[9px] font-black text-text-muted uppercase tracking-widest pl-1">Destination Endpoint</label>
                        <textarea
                            value={localUrl}
                            onChange={e => setLocalUrl(e.target.value)}
                            className="w-full bg-surface-lighter border border-border-subtle rounded-xl p-3 text-text-main focus:border-primary outline-none transition-all font-mono text-[10px] leading-relaxed min-h-[80px] resize-none"
                        />
                    </div>

                    <div className="flex gap-2 p-3 bg-primary/5 rounded-xl border border-primary/10">
                        <Info className="text-primary" size={16} />
                        <p className="text-[9px] text-primary/70 font-medium leading-tight">
                            Changing this URL will immediately update the live QR code destination.
                        </p>
                    </div>

                    <div className="flex gap-3 pt-2">
                        <button
                            onClick={onClose}
                            className="flex-1 py-3 bg-surface-lighter text-text-muted rounded-xl font-black uppercase tracking-widest text-[10px] hover:bg-surface-light transition-all cursor-pointer"
                        >
                            Discard
                        </button>
                        <button
                            onClick={handleUpdateUrl}
                            disabled={isSaving}
                            className="flex-1 py-3 bg-primary text-black rounded-xl font-black uppercase tracking-widest text-[10px] hover:scale-[1.02] transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                        >
                            {isSaving ? (
                                <>
                                    <div className="size-3 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                                    <span>WAIT...</span>
                                </>
                            ) : (
                                'Save Changes'
                            )}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
