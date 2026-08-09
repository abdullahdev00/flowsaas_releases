import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { db, auth } from '../firebase';
import { collection, query, where, getDocs, limit } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { useConfig } from '../context/ConfigContext';
import { useNotificationStore } from '../store/useNotificationStore';
import { useLocalServerStore } from '../store/useLocalServerStore';
import { Loader2, Sparkles, ArrowRight, CheckCircle2, ShieldAlert, DatabaseBackup, Sun, Moon, LogOut, SkipForward, X, HardDrive, Cloud, Lock, RefreshCcw, Crown, ChevronRight, Download, Trash2, Server, AlertTriangle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import ConfirmationModal from '../components/ui/ConfirmationModal';
import { useTheme } from '../context/ThemeContext';
import { listCloudBackups, restoreFromCloudBackup, type BackupRecord } from '../services/cloudBackupService';
import { isTauriEnvironment } from '../utils/tauriUtils';

export type DbMode = 'cloud' | 'tauri_sqlite' | 'sqlite' | 'sqlite_local' | 'mongo';

export default function Onboarding() {
    const { businessId, isDeveloper } = useAuth();
    const navigate = useNavigate();
    const { 
        isMongoLocalEnabled, 
        isSqliteLocalEnabled, 
        isTauriSqliteEnabled,
        databaseType, 
        mongoIp,
        setMongoLocalEnabled,
        setSqliteLocalEnabled,
        setTauriSqliteEnabled,
        setDatabaseType,
        setLocalFirst,
        setLocalServerEnabled,
        setMongoIp
    } = useLocalServerStore();
    const { addNotification } = useNotificationStore();
    const { theme, toggleTheme } = useTheme();
    const { features } = useConfig();

    const getInitialMode = (): DbMode => {
        if (isTauriSqliteEnabled || isTauriEnvironment()) return 'tauri_sqlite';
        if (isSqliteLocalEnabled) return 'sqlite';
        if (isMongoLocalEnabled && databaseType === 'sqlite') return 'sqlite_local';
        if (isMongoLocalEnabled && databaseType === 'mongodb') return 'mongo';
        return 'cloud';
    };

    const [selectedDbMode, setSelectedDbMode] = useState<DbMode>(getInitialMode);
    const [localMongoIp, setLocalMongoIp] = useState(mongoIp || 'localhost');

    // Database Verification states
    const [isVerifying, setIsVerifying] = useState(false);
    const [verificationResult, setVerificationResult] = useState<{
        verified: boolean;
        message: string;
        branchCount: number;
        details?: string;
    } | null>(null);

    const handleSelectDbMode = (mode: DbMode) => {
        setSelectedDbMode(mode);
        setVerificationResult(null);
        setError(null);

        if (mode === 'cloud') {
            setTauriSqliteEnabled(false);
            setSqliteLocalEnabled(false);
            setMongoLocalEnabled(false);
            setLocalFirst(false);
            setLocalServerEnabled(false);
        } else if (mode === 'tauri_sqlite') {
            setTauriSqliteEnabled(true);
            setLocalFirst(true);
            setLocalServerEnabled(false);
        } else if (mode === 'sqlite') {
            setTauriSqliteEnabled(false);
            setSqliteLocalEnabled(true);
            setMongoLocalEnabled(false);
            setLocalFirst(true);
            setLocalServerEnabled(true);
        } else if (mode === 'sqlite_local') {
            setTauriSqliteEnabled(false);
            setSqliteLocalEnabled(false);
            setMongoLocalEnabled(true);
            setDatabaseType('sqlite');
            setLocalFirst(true);
            setLocalServerEnabled(true);
            if (localMongoIp) setMongoIp(localMongoIp);
        } else if (mode === 'mongo') {
            setTauriSqliteEnabled(false);
            setSqliteLocalEnabled(false);
            setMongoLocalEnabled(true);
            setDatabaseType('mongodb');
            setLocalFirst(true);
            setLocalServerEnabled(true);
            if (localMongoIp) setMongoIp(localMongoIp);
        }
    };

    const handleVerifyDatabase = async () => {
        setIsVerifying(true);
        setError(null);
        try {
            let branchCount = 0;
            let detailsText = '';

            if (selectedDbMode === 'cloud') {
                if (businessId) {
                    const bQuery = query(collection(db, 'branches'), where('businessId', '==', businessId));
                    const bSnap = await getDocs(bQuery);
                    branchCount = bSnap.size;
                } else {
                    branchCount = cloudBranches.length;
                }
                detailsText = `Direct Cloud Mode (Firestore) verified. Found ${branchCount} branch profile(s) online.`;
            } else if (selectedDbMode === 'sqlite' || selectedDbMode === 'tauri_sqlite') {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();
                try {
                    const rows = await sqliteService.query('SELECT id, data FROM branches');
                    branchCount = rows.length;
                    detailsText = `${selectedDbMode === 'tauri_sqlite' ? 'Tauri Desktop SQLite' : 'Local Embedded SQLite'} verified. Found ${branchCount} branch record(s) in local DB file.`;
                } catch (_e) {
                    branchCount = 0;
                    detailsText = `${selectedDbMode === 'tauri_sqlite' ? 'Tauri Desktop SQLite' : 'Local Embedded SQLite'} DB initialized (no local branch records stored yet).`;
                }
            } else if (selectedDbMode === 'sqlite_local' || selectedDbMode === 'mongo') {
                const targetIp = localMongoIp || mongoIp || 'localhost';
                const modeLabel = selectedDbMode === 'sqlite_local' ? 'SQLite Local Server' : 'MongoDB Local Server';
                try {
                    if (isTauriEnvironment() && selectedDbMode === 'mongo') {
                        const { mongoService } = await import('../services/mongoService');
                        await mongoService.connect(`mongodb://${targetIp}:27017`, 'hafizsons');
                        const branches = await mongoService.find('branches');
                        branchCount = branches.length;
                        detailsText = `Native Tauri MongoDB at ${targetIp}:27017 verified. Found ${branchCount} branch record(s).`;
                    } else {
                        const res = await axios.get(`http://${targetIp}:3001/api/branches`, { timeout: 3500 });
                        const branchesList = res.data?.data || res.data || [];
                        branchCount = Array.isArray(branchesList) ? branchesList.length : 0;
                        detailsText = `${modeLabel} at http://${targetIp}:3001 verified. Found ${branchCount} branch record(s).`;
                    }
                } catch (err: any) {
                    throw new Error(`Could not connect to ${modeLabel} at ${targetIp}. Ensure MongoDB service is running.`);
                }
            }

            const isOk = branchCount > 0 || selectedDbMode === 'cloud';
            setVerificationResult({
                verified: isOk,
                message: isOk
                    ? `Verification Passed: Database is ready with ${branchCount} branch profile(s). Redirecting...`
                    : `Verification Notice: Active DB mode (${selectedDbMode.toUpperCase()}) has 0 local branches. Click Sync Cloud Settings to sync.`,
                branchCount,
                details: detailsText
            });

            addNotification({
                title: isOk ? 'Verification Success 🎉' : 'Database Status Check ℹ️',
                message: isOk ? 'Opening application...' : detailsText,
                type: isOk ? 'success' : 'info'
            });

            if (isOk) {
                setTimeout(() => {
                    window.location.href = '/';
                }, 1000);
            }
        } catch (err: any) {
            setVerificationResult({
                verified: false,
                message: err.message || 'Verification failed. Could not connect to active database.',
                branchCount: 0,
                details: err.message
            });
            addNotification({
                title: 'Verification Failed ❌',
                message: err.message || 'Could not verify active database mode.',
                type: 'error'
            });
        } finally {
            setIsVerifying(false);
        }
    };

    // Setup Wizard Steps
    const [step, setStep] = useState<1 | 3>(1); // 1 = Review, 3 = Initializing progress

    // Cloud Data States
    const [isFetchingCloudData, setIsFetchingCloudData] = useState(true);
    const [cloudSettings, setCloudSettings] = useState<any>(null);
    const [cloudConfig, setCloudConfig] = useState<any>(null);
    const [cloudBranches, setCloudBranches] = useState<any[]>([]);
    const [cloudAdmins, setCloudAdmins] = useState<any[]>([]);

    // Preview brand states
    const [restaurantName, setRestaurantName] = useState('RESTAURANT PREVIEW');
    const [selectedColor, setSelectedColor] = useState('#d4af37'); // Default brand gold

    // Status states
    const [error, setError] = useState<string | null>(null);
    const [seedingIndex, setSeedingIndex] = useState(0);

    // Restore Database states
    const [restoreFile, setRestoreFile] = useState<File | null>(null);
    const [showRestoreConfirm, setShowRestoreConfirm] = useState(false);
    const [isRestoring, setIsRestoring] = useState(false);
    const restoreFileInputRef = useRef<HTMLInputElement | null>(null);

    // Restore Source Modal states
    const [showRestoreSourceModal, setShowRestoreSourceModal] = useState(false);
    const [cloudBackups, setCloudBackups] = useState<BackupRecord[]>([]);
    const [isLoadingCloudBackups, setIsLoadingCloudBackups] = useState(false);
    const [cloudRestoreInProgress, setCloudRestoreInProgress] = useState<string | null>(null);
    const [showCloudList, setShowCloudList] = useState(false);

    // Download (export) state
    const [isDownloading, setIsDownloading] = useState(false);

    // Clear database state
    const [showClearConfirm, setShowClearConfirm] = useState(false);
    const [isClearing, setIsClearing] = useState(false);

    const handleRestoreFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files.length > 0) {
            setRestoreFile(e.target.files[0]);
            setShowRestoreConfirm(true);
        }
    };

    const handleConfirmRestore = async () => {
        if (!restoreFile) return;
        setIsRestoring(true);
        try {
            // Persist user selected DB mode store state
            handleSelectDbMode(selectedDbMode);

            const isLocalServerMode = selectedDbMode === 'sqlite_local' || selectedDbMode === 'mongo';
            if (isLocalServerMode) {
                const targetIp = localMongoIp || mongoIp || 'localhost';
                const res = await fetch(`http://${targetIp}:3001/api/system/db/restore`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/octet-stream' },
                    body: restoreFile
                });
                if (!res.ok) {
                    const data = await res.json().catch(() => ({}));
                    throw new Error(data.error || 'Local server rejected the database restore.');
                }
            } else {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.restoreDatabase(restoreFile);
            }

            addNotification({
                title: 'Database Restored! 🎉',
                message: isLocalServerMode
                    ? `Database restored successfully on ${selectedDbMode === 'sqlite_local' ? 'SQLite' : 'MongoDB'} Local Server! Opening application...`
                    : 'Embedded SQLite database restored! Opening application...',
                type: 'success'
            });
            setTimeout(() => {
                window.location.href = '/';
            }, 2000);
        } catch (err: any) {
            setIsRestoring(false);
            setRestoreFile(null);
            if (restoreFileInputRef.current) {
                restoreFileInputRef.current.value = '';
            }
            addNotification({
                title: 'Restore Failed ❌',
                message: err.message || 'Could not restore database file.',
                type: 'error'
            });
        }
    };

    const handleDownloadDatabase = async () => {
        setIsDownloading(true);
        try {
            const isLocalServerMode = selectedDbMode === 'sqlite_local' || selectedDbMode === 'mongo';
            if (isLocalServerMode) {
                const targetIp = localMongoIp || mongoIp || 'localhost';
                const response = await fetch(`http://${targetIp}:3001/api/system/db/download`);
                if (!response.ok) throw new Error('Could not connect to local server for database download.');
                const blob = await response.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'flowsaas_pos_db.db';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
            } else {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.downloadDatabaseOnly();
            }
            addNotification({
                title: 'Backup Downloaded! 📥',
                message: 'Your database file has been downloaded successfully.',
                type: 'success'
            });
        } catch (err: any) {
            addNotification({
                title: 'Download Failed ❌',
                message: err.message || 'Could not download database file.',
                type: 'error'
            });
        } finally {
            setIsDownloading(false);
        }
    };

    const handleConfirmClearDatabase = async () => {
        setIsClearing(true);
        try {
            const isLocalServerMode = selectedDbMode === 'sqlite_local' || selectedDbMode === 'mongo';
            if (isLocalServerMode) {
                const targetIp = localMongoIp || mongoIp || 'localhost';
                const res = await fetch(`http://${targetIp}:3001/api/system/db/clear`, { method: 'POST' });
                if (!res.ok) throw new Error('Could not clear local server database.');
            } else {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.clearAllTables();
            }
            addNotification({
                title: 'Database Cleared! 🧹',
                message: 'All local data has been removed. Reloading...',
                type: 'success'
            });
            setTimeout(() => {
                window.location.reload();
            }, 1500);
        } catch (err: any) {
            addNotification({
                title: 'Clear Failed ❌',
                message: err.message || 'Could not clear the local database.',
                type: 'error'
            });
        } finally {
            setIsClearing(false);
            setShowClearConfirm(false);
        }
    };

    // Fetch cloud backups when the modal opens and feature is available
    useEffect(() => {
        if (showRestoreSourceModal && showCloudList && features?.cloudBackupStorage && businessId) {
            const fetchBackups = async () => {
                setIsLoadingCloudBackups(true);
                try {
                    const backups = await listCloudBackups(businessId);
                    setCloudBackups(backups);
                } catch (err) {
                    console.error('Failed to fetch cloud backups:', err);
                    setCloudBackups([]);
                } finally {
                    setIsLoadingCloudBackups(false);
                }
            };
            fetchBackups();
        }
    }, [showRestoreSourceModal, showCloudList, features?.cloudBackupStorage, businessId]);

    const handleCloudRestore = async (record: BackupRecord) => {
        setCloudRestoreInProgress(record.id);
        try {
            // Persist user selected DB mode store state
            handleSelectDbMode(selectedDbMode);

            const isLocalServerMode = selectedDbMode === 'sqlite_local' || selectedDbMode === 'mongo';
            const targetIp = localMongoIp || mongoIp || 'localhost';

            await restoreFromCloudBackup(record, {
                isLocalServer: isLocalServerMode,
                localServerIp: targetIp
            });

            addNotification({
                title: 'Database Restored! 🎉',
                message: isLocalServerMode
                    ? `Restored from cloud backup to ${selectedDbMode === 'sqlite_local' ? 'SQLite' : 'MongoDB'} Local Server. Opening application...`
                    : 'Restored from cloud backup to Embedded SQLite. Opening application...',
                type: 'success'
            });
            setTimeout(() => {
                window.location.href = '/';
            }, 2000);
        } catch (err: any) {
            setCloudRestoreInProgress(null);
            addNotification({
                title: 'Cloud Restore Failed ❌',
                message: err.message || 'Could not restore from cloud backup.',
                type: 'error'
            });
        }
    };

    const seedingSteps = [
        "Checking cloud configurations...",
        "Syncing client configurations...",
        "Syncing restaurant settings...",
        "Syncing branch profiles...",
        "Finishing setup..."
    ];

    // Helper to change local CSS properties dynamically
    useEffect(() => {
        document.documentElement.style.setProperty('--brand-primary-onboard', selectedColor);
    }, [selectedColor]);

    // Fetch cloud configurations automatically on mount
    useEffect(() => {
        const fetchCloudData = async () => {
            if (!businessId) {
                setIsFetchingCloudData(false);
                setError('System Error: Business ID is missing in your account session.');
                return;
            }

            setIsFetchingCloudData(true);
            setError(null);

            try {
                // 1. Fetch Restaurant Settings
                const settingsQuery = query(
                    collection(db, 'restaurantSettings'),
                    where('businessId', '==', businessId),
                    limit(1)
                );
                const settingsSnap = await getDocs(settingsQuery);
                let settingsDocData: any = null;
                if (!settingsSnap.empty) {
                    const docSnap = settingsSnap.docs[0];
                    settingsDocData = { id: docSnap.id, ...docSnap.data() };
                    setCloudSettings(settingsDocData);
                }

                // 2. Fetch Client Config
                const configQuery = query(
                    collection(db, 'clientConfigs'),
                    where('businessId', '==', businessId),
                    limit(1)
                );
                const configSnap = await getDocs(configQuery);
                let configDocData: any = null;
                if (!configSnap.empty) {
                    const docSnap = configSnap.docs[0];
                    configDocData = { id: docSnap.id, ...docSnap.data() };
                    setCloudConfig(configDocData);
                }

                // 3. Fetch Branches
                const branchesQuery = query(
                    collection(db, 'branches'),
                    where('businessId', '==', businessId)
                );
                const branchesSnap = await getDocs(branchesQuery);
                const branchesList = branchesSnap.docs.map(docSnap => ({
                    id: docSnap.id,
                    ...docSnap.data()
                }));
                setCloudBranches(branchesList);

                // 4. Fetch Admins
                const adminsQuery = query(
                    collection(db, 'admins'),
                    where('businessId', '==', businessId)
                );
                const adminsSnap = await getDocs(adminsQuery);
                const adminsList = adminsSnap.docs.map(docSnap => ({
                    id: docSnap.id,
                    ...docSnap.data()
                }));
                setCloudAdmins(adminsList);

                // Set preview values if retrieved
                if (settingsDocData) {
                    setRestaurantName(settingsDocData.restaurantName || 'RESTAURANT PREVIEW');
                } else if (configDocData?.branding?.restaurantName) {
                    setRestaurantName(configDocData.branding.restaurantName);
                }

                if (configDocData?.branding?.primaryColor) {
                    setSelectedColor(configDocData.branding.primaryColor);
                }

                // Check if basic configurations exist
                if (!settingsDocData && !configDocData) {
                    setError('No active restaurant setup was found in Cloud for your Business ID. Please complete setup in Cloud first.');
                }
            } catch (err: any) {
                console.error('Failed to fetch cloud onboarding data:', err);
                setError(err.message || 'Failed to fetch cloud config settings. Please check internet connection.');
            } finally {
                setIsFetchingCloudData(false);
            }
        };

        fetchCloudData();
    }, [businessId]);

    const handleOnboard = async () => {
        if (!businessId) {
            setError('System Error: businessId is missing in your account session.');
            return;
        }

        setStep(3);
        setError(null);

        // Simulation timings to show progression beautifully
        const runProgressSim = (index: number) => {
            return new Promise<void>((resolve) => {
                setTimeout(() => {
                    setSeedingIndex(index);
                    resolve();
                }, 600);
            });
        };

        try {
            await runProgressSim(0);

            // Update local server store state to persist choices
            handleSelectDbMode(selectedDbMode);

            if (selectedDbMode === 'sqlite' || selectedDbMode === 'tauri_sqlite') {
                // --- Embedded / Tauri SQLite Onboarding ---
                await runProgressSim(1);
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();
                const nowIso = new Date().toISOString();

                // 1. Sync clientConfig
                await runProgressSim(2);
                if (cloudConfig) {
                    const configData = {
                        ...cloudConfig,
                        updatedAt: nowIso
                    };
                    await sqliteService.run(
                        'INSERT INTO clientconfigs (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [cloudConfig.id, JSON.stringify(configData), nowIso, 'synced']
                    );
                }

                // 2. Sync restaurantSettings
                await runProgressSim(3);
                if (cloudSettings) {
                    const docId = businessId || 'default';
                    const settingsData = {
                        ...cloudSettings,
                        id: docId,
                        updatedAt: nowIso
                    };
                    await sqliteService.run(
                        'INSERT INTO restaurantsettings (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [docId, JSON.stringify(settingsData), nowIso, 'synced']
                    );
                }

                // 3. Sync branches
                await runProgressSim(4);
                if (cloudBranches && cloudBranches.length > 0) {
                    for (const branch of cloudBranches) {
                        const branchData = {
                            ...branch,
                            updatedAt: nowIso
                        };
                        await sqliteService.run(
                            'INSERT INTO branches (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                            [branch.id, JSON.stringify(branchData), nowIso, 'synced']
                        );
                    }
                }

                // 4. Sync admins
                if (cloudAdmins && cloudAdmins.length > 0) {
                    for (const admin of cloudAdmins) {
                        const adminData = {
                            ...admin,
                            updatedAt: nowIso
                        };
                        await sqliteService.run(
                            'INSERT INTO admins (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                            [admin.id, JSON.stringify(adminData), nowIso, 'synced']
                        );
                    }
                }

            } else if (selectedDbMode === 'mongo' || selectedDbMode === 'sqlite_local') {
                // --- Local Server / Native Tauri MongoDB Onboarding ---
                await runProgressSim(1);
                const targetIp = localMongoIp || mongoIp || 'localhost';

                if (isTauriEnvironment() && selectedDbMode === 'mongo') {
                    const { mongoService } = await import('../services/mongoService');
                    await mongoService.connect(`mongodb://${targetIp}:27017`, 'hafizsons');

                    // 1. Sync clientConfig
                    await runProgressSim(2);
                    if (cloudConfig) {
                        await mongoService.updateOne('clientconfigs', { id: cloudConfig.id }, cloudConfig, true);
                    }

                    // 2. Sync restaurantSettings
                    await runProgressSim(3);
                    if (cloudSettings) {
                        const docId = businessId || 'default';
                        const settingsData = { ...cloudSettings, id: docId };
                        await mongoService.updateOne('restaurantsettings', { id: docId }, settingsData, true);
                    }

                    // 3. Sync branches
                    await runProgressSim(4);
                    if (cloudBranches && cloudBranches.length > 0) {
                        for (const branch of cloudBranches) {
                            await mongoService.updateOne('branches', { id: branch.id }, branch, true);
                        }
                    }

                    // 4. Sync admins
                    if (cloudAdmins && cloudAdmins.length > 0) {
                        for (const admin of cloudAdmins) {
                            await mongoService.updateOne('admins', { id: admin.id }, admin, true);
                        }
                    }
                } else {
                    // 1. Sync clientConfig
                    await runProgressSim(2);
                    if (cloudConfig) {
                        await axios.post(`http://${targetIp}:3001/api/sync/client_configs`, {
                            configs: [cloudConfig]
                        }).catch(() => {});
                    }

                    // 2. Sync restaurantSettings
                    await runProgressSim(3);
                    if (cloudSettings) {
                        const docId = businessId || 'default';
                        const settingsToSend = {
                            ...cloudSettings,
                            id: docId
                        };
                        await axios.post(`http://${targetIp}:3001/api/sync/restaurant_settings`, {
                            settings: [settingsToSend]
                        }).catch(() => {});
                    }

                    // 3. Sync branches
                    await runProgressSim(4);
                    if (cloudBranches && cloudBranches.length > 0) {
                        await axios.post(`http://${targetIp}:3001/api/sync/branches`, {
                            branches: cloudBranches
                        }).catch(() => {});
                    }

                    // 4. Sync admins
                    if (cloudAdmins && cloudAdmins.length > 0) {
                        await axios.post(`http://${targetIp}:3001/api/sync/admins`, {
                            admins: cloudAdmins
                        }).catch(e => console.warn("Failed to sync admins to local server:", e));
                    }
                }

            } else {
                // --- Cloud (Firestore) Onboarding ---
                // (Already pre-configured on cloud, nothing to copy)
                await runProgressSim(1);
                await runProgressSim(2);
                await runProgressSim(4);
            }

            addNotification({
                title: 'Setup Done! 🎉',
                message: 'Opening application...',
                type: 'success'
            });

            setTimeout(() => {
                window.location.href = '/';
            }, 1000);

        } catch (err: any) {
            console.error("Onboarding setup failed:", err);
            setError(err.message || 'Setup failed. Please check network connectivity or try again.');
            setStep(1); // Fallback to review step
        }
    };

    return (
        <div className="min-h-screen w-full flex items-center justify-center bg-slate-50 dark:bg-[#050505] p-4 lg:p-10 relative overflow-hidden font-sans selection:bg-primary/30">
            
            {/* Theme Toggle & Logout Buttons */}
            <div className="fixed top-6 right-6 z-50 flex items-center gap-3">
                <button
                    type="button"
                    onClick={async () => {
                        try {
                            await auth.signOut();
                            addNotification({
                                title: 'Logged Out 👋',
                                message: 'You have been signed out successfully.',
                                type: 'info'
                            });
                        } catch (err: any) {
                            console.error('Logout failed:', err);
                        }
                    }}
                    className="px-4 py-2.5 rounded-full bg-white dark:bg-[#121214] border border-slate-200 dark:border-neutral-800 hover:bg-red-50 dark:hover:bg-red-950/20 hover:border-red-200 dark:hover:border-red-900/50 hover:text-red-600 dark:hover:text-red-400 text-slate-700 dark:text-neutral-300 transition-all cursor-pointer shadow-lg active:scale-95 flex items-center gap-2 font-bold text-xs uppercase tracking-wider backdrop-blur-md"
                    title="Log Out"
                >
                    <LogOut size={14} />
                    <span>Logout</span>
                </button>

                <button
                    type="button"
                    onClick={toggleTheme}
                    className="p-3 rounded-full bg-white dark:bg-[#121214] border border-slate-200 dark:border-neutral-800 hover:bg-slate-100 dark:hover:bg-neutral-800 transition-all cursor-pointer shadow-lg active:scale-95 text-slate-900 dark:text-white flex items-center justify-center backdrop-blur-md"
                    title={theme === 'dark' ? "Switch to Light Mode" : "Switch to Dark Mode"}
                >
                    {theme === 'dark' ? <Sun size={18} className="text-yellow-500" /> : <Moon size={18} className="text-slate-700" />}
                </button>
            </div>

            {/* Grid Pattern Background */}
            <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(0,0,0,0.03)_1px,transparent_1px),linear-gradient(to_bottom,rgba(0,0,0,0.03)_1px,transparent_1px)] dark:bg-[linear-gradient(to_right,rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:3rem_3rem] pointer-events-none"></div>
            
            {/* Dynamic Interactive Glow Blobs */}
            <div 
                className="fixed size-[500px] rounded-full blur-[140px] pointer-events-none transition-all duration-1000 top-[-10%] left-[-10%] dark:mix-blend-screen mix-blend-normal dark:opacity-30 opacity-15"
                style={{ backgroundColor: selectedColor }}
            />
            <div 
                className="fixed size-[400px] rounded-full blur-[140px] pointer-events-none transition-all duration-1000 bottom-[-10%] right-[-10%] dark:mix-blend-screen mix-blend-normal dark:opacity-20 opacity-12"
                style={{ backgroundColor: selectedColor }}
            />

            <div className="w-full max-w-5xl bg-white dark:bg-[#121214] border border-slate-200 dark:border-neutral-800 rounded-[2.5rem] shadow-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[600px] relative z-10 animate-in fade-in zoom-in-98 duration-500">
                
                {/* Left Side: Brand Panel */}
                <div className="lg:col-span-5 bg-gradient-to-br dark:from-[#0c0c0c] dark:to-[#161616] from-slate-100 to-slate-50 p-8 md:p-12 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-neutral-800/60 flex flex-col justify-between relative overflow-hidden text-slate-500 dark:text-neutral-400">
                    {/* Glow element */}
                    <div 
                        className="absolute -top-10 -left-10 size-40 rounded-full blur-[50px] dark:opacity-10 opacity-25 transition-all duration-500"
                        style={{ backgroundColor: selectedColor }}
                    />
                    
                    {/* Header Logo & Subtitle */}
                    <div className="space-y-6 relative z-10">
                        <div 
                            className="size-12 rounded-2xl flex items-center justify-center border transition-all duration-500 shadow-lg"
                            style={{ 
                                borderColor: `${selectedColor}40`,
                                backgroundColor: `${selectedColor}10`,
                                boxShadow: `0 0 20px ${selectedColor}15`
                            }}
                        >
                            <Sparkles className="transition-all duration-500" style={{ color: selectedColor }} size={24} />
                        </div>
                        
                        <div className="space-y-2">
                            <h2 className="text-sm font-black uppercase tracking-[0.2em]" style={{ color: selectedColor }}>POS Setup</h2>
                            <h1 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight uppercase leading-tight">
                                Welcome to <br />Your POS Setup
                            </h1>
                            <p className="text-xs text-slate-500 dark:text-neutral-400 font-medium leading-relaxed max-w-sm pt-1">
                                Synchronize your pre-configured cloud settings, colors, and branches to your local device database.
                            </p>
                        </div>
                    </div>

                    {/* Active Screen Mockup / Realtime Theme Preview */}
                    <div className="my-8 relative group">
                        <div className="absolute inset-0 bg-gradient-to-tr from-black/40 to-transparent rounded-2xl pointer-events-none"></div>
                        <div className="bg-white dark:bg-[#18181b] border border-slate-200 dark:border-neutral-800 rounded-2xl p-4 space-y-3 font-mono text-[9px] text-slate-500 dark:text-neutral-400 relative z-10">
                            <div className="flex items-center justify-between border-b border-slate-200 dark:border-neutral-800 pb-2">
                                <span className="font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-1.5">
                                    <span className="size-2 rounded-full" style={{ backgroundColor: selectedColor }} />
                                    {restaurantName || 'RESTAURANT PREVIEW'}
                                </span>
                                <span className="text-[8px] font-black uppercase px-1.5 py-0.5 rounded border border-slate-200 dark:border-neutral-800 bg-slate-100 dark:bg-neutral-800 text-slate-500 dark:text-neutral-400">Demo UI</span>
                            </div>
                            <div className="space-y-1.5">
                                <div className="h-4 bg-slate-50 dark:bg-neutral-800/40 rounded flex items-center px-2 justify-between">
                                    <span>Main Counter IP</span>
                                    <span className="font-black text-slate-900 dark:text-white">192.168.100.15</span>
                                </div>
                                <div className="h-4 bg-slate-50 dark:bg-neutral-800/40 rounded flex items-center px-2 justify-between">
                                    <span>Cloud Branches</span>
                                    <span className="font-black text-slate-900 dark:text-white">{cloudBranches.length} Profiles</span>
                                </div>
                                <div className="h-4 bg-slate-50 dark:bg-neutral-800/40 rounded flex items-center px-2 justify-between">
                                    <span>System Database</span>
                                     <span className="text-slate-900 dark:text-white uppercase font-bold text-[8px]" style={{ color: selectedColor }}>
                                         {selectedDbMode === 'tauri_sqlite' ? 'Tauri SQLite (Desktop)' : (selectedDbMode === 'sqlite' ? 'SQLite (Embedded)' : (databaseType === 'sqlite' ? 'SQLite (Local Server)' : 'MongoDB'))}
                                     </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Step progress indicators */}
                    <div className="space-y-3 relative z-10">
                        <div className="flex items-center gap-2">
                            <div className={`size-6 rounded-full flex items-center justify-center font-bold text-[10px] transition-all ${
                                step === 1 ? 'bg-slate-900 text-white dark:bg-white dark:text-black font-black' : 'border border-slate-200 dark:border-neutral-800 text-slate-400 dark:text-neutral-500'
                            }`}>
                                1
                            </div>
                            <span className={`text-[10px] uppercase font-black tracking-widest ${step === 1 ? 'text-slate-900 dark:text-white' : 'text-slate-400 dark:text-neutral-500'}`}>Review Settings</span>
                        </div>
                        <div className="h-6 w-[1px] bg-slate-200 dark:bg-neutral-800 ml-3"></div>
                        <div className="flex items-center gap-2">
                            <div className={`size-6 rounded-full flex items-center justify-center font-bold text-[10px] transition-all ${
                                step === 3 ? 'bg-slate-900 text-white dark:bg-white dark:text-black font-black' : 'border border-slate-200 dark:border-neutral-800 text-slate-400 dark:text-neutral-500'
                            }`}>
                                2
                            </div>
                            <span className={`text-[10px] uppercase font-black tracking-widest ${step === 3 ? 'text-slate-900 dark:text-white' : 'text-slate-400 dark:text-neutral-500'}`}>Database Syncing</span>
                        </div>
                    </div>
                </div>

                {/* Right Side: Setup Wizard Form */}
                <div className="lg:col-span-7 p-8 md:p-12 flex flex-col justify-center">
                    
                    {/* Error Banner */}
                    {error && (
                        <div className="mb-6 p-4 bg-red-500/10 border border-red-500/30 rounded-2xl flex items-center gap-3 animate-in slide-in-from-top-2">
                            <ShieldAlert className="text-red-500 shrink-0" size={18} />
                            <p className="text-red-400 text-xs font-bold uppercase tracking-wider leading-relaxed">{error}</p>
                        </div>
                    )}

                    {isFetchingCloudData ? (
                        <div className="space-y-6 text-center animate-in fade-in duration-300 py-12">
                            <div className="flex justify-center">
                                <Loader2 className="animate-spin text-slate-900 dark:text-white size-10" />
                            </div>
                            <div>
                                <h2 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-widest">Connecting to Cloud...</h2>
                                <p className="text-[10px] text-slate-500 dark:text-neutral-400 font-bold uppercase tracking-wider mt-1">Retrieving brand configurations...</p>
                            </div>
                        </div>
                    ) : (
                        <>
                            {step === 1 && (
                                <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
                                    <div>
                                        <h3 className="text-xs font-black uppercase tracking-[0.2em]" style={{ color: selectedColor }}>Account Sync</h3>
                                        <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight uppercase mt-1">Verify & Select Database</h2>
                                        <p className="text-xs text-slate-500 dark:text-neutral-400 font-semibold mt-1">Configure your local database mode, verify setup status, and sync cloud configurations.</p>
                                    </div>

                                    {/* Database Mode Selection */}
                                    <div className="space-y-3">
                                        <div className="flex items-center justify-between">
                                            <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-neutral-500">
                                                Select Active Database Protocol
                                            </label>
                                            <span className="text-[9px] font-bold text-slate-500 dark:text-neutral-400 uppercase font-mono">
                                                Active: <span className="text-primary font-black">{selectedDbMode.toUpperCase()}</span>
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                                            {/* 0. Tauri Desktop SQLite */}
                                            <button
                                                type="button"
                                                onClick={() => handleSelectDbMode('tauri_sqlite')}
                                                className={`p-3.5 rounded-2xl border transition-all flex flex-col items-center justify-center gap-2 cursor-pointer active:scale-95 select-none text-center relative ${
                                                    selectedDbMode === 'tauri_sqlite'
                                                        ? 'bg-slate-50 dark:bg-neutral-900/80 text-slate-900 dark:text-white font-black'
                                                        : 'border-slate-200 dark:border-neutral-800 hover:border-slate-300 dark:hover:border-neutral-700 bg-white dark:bg-neutral-900/40 text-slate-600 dark:text-neutral-400 font-bold'
                                                }`}
                                                style={selectedDbMode === 'tauri_sqlite' ? { borderColor: selectedColor, backgroundColor: `${selectedColor}15` } : { borderColor: 'transparent' }}
                                            >
                                                {isTauriEnvironment() && (
                                                    <span className="absolute -top-2 right-1 text-[7px] font-black uppercase px-1.5 py-0.5 rounded-full bg-emerald-500 text-black shadow-sm">
                                                        Desktop
                                                    </span>
                                                )}
                                                <HardDrive 
                                                    size={18} 
                                                    style={{ color: selectedDbMode === 'tauri_sqlite' ? selectedColor : undefined }} 
                                                />
                                                <span className="text-[9px] uppercase tracking-wider leading-tight">Tauri SQLite</span>
                                            </button>

                                            {/* 1. Cloud / Online Direct */}
                                            <button
                                                type="button"
                                                onClick={() => handleSelectDbMode('cloud')}
                                                className={`p-3.5 rounded-2xl border transition-all flex flex-col items-center justify-center gap-2 cursor-pointer active:scale-95 select-none text-center ${
                                                    selectedDbMode === 'cloud'
                                                        ? 'bg-slate-50 dark:bg-neutral-900/80 text-slate-900 dark:text-white font-black'
                                                        : 'border-slate-200 dark:border-neutral-800 hover:border-slate-300 dark:hover:border-neutral-700 bg-white dark:bg-neutral-900/40 text-slate-600 dark:text-neutral-400 font-bold'
                                                }`}
                                                style={selectedDbMode === 'cloud' ? { borderColor: selectedColor, backgroundColor: `${selectedColor}15` } : { borderColor: 'transparent' }}
                                            >
                                                <Cloud 
                                                    size={18} 
                                                    style={{ color: selectedDbMode === 'cloud' ? selectedColor : undefined }} 
                                                />
                                                <span className="text-[9px] uppercase tracking-wider leading-tight">Cloud Direct</span>
                                            </button>

                                            {/* 2. SQLite Embedded */}
                                            {features?.sqliteProtocolAllowed !== false && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleSelectDbMode('sqlite')}
                                                    className={`p-3.5 rounded-2xl border transition-all flex flex-col items-center justify-center gap-2 cursor-pointer active:scale-95 select-none text-center ${
                                                        selectedDbMode === 'sqlite'
                                                            ? 'bg-slate-50 dark:bg-neutral-900/80 text-slate-900 dark:text-white font-black'
                                                            : 'border-slate-200 dark:border-neutral-800 hover:border-slate-300 dark:hover:border-neutral-700 bg-white dark:bg-neutral-900/40 text-slate-600 dark:text-neutral-400 font-bold'
                                                    }`}
                                                    style={selectedDbMode === 'sqlite' ? { borderColor: selectedColor, backgroundColor: `${selectedColor}15` } : { borderColor: 'transparent' }}
                                                >
                                                    <HardDrive 
                                                        size={18} 
                                                        style={{ color: selectedDbMode === 'sqlite' ? selectedColor : undefined }} 
                                                    />
                                                    <span className="text-[10px] uppercase tracking-wider leading-tight">SQLite Embedded</span>
                                                </button>
                                            )}

                                            {/* 3. SQLite Local Server */}
                                            {features?.sqliteProtocolAllowed !== false && features?.localServer !== false && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleSelectDbMode('sqlite_local')}
                                                    className={`p-3.5 rounded-2xl border transition-all flex flex-col items-center justify-center gap-2 cursor-pointer active:scale-95 select-none text-center ${
                                                        selectedDbMode === 'sqlite_local'
                                                            ? 'bg-slate-50 dark:bg-neutral-900/80 text-slate-900 dark:text-white font-black'
                                                            : 'border-slate-200 dark:border-neutral-800 hover:border-slate-300 dark:hover:border-neutral-700 bg-white dark:bg-neutral-900/40 text-slate-600 dark:text-neutral-400 font-bold'
                                                    }`}
                                                    style={selectedDbMode === 'sqlite_local' ? { borderColor: selectedColor, backgroundColor: `${selectedColor}15` } : { borderColor: 'transparent' }}
                                                >
                                                    <Server 
                                                        size={18} 
                                                        style={{ color: selectedDbMode === 'sqlite_local' ? selectedColor : undefined }} 
                                                    />
                                                    <span className="text-[10px] uppercase tracking-wider leading-tight">SQLite Local Server</span>
                                                </button>
                                            )}

                                            {/* 4. MongoDB Local Server */}
                                            {features?.mongoProtocolAllowed !== false && features?.localServer !== false && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleSelectDbMode('mongo')}
                                                    className={`p-3.5 rounded-2xl border transition-all flex flex-col items-center justify-center gap-2 cursor-pointer active:scale-95 select-none text-center ${
                                                        selectedDbMode === 'mongo'
                                                            ? 'bg-slate-50 dark:bg-neutral-900/80 text-slate-900 dark:text-white font-black'
                                                            : 'border-slate-200 dark:border-neutral-800 hover:border-slate-300 dark:hover:border-neutral-700 bg-white dark:bg-neutral-900/40 text-slate-600 dark:text-neutral-400 font-bold'
                                                    }`}
                                                    style={selectedDbMode === 'mongo' ? { borderColor: selectedColor, backgroundColor: `${selectedColor}15` } : { borderColor: 'transparent' }}
                                                >
                                                    <DatabaseBackup 
                                                        size={18} 
                                                        style={{ color: selectedDbMode === 'mongo' ? selectedColor : undefined }} 
                                                    />
                                                    <span className="text-[10px] uppercase tracking-wider leading-tight">MongoDB Mode</span>
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {/* Local Server IP input if server mode selected */}
                                    {(selectedDbMode === 'mongo' || selectedDbMode === 'sqlite_local') && (
                                        <div className="p-4 bg-slate-50 dark:bg-neutral-900/60 border border-slate-200 dark:border-neutral-800 rounded-2xl space-y-2 animate-in fade-in slide-in-from-top-2 duration-200">
                                            <div className="flex items-center justify-between">
                                                <label className="text-[9px] font-black uppercase tracking-wider text-slate-500 dark:text-neutral-400">
                                                    {selectedDbMode === 'sqlite_local' ? 'SQLite Local Server IP / Host' : 'MongoDB Local Server IP / Host'}
                                                </label>
                                                <span className="text-[8px] font-bold text-amber-500 uppercase">
                                                    Required for local client sync
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <input
                                                    type="text"
                                                    value={localMongoIp}
                                                    onChange={(e) => {
                                                        setLocalMongoIp(e.target.value);
                                                        setMongoIp(e.target.value);
                                                    }}
                                                    placeholder="localhost or 192.168.x.x"
                                                    className="w-full bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 dark:text-white focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary"
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {/* DB Verification Section */}
                                    <div className="p-5 bg-slate-50 dark:bg-neutral-900/60 border border-slate-200 dark:border-neutral-800 rounded-3xl space-y-4">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">Database Verification</h4>
                                                <p className="text-[9px] text-slate-500 dark:text-neutral-400 font-medium">Verify if active database contains valid configuration & branch records.</p>
                                            </div>
                                            <button
                                                type="button"
                                                disabled={isVerifying}
                                                onClick={handleVerifyDatabase}
                                                className="px-5 py-2.5 bg-white dark:bg-neutral-800 hover:bg-slate-100 dark:hover:bg-neutral-700 border border-slate-200 dark:border-neutral-700 text-slate-900 dark:text-white font-black text-[10px] uppercase tracking-wider rounded-xl transition-all shadow-sm active:scale-95 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                                            >
                                                {isVerifying ? (
                                                    <Loader2 size={14} className="animate-spin" />
                                                ) : (
                                                    <CheckCircle2 size={14} className="text-emerald-500" />
                                                )}
                                                {isVerifying ? 'Verifying...' : 'Verify'}
                                            </button>
                                        </div>

                                        {verificationResult && (
                                            <div className={`p-3.5 rounded-2xl border text-xs font-bold transition-all animate-in fade-in slide-in-from-top-1 ${
                                                verificationResult.verified
                                                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                                                    : 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400'
                                            }`}>
                                                <div className="flex items-start gap-2.5">
                                                    {verificationResult.verified ? (
                                                        <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-emerald-500" />
                                                    ) : (
                                                        <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-500" />
                                                    )}
                                                    <div className="space-y-0.5">
                                                        <p className="font-black uppercase tracking-tight">{verificationResult.message}</p>
                                                        {verificationResult.details && (
                                                            <p className="text-[10px] font-normal opacity-85 font-mono">{verificationResult.details}</p>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* Summary Card */}
                                    <div className="p-6 bg-slate-50 dark:bg-neutral-900/60 border border-slate-200 dark:border-neutral-800 rounded-3xl space-y-4">
                                        <div className="flex items-center justify-between border-b border-slate-200 dark:border-neutral-800/60 pb-3">
                                            <span className="text-[10px] font-bold text-slate-500 dark:text-neutral-400 uppercase tracking-widest">Business ID</span>
                                            <span className="text-xs font-bold text-slate-900 dark:text-white font-mono">{businessId}</span>
                                        </div>
                                        <div className="flex items-center justify-between border-b border-slate-200 dark:border-neutral-800/60 pb-3">
                                            <span className="text-[10px] font-bold text-slate-500 dark:text-neutral-400 uppercase tracking-widest">Brand / Restaurant Name</span>
                                            <span className="text-xs font-black text-slate-900 dark:text-white">{restaurantName}</span>
                                        </div>
                                        <div className="flex items-center justify-between border-b border-slate-200 dark:border-neutral-800/60 pb-3">
                                            <span className="text-[10px] font-bold text-slate-500 dark:text-neutral-400 uppercase tracking-widest">Brand Accent Theme</span>
                                            <div className="flex items-center gap-2">
                                                <span className="size-4 rounded-full border border-black/20" style={{ backgroundColor: selectedColor }} />
                                                <span className="text-xs font-mono font-bold text-slate-900 dark:text-white uppercase">{selectedColor}</span>
                                            </div>
                                        </div>
                                        <div className="flex items-center justify-between">
                                            <span className="text-[10px] font-bold text-slate-500 dark:text-neutral-400 uppercase tracking-widest">Cloud Branch Profiles Found</span>
                                            <span className="text-xs font-black text-slate-900 dark:text-white">{cloudBranches.length} Branches</span>
                                        </div>
                                        {cloudBranches.length > 0 && (
                                            <div className="pt-2 text-left bg-slate-100/50 dark:bg-neutral-950/40 p-3 rounded-2xl border border-slate-200/50 dark:border-neutral-800/50">
                                                <p className="text-[8px] font-black uppercase text-slate-400 dark:text-neutral-500 tracking-widest mb-1.5">Branches List</p>
                                                <div className="flex flex-wrap gap-1.5 justify-start">
                                                    {cloudBranches.map(b => (
                                                        <span key={b.id} className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-lg bg-white dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-slate-700 dark:text-neutral-300">
                                                            {b.name}
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* Action Buttons Container - ALWAYS Visible */}
                                    <div className="flex flex-col gap-3 mt-6">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setError(null);
                                                handleOnboard();
                                            }}
                                            style={{ backgroundColor: selectedColor }}
                                            className="w-full text-black font-black py-4 rounded-2xl shadow-lg hover:shadow-xl transition-all transform hover:-translate-y-0.5 active:scale-98 flex items-center justify-center gap-2 cursor-pointer text-xs uppercase tracking-widest"
                                        >
                                            {selectedDbMode === 'cloud' ? 'Complete Setup & Open App' : 'Sync Cloud Settings to Local'}
                                            <ArrowRight size={14} />
                                        </button>

                                        {isDeveloper && (
                                            <button
                                                type="button"
                                                onClick={() => navigate('/', { replace: true })}
                                                className="w-full py-3.5 rounded-2xl border-2 border-dashed border-amber-500/40 bg-amber-500/5 hover:bg-amber-500/10 hover:border-amber-500/60 text-amber-600 dark:text-amber-400 font-black text-xs uppercase tracking-widest transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98"
                                            >
                                                <SkipForward size={14} />
                                                Skip Onboarding (Developer)
                                            </button>
                                        )}
                                    </div>

                                    <div className="relative flex py-2 items-center">
                                        <div className="flex-grow border-t border-slate-200 dark:border-neutral-800"></div>
                                        <span className="flex-shrink mx-4 text-[9px] text-slate-400 dark:text-neutral-500 uppercase font-bold tracking-widest">Or</span>
                                        <div className="flex-grow border-t border-slate-200 dark:border-neutral-800"></div>
                                    </div>

                                    <div className="bg-slate-50 dark:bg-[#121214] border border-slate-200 dark:border-neutral-800 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                                        <div className="text-left space-y-1">
                                            <h4 className="text-[10px] font-bold text-slate-900 dark:text-white uppercase tracking-wider">Backup & Restore</h4>
                                            <p className="text-[9px] text-slate-500 dark:text-neutral-400">Download your local database or restore from a backup.</p>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            <button
                                                type="button"
                                                disabled={isDownloading}
                                                onClick={handleDownloadDatabase}
                                                className="px-4 py-2 bg-white dark:bg-neutral-900 hover:bg-slate-100 dark:hover:bg-neutral-800 text-slate-900 dark:text-white font-bold rounded-xl text-[10px] uppercase tracking-wider border border-slate-200 dark:border-neutral-800 transition-all flex items-center gap-1.5 active:scale-95 cursor-pointer disabled:opacity-50"
                                            >
                                                {isDownloading ? (
                                                    <><Loader2 size={12} className="animate-spin" /> Downloading...</>
                                                ) : (
                                                    <><Download size={12} /> Download</>
                                                )}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setShowRestoreSourceModal(true);
                                                    setShowCloudList(false);
                                                }}
                                                className="px-4 py-2 bg-white dark:bg-neutral-900 hover:bg-slate-100 dark:hover:bg-neutral-800 text-slate-900 dark:text-white font-bold rounded-xl text-[10px] uppercase tracking-wider border border-slate-200 dark:border-neutral-800 transition-all flex items-center gap-1.5 active:scale-95 cursor-pointer"
                                            >
                                                <DatabaseBackup size={12} />
                                                Restore
                                            </button>
                                            <button
                                                type="button"
                                                disabled={isClearing}
                                                onClick={() => setShowClearConfirm(true)}
                                                className="px-4 py-2 bg-red-50 dark:bg-red-950/20 hover:bg-red-100 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 font-bold rounded-xl text-[10px] uppercase tracking-wider border border-red-200 dark:border-red-900/50 transition-all flex items-center gap-1.5 active:scale-95 cursor-pointer disabled:opacity-50"
                                            >
                                                {isClearing ? (
                                                    <><Loader2 size={12} className="animate-spin" /> Clearing...</>
                                                ) : (
                                                    <><Trash2 size={12} /> Clear</>
                                                )}
                                            </button>
                                        </div>
                                        <input
                                            type="file"
                                            ref={restoreFileInputRef}
                                            onChange={handleRestoreFileChange}
                                            accept=".db"
                                            className="hidden"
                                        />
                                    </div>
                                </div>
                            )}
                        </>
                    )}


                    {step === 3 && (
                        <div className="space-y-6 text-center animate-in zoom-in-95 duration-300 py-8">
                            <div className="flex justify-center">
                                <div 
                                    className="p-4 rounded-3xl border animate-bounce flex items-center justify-center"
                                    style={{
                                        borderColor: `${selectedColor}30`,
                                        backgroundColor: `${selectedColor}10`,
                                        boxShadow: `0 0 30px ${selectedColor}20`
                                    }}
                                >
                                    <Loader2 className="animate-spin" size={32} style={{ color: selectedColor }} />
                                </div>
                            </div>
                            
                            <div>
                                <h2 className="text-xl font-black text-slate-900 dark:text-white uppercase tracking-widest">Synchronizing...</h2>
                                <p className="text-[10px] text-slate-500 dark:text-neutral-400 font-bold uppercase tracking-wider mt-1">{seedingSteps[seedingIndex] || "Please wait..."}</p>
                            </div>

                            {/* Active Seeding Steps Logger */}
                            <div className="bg-dark/40 border border-border-subtle/40 rounded-2xl p-6 text-left max-w-md mx-auto space-y-4">
                                {seedingSteps.map((log, idx) => {
                                    const isDone = seedingIndex > idx;
                                    const isActive = seedingIndex === idx;
                                    
                                    return (
                                        <div 
                                            key={idx}
                                            className={`flex items-start gap-3 transition-opacity duration-300 ${
                                                isDone || isActive ? 'opacity-100' : 'opacity-25'
                                            }`}
                                        >
                                            {isDone ? (
                                                <CheckCircle2 size={14} className="text-green-500 shrink-0 mt-0.5" />
                                            ) : isActive ? (
                                                <Loader2 size={14} style={{ color: selectedColor }} className="animate-spin shrink-0 mt-0.5" />
                                            ) : (
                                                <div className="size-3.5 border border-border-subtle rounded-full shrink-0 mt-0.5" />
                                            )}
                                            
                                            <span 
                                                className={`text-[9px] font-mono tracking-wide ${
                                                    isActive ? 'font-bold' : ''
                                                }`}
                                                style={{ color: isActive ? selectedColor : (isDone ? 'var(--text-main)' : 'var(--text-muted)') }}
                                            >
                                                {log}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Dynamic Percentage bar */}
                            <div className="max-w-xs mx-auto w-full space-y-2">
                                <div className="h-1.5 w-full bg-dark/60 rounded-full overflow-hidden border border-border-subtle/30">
                                    <div 
                                        className="h-full rounded-full transition-all duration-500"
                                        style={{ 
                                            width: `${(seedingIndex / seedingSteps.length) * 100}%`,
                                            backgroundColor: selectedColor 
                                        }}
                                    />
                                </div>
                                <span className="text-[8px] font-black text-text-muted uppercase tracking-widest font-mono">
                                    {Math.floor((seedingIndex / seedingSteps.length) * 100)}% Setup Complete
                                </span>
                            </div>
                        </div>
                    )}
                </div>
            </div>
            <ConfirmationModal
                isOpen={showRestoreConfirm}
                onClose={() => {
                    setShowRestoreConfirm(false);
                    setRestoreFile(null);
                    if (restoreFileInputRef.current) {
                        restoreFileInputRef.current.value = '';
                    }
                }}
                onConfirm={handleConfirmRestore}
                title="Restore Database?"
                message={`Are you sure you want to restore the database from "${restoreFile?.name}"? This will overwrite your current local database.`}
                confirmText={isRestoring ? "Restoring..." : "Yes, Restore"}
                cancelText="Cancel"
            />

            <ConfirmationModal
                isOpen={showClearConfirm}
                onClose={() => setShowClearConfirm(false)}
                onConfirm={handleConfirmClearDatabase}
                title="Clear Local Database?"
                message="This will permanently delete ALL local data (products, orders, settings, etc.) from this device. Make sure you have downloaded a backup first. This cannot be undone."
                confirmText={isClearing ? "Clearing..." : "Yes, Clear All Data"}
                cancelText="Cancel"
            />

            {/* ───── Restore Source Selection Modal ───── */}
            {showRestoreSourceModal && createPortal(
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
                    {/* Backdrop */}
                    <div
                        className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
                        onClick={() => {
                            if (!cloudRestoreInProgress && !isRestoring) {
                                setShowRestoreSourceModal(false);
                                setShowCloudList(false);
                            }
                        }}
                    />

                    {/* Modal Card */}
                    <div className="relative w-full max-w-md bg-white dark:bg-[#121214] border border-slate-200 dark:border-neutral-800 rounded-3xl shadow-2xl animate-in zoom-in-95 fade-in duration-300 overflow-hidden">
                        {/* Header */}
                        <div className="flex items-center justify-between p-5 pb-0">
                            <div className="flex items-center gap-3">
                                <div
                                    className="size-10 rounded-xl flex items-center justify-center border"
                                    style={{
                                        borderColor: `${selectedColor}40`,
                                        backgroundColor: `${selectedColor}10`,
                                    }}
                                >
                                    <DatabaseBackup size={18} style={{ color: selectedColor }} />
                                </div>
                                <div>
                                    <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">Restore Database</h3>
                                    <p className="text-[9px] text-slate-500 dark:text-neutral-400 font-semibold mt-0.5">Choose where to restore from</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    if (!cloudRestoreInProgress && !isRestoring) {
                                        setShowRestoreSourceModal(false);
                                        setShowCloudList(false);
                                    }
                                }}
                                className="size-8 rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-neutral-800 transition-all cursor-pointer text-slate-400 dark:text-neutral-500 hover:text-slate-900 dark:hover:text-white"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        {/* Body */}
                        <div className="p-5 space-y-3">
                            {/* Option 1: Local File */}
                            <button
                                type="button"
                                disabled={isRestoring}
                                onClick={() => {
                                    setShowRestoreSourceModal(false);
                                    setShowCloudList(false);
                                    restoreFileInputRef.current?.click();
                                }}
                                className="w-full flex items-center justify-between p-4 rounded-2xl border border-slate-200 dark:border-neutral-800 bg-slate-50 dark:bg-neutral-900/60 hover:bg-slate-100 dark:hover:bg-neutral-800/80 hover:border-slate-300 dark:hover:border-neutral-700 transition-all text-left group cursor-pointer active:scale-[0.98]"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="size-10 rounded-xl bg-slate-200 dark:bg-neutral-800 text-slate-700 dark:text-neutral-300 flex items-center justify-center shrink-0 group-hover:bg-slate-300 dark:group-hover:bg-neutral-700 transition-all">
                                        <HardDrive size={16} />
                                    </div>
                                    <div>
                                        <p className="text-[11px] font-black text-slate-900 dark:text-white uppercase tracking-wider leading-none">Local File</p>
                                        <p className="text-[9px] text-slate-500 dark:text-neutral-400 font-medium mt-1">Select a .db backup file from your device</p>
                                    </div>
                                </div>
                                <ChevronRight size={14} className="text-slate-400 dark:text-neutral-500 group-hover:text-slate-700 dark:group-hover:text-white transition-all group-hover:translate-x-0.5" />
                            </button>

                            {/* Option 2: Flowsaas Cloud Backup */}
                            {features?.cloudBackupStorage ? (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => setShowCloudList(!showCloudList)}
                                        className="w-full flex items-center justify-between p-4 rounded-2xl border transition-all text-left group cursor-pointer active:scale-[0.98]"
                                        style={{
                                            borderColor: showCloudList ? `${selectedColor}40` : undefined,
                                            backgroundColor: showCloudList ? `${selectedColor}08` : undefined,
                                        }}
                                    >
                                        <div className="flex items-center gap-3">
                                            <div
                                                className="size-10 rounded-xl flex items-center justify-center shrink-0 transition-all"
                                                style={{
                                                    backgroundColor: `${selectedColor}15`,
                                                    color: selectedColor,
                                                }}
                                            >
                                                <Cloud size={16} />
                                            </div>
                                            <div>
                                                <p className="text-[11px] font-black text-slate-900 dark:text-white uppercase tracking-wider leading-none">Flowsaas Cloud Backup</p>
                                                <p className="text-[9px] text-slate-500 dark:text-neutral-400 font-medium mt-1">Restore from your cloud backups</p>
                                            </div>
                                        </div>
                                        <ChevronRight
                                            size={14}
                                            className={`transition-all ${showCloudList ? 'rotate-90' : ''}`}
                                            style={{ color: showCloudList ? selectedColor : undefined }}
                                        />
                                    </button>

                                    {/* Cloud Backups List (expandable) */}
                                    {showCloudList && (
                                        <div className="animate-in slide-in-from-top-2 fade-in duration-200 ml-2 pl-4 border-l-2 space-y-2" style={{ borderColor: `${selectedColor}30` }}>
                                            {isLoadingCloudBackups ? (
                                                <div className="py-6 flex flex-col items-center justify-center gap-2">
                                                    <RefreshCcw size={16} className="animate-spin" style={{ color: selectedColor }} />
                                                    <span className="text-[9px] font-black text-slate-500 dark:text-neutral-400 uppercase tracking-wider">Loading cloud backups...</span>
                                                </div>
                                            ) : cloudBackups.length === 0 ? (
                                                <div className="py-6 text-center">
                                                    <Cloud size={20} className="mx-auto mb-2 text-slate-300 dark:text-neutral-600" />
                                                    <span className="text-[9px] font-black text-slate-500 dark:text-neutral-400 uppercase tracking-wider block">No cloud backups found</span>
                                                    <p className="text-[8px] text-slate-400 dark:text-neutral-500 mt-1">Create a backup from the settings panel first.</p>
                                                </div>
                                            ) : (
                                                <div className="space-y-1.5 max-h-[200px] overflow-y-auto pr-1">
                                                    {cloudBackups.map((rec) => {
                                                        const sizeKB = (rec.fileSize / 1024).toFixed(1);
                                                        let formattedDate = 'Pending...';
                                                        if (rec.createdAt) {
                                                            const d = rec.createdAt.toDate();
                                                            const pad = (n: number) => String(n).padStart(2, '0');
                                                            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                                                            formattedDate = `${pad(d.getDate())} ${months[d.getMonth()]} ${d.getFullYear()} - ${pad(d.getHours())}:${pad(d.getMinutes())}`;
                                                        }
                                                        const isRestoringThis = cloudRestoreInProgress === rec.id;
                                                        return (
                                                            <div key={rec.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-neutral-900/60 border border-slate-200/70 dark:border-neutral-800/50 hover:border-slate-300 dark:hover:border-neutral-700 transition-all">
                                                                <div className="space-y-0.5 max-w-[60%]">
                                                                    <p className="text-[10px] font-bold text-slate-900 dark:text-white truncate uppercase tracking-tight">{rec.fileName}</p>
                                                                    <div className="flex items-center gap-1.5 text-[8px] text-slate-500 dark:text-neutral-400 font-medium">
                                                                        <span>{formattedDate}</span>
                                                                        <span className="size-1 rounded-full bg-slate-300 dark:bg-neutral-600" />
                                                                        <span>{sizeKB} KB</span>
                                                                    </div>
                                                                </div>
                                                                <button
                                                                    type="button"
                                                                    disabled={!!cloudRestoreInProgress}
                                                                    onClick={() => handleCloudRestore(rec)}
                                                                    className="px-3 py-1.5 text-[8px] font-black uppercase rounded-lg transition-all cursor-pointer hover:scale-105 active:scale-95 shrink-0 flex items-center gap-1.5 disabled:opacity-50"
                                                                    style={{
                                                                        backgroundColor: `${selectedColor}15`,
                                                                        color: selectedColor,
                                                                        borderWidth: '1px',
                                                                        borderColor: `${selectedColor}30`,
                                                                    }}
                                                                >
                                                                    {isRestoringThis ? (
                                                                        <><RefreshCcw size={10} className="animate-spin" /> Restoring...</>
                                                                    ) : (
                                                                        'Restore'
                                                                    )}
                                                                </button>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </>
                            ) : (
                                /* Locked: Plan upgrade required */
                                <div className="w-full p-4 rounded-2xl border border-slate-200 dark:border-neutral-800 bg-slate-50/60 dark:bg-neutral-900/30 text-left select-none">
                                    <div className="flex items-center gap-3">
                                        <div className="size-10 rounded-xl bg-slate-200/60 dark:bg-neutral-800/60 text-slate-400 dark:text-neutral-500 flex items-center justify-center shrink-0">
                                            <Lock size={16} />
                                        </div>
                                        <div className="flex-1">
                                            <p className="text-[11px] font-black text-slate-400 dark:text-neutral-500 uppercase tracking-wider leading-none">Flowsaas Cloud Backup</p>
                                            <p className="text-[9px] text-slate-400 dark:text-neutral-500 font-medium mt-1">Not available in your current plan</p>
                                        </div>
                                    </div>
                                    <div className="mt-3 p-3 rounded-xl bg-gradient-to-r from-amber-500/10 via-yellow-500/10 to-amber-500/10 border border-amber-500/20 flex items-center gap-2.5">
                                        <Crown size={14} className="text-amber-500 shrink-0" />
                                        <p className="text-[9px] text-amber-700 dark:text-amber-400 font-bold leading-relaxed">
                                            Upgrade your plan to <span className="font-black uppercase">Premium</span> to unlock Flowsaas Cloud Backups for seamless cloud restore.
                                        </p>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Footer */}
                        <div className="px-5 pb-5">
                            <button
                                type="button"
                                disabled={!!cloudRestoreInProgress || isRestoring}
                                onClick={() => {
                                    setShowRestoreSourceModal(false);
                                    setShowCloudList(false);
                                }}
                                className="w-full py-3 rounded-xl border border-slate-200 dark:border-neutral-800 bg-slate-100 dark:bg-neutral-900 hover:bg-slate-200 dark:hover:bg-neutral-800 text-slate-700 dark:text-neutral-300 font-black text-[10px] uppercase tracking-widest transition-all cursor-pointer active:scale-[0.98] disabled:opacity-50"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
}
