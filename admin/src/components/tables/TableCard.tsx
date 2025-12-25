import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import type { Table } from './types';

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
    const [isUpdatingStatus, setIsUpdatingStatus] = useState<string | null>(null);

    const handleCopy = () => {
        navigator.clipboard.writeText(table.qrUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const updateStatus = async (status: Table['status']) => {
        setIsUpdatingStatus(status);
        try {
            await updateDoc(doc(db, 'tables', table.id), { status });
        } catch (err) {
            console.error(err);
        } finally {
            setIsUpdatingStatus(null);
        }
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'available': return 'bg-green-500/10 text-green-500 border-green-500/10';
            case 'occupied': return 'bg-red-500/10 text-red-500 border-red-500/10';
            case 'reserved': return 'bg-amber-500/10 text-amber-500 border-amber-500/10';
            case 'cleaning': return 'bg-blue-500/10 text-blue-500 border-blue-500/10';
            default: return 'bg-gray-500/10 text-gray-500 border-gray-500/10';
        }
    };

    return (
        <div className="bg-surface border border-white/5 rounded-2xl overflow-hidden hover:border-primary/20 transition-all group flex flex-col h-full relative">
            {/* Card Header */}
            <div className="p-4 bg-black/20 flex items-center justify-between border-b border-white/5">
                <div className="flex gap-2.5 items-center">
                    <div className="size-10 rounded-xl bg-primary/10 border border-primary/20 flex flex-col items-center justify-center">
                        <span className="text-[11px] font-black text-primary leading-none">{table.number}</span>
                    </div>
                    <div>
                        <div className="flex gap-1.5 mb-1">
                            <span className={`px-1.5 py-0.5 rounded text-[7px] font-black uppercase border ${table.isActive ? 'bg-green-500/10 text-green-500 border-green-500/20' : 'bg-red-500/10 text-red-500 border-red-500/20'}`}>
                                {table.isActive ? 'Online' : 'Offline'}
                            </span>
                            <span className={`px-1.5 py-0.5 rounded text-[7px] font-black uppercase border ${getStatusColor(table.status)}`}>
                                {table.status}
                            </span>
                        </div>
                        <span className="text-[8px] font-bold text-gray-500 uppercase tracking-tight">{table.capacity} Guests Max</span>
                    </div>
                </div>

                <div className="flex gap-0.5">
                    <button onClick={() => onToggleActive(table)} className={`p-1.5 rounded-lg transition-all cursor-pointer ${table.isActive ? 'text-primary bg-primary/5' : 'text-gray-500 hover:bg-white/5'}`}>
                        <span className="material-symbols-outlined text-[18px] leading-none">{table.isActive ? 'visibility' : 'visibility_off'}</span>
                    </button>
                    <button onClick={() => onEdit(table)} className="p-1.5 text-gray-500 hover:text-white hover:bg-white/5 rounded-lg cursor-pointer">
                        <span className="material-symbols-outlined text-[18px] leading-none">edit</span>
                    </button>
                    <button onClick={() => onDelete(table)} className="p-1.5 text-gray-500 hover:text-red-500 hover:bg-red-500/5 rounded-lg transition-all cursor-pointer">
                        <span className="material-symbols-outlined text-[18px] leading-none">delete</span>
                    </button>
                </div>
            </div>

            {/* Card Content */}
            <div className="p-4 flex-1 flex flex-col gap-4">
                <div className="flex justify-center py-2">
                    <div className="bg-white p-2.5 rounded-xl shadow-lg">
                        <QRCodeSVG id={`qr-${table.id}`} value={table.qrUrl} size={90} level="H" />
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                    <button
                        onClick={() => onDownloadRaw(table)}
                        disabled={isDownloading !== null}
                        className="flex items-center justify-center gap-1.5 h-9 bg-white/5 border border-white/5 rounded-lg hover:bg-white/10 transition-all cursor-pointer disabled:opacity-50"
                    >
                        <span className={`material-symbols-outlined text-sm text-gray-400 ${isDownloading === table.id + '-raw' ? 'animate-spin' : ''}`}>
                            {isDownloading === table.id + '-raw' ? 'sync' : 'download'}
                        </span>
                        <span className="text-[8px] font-black uppercase tracking-widest text-gray-500">Image</span>
                    </button>
                    <button
                        onClick={() => onDownloadBranded(table)}
                        disabled={isDownloading !== null}
                        className="flex items-center justify-center gap-1.5 h-9 bg-primary/5 border border-primary/10 rounded-lg hover:bg-primary/10 transition-all cursor-pointer disabled:opacity-50"
                    >
                        <span className={`material-symbols-outlined text-sm text-primary ${isDownloading === table.id + '-branded' ? 'animate-spin' : ''}`}>
                            {isDownloading === table.id + '-branded' ? 'sync' : 'local_activity'}
                        </span>
                        <span className="text-[8px] font-black uppercase tracking-widest text-primary/70">Card</span>
                    </button>
                </div>

                <div className="flex flex-wrap gap-1 justify-center">
                    {['available', 'occupied', 'cleaning'].map((s) => (
                        <button
                            key={s}
                            disabled={isUpdatingStatus !== null}
                            onClick={() => updateStatus(s as any)}
                            className={`text-[7px] font-black px-2 py-0.5 rounded-full uppercase border transition-all ${table.status === s ? 'hidden' : 'bg-black/20 border-white/5 text-gray-500 hover:text-white cursor-pointer disabled:opacity-50'}`}
                        >
                            {isUpdatingStatus === s ? '...' : s}
                        </button>
                    ))}
                </div>
            </div>

            {/* Card Footer */}
            <div className="p-4 bg-black/40 border-t border-white/5 space-y-2">
                <div className="flex items-center justify-between">
                    <span className="text-[8px] font-black text-gray-600 uppercase tracking-widest">Protocol URL</span>
                    <div className="flex gap-1">
                        <button onClick={handleCopy} className="text-gray-600 hover:text-primary cursor-pointer transition-all">
                            <span className="material-symbols-outlined text-[14px]">
                                {copied ? 'check' : 'content_copy'}
                            </span>
                        </button>
                        <button onClick={() => onEditUrl(table)} className="text-gray-600 hover:text-primary cursor-pointer">
                            <span className="material-symbols-outlined text-[14px]">edit_note</span>
                        </button>
                    </div>
                </div>
                <div className="bg-black/20 border border-white/5 rounded-lg p-2 overflow-hidden group/url max-h-8">
                    <p className="text-[7px] font-mono text-gray-600 truncate mb-0 group-hover/url:whitespace-normal group-hover/url:max-h-full transition-all">
                        {table.qrUrl}
                    </p>
                </div>
            </div>
        </div>
    );
}
