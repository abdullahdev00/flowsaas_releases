import { useNotificationStore } from '../../store/useNotificationStore';
import { X, AlertTriangle, CheckCircle2, Info, Bell } from 'lucide-react';
import { format } from 'date-fns';

export default function NotificationToasts() {
    const { activeToasts, dismissToast, markAsRead } = useNotificationStore();

    if (activeToasts.length === 0) return null;

    return (
        <div className="fixed bottom-6 right-6 z-[9999] flex flex-col gap-4 w-full max-w-[400px] pointer-events-none">
            {activeToasts.map((toast) => (
                <div
                    key={toast.id}
                    className="pointer-events-auto animate-in slide-in-from-right-full fade-in duration-500"
                >
                    <div className="bg-surface/90 backdrop-blur-2xl border border-border-subtle rounded-3xl shadow-2xl overflow-hidden group">
                        <div className="p-4 flex gap-4">
                            {/* Icon Section */}
                            <div className={`size-12 rounded-2xl shrink-0 flex items-center justify-center border shadow-inner ${toast.type === 'error' ? 'bg-red-500/10 text-red-500 border-red-500/20' :
                                    toast.type === 'warning' ? 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20' :
                                        toast.type === 'success' ? 'bg-green-500/10 text-green-500 border-green-500/20' :
                                            'bg-primary/10 text-primary border-primary/20'
                                }`}>
                                {toast.type === 'error' ? <AlertTriangle size={24} /> :
                                    toast.type === 'warning' ? <AlertTriangle size={24} /> :
                                        toast.type === 'success' ? <CheckCircle2 size={24} /> :
                                            <Info size={24} />}
                            </div>

                            {/* Content Section */}
                            <div className="flex-1 min-w-0 py-1">
                                <div className="flex items-center justify-between gap-2 mb-1">
                                    <h4 className="text-[11px] font-black uppercase tracking-widest text-text-main">
                                        {toast.title}
                                    </h4>
                                    <span className="text-[9px] font-bold text-text-muted/60 uppercase">
                                        {format(toast.timestamp, 'HH:mm')}
                                    </span>
                                </div>
                                <p className="text-[10px] text-text-muted font-bold leading-relaxed line-clamp-2 italic">
                                    {toast.message}
                                </p>
                            </div>

                            {/* Dismiss Button */}
                            <div className="flex flex-col gap-2">
                                <button
                                    onClick={() => dismissToast(toast.id)}
                                    className="p-1.5 rounded-xl text-text-muted hover:text-red-500 hover:bg-red-500/10 transition-all cursor-pointer"
                                >
                                    <X size={16} />
                                </button>
                                <button
                                    onClick={() => {
                                        markAsRead(toast.id);
                                        dismissToast(toast.id);
                                    }}
                                    className="p-1.5 rounded-xl text-text-muted hover:text-primary hover:bg-primary/10 transition-all cursor-pointer"
                                    title="Mark as Read"
                                >
                                    <Bell size={16} />
                                </button>
                            </div>
                        </div>

                        {/* Progress Bar (Auto-dismiss timer) */}
                        <div className="h-1 w-full bg-surface-lighter overflow-hidden">
                            <div
                                className={`h-full animate-progress-shrink origin-left ${toast.type === 'error' ? 'bg-red-500' :
                                        toast.type === 'warning' ? 'bg-yellow-500' :
                                            toast.type === 'success' ? 'bg-green-500' :
                                                'bg-primary'
                                    }`}
                                style={{ animationDuration: '6000ms' }}
                            />
                        </div>
                    </div>
                </div>
            ))}
        </div>
    );
}
