import { useState, useEffect } from 'react';
import { Loader2 } from 'lucide-react';

interface DeliveryPartnerFormModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (name: string) => Promise<void>;
    initialValue?: string;
    isEditing?: boolean;
    saving?: boolean;
}

export default function DeliveryPartnerFormModal({
    isOpen,
    onClose,
    onSubmit,
    initialValue = '',
    isEditing = false,
    saving = false,
}: DeliveryPartnerFormModalProps) {
    const [name, setName] = useState(initialValue);

    useEffect(() => {
        if (isOpen) {
            setName(initialValue);
        }
    }, [isOpen, initialValue]);

    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 z-[1100] flex items-center justify-center p-4"
            onClick={(e) => e.stopPropagation()}
        >
            <div
                className="absolute inset-0 bg-surface/90 backdrop-blur-sm animate-in fade-in duration-200"
                onClick={!saving ? onClose : undefined}
            />
            <div className="relative bg-surface border border-border-subtle rounded-2xl w-full max-w-sm p-6 shadow-2xl animate-in zoom-in-95 duration-200">
                <div className="flex flex-col gap-5">
                    <h3 className="text-2xl font-black text-text-main uppercase tracking-tighter text-center">
                        {isEditing ? 'Edit Partner' : 'Add Partner'}
                    </h3>
                    
                    <input
                        autoFocus
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') onSubmit(name);
                            if (e.key === 'Escape') onClose();
                        }}
                        placeholder="e.g. Foodpanda, Bykea..."
                        className="w-full bg-surface-light border border-border-subtle rounded-xl px-4 py-3 text-text-main text-sm focus:border-primary outline-none transition-all font-bold placeholder:text-text-muted/40"
                    />

                    <div className="flex w-full gap-3 mt-2">
                        <button
                            onClick={onClose}
                            disabled={saving}
                            className="flex-1 py-4 rounded-full border border-border-subtle text-text-main font-black uppercase tracking-widest hover:bg-surface-light hover:scale-[1.01] active:scale-[0.99] transition-all disabled:opacity-50 cursor-pointer text-xs sm:text-sm"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={() => onSubmit(name)}
                            disabled={saving || !name.trim()}
                            className="flex-1 py-4 rounded-full bg-primary text-black font-black uppercase tracking-widest hover:scale-[1.01] active:scale-[0.99] transition-all shadow-lg shadow-primary/20 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer text-xs sm:text-sm"
                        >
                            {saving && <Loader2 className="size-4 animate-spin" />}
                            {isEditing ? 'Save' : 'Add'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
