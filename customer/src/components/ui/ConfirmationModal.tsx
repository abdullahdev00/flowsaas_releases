import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Info, TriangleAlert, Armchair, Trash2, LogOut, X, type LucideIcon } from 'lucide-react';

interface ConfirmationModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    title?: string;
    message?: string;
    confirmText?: string;
    cancelText?: string;
    isLoading?: boolean;
    variant?: 'primary' | 'danger';
    icon?: string | LucideIcon;
}

const ICON_MAP: Record<string, LucideIcon> = {
    'info': Info,
    'warning': TriangleAlert,
    'chair_alt': Armchair,
    'delete': Trash2,
    'logout': LogOut,
    'close': X
};

export default function ConfirmationModal({
    isOpen,
    onClose,
    onConfirm,
    title = "Confirm Action",
    message = "Are you sure you want to proceed?",
    confirmText = "Confirm",
    cancelText = "Cancel",
    isLoading = false,
    variant = 'primary',
    icon
}: ConfirmationModalProps) {
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
        if (isOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [isOpen]);

    if (!mounted || !isOpen) return null;

    const variantStyles = {
        primary: {
            iconBg: 'bg-primary/10',
            iconText: 'text-primary',
            confirmBtn: 'bg-primary hover:bg-primary-light text-black',
            defaultIcon: Info
        },
        danger: {
            iconBg: 'bg-danger/10',
            iconText: 'text-danger',
            confirmBtn: 'bg-danger hover:bg-danger/80 text-white',
            defaultIcon: TriangleAlert
        }
    };

    const currentVariant = variantStyles[variant];

    let IconComponent = currentVariant.defaultIcon;
    if (icon) {
        if (typeof icon === 'string') {
            IconComponent = ICON_MAP[icon] || currentVariant.defaultIcon;
        } else {
            IconComponent = icon;
        }
    }

    return createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            {/* Backdrop */}
            <div
                className="absolute inset-0 bg-darker/90 backdrop-blur-sm animate-in fade-in duration-200"
                onClick={!isLoading ? onClose : undefined}
            />

            {/* Modal */}
            <div className="relative bg-surface border border-white/5 rounded-[2.5rem] w-full max-w-sm p-8 shadow-2xl animate-in zoom-in-95 duration-300 overflow-hidden">
                <div className="flex flex-col items-center text-center gap-6">
                    {/* Icon - Straightened as requested */}
                    <div className={`size-16 rounded-3xl ${currentVariant.iconBg} flex items-center justify-center ${currentVariant.iconText} mb-2`}>
                        <IconComponent className="size-8" />
                    </div>

                    <div className="space-y-2">
                        <h3 className="text-2xl font-black text-main uppercase tracking-tight">{title}</h3>
                        <p className="text-muted text-sm leading-relaxed font-medium">{message}</p>
                    </div>

                    <div className="flex w-full gap-4 mt-4">
                        {/* Fully Rounded Pill Buttons */}
                        <button
                            onClick={onClose}
                            disabled={isLoading}
                            className="flex-1 px-6 py-4 rounded-full border border-white/10 text-main font-black uppercase text-xs tracking-widest hover:bg-white/5 transition-all disabled:opacity-50 cursor-pointer"
                        >
                            {cancelText}
                        </button>
                        <button
                            onClick={onConfirm}
                            disabled={isLoading}
                            className={`flex-1 px-6 py-4 rounded-full ${currentVariant.confirmBtn} font-black uppercase text-xs tracking-widest transition-all disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer shadow-lg`}
                        >
                            {isLoading && <div className="size-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />}
                            {confirmText}
                        </button>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
}
