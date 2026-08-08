import React, { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useBranchStore } from '../../store/useBranchStore';
import { useConfig } from '../../context/ConfigContext';

export default function OnboardingGuard({ children }: { children: React.ReactNode }) {
    const { user, role, loading: authLoading, businessId, isFirebaseLegacy, isDeveloper } = useAuth();
    const { branches, loading: branchesLoading, isSynced, sync, unsync } = useBranchStore();
    const { settings, loading: configLoading } = useConfig();
    const location = useLocation();

    useEffect(() => {
        if (!authLoading && user && businessId) {
            sync('onboarding-guard', businessId, isFirebaseLegacy);
            return () => {
                unsync('onboarding-guard');
            };
        }
    }, [authLoading, user, businessId, isFirebaseLegacy, sync, unsync]);

    // Wait until auth is fully resolved (user + role), config is loaded AND branches have completed their first sync.
    const isRoleResolved = !user || role !== null;
    const isBranchDataReady = !user || isSynced || !branchesLoading;
    const isGlobalLoading = authLoading || configLoading || !isRoleResolved || (user && !isBranchDataReady);

    if (isGlobalLoading) {
        return (
            <div className="min-h-screen bg-dark w-full flex items-center justify-center p-6">
                <div className="flex flex-col items-center gap-6 max-w-sm text-center">
                    <div className="size-20 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
                    <p className="text-primary font-black tracking-[0.3em] uppercase text-[10px] animate-pulse">
                        Verifying Configuration...
                    </p>
                </div>
            </div>
        );
    }

    const isSuperAdmin = role?.toLowerCase() === 'superadmin';
    const isConfigMissing = branches.length === 0 || !settings || !settings.restaurantName;

    console.warn('[OnboardingGuard]', {
        user: user?.email,
        role,
        isSuperAdmin,
        isConfigMissing,
        branchesCount: branches.length,
        hasSettings: !!settings,
        restaurantName: settings?.restaurantName,
        isDeveloper,
        pathname: location.pathname
    });

    const isLocalhost = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

    if (user && isSuperAdmin && isConfigMissing && location.pathname !== '/onboarding') {
        return <Navigate to="/onboarding" replace />;
    }

    // On localhost, allow superadmins to manually navigate to onboarding (for dev/testing)
    if (user && (!isSuperAdmin || !isConfigMissing) && location.pathname === '/onboarding' && !isLocalhost) {
        return <Navigate to="/" replace />;
    }

    return <>{children}</>;
}
