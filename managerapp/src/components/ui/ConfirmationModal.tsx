import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { TriangleAlert, Info, HelpCircle } from 'lucide-react';

interface ConfirmationModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    title?: string;
    message?: string;
    confirmText?: string;
    cancelText?: string;
    isLoading?: boolean;
    variant?: 'danger' | 'warning' | 'primary';
    children?: React.ReactNode;
}

export default function ConfirmationModal({
    isOpen,
    onClose,
    onConfirm,
    title = "Confirm Action",
    message = "Are you sure you want to proceed?",
    confirmText = "Confirm",
    cancelText = "Cancel",
    isLoading = false,
    variant = 'danger',
    children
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
        danger: {
            bg: 'bg-red-500/10',
            text: 'text-red-500',
            btn: 'bg-red-500 hover:bg-red-600',
            icon: <TriangleAlert className="text-2xl" size={24} />
        },
        warning: {
            bg: 'bg-amber-500/10',
            text: 'text-amber-500',
            btn: 'bg-amber-500 hover:bg-amber-600',
            icon: <Info className="text-2xl" size={24} />
        },
        primary: {
            bg: 'bg-primary/10',
            text: 'text-primary',
            btn: 'bg-primary text-black hover:bg-primary-light',
            icon: <HelpCircle className="text-2xl" size={24} />
        }
    };

    const style = variantStyles[variant];

    return createPortal(
        <div
            className="fixed inset-0 z-[1100] flex items-center justify-center p-4"
            onClick={(e) => e.stopPropagation()}
        >
            {/* Backdrop */}
            <div
                className="absolute inset-0 bg-surface/90 backdrop-blur-sm animate-in fade-in duration-200"
                onClick={!isLoading ? onClose : undefined}
            />

            {/* Modal */}
            <div className="relative bg-surface border border-border-subtle rounded-2xl w-full max-w-sm p-6 shadow-2xl animate-in zoom-in-95 duration-200">
                <div className="flex flex-col items-center text-center gap-4">
                    <div className={`size-12 rounded-full ${style.bg} flex items-center justify-center ${style.text} mb-2`}>
                        {style.icon}
                    </div>

                    <div className="space-y-2">
                        <h3 className="text-xl font-bold text-text-main">{title}</h3>
                        <p className="text-text-muted text-sm leading-relaxed">{message}</p>
                    </div>

                    {children && (
                        <div className="w-full mt-2">
                            {children}
                        </div>
                    )}

                    <div className="flex w-full gap-3 mt-4">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={isLoading}
                            className="flex-1 px-4 py-2.5 rounded-xl border border-border-subtle text-text-main font-bold hover:bg-surface-light transition-colors disabled:opacity-50 cursor-pointer"
                        >
                            {cancelText}
                        </button>
                        <button
                            type="button"
                            onClick={onConfirm}
                            disabled={isLoading}
                            className={`flex-1 px-4 py-2.5 rounded-xl ${style.btn} text-white font-bold transition-colors disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer ${variant === 'primary' ? 'text-black' : ''}`}
                        >
                            {isLoading && <div className="size-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
                            {confirmText}
                        </button>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
}
