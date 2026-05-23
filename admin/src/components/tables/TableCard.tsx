import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';

import type { Table } from './types';
import { Eye, EyeOff, Edit2, Trash2, Loader2, Download, Ticket, Check, Copy, FileSignature, Globe, Store, Server } from 'lucide-react';
import { useMenuStore } from '../../store/useMenuStore';

interface TableCardProps {
    table: Table;
    onEdit: (table: Table) => void;
    onToggleActive: (table: Table) => void;
    onDelete: (table: Table) => void;
    onEditUrl: (table: Table) => void;
    isDownloading: string | null;
    onDownloadRaw: (table: Table) => void;
    onDownloadBranded: (table: Table) => void;
}

export default function TableCard({
    table,
    onEdit,
    onToggleActive,
    onDelete,
    onEditUrl,
    isDownloading,
    onDownloadRaw,
    onDownloadBranded
}: TableCardProps) {
    const [copied, setCopied] = useState(false);
    const { branches } = useMenuStore();
    const handleCopy = () => {
        navigator.clipboard.writeText(table.qrUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const isGlobal = table.branchId === 'all';
    const branchName = isGlobal ? 'Global' : (branches.find(b => b.id === table.branchId)?.name || 'Local');

    return (
        <div className="bg-surface border border-border-subtle rounded-2xl overflow-hidden hover:border-primary/20 transition-all group flex flex-col h-full relative">
            {/* Card Header */}
            <div className="p-4 bg-surface-lighter flex items-center justify-between border-b border-border-subtle">
                <div className="flex gap-2.5 items-center">
                    <div className="size-10 rounded-xl bg-primary/10 border border-primary/20 flex flex-col items-center justify-center">
                        <span className="text-[11px] font-black text-primary leading-none">{table.number}</span>
                    </div>
                    <div>
                        <div className="flex gap-1.5 mb-1">
                            <span className={`px-1.5 py-0.5 rounded text-[7px] font-black uppercase border ${table.isActive ? 'bg-green-500/10 text-green-500 border-green-500/20' : 'bg-red-500/10 text-red-500 border-red-500/20'}`}>
                                {table.isActive ? 'Active' : 'Deactive'}
                            </span>
                            <span className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[7px] font-black uppercase border ${isGlobal ? 'bg-primary/10 text-primary border-primary/20' : 'bg-surface-light text-text-muted border-border-subtle'}`}>
                                {isGlobal ? <Globe size={8} /> : <Store size={8} />}
                                {branchName}
                            </span>
                            {/* Local Server Sync Status Badge */}
                            {(() => {
                                const isSynced = (table as any).isSynced !== false && (table as any).sync !== false && (table as any).synced !== false;
                                return (
                                    <span className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[7px] font-black uppercase border ${isSynced ? 'bg-green-500/10 text-green-500 border-green-500/20' : 'bg-red-500/10 text-red-500 border-red-500/20'}`}>
                                        <Server size={8} />
                                        {isSynced ? 'Synced' : 'Pending'}
                                    </span>
                                );
                            })()}
                        </div>
                        <span className="text-[8px] font-bold text-text-muted uppercase tracking-tight">{table.capacity} Guests Max</span>
                    </div>
                </div>

                <div className="flex gap-0.5">
                    <button onClick={() => onToggleActive(table)} className={`p-1.5 rounded-lg transition-all cursor-pointer ${table.isActive ? 'text-primary bg-primary/5' : 'text-text-muted hover:bg-surface-light'}`}>
                        {table.isActive ? <Eye size={18} /> : <EyeOff size={18} />}
                    </button>
                    <button onClick={() => onEdit(table)} className="p-1.5 text-text-muted hover:text-text-main hover:bg-surface-light rounded-lg cursor-pointer">
                        <Edit2 size={18} />
                    </button>
                    <button onClick={() => onDelete(table)} className="p-1.5 text-text-muted hover:text-red-500 hover:bg-red-500/5 rounded-lg transition-all cursor-pointer">
                        <Trash2 size={18} />
                    </button>
                </div>
            </div>

            {/* Card Content */}
            <div className="p-4 flex-1 flex flex-col gap-4">
                <div className="flex justify-center py-2">
                    <div className="bg-white p-2.5 rounded-xl shadow-sm border border-border-subtle">
                        <QRCodeSVG id={`qr-${table.id}`} value={table.qrUrl} size={90} level="H" />
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                    <button
                        onClick={() => onDownloadRaw(table)}
                        disabled={isDownloading !== null}
                        className="flex items-center justify-center gap-1.5 h-9 bg-surface-lighter border border-border-subtle rounded-lg hover:bg-surface-light transition-all cursor-pointer disabled:opacity-50"
                    >
                        <span className={`text-sm text-text-muted ${isDownloading === table.id + '-raw' ? 'animate-spin' : ''}`}>
                            {isDownloading === table.id + '-raw' ? <Loader2 size={14} /> : <Download size={14} />}
                        </span>
                        <span className="text-[8px] font-black uppercase tracking-widest text-text-muted">Image</span>
                    </button>
                    <button
                        onClick={() => onDownloadBranded(table)}
                        disabled={isDownloading !== null}
                        className="flex items-center justify-center gap-1.5 h-9 bg-primary/5 border border-primary/10 rounded-lg hover:bg-primary/10 transition-all cursor-pointer disabled:opacity-50"
                    >
                        <span className={`text-sm text-primary ${isDownloading === table.id + '-branded' ? 'animate-spin' : ''}`}>
                            {isDownloading === table.id + '-branded' ? <Loader2 size={14} /> : <Ticket size={14} />}
                        </span>
                        <span className="text-[8px] font-black uppercase tracking-widest text-primary/70">Card</span>
                    </button>
                </div>

                {/* Status update buttons removed as per request */}
            </div>

            {/* Card Footer */}
            <div className="p-4 bg-surface-lighter/50 border-t border-border-subtle space-y-2">
                <div className="flex items-center justify-between">
                    <span className="text-[8px] font-black text-text-muted uppercase tracking-widest">Protocol URL</span>
                    <div className="flex gap-1">
                        <button onClick={handleCopy} className="text-text-muted hover:text-primary cursor-pointer transition-all">
                            {copied ? <Check size={14} /> : <Copy size={14} />}
                        </button>
                        <button onClick={() => onEditUrl(table)} className="text-text-muted hover:text-primary cursor-pointer">
                            <FileSignature size={14} />
                        </button>
                    </div>
                </div>
                <div className="bg-surface border border-border-subtle rounded-lg p-2 overflow-hidden shadow-sm">
                    <p className="text-[7px] font-mono text-text-muted truncate mb-0">
                        {table.qrUrl}
                    </p>
                </div>
            </div>
        </div>
    );
}
