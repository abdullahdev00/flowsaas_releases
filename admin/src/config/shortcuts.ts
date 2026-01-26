export interface ShortcutConfig {
    key: string;
    description: string;
    category: 'Ordering' | 'Navigation' | 'System';
    ctrl?: boolean;
    alt?: boolean;
    shift?: boolean;
}

export const POS_SHORTCUTS: ShortcutConfig[] = [
    // Ordering
    { key: '/', description: 'Focus Search Bar', category: 'Ordering' },
    { key: 'Enter', description: 'Place Order / Submit', category: 'Ordering', ctrl: true },
    { key: 'Escape', description: 'Clear Cart / Cancel', category: 'Ordering' },
    { key: 'p', description: 'Print Customer Receipt', category: 'Ordering', ctrl: true },
    { key: 'k', description: 'Print KOT (Kitchen)', category: 'Ordering', ctrl: true },

    // Navigation (Switch Tabs)
    { key: '1', description: 'Switch to Dine-In', category: 'Navigation', alt: true },
    { key: '2', description: 'Switch to Pickup', category: 'Navigation', alt: true },
    { key: '3', description: 'Switch to Delivery', category: 'Navigation', alt: true },
    { key: 'a', description: 'Show Active Orders', category: 'Navigation', alt: true },

    // System
    { key: 'f', description: 'Toggle Fullscreen', category: 'System', alt: true },
    { key: 'h', description: 'Hide/Show Customer Info', category: 'System', alt: true },
    { key: 's', description: 'Station Settings', category: 'System', alt: true },
    { key: '?', description: 'Show Shortcuts Help', category: 'System' },

    // Field Navigation
    { key: 'n', description: 'Focus Full Name', category: 'Ordering', alt: true },
    { key: 'm', description: 'Focus Phone Number', category: 'Ordering', alt: true },
    { key: 'd', description: 'Focus Delivery Address', category: 'Ordering', alt: true },
];
