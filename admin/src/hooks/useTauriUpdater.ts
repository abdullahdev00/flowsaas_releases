import { useState, useCallback } from 'react';
import { isTauriEnvironment } from '../utils/tauriUtils';

export interface UpdateInfo {
    version: string;
    body?: string;
    date?: string;
}

export function useTauriUpdater() {
    const [isChecking, setIsChecking] = useState(false);
    const [isDownloading, setIsDownloading] = useState(false);
    const [isDownloaded, setIsDownloaded] = useState(false);
    const [downloadProgress, setDownloadProgress] = useState(0);
    const [availableUpdate, setAvailableUpdate] = useState<UpdateInfo | null>(null);
    const [updaterRef, setUpdaterRef] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const [statusMessage, setStatusMessage] = useState<string | null>(null);

    const checkForUpdates = useCallback(async (silent = false) => {
        if (!isTauriEnvironment()) {
            if (!silent) setError('Auto-updater is only available in Tauri Desktop app.');
            return null;
        }

        setIsChecking(true);
        setError(null);
        if (!silent) setStatusMessage('Checking for updates...');

        try {
            const { check } = await import('@tauri-apps/plugin-updater');
            const update = await check();

            if (update) {
                setAvailableUpdate({
                    version: update.version,
                    body: update.body,
                    date: update.date
                });
                setUpdaterRef(update);
                setStatusMessage(`New version v${update.version} available!`);
                return update;
            } else {
                setAvailableUpdate(null);
                setUpdaterRef(null);
                if (!silent) setStatusMessage('You are running the latest version.');
                return null;
            }
        } catch (err: any) {
            console.error('[useTauriUpdater] Check failed:', err);
            const rawMsg = err?.message || '';
            
            // Handle case where GitHub repo has no published releases / latest.json yet
            if (rawMsg.includes('Could not fetch a valid release JSON') || rawMsg.includes('404')) {
                setAvailableUpdate(null);
                setUpdaterRef(null);
                if (!silent) setStatusMessage('No new update releases found. You are running the latest version.');
                setError(null);
            } else {
                const msg = rawMsg || 'Failed to check for updates.';
                if (!silent) setError(msg);
                setStatusMessage(null);
            }
            return null;
        } finally {
            setIsChecking(false);
        }
    }, []);

    const relaunchApp = useCallback(async () => {
        try {
            const { relaunch } = await import('@tauri-apps/plugin-process');
            await relaunch();
        } catch (err: any) {
            console.error('[useTauriUpdater] Relaunch failed:', err);
            setError('Failed to restart app automatically. Please restart manually.');
        }
    }, []);

    const installUpdate = useCallback(async () => {
        if (!updaterRef) return false;

        setIsDownloading(true);
        setIsDownloaded(false);
        setDownloadProgress(0);
        setError(null);
        setStatusMessage('Downloading update package...');

        try {
            let downloadedBytes = 0;
            let totalBytes = 0;

            await updaterRef.downloadAndInstall((event: any) => {
                switch (event.event) {
                    case 'Started':
                        totalBytes = event.data.contentLength || 0;
                        break;
                    case 'Progress':
                        downloadedBytes += event.data.chunkLength || 0;
                        if (totalBytes > 0) {
                            setDownloadProgress(Math.round((downloadedBytes / totalBytes) * 100));
                        }
                        break;
                    case 'Finished':
                        setDownloadProgress(100);
                        setIsDownloading(false);
                        setIsDownloaded(true);
                        setStatusMessage('Update installed successfully! Click restart to apply.');
                        break;
                }
            });

            // Relaunch app
            await relaunchApp();
            return true;
        } catch (err: any) {
            console.error('[useTauriUpdater] Install failed:', err);
            setError(err?.message || 'Failed to download or install update.');
            setIsDownloading(false);
            return false;
        }
    }, [updaterRef, relaunchApp]);

    return {
        isChecking,
        isDownloading,
        isDownloaded,
        downloadProgress,
        availableUpdate,
        error,
        statusMessage,
        checkForUpdates,
        installUpdate,
        relaunchApp
    };
}
