import { useState, useEffect } from 'react';
import { DatabaseBackup, X, RefreshCcw, CloudDownload, Share2, Cloud, Zap, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import { useConfig } from '../../context/ConfigContext';
import { useNotificationStore } from '../../store/useNotificationStore';
import { backupDatabaseToCloud, listCloudBackups, restoreFromCloudBackup, type BackupRecord } from '../../services/cloudBackupService';
import ConfirmationModal from '../ui/ConfirmationModal';

export interface DatabaseBackupModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export default function DatabaseBackupModal({ isOpen, onClose }: DatabaseBackupModalProps) {
    const { businessId, user } = useAuth();
    const { isMongoLocalEnabled, databaseType, mongoIp, localServerIp } = useLocalServerStore();
    const { features } = useConfig();
    const { addNotification } = useNotificationStore();

    const [backupLoadingState, setBackupLoadingState] = useState<'download' | 'share' | null>(null);
    const [cloudBackups, setCloudBackups] = useState<BackupRecord[]>([]);
    const [isLoadingCloudBackups, setIsLoadingCloudBackups] = useState(false);
    const [isPerformingCloudBackup, setIsPerformingCloudBackup] = useState(false);
    const [confirmRestoreRecord, setConfirmRestoreRecord] = useState<BackupRecord | null>(null);
    const [isRestoring, setIsRestoring] = useState(false);

    const isLocalServerMode = isMongoLocalEnabled && databaseType === 'sqlite';
    const targetIp = mongoIp || localServerIp || 'localhost';

    const fetchCloudBackups = async () => {
        if (!businessId) return;
        setIsLoadingCloudBackups(true);
        try {
            const list = await listCloudBackups(businessId);
            setCloudBackups(list);
        } catch (err: any) {
            console.error("Failed to load cloud backups:", err);
        } finally {
            setIsLoadingCloudBackups(false);
        }
    };

    useEffect(() => {
        if (isOpen && businessId && features?.cloudBackupStorage) {
            fetchCloudBackups();
        }
    }, [isOpen, businessId, features?.cloudBackupStorage]);

    const handleCloudBackup = async () => {
        if (!businessId) return;
        setIsPerformingCloudBackup(true);
        try {
            await backupDatabaseToCloud(businessId, user?.email || 'system', {
                isLocalServer: isLocalServerMode,
                localServerIp: targetIp
            });
            addNotification({
                title: 'Cloud Backup Success ✅',
                message: isLocalServerMode
                    ? 'Local Server database backup successfully archived to Flowsaas Cloud.'
                    : 'SQLite database backup successfully archived to Flowsaas Cloud.',
                type: 'success'
            });
            await fetchCloudBackups();
        } catch (err: any) {
            console.error("Cloud Backup Error:", err);
            addNotification({
                title: 'Cloud Backup Failed ❌',
                message: err.message || 'Could not complete cloud backup.',
                type: 'error'
            });
        } finally {
            setIsPerformingCloudBackup(false);
        }
    };

    const handleConfirmCloudRestore = async () => {
        if (!confirmRestoreRecord) return;
        setIsRestoring(true);
        try {
            await restoreFromCloudBackup(confirmRestoreRecord, {
                isLocalServer: isLocalServerMode,
                localServerIp: targetIp
            });
            addNotification({
                title: 'Cloud Restore Success 🎉',
                message: isLocalServerMode
                    ? 'Local Server database has been restored from cloud backup. Reloading application...'
                    : 'SQLite database has been restored from cloud backup. Reloading application...',
                type: 'success'
            });
            setTimeout(() => {
                window.location.reload();
            }, 2000);
        } catch (err: any) {
            setIsRestoring(false);
            setConfirmRestoreRecord(null);
            addNotification({
                title: 'Cloud Restore Failed ❌',
                message: err.message || 'Could not restore database from cloud backup.',
                type: 'error'
            });
        }
    };

    if (!isOpen) return null;

    return (
        <>
            <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-200">
                <div className="w-full max-w-sm bg-surface border border-border-subtle rounded-[2rem] shadow-[0_32px_96px_-16px_rgba(0,0,0,0.5)] overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col">
                    
                    {/* Header */}
                    <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between bg-surface-lighter/50">
                        <div className="flex items-center gap-2">
                            <div className="size-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                                <DatabaseBackup size={16} />
                            </div>
                            <div>
                                <h4 className="text-xs font-black uppercase tracking-wider text-text-main">Database Backup</h4>
                                <p className="text-[8px] font-medium text-text-muted mt-0.5">Select export format or destination</p>
                            </div>
                        </div>
                        <button
                            onClick={onClose}
                            className="p-1.5 hover:bg-surface-light rounded-full transition-colors text-text-muted hover:text-text-main cursor-pointer"
                        >
                            <X size={14} />
                        </button>
                    </div>

                    {/* Content */}
                    <div className="p-5 space-y-3">
                        {/* Option 1: Direct Download */}
                        <button
                            type="button"
                            disabled={backupLoadingState !== null}
                            onClick={async () => {
                                setBackupLoadingState('download');
                                try {
                                    if (isLocalServerMode) {
                                        const targetUrl = `http://${targetIp}:3001/api/system/db/download`;
                                        window.open(targetUrl, '_blank');
                                    } else {
                                        const { sqliteService } = await import('../../services/sqliteService');
                                        await sqliteService.initialize();
                                        await sqliteService.downloadDatabaseOnly();
                                    }
                                    addNotification({
                                        title: 'Database Downloaded ✅',
                                        message: 'SQLite database backup (.db) successfully saved.',
                                        type: 'success'
                                    });
                                    onClose();
                                } catch (err: any) {
                                    addNotification({
                                        title: 'Download Failed ❌',
                                        message: err.message || 'Could not download database.',
                                        type: 'error'
                                    });
                                } finally {
                                    setBackupLoadingState(null);
                                }
                            }}
                            className="w-full flex items-center justify-between p-3.5 rounded-xl border border-border-subtle bg-surface-lighter hover:bg-primary/5 hover:border-primary/30 transition-all text-left group disabled:opacity-50 cursor-pointer"
                        >
                            <div className="flex items-center gap-3">
                                <div className="size-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                                    {backupLoadingState === 'download' ? (
                                        <RefreshCcw size={14} className="animate-spin" />
                                    ) : (
                                        <CloudDownload size={14} />
                                    )}
                                </div>
                                <div>
                                    <p className="text-[10px] font-black text-text-main uppercase leading-none">Download File</p>
                                    <p className="text-[8px] text-text-muted mt-1">Save SQLite (.db) file directly to local storage</p>
                                </div>
                            </div>
                        </button>

                        {/* Option 2: Native Share */}
                        <button
                            type="button"
                            disabled={backupLoadingState !== null}
                            onClick={async () => {
                                setBackupLoadingState('share');
                                try {
                                    if (isLocalServerMode) {
                                        const res = await fetch(`http://${targetIp}:3001/api/system/db/download`);
                                        const blob = await res.blob();
                                        const file = new File([blob], `sqlite_server_backup_${Date.now()}.db`, { type: 'application/octet-stream' });
                                        if (navigator.canShare && navigator.canShare({ files: [file] })) {
                                            await navigator.share({
                                                files: [file],
                                                title: 'Flowsaas Database Backup',
                                                text: 'Here is the SQLite server database backup file.'
                                            });
                                        } else {
                                            const url = URL.createObjectURL(blob);
                                            const a = document.createElement('a');
                                            a.href = url;
                                            a.download = `sqlite_server_backup_${Date.now()}.db`;
                                            a.click();
                                            URL.revokeObjectURL(url);
                                        }
                                    } else {
                                        const { sqliteService } = await import('../../services/sqliteService');
                                        await sqliteService.initialize();
                                        await sqliteService.shareDatabaseOnly();
                                    }
                                    addNotification({
                                        title: 'Database Shared ✅',
                                        message: 'SQLite database backup shared successfully.',
                                        type: 'success'
                                    });
                                    onClose();
                                } catch (err: any) {
                                    if (err.message === "Share operation was cancelled.") {
                                        addNotification({
                                            title: 'Share Cancelled ℹ️',
                                            message: 'Backup share operation was aborted by the user.',
                                            type: 'info'
                                        });
                                    } else {
                                        addNotification({
                                            title: 'Share Failed ❌',
                                            message: err.message || 'Could not share database.',
                                            type: 'error'
                                        });
                                    }
                                } finally {
                                    setBackupLoadingState(null);
                                }
                            }}
                            className="w-full flex items-center justify-between p-3.5 rounded-xl border border-border-subtle bg-surface-lighter hover:bg-primary/5 hover:border-primary/30 transition-all text-left group disabled:opacity-50 cursor-pointer"
                        >
                            <div className="flex items-center gap-3">
                                <div className="size-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                                    {backupLoadingState === 'share' ? (
                                        <RefreshCcw size={14} className="animate-spin" />
                                    ) : (
                                        <Share2 size={14} />
                                    )}
                                </div>
                                <div>
                                    <p className="text-[10px] font-black text-text-main uppercase leading-none">Share / Export</p>
                                    <p className="text-[8px] text-text-muted mt-1">Export file to WhatsApp, Google Drive, Dropbox, etc.</p>
                                </div>
                            </div>
                        </button>

                        {/* Option 3: Flowsaas Backup */}
                        {features?.cloudBackupStorage ? (
                            <button
                                type="button"
                                disabled={isPerformingCloudBackup}
                                onClick={handleCloudBackup}
                                className="w-full flex items-center justify-between p-3.5 rounded-xl border border-border-subtle bg-surface-lighter hover:bg-primary/5 hover:border-primary/30 transition-all text-left group disabled:opacity-50 cursor-pointer"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="size-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                                        {isPerformingCloudBackup ? (
                                            <RefreshCcw size={14} className="animate-spin" />
                                        ) : (
                                            <Cloud size={14} />
                                        )}
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-black text-text-main uppercase leading-none">Flowsaas Backup</p>
                                        <p className="text-[8px] text-text-muted mt-1">Upload database backup file to cloud storage</p>
                                    </div>
                                </div>
                                <Zap size={10} className="text-primary opacity-50 group-hover:opacity-100 transition-all" />
                            </button>
                        ) : (
                            <div className="w-full flex items-center justify-between p-3.5 rounded-xl border border-border-subtle bg-surface-lighter opacity-45 text-left select-none">
                                <div className="flex items-center gap-3">
                                    <div className="size-9 rounded-lg bg-text-muted/10 text-text-muted flex items-center justify-center shrink-0">
                                        <Lock size={14} />
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-black text-text-muted uppercase leading-none">Flowsaas Backup</p>
                                        <p className="text-[8px] text-text-muted mt-1">Cloud Backup (Plan Upgrade Required)</p>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Recent Cloud Backups List */}
                        {features?.cloudBackupStorage && (
                            <div className="mt-4 pt-4 border-t border-border-subtle space-y-2">
                                <h5 className="text-[9px] font-black text-text-muted uppercase tracking-widest px-1">Recent Cloud Backups</h5>
                                
                                {isLoadingCloudBackups ? (
                                    <div className="py-6 flex flex-col items-center justify-center gap-2 text-text-muted">
                                        <RefreshCcw size={16} className="animate-spin text-primary" />
                                        <span className="text-[8px] font-black uppercase tracking-wider">Syncing backups list...</span>
                                    </div>
                                ) : cloudBackups.length === 0 ? (
                                    <div className="py-6 text-center text-text-muted">
                                        <Cloud size={18} className="mx-auto mb-1.5 opacity-30" />
                                        <span className="text-[8px] font-black uppercase tracking-wider block">No backups stored in cloud</span>
                                    </div>
                                ) : (
                                    <div className="space-y-1.5 max-h-[160px] overflow-y-auto custom-scrollbar pr-1">
                                        {cloudBackups.map((rec) => {
                                            const sizeKB = (rec.fileSize / 1024).toFixed(1);
                                            let formattedDate = 'Pending...';
                                            if (rec.createdAt) {
                                                const d = rec.createdAt.toDate();
                                                const pad = (n: number) => String(n).padStart(2, '0');
                                                const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                                                formattedDate = `${pad(d.getDate())} ${months[d.getMonth()]} ${d.getFullYear()} - ${pad(d.getHours())}:${pad(d.getMinutes())}`;
                                            }
                                            return (
                                                <div key={rec.id} className="flex items-center justify-between p-2.5 rounded-xl bg-surface-lighter/60 border border-border-subtle/50 text-[9px] font-semibold text-text-main hover:border-border-subtle transition-all">
                                                    <div className="space-y-0.5 max-w-[65%]">
                                                        <p className="font-bold text-text-main truncate uppercase tracking-tight">{rec.fileName}</p>
                                                        <div className="flex items-center gap-1.5 text-[8px] text-text-muted font-medium">
                                                            <span>{formattedDate}</span>
                                                            <span className="size-1 rounded-full bg-border-subtle" />
                                                            <span>{sizeKB} KB</span>
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        disabled={isRestoring}
                                                        onClick={() => setConfirmRestoreRecord(rec)}
                                                        className="px-2.5 py-1 bg-primary/10 hover:bg-primary/25 border border-primary/20 text-primary text-[8px] font-black uppercase rounded-md transition-all cursor-pointer hover:scale-105 active:scale-95 shrink-0"
                                                    >
                                                        Restore
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Cloud Restore Confirmation Modal */}
            <ConfirmationModal
                isOpen={!!confirmRestoreRecord}
                onClose={() => setConfirmRestoreRecord(null)}
                onConfirm={handleConfirmCloudRestore}
                title="Restore from Cloud Backup?"
                message={`Are you sure you want to restore the database from cloud backup '${confirmRestoreRecord?.fileName}'? This will overwrite current data and reload the application.`}
                confirmText={isRestoring ? "Restoring..." : "Restore"}
                variant="danger"
            />
        </>
    );
}
