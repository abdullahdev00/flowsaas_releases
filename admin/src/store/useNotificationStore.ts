import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

export type NotificationType = 'info' | 'success' | 'warning' | 'error';
export type NotificationActionType = 'print_order' | 'accept_order' | 'view_order' | 'link';

export interface NotificationAction {
    type: NotificationActionType;
    label: string;
    payload?: any;
}

export interface Notification {
    id: string;
    title: string;
    message: string;
    type: NotificationType;
    timestamp: Date;
    isRead: boolean;
    persistent?: boolean;
    actions?: NotificationAction[];
}

export interface NotificationSettings {
    showSuccessToasts: boolean;
    showErrorToasts: boolean;
    showWarningToasts: boolean;
    showInfoToasts: boolean;
}

interface NotificationStore {
    notifications: Notification[];
    activeToasts: Notification[];
    isMuted: boolean;
    settings: NotificationSettings;
    addNotification: (notification: Omit<Notification, 'id' | 'timestamp' | 'isRead'> & { id?: string }) => void;
    markAsRead: (id: string) => void;
    removeNotification: (id: string) => void;
    dismissToast: (id: string) => void;
    clearAll: () => void;
    toggleMute: () => void;
    updateSettings: (settings: Partial<NotificationSettings>) => void;
    markAllAsRead: () => void;
    clearRead: () => void;
    unreadCount: () => number;
}

const DEFAULT_SETTINGS: NotificationSettings = {
    showSuccessToasts: true,
    showErrorToasts: true,
    showWarningToasts: true,
    showInfoToasts: true
};

export const useNotificationStore = create<NotificationStore>()(
    persist(
        (set, get) => ({
            notifications: [],
            activeToasts: [],
            isMuted: false,
            settings: DEFAULT_SETTINGS,

            addNotification: (n) => {
                const { notifications, settings, activeToasts } = get();

                // Use provided ID or generate one
                const id = n.id || Math.random().toString(36).substring(2, 9);

                // CRITICAL: Check if an unread notification with same ID already exists
                // This prevents stacking of the same warning on refresh
                const existing = notifications.find(notif => notif.id === id);
                if (existing && !existing.isRead) {
                    return;
                }

                const newNotification: Notification = {
                    title: n.title,
                    message: n.message,
                    type: n.type,
                    persistent: n.persistent,
                    actions: n.actions,
                    id,
                    timestamp: new Date(),
                    isRead: false,
                };

                const shouldShowToast =
                    n.type === 'success' ||
                    (n.type === 'error' && settings.showErrorToasts) ||
                    (n.type === 'warning' && settings.showWarningToasts) ||
                    (n.type === 'info' && settings.showInfoToasts);

                // If it's a toast, check if it's already active to prevent visual clutter
                const isToastActive = activeToasts.some(t => t.id === id);

                set((state) => ({
                    // Update if exists (move to top), otherwise add new
                    notifications: [newNotification, ...state.notifications.filter(notif => notif.id !== id)].slice(0, 50),
                    activeToasts: (shouldShowToast && !isToastActive) ? [...state.activeToasts, newNotification] : state.activeToasts
                }));

                // Sound logic
                if (!get().isMuted && (n.type === 'error' || n.type === 'warning')) {
                    try {
                        const audioPath = n.type === 'error' ? '/notification-error.mp3' : '/notification-warning.mp3';
                        const audio = new Audio(audioPath);
                        audio.play().catch(() => { });
                    } catch (e) { }
                }

                // Auto-remove toast after 6 seconds
                // Auto-remove toast after 6 seconds (unless persistent)
                if (shouldShowToast && !isToastActive && !n.persistent) {
                    setTimeout(() => {
                        get().dismissToast(id);
                    }, 6000);
                }

                // Auto-remove non-persistent (Success/Info) notifications from feed after 1 minute
                if (!n.persistent) {
                    setTimeout(() => {
                        get().removeNotification(id);
                    }, 60000);
                }
            },
            markAsRead: (id) => set((state) => ({
                notifications: state.notifications.map((n) =>
                    n.id === id ? { ...n, isRead: true } : n
                ),
            })),
            removeNotification: (id) => set((state) => ({
                notifications: state.notifications.filter((n) => n.id !== id),
                activeToasts: state.activeToasts.filter((n) => n.id !== id)
            })),
            dismissToast: (id) => set((state) => ({
                activeToasts: state.activeToasts.filter((n) => n.id !== id)
            })),
            clearAll: () => set({
                notifications: [],
                activeToasts: []
            }),
            toggleMute: () => set((state) => ({ isMuted: !state.isMuted })),
            updateSettings: (newSettings) => set((state) => ({
                settings: { ...state.settings, ...newSettings }
            })),
            markAllAsRead: () => set((state) => ({
                notifications: state.notifications.map((n) => ({ ...n, isRead: true }))
            })),
            clearRead: () => set((state) => ({
                notifications: state.notifications.filter((n) => !n.isRead)
            })),
            unreadCount: () => get().notifications.filter((n) => !n.isRead && (n.type === 'error' || n.type === 'warning' || n.persistent)).length,
        }),
        {
            name: 'notification-storage',
            storage: createJSONStorage(() => localStorage),
            partialize: (state) => ({
                notifications: state.notifications,
                isMuted: state.isMuted,
                settings: state.settings
            }),
        }
    )
);

