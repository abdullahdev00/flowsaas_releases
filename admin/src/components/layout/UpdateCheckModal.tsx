import React, { useEffect } from 'react';
import { X, RefreshCw, Download, CheckCircle, AlertTriangle, ArrowUpCircle } from 'lucide-react';
import { useTauriUpdater } from '../../hooks/useTauriUpdater';

interface UpdateCheckModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export const UpdateCheckModal: React.FC<UpdateCheckModalProps> = ({ isOpen, onClose }) => {
    const {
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
    } = useTauriUpdater();

    useEffect(() => {
        if (isOpen) {
            checkForUpdates(false);
        }
    }, [isOpen, checkForUpdates]);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-dark/80 backdrop-blur-md" onClick={onClose}></div>

            <div className="relative w-full max-w-md bg-dark-lighter border border-primary/20 rounded-3xl overflow-hidden shadow-2xl p-6 space-y-6">
                {/* Header */}
                <div className="flex items-center justify-between border-b border-border-subtle/40 pb-4">
                    <div className="flex items-center gap-3">
                        <div className="size-10 bg-primary/10 border border-primary/20 rounded-xl flex items-center justify-center text-primary">
                            <ArrowUpCircle className="w-5 h-5 animate-pulse" />
                        </div>
                        <div>
                            <h3 className="text-sm font-black uppercase text-white tracking-wider">System Updater</h3>
                            <p className="text-[10px] text-text-muted font-mono">Tauri Desktop Engine</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        disabled={isDownloading}
                        className="size-8 rounded-full bg-surface-lighter hover:bg-surface flex items-center justify-center text-text-muted hover:text-white transition-colors cursor-pointer border border-border-subtle disabled:opacity-50"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Body Content */}
                <div className="space-y-4">
                    {isChecking ? (
                        <div className="py-8 flex flex-col items-center justify-center gap-3">
                            <RefreshCw className="w-8 h-8 text-primary animate-spin" />
                            <p className="text-xs font-bold uppercase tracking-widest text-primary animate-pulse">
                                Checking GitHub Releases...
                            </p>
                        </div>
                    ) : isDownloading ? (
                        <div className="py-6 space-y-4 text-center">
                            <div className="flex justify-between items-center text-xs font-bold uppercase tracking-wider text-text-main">
                                <span>Downloading Package</span>
                                <span className="text-primary font-mono">{downloadProgress}%</span>
                            </div>
                            <div className="w-full bg-surface border border-border-subtle rounded-full h-3 overflow-hidden p-0.5">
                                <div
                                    className="bg-primary h-full rounded-full transition-all duration-300 shadow-[0_0_10px_rgba(250,204,21,0.5)]"
                                    style={{ width: `${downloadProgress}%` }}
                                ></div>
                            </div>
                            <p className="text-[10px] font-mono text-text-muted">{statusMessage}</p>
                        </div>
                    ) : isDownloaded ? (
                        <div className="p-6 bg-green-500/10 border border-green-500/20 rounded-2xl text-center space-y-3">
                            <CheckCircle className="w-10 h-10 text-green-500 mx-auto animate-bounce" />
                            <p className="text-xs font-black uppercase tracking-wider text-green-400">Update Installed & Ready!</p>
                            <p className="text-[10px] text-text-muted leading-relaxed">
                                Software update has been downloaded and installed. Click restart to launch the new version.
                            </p>
                        </div>
                    ) : availableUpdate ? (
                        <div className="p-4 bg-primary/5 border border-primary/20 rounded-2xl space-y-3">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-black uppercase text-white tracking-widest">New Version Available</span>
                                <span className="px-2.5 py-1 bg-primary text-black font-black text-[10px] rounded-lg tracking-wider">
                                    v{availableUpdate.version}
                                </span>
                            </div>
                            {availableUpdate.body && (
                                <div className="text-[11px] text-text-muted bg-surface/50 border border-border-subtle p-3 rounded-xl max-h-32 overflow-y-auto leading-relaxed">
                                    {availableUpdate.body}
                                </div>
                            )}
                        </div>
                    ) : error ? (
                        <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-2xl flex items-center gap-3 text-red-400">
                            <AlertTriangle className="w-5 h-5 shrink-0" />
                            <p className="text-xs font-medium">{error}</p>
                        </div>
                    ) : (
                        <div className="p-6 bg-surface-lighter/50 border border-border-subtle/50 rounded-2xl text-center space-y-2">
                            <CheckCircle className="w-8 h-8 text-green-500 mx-auto" />
                            <p className="text-xs font-black uppercase tracking-wider text-text-main">Software Is Up To Date</p>
                            <p className="text-[10px] text-text-muted">You are running the latest version of TechDine POS.</p>
                        </div>
                    )}
                </div>

                {/* Footer Actions */}
                <div className="pt-2 flex gap-3">
                    {isDownloaded ? (
                        <button
                            onClick={relaunchApp}
                            className="flex-1 py-3.5 bg-green-500 text-black font-black text-xs uppercase tracking-widest rounded-2xl hover:bg-green-400 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-green-500/10"
                        >
                            <RefreshCw className="w-4 h-4 animate-spin" />
                            Restart & Launch New Version
                        </button>
                    ) : availableUpdate && !isDownloading ? (
                        <button
                            onClick={installUpdate}
                            className="flex-1 py-3.5 bg-primary text-black font-black text-xs uppercase tracking-widest rounded-2xl hover:bg-primary/90 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-primary/10"
                        >
                            <Download className="w-4 h-4" />
                            Download & Update Now
                        </button>
                    ) : (
                        <button
                            onClick={() => checkForUpdates(false)}
                            disabled={isChecking || isDownloading}
                            className="flex-1 py-3.5 bg-surface-lighter border border-border-subtle hover:border-primary/50 text-text-main font-black text-xs uppercase tracking-widest rounded-2xl transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                        >
                            <RefreshCw className={`w-4 h-4 ${isChecking ? 'animate-spin' : ''}`} />
                            Check Again
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};
