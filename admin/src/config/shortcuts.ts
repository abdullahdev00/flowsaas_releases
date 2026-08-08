export interface ShortcutConfig {
    key: string;
    description: string;
    category: 'Ordering' | 'Navigation' | 'System' | 'Management';
    ctrl?: boolean;
    alt?: boolean;
    shift?: boolean;
}

export const GLOBAL_SHORTCUTS: Record<string, ShortcutConfig[]> = {
    'Order Taker': [
        { key: '/', description: 'Focus Search Bar', category: 'Ordering' },
        { key: 'Enter', description: 'Place Order / Submit', category: 'Ordering', ctrl: true },
        { key: 'Escape', description: 'Clear Cart / Cancel', category: 'Ordering' },
        { key: 'p', description: 'Print Customer Receipt', category: 'Ordering', ctrl: true },
        { key: 'k', description: 'Print KOT (Kitchen)', category: 'Ordering', ctrl: true },
        { key: '1', description: 'Switch to Dine-In', category: 'Navigation', alt: true },
        { key: '2', description: 'Switch to Pickup', category: 'Navigation', alt: true },
        { key: '3', description: 'Switch to Delivery', category: 'Navigation', alt: true },
        { key: 'f', description: 'Toggle Fullscreen', category: 'System', alt: true },
        { key: 'h', description: 'Hide/Show Customer Info', category: 'System', alt: true },
        { key: 's', description: 'Station Settings', category: 'System', alt: true },
        { key: 'a', description: 'Show Active Orders', category: 'Navigation', alt: true },
        { key: 'n', description: 'Focus Full Name', category: 'Ordering', alt: true },
        { key: 'm', description: 'Focus Phone Number', category: 'Ordering', alt: true },
        { key: 'd', description: 'Focus Delivery Address', category: 'Ordering', alt: true },
        { key: 'e', description: 'Edit Last Order', category: 'Ordering', alt: true },
        { key: 'c', description: 'Focus Cart List', category: 'Navigation', alt: true },
        { key: 'o', description: 'Focus Settlement Options', category: 'Navigation', alt: true },
        { key: 'p', description: 'Cycle Payment Method', category: 'Ordering', alt: true },
        { key: 'y', description: 'Toggle Paid Status', category: 'Ordering', alt: true },
        { key: 'i', description: 'Split Settlement / Modal', category: 'Ordering', alt: true },
        { key: 'j', description: 'Open Charge Adjustments', category: 'Ordering', alt: true },
    ],
    'Orders': [
        { key: 'ArrowUp', description: 'Navigate Up', category: 'Navigation' },
        { key: 'ArrowDown', description: 'Navigate Down', category: 'Navigation' },
        { key: 'Enter', description: 'View Order Details', category: 'Ordering' },
        { key: 'p', description: 'Print Receipt', category: 'Management', ctrl: true },
        { key: 'k', description: 'Print KOT', category: 'Management', ctrl: true },
        { key: '1', description: 'Filter: All Orders', category: 'Navigation', alt: true },
        { key: '2', description: 'Filter: Delivery', category: 'Navigation', alt: true },
        { key: '3', description: 'Filter: Pickup', category: 'Navigation', alt: true },
        { key: '4', description: 'Filter: Dine-In', category: 'Navigation', alt: true },
        { key: '5', description: 'Filter: Kiosk', category: 'Navigation', alt: true },
    ],
    'Dispatch': [
        { key: 'ArrowUp', description: 'Navigate Up', category: 'Navigation' },
        { key: 'ArrowDown', description: 'Navigate Down', category: 'Navigation' },
        { key: 'Enter', description: 'View Order Details', category: 'Ordering' },
        { key: 'q', description: 'Switch to Queue', category: 'Navigation', alt: true },
        { key: 'c', description: 'Switch to Ledger', category: 'Navigation', alt: true },
        { key: 's', description: 'Toggle Sound Alerts', category: 'System', alt: true },
        { key: 'f', description: 'Toggle Limit Sound', category: 'System', alt: true },
    ],
    'System': [
        { key: '?', description: 'Global Shortcut Help', category: 'System' },
        { key: 'b', description: 'Toggle Sidebar', category: 'System', alt: true },
        { key: 't', description: 'Theme Toggle', category: 'System', alt: true },
        { key: 'k', description: 'Global Search Focus', category: 'Management', alt: true },
        { key: 'q', description: 'Voice / Scanner Trigger', category: 'System', alt: true },
    ]
};

// For backward compatibility while refactoring
export const POS_SHORTCUTS = GLOBAL_SHORTCUTS['Order Taker'];
