import { create } from 'zustand';

export type NotificationType = 'info' | 'success' | 'warning' | 'error';

export interface Notification {
    id: string;
    title: string;
    message: string;
    type: NotificationType;
    timestamp: Date;
    isRead: boolean;
    persistent?: boolean; // If true, won't be cleared by "Clear All" unless manually dismissed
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
    addNotification: (notification: Omit<Notification, 'id' | 'timestamp' | 'isRead'>) => void;
    markAsRead: (id: string) => void;
    removeNotification: (id: string) => void;
    dismissToast: (id: string) => void;
    clearAll: () => void;
    toggleMute: () => void;
    updateSettings: (settings: Partial<NotificationSettings>) => void;
    unreadCount: () => number;
}

const DEFAULT_SETTINGS: NotificationSettings = {
    showSuccessToasts: true,
    showErrorToasts: true,
    showWarningToasts: true,
    showInfoToasts: true
};

const getStoredSettings = (): NotificationSettings => {
    try {
        const stored = localStorage.getItem('notification_settings');
        return stored ? { ...DEFAULT_SETTINGS, ...JSON.parse(stored) } : DEFAULT_SETTINGS;
    } catch {
        return DEFAULT_SETTINGS;
    }
};

export const useNotificationStore = create<NotificationStore>((set, get) => ({
    notifications: [],
    activeToasts: [],
    isMuted: false,
    settings: getStoredSettings(),
    addNotification: (n) => {
        const id = Math.random().toString(36).substring(2, 9);
        const newNotification: Notification = {
            ...n,
            id,
            timestamp: new Date(),
            isRead: false,
        };

        const { settings } = get();
        const shouldShowToast =
            (n.type === 'success' && settings.showSuccessToasts) ||
            (n.type === 'error' && settings.showErrorToasts) ||
            (n.type === 'warning' && settings.showWarningToasts) ||
            (n.type === 'info' && settings.showInfoToasts);

        set((state) => ({
            notifications: [newNotification, ...state.notifications].slice(0, 50),
            activeToasts: shouldShowToast ? [...state.activeToasts, newNotification] : state.activeToasts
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
        if (shouldShowToast) {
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
    updateSettings: (newSettings) => set((state) => {
        const updated = { ...state.settings, ...newSettings };
        localStorage.setItem('notification_settings', JSON.stringify(updated));
        return { settings: updated };
    }),
    // Only count 'error', 'warning' or 'persistent' notifications for the badge
    unreadCount: () => get().notifications.filter((n) => !n.isRead && (n.type === 'error' || n.type === 'warning' || n.persistent)).length,
}));
