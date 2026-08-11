import React, { useState } from 'react';
import Sidebar from './Sidebar';
import Header from './Header';
import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts';
import { useTheme } from '../../context/ThemeContext';
import { ShortcutsHelpModal } from '../ordertaker/ShortcutsHelpModal';
import LocalServerWatcher from './LocalServerWatcher';
import CallerIdOverlay from './CallerIdOverlay';
import { usePlan } from '../../context/PlanContext';

import { useAuth } from '../../context/AuthContext';
import { isTauriEnvironment } from '../../utils/tauriUtils';
import AutoUpdateWatcher from './AutoUpdateWatcher';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
    const [isCollapsed, setIsCollapsed] = useState(true);
    const [isMobileOpen, setIsMobileOpen] = useState(false);
    const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
    const { toggleTheme } = useTheme();
    const { plan } = usePlan();
    const { isDeveloper, role, user } = useAuth();

    const isDevAccount = isDeveloper 
        || role?.toLowerCase() === 'superadmin' 
        || role?.toLowerCase() === 'developer'
        || role?.toLowerCase() === 'owner'
        || (user?.email && user.email.toLowerCase().includes('abdullah'));

    const canShowCallerId = isDevAccount || isTauriEnvironment() || !!plan?.features?.callerIdDetection;

    useKeyboardShortcuts({
        'alt+b': () => setIsCollapsed(!isCollapsed),
        'alt+t': () => toggleTheme(),
        'alt+l': () => { if (window.confirm("Logout?")) window.location.href = '/logout'; },
        '?': () => setIsShortcutsOpen(true)
    });

    return (
        <div className="relative flex min-h-screen w-full bg-dark text-text-main selection:bg-primary/30 overflow-x-hidden">
            {/* Sidebar Component */}
            <div className="no-print">
                <Sidebar
                    isCollapsed={isCollapsed}
                    setIsCollapsed={setIsCollapsed}
                    isMobileOpen={isMobileOpen}
                    setIsMobileOpen={setIsMobileOpen}
                />
            </div>

            {/* Backdrop for Mobile */}
            {isMobileOpen && (
                <div
                    className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[55] lg:hidden"
                    onClick={() => setIsMobileOpen(false)}
                />
            )}

            {/* Main Content Area */}
            <div className={`flex-1 min-w-0 flex flex-col min-h-screen transition-all duration-300 print-reset ${isCollapsed ? 'lg:pl-20' : 'lg:pl-64'}`}>
                <div className="no-print sticky top-0 z-50">
                    <Header
                        onMenuClick={() => setIsMobileOpen(true)}
                        onOpenShortcuts={() => setIsShortcutsOpen(true)}
                    />
                </div>

                {/* Content */}
                <main className="flex-1 min-w-0 p-2 sm:p-4 md:p-8 lg:p-10 max-w-full w-full mx-auto overflow-x-hidden box-border">
                    {children}
                </main>
            </div>
            <ShortcutsHelpModal isOpen={isShortcutsOpen} onClose={() => setIsShortcutsOpen(false)} />
            <LocalServerWatcher />
            <AutoUpdateWatcher />
            {canShowCallerId && <CallerIdOverlay />}
        </div>
    );
}
