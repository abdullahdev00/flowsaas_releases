import React from 'react';
import {
    Receipt,
    Cog,
    LayoutGrid,
    Package,
    Percent
} from 'lucide-react';

export interface SidebarOverride {
    label?: string;
    icon?: React.ReactNode;
}

export function getSidebarOverrides(businessType?: string, scanCentricMode?: boolean): Record<string, SidebarOverride> {
    let type = businessType?.toLowerCase() || 'restaurant';
    if (scanCentricMode && type === 'restaurant') {
        type = 'mart';
    }
    if (type === 'restaurant') {
        return {};
    }

    const overrides: Record<string, Record<string, SidebarOverride>> = {
        mart: {
            orders: { label: 'Sales', icon: <Receipt size={24} /> },
            'order-taker': { label: 'Billing Counter' },
            kitchen: { label: 'Processing', icon: <Cog size={24} /> },
            tables: { label: 'Counters', icon: <LayoutGrid size={24} /> },
            menu: { label: 'Product Catalog', icon: <Package size={24} /> },
            deals: { label: 'Promotions', icon: <Percent size={24} /> },
        },
        pharmacy: {
            orders: { label: 'Prescriptions', icon: <Receipt size={24} /> },
            'order-taker': { label: 'Billing Counter' },
            kitchen: { label: 'Dispensary', icon: <Cog size={24} /> },
            tables: { label: 'Counters', icon: <LayoutGrid size={24} /> },
            menu: { label: 'Medicine Catalog', icon: <Package size={24} /> },
            deals: { label: 'Offers', icon: <Percent size={24} /> },
        },
        retail: {
            orders: { label: 'Sales', icon: <Receipt size={24} /> },
            'order-taker': { label: 'Billing Counter' },
            kitchen: { label: 'Processing', icon: <Cog size={24} /> },
            tables: { label: 'Counters', icon: <LayoutGrid size={24} /> },
            menu: { label: 'Product Catalog', icon: <Package size={24} /> },
            deals: { label: 'Promotions', icon: <Percent size={24} /> },
        },
        other: {
            orders: { label: 'Sales', icon: <Receipt size={24} /> },
            'order-taker': { label: 'Billing Counter' },
            kitchen: { label: 'Processing', icon: <Cog size={24} /> },
            tables: { label: 'Counters', icon: <LayoutGrid size={24} /> },
            menu: { label: 'Catalog', icon: <Package size={24} /> },
            deals: { label: 'Promotions', icon: <Percent size={24} /> },
        }
    };

    return overrides[type] || overrides.other;
}

export interface PageOverride {
    title: string;
    description: string;
    buttonText?: string;
    emptyTitle?: string;
    emptyDesc?: string;
}

export function getPageOverrides(businessType?: string, scanCentricMode?: boolean): Record<string, PageOverride> {
    let type = businessType?.toLowerCase() || 'restaurant';
    if (scanCentricMode && type === 'restaurant') {
        type = 'mart';
    }

    const defaults: Record<string, PageOverride> = {
        orders: { title: 'Order Log', description: 'Real-time Transaction Matrix' },
        menu: { title: 'Menu Management', description: "Organize and manage your restaurant's culinary offerings." },
        coupons: { title: 'Promo & Coupons', description: 'Manage offers and promo codes' },
        deals: { title: 'Deals & Offers', description: 'Create bundle offers and discounted deals for your customers.', buttonText: 'Create New Deal', emptyTitle: 'No deals found', emptyDesc: 'Start by creating your first promotional bundle.' }
    };

    if (type === 'restaurant') {
        return defaults;
    }

    const overrides: Record<string, Record<string, PageOverride>> = {
        mart: {
            orders: { title: 'Sales Log', description: 'Real-time Transaction Matrix' },
            menu: { title: 'Product Catalog', description: 'Organize and manage your inventory and products.' },
            coupons: { title: 'Promotions & Coupons', description: 'Manage promotional offers and discount codes' },
            deals: { title: 'Promotions & Bundle Offers', description: 'Create bundle offers and promotional discounts for your customers.', buttonText: 'Create New Promotion', emptyTitle: 'No promotions found', emptyDesc: 'Start by creating your first promotional bundle.' }
        },
        pharmacy: {
            orders: { title: 'Prescription Log', description: 'Real-time Transaction Matrix' },
            menu: { title: 'Medicine Catalog', description: 'Organize and manage your medicinal stock and database.' },
            coupons: { title: 'Promotions & Offers', description: 'Manage promotional offers and patient discounts' },
            deals: { title: 'Special Offers & Discounts', description: 'Create promotional offers and discounts for patients.', buttonText: 'Create New Offer', emptyTitle: 'No offers found', emptyDesc: 'Start by creating your first promotional offer.' }
        },
        retail: {
            orders: { title: 'Sales Log', description: 'Real-time Transaction Matrix' },
            menu: { title: 'Product Catalog', description: 'Organize and manage your retail products and stock.' },
            coupons: { title: 'Promotions & Coupons', description: 'Manage promotional offers and discount codes' },
            deals: { title: 'Promotions & Bundle Offers', description: 'Create bundle offers and promotional discounts for your customers.', buttonText: 'Create New Promotion', emptyTitle: 'No promotions found', emptyDesc: 'Start by creating your first promotional bundle.' }
        },
        other: {
            orders: { title: 'Sales Log', description: 'Real-time Transaction Matrix' },
            menu: { title: 'Catalog', description: 'Organize and manage your catalog items.' },
            coupons: { title: 'Promotions & Coupons', description: 'Manage promotional offers and discount codes' },
            deals: { title: 'Promotions', description: 'Create bundle offers and promotional discounts for your customers.', buttonText: 'Create New Promotion', emptyTitle: 'No promotions found', emptyDesc: 'Start by creating your first promotional bundle.' }
        }
    };

    return overrides[type] || overrides.other;
}

