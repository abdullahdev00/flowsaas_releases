import React, { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useBranchStore } from '../../store/useBranchStore';
import { useLocalServerStore } from '../../store/useLocalServerStore';

export default function OnboardingGuard({ children }: { children: React.ReactNode }) {
    const { user, role, loading: authLoading, businessId, isFirebaseLegacy, isDeveloper } = useAuth();
    const { branches, loading: branchesLoading, isSynced, sync, unsync } = useBranchStore();
    const { isMongoLocalEnabled, databaseType } = useLocalServerStore();
    const location = useLocation();

    useEffect(() => {
        if (!authLoading && user && businessId) {
            sync('onboarding-guard', businessId, isFirebaseLegacy);
            return () => {
                unsync('onboarding-guard');
            };
        }
    }, [authLoading, user, businessId, isFirebaseLegacy, sync, unsync]);

    // Wait until auth is fully resolved (user + role) AND branches have completed their first sync.
    // On first login, role may still be null even after authLoading is false because the
    // Firestore onSnapshot for the admin doc hasn't fired yet. Without this check, the guard
    // would fall through to rendering the dashboard since isSuperAdmin would be false.
    const isRoleResolved = !user || role !== null;
    const isBranchDataReady = !user || isSynced || !branchesLoading;
    const isGlobalLoading = authLoading || !isRoleResolved || (user && !isBranchDataReady);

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
    const hasNoBranches = branches.length === 0;

    const isLocalhost = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

    const isMongoDirect = isMongoLocalEnabled && databaseType === 'mongodb';

    if (user && isSuperAdmin && hasNoBranches && !isDeveloper && !isMongoDirect && location.pathname !== '/onboarding') {
        return <Navigate to="/onboarding" replace />;
    }

    // On localhost, allow superadmins to manually navigate to onboarding (for dev/testing)
    if (user && (!isSuperAdmin || !hasNoBranches || isDeveloper || isMongoDirect) && location.pathname === '/onboarding' && !isLocalhost) {
        return <Navigate to="/" replace />;
    }

    return <>{children}</>;
}
