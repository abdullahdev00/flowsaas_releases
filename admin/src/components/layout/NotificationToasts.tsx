import { useNotificationStore } from '../../store/useNotificationStore';
import { X, AlertTriangle, CheckCircle2, Info, Bell } from 'lucide-react';
import { format } from 'date-fns';

export default function NotificationToasts() {
    const { activeToasts, dismissToast, markAsRead } = useNotificationStore();

    if (activeToasts.length === 0) return null;

    return (
        <div className="fixed top-24 right-6 z-[100000] flex flex-col gap-2 w-full max-w-[260px] pointer-events-none">
            {activeToasts.map((toast) => (
                <div
                    key={toast.id}
                    className="pointer-events-auto animate-in slide-in-from-top-4 fade-in duration-500"
                >
                    <div className="bg-surface/90 backdrop-blur-2xl border border-border-subtle rounded-xl shadow-xl overflow-hidden group">
                        <div className="p-2 flex gap-2">
                            {/* Icon Section - Tiny */}
                            <div className={`size-8 rounded-lg shrink-0 flex items-center justify-center border shadow-inner ${toast.type === 'error' ? 'bg-red-500/10 text-red-500 border-red-500/20' :
                                toast.type === 'warning' ? 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20' :
                                    toast.type === 'success' ? 'bg-green-500/10 text-green-500 border-green-500/20' :
                                        'bg-primary/10 text-primary border-primary/20'
                                }`}>
                                {toast.type === 'error' ? <AlertTriangle size={14} /> :
                                    toast.type === 'warning' ? <AlertTriangle size={14} /> :
                                        toast.type === 'success' ? <CheckCircle2 size={14} /> :
                                            <Info size={14} />}
                            </div>

                            {/* Content Section - Extremely compact */}
                            <div className="flex-1 min-w-0 py-0">
                                <div className="flex items-center justify-between gap-1 mb-0.5">
                                    <h4 className="text-[9px] font-black uppercase tracking-tight text-text-main truncate">
                                        {toast.title}
                                    </h4>
                                    <span className="text-[7px] font-bold text-text-muted/50 uppercase shrink-0">
                                        {format(toast.timestamp, 'HH:mm')}
                                    </span>
                                </div>
                                <p className="text-[8px] text-text-muted font-bold leading-tight line-clamp-2 opacity-80 mb-2">
                                    {toast.message}
                                </p>

                                {/* Action Buttons */}
                                {toast.actions && toast.actions.length > 0 && (
                                    <div className="flex flex-wrap gap-1 mt-1">
                                        {toast.actions.map((action, idx) => (
                                            <button
                                                key={idx}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    if (action.type === 'link' && action.payload?.url) {
                                                        window.open(action.payload.url, '_blank');
                                                        return;
                                                    }
                                                    window.dispatchEvent(new CustomEvent('notification-action', {
                                                        detail: {
                                                            type: action.type,
                                                            payload: action.payload,
                                                            notificationId: toast.id
                                                        }
                                                    }));
                                                }}
                                                className="px-2 py-1 bg-primary/20 text-primary border border-primary/20 rounded-md text-[8px] font-black uppercase tracking-widest hover:bg-primary/30 transition-all cursor-pointer"
                                            >
                                                {action.label}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Dismiss Buttons - Slimmer */}
                            <div className="flex flex-col gap-1.5 border-l border-white/5 pl-2">
                                <button
                                    onClick={() => dismissToast(toast.id)}
                                    className="p-1 rounded-lg text-text-muted hover:text-red-500 hover:bg-red-500/10 transition-all cursor-pointer"
                                >
                                    <X size={14} />
                                </button>
                                <button
                                    onClick={() => {
                                        markAsRead(toast.id);
                                        dismissToast(toast.id);
                                    }}
                                    className="p-1 rounded-lg text-text-muted hover:text-primary hover:bg-primary/10 transition-all cursor-pointer"
                                    title="Mark as Read"
                                >
                                    <Bell size={14} />
                                </button>
                            </div>
                        </div>

                        {/* Progress Bar (Auto-dismiss timer) */}
                        {!toast.persistent && (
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
                        )}
                    </div>
                </div>
            ))}
        </div>
    );
}
