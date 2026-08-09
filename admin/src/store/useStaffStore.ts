import { create } from 'zustand';
import { db } from '../firebase';
import { monitor } from '../utils/firestore_monitor';
import {
    collection,
    query,
    onSnapshot,
    where,
    type Unsubscribe
} from 'firebase/firestore';
import { useNotificationStore } from './useNotificationStore';
import { useLocalServerStore } from './useLocalServerStore';

export const ALL_STAFF_ROLES = ['waiter', 'rider', 'cashier', 'admin', 'manager', 'general_manager', 'superadmin', 'chef'];

interface StaffState {
    staffMembers: any[];
    loading: boolean;
    isSynced: boolean;
    activeBranchId: string | null;

    // Internal management
    _unsubs: Unsubscribe[];
    _activePages: Set<string>;
    _pageRoles: Map<string, string[]>; // Track roles per page
    _currentRoles: string[];
    _killTimeout: any | null;

    // Actions
    sync: (pageId: string, requestedRoles: string[], userPerms: { canAssignStaff: boolean, staffRoleAccess: string[] }, branchId?: string | null) => void;
    unsync: (pageId: string) => void;
    reset: () => void;
}

export const useStaffStore = create<StaffState>((set, get) => ({
    staffMembers: [],
    loading: false,
    isSynced: false,
    activeBranchId: null,

    _unsubs: [],
    _activePages: new Set(),
    _pageRoles: new Map(),
    _currentRoles: [],
    _killTimeout: null,

    sync: (pageId, requestedRoles, userPerms, branchId = null) => {
        const state = get();

        // 1. Permission Check
        if (!userPerms.canAssignStaff) {
            return;
        }

        // 2. Add page and its roles to management
        const newPages = new Set(state._activePages);
        newPages.add(pageId);

        const newPageRoles = new Map(state._pageRoles);
        newPageRoles.set(pageId, requestedRoles);

        // 3. Clear kill timeout
        if (state._killTimeout) {
            clearTimeout(state._killTimeout);
            set({ _killTimeout: null });
        }

        // 4. Calculate UNION of roles from all active pages
        const allRequestedRoles = Array.from(newPageRoles.values()).flat();
        const uniqueRequestedRoles = Array.from(new Set(allRequestedRoles));

        // 5. Intersect with user's specific staffRoleAccess (if defined)
        let allowedRoles = uniqueRequestedRoles;
        if (userPerms.staffRoleAccess && userPerms.staffRoleAccess.length > 0) {
            allowedRoles = uniqueRequestedRoles.filter(r => userPerms.staffRoleAccess.includes(r));
        }

        if (allowedRoles.length === 0) {
            set({ _activePages: newPages, _pageRoles: newPageRoles });
            return;
        }

        // 6. Check if already synced with SAME roles list and branch
        const rolesKey = [...allowedRoles].sort().join(',');
        const currentRolesKey = [...state._currentRoles].sort().join(',');
        const branchChanged = state.activeBranchId !== branchId;

        if (state.isSynced && rolesKey === currentRolesKey && !branchChanged) {
            set({ _activePages: newPages, _pageRoles: newPageRoles });
            return;
        }

        // 7. Roles changed or new listener needed
        if (state._unsubs.length > 0) {
            state._unsubs.forEach(unsub => unsub());
        }

        set({ loading: true, _activePages: newPages, _pageRoles: newPageRoles });

        const { isLocalFirst, isMongoLocalEnabled, isSqliteLocalEnabled, localServerIp, mongoIp } = useLocalServerStore.getState();
        const isLocal = isLocalFirst || isMongoLocalEnabled || isSqliteLocalEnabled;

        if (isLocal) {
            const fetchLocalStaff = async () => {
                try {
                    let rawStaff: any[] = [];
                    if (isSqliteLocalEnabled) {
                        const { sqliteService } = await import('../services/sqliteService');
                        await sqliteService.initialize();
                        const rows = await sqliteService.query('SELECT data FROM admins');
                        rawStaff = rows.map(r => JSON.parse(r.data));
                    } else {
                        const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                        if (isTauri && isMongoLocalEnabled) {
                            const { mongoService } = await import('../services/mongoService');
                            rawStaff = await mongoService.find('admins', {}).catch(() => []);
                        } else {
                            const targetIp = isMongoLocalEnabled ? (mongoIp || localServerIp || '127.0.0.1') : (localServerIp || '127.0.0.1');
                            const res = await fetch(`http://${targetIp}:3001/api/admins`);
                            if (res.ok) {
                                const result = await res.json();
                                rawStaff = result.data || [];
                            }
                        }
                    }

                    const filtered = rawStaff
                        .map(d => ({ id: d.id || d._id, uid: d.id || d._id, ...d }))
                        .filter(m => m.isDeveloper !== true && m.isdeveloper !== true)
                        .filter(m => allowedRoles.includes(m.role))
                        .filter(m => {
                            if (!branchId || branchId === 'all') return true;
                            return m.branchAccess && Array.isArray(m.branchAccess) && (m.branchAccess.includes(branchId) || m.branchAccess.includes('all'));
                        });

                    set({ staffMembers: filtered, loading: false, isSynced: true, _currentRoles: allowedRoles, activeBranchId: branchId });
                } catch (err) {
                    console.warn("[StaffStore] Local fetch failed:", err);
                    set({ loading: false });
                }
            };

            fetchLocalStaff();
            const interval = setInterval(fetchLocalStaff, 5000);
            set({ _unsubs: [() => clearInterval(interval)] });
            return;
        }

        let q = query(
            collection(db, 'admins'),
            where('role', 'in', allowedRoles)
        );

        if (branchId && branchId !== 'all') {
            q = query(q, where('branchAccess', 'array-contains', branchId));
        }

        const unsub = onSnapshot(q, (snap) => {
            const members = snap.docs
                .map(d => ({ id: d.id, uid: d.id, ...d.data() as any }))
                .filter(m => m.isDeveloper !== true && m.isdeveloper !== true);
            
            monitor.log('staff-store', 'read', snap.docChanges().length || snap.docs.length, `staff (${allowedRoles.length} roles)`);
            set({ staffMembers: members, loading: false, isSynced: true, _currentRoles: allowedRoles, activeBranchId: branchId });
        }, (_err) => {
            useNotificationStore.getState().addNotification({
                title: 'Staff Load Error',
                message: 'Failed to synchronize staff data. Permission might be restricted.',
                type: 'error'
            });
            set({ loading: false });
        });

        set({ _unsubs: [unsub] });
    },

    unsync: (pageId) => {
        const state = get();
        const newPages = new Set(state._activePages);
        newPages.delete(pageId);

        const newPageRoles = new Map(state._pageRoles);
        newPageRoles.delete(pageId);

        set({ _activePages: newPages, _pageRoles: newPageRoles });

        // Kill listeners after 30 minutes grace period
        if (newPages.size === 0 && state._unsubs.length > 0) {
            const timeout = setTimeout(() => {
                const innerState = get();
                if (innerState._activePages.size === 0 && innerState._unsubs.length > 0) {
                    innerState._unsubs.forEach(unsub => unsub());
                    set({ _unsubs: [], isSynced: false, staffMembers: [], _currentRoles: [], _pageRoles: new Map() });
                }
                set({ _killTimeout: null });
            }, 1800000); // 30 Minutes

            set({ _killTimeout: timeout });
        }
    },

    reset: () => {
        const state = get();
        if (state._unsubs.length > 0) {
            state._unsubs.forEach(unsub => {
                try { unsub(); } catch (e) {}
            });
        }
        if (state._killTimeout) {
            clearTimeout(state._killTimeout);
        }
        set({
            staffMembers: [],
            isSynced: false,
            _unsubs: [],
            _activePages: new Set(),
            _pageRoles: new Map(),
            _currentRoles: [],
            _killTimeout: null,
            loading: false
        });
    }
}));
