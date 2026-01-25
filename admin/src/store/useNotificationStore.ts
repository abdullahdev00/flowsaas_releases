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

interface NotificationStore {
    notifications: Notification[];
    isMuted: boolean;
    addNotification: (notification: Omit<Notification, 'id' | 'timestamp' | 'isRead'>) => void;
    markAsRead: (id: string) => void;
    removeNotification: (id: string) => void;
    clearAll: () => void;
    toggleMute: () => void;
    unreadCount: () => number;
}

export const useNotificationStore = create<NotificationStore>((set, get) => ({
    notifications: [],
    isMuted: false,
    addNotification: (n) => {
        const id = Math.random().toString(36).substring(2, 9);
        const newNotification: Notification = {
            ...n,
            id,
            timestamp: new Date(),
            isRead: false,
        };

        set((state) => ({
            notifications: [newNotification, ...state.notifications].slice(0, 50),
        }));

        // Sound logic
        if (!get().isMuted && n.type === 'error') {
            try {
                const audio = new Audio('/notification-error.mp3');
                audio.play().catch(() => { });
            } catch (e) { }
        }

        // Auto-remove non-persistent (Success/Info) notifications after 1 minute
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
    })),
    clearAll: () => set((state) => ({
        notifications: state.notifications.filter(n => n.persistent),
    })),
    toggleMute: () => set((state) => ({ isMuted: !state.isMuted })),
    // Only count 'error' or 'persistent' notifications for the badge
    unreadCount: () => get().notifications.filter((n) => !n.isRead && (n.type === 'error' || n.persistent)).length,
}));
