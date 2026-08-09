import { useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useConfig } from '../../context/ConfigContext';
import { db } from '../../firebase';
import {
    doc,
    setDoc,
    getDocs,
    collection,
    query,
    where,
    limit,
    serverTimestamp
} from 'firebase/firestore';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import { useNotificationStore } from '../../store/useNotificationStore';
import type { Branch } from '../../types/branch';

export function getExpectedBusinessDate(resetTimeStr: string): string {
    const [hours, minutes] = resetTimeStr.split(':').map(Number);
    const now = new Date();
    
    const resetTimeToday = new Date(now);
    resetTimeToday.setHours(hours, minutes, 0, 0);
    
    let expectedDate = now;
    if (now < resetTimeToday) {
        expectedDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    }
    
    const year = expectedDate.getFullYear();
    const month = String(expectedDate.getMonth() + 1).padStart(2, '0');
    const day = String(expectedDate.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

export function useAutoBusinessDate() {
    const { activeBranchId, businessId, loading } = useAuth();
    const { settings } = useConfig();
    const isRunningRef = useRef(false);

    useEffect(() => {
        if (!settings || loading) return;

        const checkAndTriggerTransition = async () => {
            if (isRunningRef.current) return;

            // Guard: Ensure settings are fully matched with activeBranchId/businessId to avoid mount race conditions
            if (activeBranchId && activeBranchId !== 'all') {
                if ((settings as any)?.id !== activeBranchId) return;
            } else if (businessId) {
                if ((settings as any)?.id !== businessId && (settings as any)?.businessId !== businessId) return;
            }

            const typedSettings = settings as NonNullable<typeof settings> & {
                businessDateMode?: 'manual' | 'auto';
                businessDateResetTime?: string;
            };

            const mode = typedSettings.businessDateMode;
            const resetTime = typedSettings.businessDateResetTime || '07:00';
            const activeDate = typedSettings.businessDate;

            if (mode !== 'auto' || !activeDate) return;

            const expectedDate = getExpectedBusinessDate(resetTime);

            if (activeDate === expectedDate) return;

            // Trigger Day Close transition
            isRunningRef.current = true;

            useNotificationStore.getState().addNotification({
                title: 'Business Date Transition',
                message: `Auto-resetting day: Closing ${activeDate} and opening ${expectedDate}. Reloading page shortly...`,
                type: 'info',
                persistent: true
            });

            try {
                const isAllBranches = activeBranchId === 'all';
                const { isMongoLocalEnabled, localServerUrl, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore.getState();

                // 1. Fetch branches list to update
                let branches: Branch[] = [];
                if (isSqliteLocalEnabled) {
                    const { sqliteService } = await import('../../services/sqliteService');
                    await sqliteService.initialize();
                    const rows = await sqliteService.query('SELECT id, data FROM branches');
                    branches = rows.map((r: any) => ({
                        id: r.id,
                        ...JSON.parse(r.data)
                    })) as Branch[];
                } else if (isMongoLocalEnabled) {
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    if (isTauri) {
                        const { mongoService } = await import('../../services/mongoService');
                        const bData = await mongoService.find('branches');
                        branches = bData as Branch[];
                    } else {
                        const bRes = await fetch(`${localServerUrl}/api/branches`);
                        if (bRes.ok) {
                            const bData = await bRes.json();
                            branches = bData.data || [];
                        }
                    }
                } else {
                    const querySnapshot = await getDocs(collection(db, 'branches'));
                    branches = querySnapshot.docs.map(d => ({
                        id: d.id,
                        ...d.data()
                    })) as Branch[];
                }

                // 2. Recalculate shift analytics reports for the active date (Closing the day)
                try {
                    const { recalculateAnalyticsForRange } = await import('../../utils/analytics_vault');
                    const start = new Date(activeDate);
                    start.setHours(0, 0, 0, 0);
                    const end = new Date(activeDate);
                    end.setHours(23, 59, 59, 999);

                    const targetBranchIds = isAllBranches 
                        ? ['all', ...branches.map(b => b.id)]
                        : [activeBranchId || 'all'];

                    for (const id of targetBranchIds) {
                        await recalculateAnalyticsForRange(start, end, activeDate, true, id);
                    }
                } catch (analyticsErr) {
                    console.error('Non-fatal error during day close analytics recalculation:', analyticsErr);
                }

                // 3. Update active business date
                const nowIso = new Date().toISOString();

                // Helper for Cloud / Firebase dual-write
                const updateFirebaseDate = async () => {
                    try {
                        if (isAllBranches) {
                            const restaurantQuery = query(collection(db, 'restaurantSettings'), where('businessId', '==', businessId), limit(1));
                            const snap = await getDocs(restaurantQuery);
                            if (!snap.empty) {
                                await setDoc(doc(db, 'restaurantSettings', snap.docs[0].id), {
                                    businessDate: expectedDate,
                                    updatedAt: serverTimestamp()
                                }, { merge: true });
                            }

                            for (const b of branches) {
                                await setDoc(doc(db, 'branches', b.id), { 
                                    businessDate: expectedDate,
                                    updatedAt: serverTimestamp()
                                }, { merge: true });
                            }
                        } else if (activeBranchId) {
                            await setDoc(doc(db, 'branches', activeBranchId), { 
                                businessDate: expectedDate,
                                updatedAt: serverTimestamp()
                            }, { merge: true });
                        } else {
                            const restaurantQuery = query(collection(db, 'restaurantSettings'), where('businessId', '==', businessId), limit(1));
                            const snap = await getDocs(restaurantQuery);
                            if (!snap.empty) {
                                await setDoc(doc(db, 'restaurantSettings', snap.docs[0].id), {
                                    businessDate: expectedDate,
                                    updatedAt: serverTimestamp()
                                }, { merge: true });
                            }
                        }

                        // Reset Counters in Firebase
                        const resetIds = isAllBranches ? branches.map(b => b.id) : (activeBranchId && activeBranchId !== 'all' ? [activeBranchId] : []);
                        for (const id of resetIds) {
                            const counterRef = doc(db, 'branch_counters', id);
                            await setDoc(counterRef, { 
                                lastOrderNumber: 0, 
                                lastResetAt: serverTimestamp(),
                                localSessionStartDate: nowIso,
                                updatedAt: serverTimestamp()
                            }, { merge: true });
                        }
                    } catch (fbErr) {
                        console.warn('Dual-write to Firebase during auto business date transition failed:', fbErr);
                    }
                };

                if (isSqliteLocalEnabled) {
                    const { sqliteService } = await import('../../services/sqliteService');
                    await sqliteService.initialize();
                    const now = new Date().toISOString();
                    const syncStatus = isSqliteCloudSyncEnabled ? 'pending' : 'synced';

                    // Update settings
                    const settingsPayload = {
                        ...settings,
                        businessDate: expectedDate,
                        updatedAt: now
                    };
                    const docId = (settings as any)?.businessId || businessId || 'default';
                    await sqliteService.run(
                        'INSERT INTO restaurantsettings (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [docId, JSON.stringify(settingsPayload), now, syncStatus]
                    );

                    // Update branches
                    if (isAllBranches) {
                        for (const b of branches) {
                            const updatedBranchData = {
                                ...b,
                                businessDate: expectedDate,
                                updatedAt: now
                            };
                            await sqliteService.run(
                                'INSERT INTO branches (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                [b.id, JSON.stringify(updatedBranchData), now, syncStatus]
                            );
                        }
                    } else if (activeBranchId) {
                        const branchToUpdate = branches.find(b => b.id === activeBranchId);
                        if (branchToUpdate) {
                            const updatedBranchData = {
                                ...branchToUpdate,
                                businessDate: expectedDate,
                                updatedAt: now
                            };
                            await sqliteService.run(
                                'INSERT INTO branches (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                [activeBranchId, JSON.stringify(updatedBranchData), now, syncStatus]
                            );
                        }
                    }

                    // Reset Counters
                    const resetIds = isAllBranches ? branches.map(b => b.id) : (activeBranchId && activeBranchId !== 'all' ? [activeBranchId] : []);
                    for (const id of resetIds) {
                        const counterData = {
                            lastOrderNumber: 0,
                            lastResetAt: now,
                            localSessionStartDate: nowIso
                        };
                        await sqliteService.run(
                            'INSERT INTO counters (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                            [id, JSON.stringify(counterData), now, syncStatus]
                        );
                        localStorage.setItem(`pos_local_counter_${id}`, '0');
                    }
                    if (isAllBranches) {
                        localStorage.setItem('pos_local_counter', '0');
                    }

                } else if (isMongoLocalEnabled) {
                    const now = new Date().toISOString();
                    const docId = (settings as any)?.businessId || businessId || 'default';
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);

                    try {
                        if (isTauri) {
                            const { mongoService } = await import('../../services/mongoService');
                            if (isAllBranches) {
                                await mongoService.updateOne('restaurantsettings', { id: docId }, { $set: { id: docId, businessId, businessDate: expectedDate, updatedAt: now } }, true);
                                for (const b of branches) {
                                    await mongoService.updateOne('branches', { id: b.id }, { $set: { id: b.id, businessDate: expectedDate, updatedAt: now } }, true);
                                }
                            } else if (activeBranchId) {
                                await mongoService.updateOne('branches', { id: activeBranchId }, { $set: { id: activeBranchId, businessDate: expectedDate, updatedAt: now } }, true);
                            } else {
                                await mongoService.updateOne('restaurantsettings', { id: docId }, { $set: { id: docId, businessId, businessDate: expectedDate, updatedAt: now } }, true);
                            }
                        } else {
                            if (isAllBranches) {
                                await fetch(`${localServerUrl}/api/restaurant_settings/${docId}`, {
                                    method: 'PUT',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ id: docId, businessId, businessDate: expectedDate, updatedAt: now }),
                                });
                                for (const b of branches) {
                                    await fetch(`${localServerUrl}/api/branches/${b.id}`, {
                                        method: 'PUT',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ id: b.id, businessDate: expectedDate, updatedAt: now }),
                                    });
                                }
                            } else if (activeBranchId) {
                                await fetch(`${localServerUrl}/api/branches/${activeBranchId}`, {
                                    method: 'PUT',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ id: activeBranchId, businessDate: expectedDate, updatedAt: now }),
                                });
                            } else {
                                await fetch(`${localServerUrl}/api/restaurant_settings/${docId}`, {
                                    method: 'PUT',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ id: docId, businessId, businessDate: expectedDate, updatedAt: now }),
                                });
                            }

                            // Reset Counters
                            const resetIds = isAllBranches ? branches.map(b => b.id) : (activeBranchId && activeBranchId !== 'all' ? [activeBranchId] : []);
                            for (const id of resetIds) {
                                await fetch(`${localServerUrl}/api/orders/counter/reset`, {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ branchId: id })
                                });
                                localStorage.setItem(`pos_local_counter_${id}`, '0');
                            }
                            if (isAllBranches) {
                                localStorage.setItem('pos_local_counter', '0');
                            }
                        }
                    } catch (mongoUpdateErr) {
                        console.error('Local Mongo server update failed during business date transition:', mongoUpdateErr);
                    }

                } else {
                    // Firebase Path
                    await updateFirebaseDate();
                    const resetIds = isAllBranches ? branches.map(b => b.id) : (activeBranchId && activeBranchId !== 'all' ? [activeBranchId] : []);
                    for (const id of resetIds) {
                        localStorage.setItem(`pos_local_counter_${id}`, '0');
                    }
                    if (isAllBranches) {
                        localStorage.setItem('pos_local_counter', '0');
                    }
                }

                useNotificationStore.getState().addNotification({
                    title: 'Transition Complete',
                    message: `✅ Business Day transitioned successfully. Reloading...`,
                    type: 'success'
                });

                setTimeout(() => {
                    window.location.reload();
                }, 2000);

            } catch (err: any) {
                console.error('Error in auto day close transition:', err);
                useNotificationStore.getState().addNotification({
                    title: 'Transition Failed',
                    message: `❌ Failed to auto-reset business date: ${err.message || err}`,
                    type: 'error',
                    persistent: true
                });
                isRunningRef.current = false;
            }
        };

        // Check immediately on mount/settings load
        checkAndTriggerTransition();

        // Also check every 60 seconds (1 minute)
        const intervalId = setInterval(checkAndTriggerTransition, 60000);

        return () => {
            clearInterval(intervalId);
        };
    }, [settings, activeBranchId, businessId, loading]);
}
