import { LocalNotifications } from '@capacitor/local-notifications';
import { App } from '@capacitor/app';
import { BackgroundTask } from '@capawesome/capacitor-background-task';
import { playOrderAlertBeep } from '../utils/alertSound';

class RiderNotificationService {
    private isInitialized: boolean = false;
    private notifiedOrderIds: Set<string> = new Set();

    async initialize() {
        if (this.isInitialized) return;
        try {
            const perm = await LocalNotifications.checkPermissions();
            if (perm.display !== 'granted') {
                await LocalNotifications.requestPermissions();
            }

            // Create notification channel on Android for loud sounds
            await LocalNotifications.createChannel({
                id: 'rider_orders',
                name: 'Rider Order Alerts',
                description: 'Notifications for new assigned delivery orders',
                importance: 5, // High importance
                visibility: 1,  // Public
                sound: 'order_alert.mp3',
                vibration: true
            });

            // Register background task listener to keep app JS thread & listeners active when minimized
            App.addListener('appStateChange', async ({ isActive }) => {
                if (!isActive) {
                    console.log('[RiderNotificationService] App minimized, registering background task keep-alive...');
                    try {
                        const taskId = await BackgroundTask.beforeExit(async () => {
                            console.log('[RiderNotificationService] Background task active');
                            BackgroundTask.finish({ taskId });
                        });
                    } catch (err) {
                        console.warn('[RiderNotificationService] BackgroundTask registration warning:', err);
                    }
                }
            });

            this.isInitialized = true;
        } catch (e) {
            console.warn('[RiderNotificationService] LocalNotifications setup failed (running in web mode):', e);
        }
    }

    /**
     * Check incoming orders and trigger notification + beep if a new order is assigned to rider
     */
    async notifyNewOrderAssigned(order: { id: string; orderNumber?: string | number; deliveryAddress?: string; total?: number; customerName?: string }) {
        if (this.notifiedOrderIds.has(order.id)) return; // Don't notify twice

        this.notifiedOrderIds.add(order.id);

        const orderNumStr = order.orderNumber ? `#${order.orderNumber}` : `#${order.id.slice(-6).toUpperCase()}`;
        const title = `🚨 Naya Order Assign Hua hai! ${orderNumStr}`;
        const body = `Customer: ${order.customerName || 'Customer'} | Total: Rs. ${order.total || 0}\nAddress: ${order.deliveryAddress || 'See map'}`;

        // 1. Play Loud Beep Sound immediately
        playOrderAlertBeep();

        // 2. Trigger Capacitor Local Notification
        try {
            await LocalNotifications.schedule({
                notifications: [
                    {
                        title,
                        body,
                        id: Math.floor(Math.random() * 100000),
                        channelId: 'rider_orders',
                        sound: 'order_alert.mp3',
                        schedule: { at: new Date(Date.now() + 100) },
                        extra: { orderId: order.id }
                    }
                ]
            });
        } catch {
            // Web Notification Fallback
            if ('Notification' in window && Notification.permission === 'granted') {
                new Notification(title, { body, icon: '/logo.png' });
            } else if ('Notification' in window && Notification.permission !== 'denied') {
                Notification.requestPermission().then(permission => {
                    if (permission === 'granted') {
                        new Notification(title, { body, icon: '/logo.png' });
                    }
                });
            }
        }
    }
}

export const riderNotificationService = new RiderNotificationService();