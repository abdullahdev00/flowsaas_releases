import { useState, useEffect, useMemo } from 'react';

import { QRCodeSVG } from 'qrcode.react';
import { db } from '../firebase';
import {
    collection,
    onSnapshot,
    addDoc,
    updateDoc,
    deleteDoc,
    doc,
    query,
    orderBy,
    serverTimestamp,
    setDoc,
    getDoc
} from 'firebase/firestore';
import ConfirmationModal from '../components/ui/ConfirmationModal';
import type { Table, MockupConfig } from '../components/tables/types';
import TableCard from '../components/tables/TableCard';
import TableFormModal from '../components/tables/TableFormModal';
import UrlEditModal from '../components/tables/UrlEditModal';
import DomainConfig from '../components/tables/DomainConfig';
import QRDesignModal from '../components/tables/QRDesignModal';
import { LayoutGrid, QrCode, Image as ImageIcon, Copy, Paintbrush, Plus, Loader2, SearchX } from 'lucide-react';
import { useSearch } from '../context/SearchContext';


export default function Tables() {
    const { searchQuery } = useSearch();
    const [tables, setTables] = useState<Table[]>(() => {

        const cached = localStorage.getItem('tables_cache');
        return cached ? JSON.parse(cached) : [];
    });
    const [loading, setLoading] = useState(!localStorage.getItem('tables_cache'));
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingTable, setEditingTable] = useState<Table | null>(null);

    const [confirmModal, setConfirmModal] = useState<{
        isOpen: boolean;
        tableId: string;
        title: string;
        message: string;
    }>({
        isOpen: false,
        tableId: '',
        title: '',
        message: ''
    });

    const [urlEditModal, setUrlEditModal] = useState<{
        isOpen: boolean;
        tableId: string;
        url: string;
    }>({
        isOpen: false,
        tableId: '',
        url: ''
    });

    const [mockupConfig, setMockupConfig] = useState<MockupConfig | null>(() => {
        const cached = localStorage.getItem('qr_mockup_cache');
        return cached ? JSON.parse(cached) : null;
    });
    const [baseDomain, setBaseDomain] = useState(() => {
        const cached = localStorage.getItem('qr_mockup_cache');
        if (cached) {
            const parsed = JSON.parse(cached);
            return parsed.baseDomain || '';
        }
        return '';
    });
    const [isDesignModalOpen, setIsDesignModalOpen] = useState(false);
    const [isDownloading, setIsDownloading] = useState<string | null>(null);
    const [isProcessing, setIsProcessing] = useState(false);

    useEffect(() => {
        const q = query(collection(db, 'tables'), orderBy('number', 'asc'));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const tableData = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as Table[];
            setTables(tableData);
            localStorage.setItem('tables_cache', JSON.stringify(tableData));
            setLoading(false);
        });

        const fetchConfig = async () => {
            try {
                const docRef = doc(db, 'settings', 'qr_mockup');
                const docSnap = await getDoc(docRef);
                if (docSnap.exists()) {
                    const data = docSnap.data();
                    setMockupConfig(data as any);
                    localStorage.setItem('qr_mockup_cache', JSON.stringify(data));
                    if (data.baseDomain) setBaseDomain(data.baseDomain);
                }
            } catch (err) {
                console.error(err);
            }
        };
        fetchConfig();

        return () => unsubscribe();
    }, []);

    const filteredTables = useMemo(() => {
        if (!searchQuery.trim()) return tables;
        const query = searchQuery.toLowerCase().trim();
        return tables.filter(table =>
            table.number.toLowerCase().includes(query) ||
            table.status.toLowerCase().includes(query) ||
            table.capacity.toString().includes(query)
        );
    }, [tables, searchQuery]);


    const getEncryptedUrl = (number: string) => {
        const token = btoa(`hs-table-${number}`);
        const cleanDomain = baseDomain.endsWith('/') ? baseDomain.slice(0, -1) : baseDomain;
        return `${cleanDomain}/menu?t=${token}`;
    };

    const handleFormSubmit = async (data: { number: string; capacity: number }) => {
        const qrUrl = getEncryptedUrl(data.number);
        if (editingTable) {
            await updateDoc(doc(db, 'tables', editingTable.id), {
                number: data.number,
                capacity: data.capacity,
                qrUrl
            });
        } else {
            await addDoc(collection(db, 'tables'), {
                number: data.number,
                capacity: Number(data.capacity),
                status: 'available',
                isActive: true,
                qrUrl,
                createdAt: serverTimestamp()
            });
        }
    };

    const handleDelete = async () => {
        setIsProcessing(true);
        try {
            if (confirmModal.title === "Delete Table") {
                await deleteDoc(doc(db, 'tables', confirmModal.tableId));
            } else {
                const table = tables.find(t => t.id === confirmModal.tableId);
                if (table) {
                    await updateDoc(doc(db, 'tables', table.id), { isActive: !table.isActive });
                }
            }
            setConfirmModal({ ...confirmModal, isOpen: false });
        } catch (err) {
            console.error(err);
        } finally {
            setIsProcessing(false);
        }
    };

    const handleDownloadRawQR = async (table: Table) => {
        setIsDownloading(table.id + '-raw');
        try {
            const qrSvg = document.getElementById(`qr-${table.id}`) as any;
            if (!qrSvg) throw new Error("QR SVG not found");

            const svgData = new XMLSerializer().serializeToString(qrSvg);
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            const qrImg = new Image();
            qrImg.src = 'data:image/svg+xml;base64,' + btoa(svgData);

            await new Promise((resolve) => {
                qrImg.onload = resolve;
            });

            canvas.width = 1000;
            canvas.height = 1000;
            ctx.fillStyle = 'white';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(qrImg, 50, 50, 900, 900);

            const link = document.createElement('a');
            link.download = `Table-${table.number}-Pure-QR.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();
        } catch (err) {
            console.error(err);
        } finally {
            setIsDownloading(null);
        }
    };

    const handleDownloadBrandedCard = async (table: Table) => {
        if (!mockupConfig) {
            alert("Please setup QR Design Mockup first!");
            setIsDesignModalOpen(true);
            return;
        }

        setIsDownloading(table.id + '-branded');
        try {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            const bgImg = new Image();
            bgImg.crossOrigin = "anonymous";
            bgImg.src = mockupConfig.imageUrl;

            await new Promise((resolve, reject) => {
                bgImg.onload = resolve;
                bgImg.onerror = reject;
            });

            const imgW = bgImg.naturalWidth;
            const imgH = bgImg.naturalHeight;
            canvas.width = imgW;
            canvas.height = imgH;
            ctx.drawImage(bgImg, 0, 0);

            const qrSvg = document.getElementById(`qr-${table.id}`) as any;
            if (!qrSvg) throw new Error("QR SVG not found");

            const svgData = new XMLSerializer().serializeToString(qrSvg);
            const qrImg = new Image();
            qrImg.src = 'data:image/svg+xml;base64,' + btoa(svgData);

            await new Promise((resolve) => {
                qrImg.onload = resolve;
            });

            const qrW = (mockupConfig.qrSize / 100) * imgW;
            const centerX = (mockupConfig.qrX / 100) * imgW;
            const centerY = (mockupConfig.qrY / 100) * imgH;
            const destX = centerX - (qrW / 2);
            const destY = centerY - (qrW / 2);

            ctx.fillStyle = 'white';
            ctx.fillRect(destX, destY, qrW, qrW);

            const padding = qrW * 0.1;
            const qrSizeWithPadding = qrW - (padding * 2);
            ctx.drawImage(qrImg, destX + padding, destY + padding, qrSizeWithPadding, qrSizeWithPadding);

            const link = document.createElement('a');
            link.download = `Table-${table.number}-Branded.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();
        } catch (err) {
            console.error(err);
        } finally {
            setIsDownloading(null);
        }
    };

    const handleDownloadCounterQR = async () => {
        setIsDownloading('counter-qr');
        try {
            const qrSvg = document.getElementById('counter-qr-hidden') as any;
            if (!qrSvg) throw new Error("Hidden QR component not found");

            const svgData = new XMLSerializer().serializeToString(qrSvg);
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            const qrImg = new Image();
            qrImg.src = 'data:image/svg+xml;base64,' + btoa(svgData);

            await new Promise((resolve) => {
                qrImg.onload = resolve;
            });

            canvas.width = 1000;
            canvas.height = 1000;
            ctx.fillStyle = 'white';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(qrImg, 50, 50, 900, 900);

            const link = document.createElement('a');
            link.download = `HafizSons-Counter-QR.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();
        } catch (err) {
            console.error(err);
        } finally {
            setIsDownloading(null);
        }
    };

    const handleDownloadCounterBranded = async () => {
        if (!mockupConfig) {
            alert("Please setup QR Design Mockup first!");
            setIsDesignModalOpen(true);
            return;
        }

        setIsDownloading('counter-branded');
        try {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            const bgImg = new Image();
            bgImg.crossOrigin = "anonymous";
            bgImg.src = mockupConfig.imageUrl;

            await new Promise((resolve, reject) => {
                bgImg.onload = resolve;
                bgImg.onerror = reject;
            });

            const imgW = bgImg.naturalWidth;
            const imgH = bgImg.naturalHeight;
            canvas.width = imgW;
            canvas.height = imgH;
            ctx.drawImage(bgImg, 0, 0);

            const qrSvg = document.getElementById(`counter-qr-hidden`) as any;
            if (!qrSvg) throw new Error("QR SVG not found");

            const svgData = new XMLSerializer().serializeToString(qrSvg);
            const qrImg = new Image();
            qrImg.src = 'data:image/svg+xml;base64,' + btoa(svgData);

            await new Promise((resolve) => {
                qrImg.onload = resolve;
            });

            const qrW = (mockupConfig.qrSize / 100) * imgW;
            const centerX = (mockupConfig.qrX / 100) * imgW;
            const centerY = (mockupConfig.qrY / 100) * imgH;
            const destX = centerX - (qrW / 2);
            const destY = centerY - (qrW / 2);

            ctx.fillStyle = 'white';
            ctx.fillRect(destX, destY, qrW, qrW);

            const padding = qrW * 0.1;
            const qrSizeWithPadding = qrW - (padding * 2);
            ctx.drawImage(qrImg, destX + padding, destY + padding, qrSizeWithPadding, qrSizeWithPadding);

            const link = document.createElement('a');
            link.download = `HafizSons-Counter-Kiosk.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();
        } catch (err) {
            console.error(err);
        } finally {
            setIsDownloading(null);
        }
    };

    const handleCopyCounterLink = () => {
        const url = baseDomain.endsWith('/') ? `${baseDomain}menu?kiosk=${btoa('hs-counter')}` : `${baseDomain}/menu?kiosk=${btoa('hs-counter')}`;
        navigator.clipboard.writeText(url);
        alert("Counter Ordering Link copied!");
    };

    const handleDownloadMenuQR = async () => {
        setIsDownloading('general-menu');
        try {

            // Create a temporary container for the QR
            const div = document.createElement('div');
            div.style.display = 'none';
            document.body.appendChild(div);

            // We'll use a hidden canvas to render the QR
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            // Using standard QR code generation logic
            const qrSize = 1000;
            canvas.width = qrSize;
            canvas.height = qrSize;

            // For general menu, we'll use a simple approach using an image creator
            // OR we can add a hidden QRCodeSVG component in the render and reference it
            const qrSvg = document.getElementById('general-menu-qr-hidden') as any;
            if (!qrSvg) throw new Error("Hidden QR component not found");

            const svgData = new XMLSerializer().serializeToString(qrSvg);
            const qrImg = new Image();
            qrImg.src = 'data:image/svg+xml;base64,' + btoa(svgData);

            await new Promise((resolve) => {
                qrImg.onload = resolve;
            });

            ctx.fillStyle = 'white';
            ctx.fillRect(0, 0, qrSize, qrSize);
            ctx.drawImage(qrImg, 50, 50, 900, 900);

            const link = document.createElement('a');
            link.download = `HafizSons-General-Menu-QR.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();

            document.body.removeChild(div);
        } catch (err) {
            console.error(err);
            alert("Failed to generate Menu QR. Please try again.");
        } finally {
            setIsDownloading(null);
        }
    };

    return (
        <div className="p-6 space-y-8 max-w-[1400px] mx-auto min-h-screen pb-20">
            {/* Hidden QR for General Menu Generation */}
            <div className="hidden">
                <QRCodeSVG
                    id="general-menu-qr-hidden"
                    value={baseDomain.endsWith('/') ? `${baseDomain}menu` : `${baseDomain}/menu`}
                    size={1000}
                    level="H"
                />
                <QRCodeSVG
                    id="counter-qr-hidden"
                    value={baseDomain.endsWith('/') ? `${baseDomain}menu?kiosk=${btoa('hs-counter')}` : `${baseDomain}/menu?kiosk=${btoa('hs-counter')}`}
                    size={1000}
                    level="H"
                />
            </div>

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="flex items-center gap-3">
                    <div className="size-12 rounded-2xl bg-primary flex items-center justify-center shadow-lg shadow-primary/20">
                        <LayoutGrid className="text-black" size={24} />
                    </div>
                    <div>
                        <h1 className="text-xl font-black text-text-main tracking-tight uppercase leading-none">Table Management</h1>
                        <p className="text-text-muted text-[10px] font-bold uppercase tracking-widest mt-1">Manage restaurant layout & QR orders</p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <DomainConfig
                        baseDomain={baseDomain}
                        setBaseDomain={setBaseDomain}
                        mockupConfig={mockupConfig}
                    />

                    <button
                        onClick={handleDownloadMenuQR}
                        disabled={isDownloading === 'general-menu'}
                        className="flex items-center gap-2 bg-surface h-10 px-4 rounded-xl border border-border-subtle hover:border-primary/20 transition-all cursor-pointer group disabled:opacity-50"
                    >
                        {isDownloading === 'general-menu' ? (
                            <Loader2 className="text-primary animate-spin" size={18} />
                        ) : (
                            <QrCode className="text-primary" size={18} />
                        )}
                        <span className="text-[10px] font-black text-text-main uppercase tracking-widest">Menu QR</span>
                    </button>

                    <div className="flex bg-surface rounded-xl border border-border-subtle overflow-hidden">
                        <button
                            onClick={handleDownloadCounterQR}
                            disabled={isDownloading === 'counter-qr'}
                            className="flex items-center gap-2 h-10 px-4 border-r border-border-subtle hover:bg-surface-lighter transition-all cursor-pointer disabled:opacity-50"
                            title="Download Raw QR"
                        >
                            {isDownloading === 'counter-qr' ? (
                                <Loader2 className="text-indigo-400 animate-spin" size={18} />
                            ) : (
                                <QrCode className="text-indigo-400" size={18} />
                            )}
                            <span className="text-[10px] font-black text-text-main uppercase tracking-widest">Kiosk QR</span>
                        </button>
                        <button
                            onClick={handleDownloadCounterBranded}
                            disabled={isDownloading === 'counter-branded'}
                            className="flex items-center justify-center size-10 hover:bg-surface-lighter transition-all cursor-pointer border-r border-border-subtle text-indigo-400"
                            title="Download Branded Card"
                        >
                            {isDownloading === 'counter-branded' ? (
                                <Loader2 className="text-indigo-400 animate-spin" size={18} />
                            ) : (
                                <ImageIcon className="text-indigo-400" size={18} />
                            )}
                        </button>
                        <button
                            onClick={handleCopyCounterLink}
                            className="flex items-center justify-center size-10 hover:bg-surface-lighter transition-all cursor-pointer text-indigo-400"
                            title="Copy Link"
                        >
                            <Copy className="text-indigo-400" size={18} />
                        </button>
                    </div>

                    <button
                        onClick={() => setIsDesignModalOpen(true)}
                        className="flex items-center gap-2 bg-surface h-10 px-4 rounded-xl border border-border-subtle hover:border-primary/20 transition-all cursor-pointer group"
                    >
                        <Paintbrush className="text-primary" size={18} />
                        <span className="text-[10px] font-black text-text-main uppercase tracking-widest">Mockup</span>
                    </button>

                    <button
                        onClick={() => {
                            setEditingTable(null);
                            setIsModalOpen(true);
                        }}
                        className="flex items-center gap-2 bg-primary h-10 px-6 rounded-xl hover:scale-105 transition-all text-black cursor-pointer shadow-lg shadow-primary/10"
                    >
                        <Plus className="text-black" size={18} strokeWidth={3} />
                        <span className="text-[10px] font-black uppercase tracking-widest">Add Table</span>
                    </button>
                </div>
            </div>

            {loading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 animate-pulse">
                    {[1, 2, 3, 4, 5, 6, 7, 8].map(i => (
                        <div key={i} className="h-64 bg-surface border border-border-subtle rounded-3xl"></div>
                    ))}
                </div>
            ) : tables.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 md:py-32 bg-surface rounded-[2.5rem] border border-border-subtle space-y-6 shadow-2xl relative overflow-hidden animate-in fade-in zoom-in duration-500 px-6">
                    <div className="size-20 md:size-24 rounded-[2rem] bg-surface-light flex items-center justify-center text-text-muted rotate-3 group-hover:rotate-0 transition-transform">
                        <LayoutGrid className="size-10 md:size-12" strokeWidth={1} />
                    </div>
                    <div className="text-center space-y-2">
                        <h3 className="text-xl md:text-2xl font-black text-text-main uppercase tracking-tight">No Tables Configured</h3>
                        <p className="text-text-muted text-xs md:text-sm max-w-sm mx-auto font-medium">Add your restaurant tables to generate unique QR codes for digital ordering and management.</p>
                    </div>
                    <button
                        onClick={() => {
                            setEditingTable(null);
                            setIsModalOpen(true);
                        }}
                        className="flex items-center gap-3 bg-primary/10 hover:bg-primary/20 text-primary px-8 py-4 rounded-2xl font-black text-[10px] md:text-xs uppercase tracking-[0.2em] transition-all hover:scale-105 active:scale-95 border border-primary/20 cursor-pointer w-full sm:w-auto justify-center"
                    >
                        <Plus size={16} strokeWidth={3} />
                        Add First Table
                    </button>
                </div>
            ) : filteredTables.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 md:py-32 bg-surface rounded-[2.5rem] border border-border-subtle space-y-6 shadow-2xl relative overflow-hidden animate-in fade-in zoom-in duration-500 px-6">
                    <div className="size-20 md:size-24 rounded-[2rem] bg-surface-light flex items-center justify-center text-text-muted rotate-3">
                        <SearchX className="size-10 md:size-12" strokeWidth={1} />
                    </div>
                    <div className="text-center space-y-2">
                        <h3 className="text-xl md:text-2xl font-black text-text-main uppercase tracking-tight">No Matching Tables</h3>
                        <p className="text-text-muted text-xs md:text-sm max-w-sm mx-auto font-medium">
                            We couldn't find any tables matching "{searchQuery}". Try a different search term.
                        </p>
                    </div>
                    <button
                        onClick={() => {
                            setEditingTable(null);
                            setIsModalOpen(true);
                        }}
                        className="flex items-center gap-3 bg-primary/10 hover:bg-primary/20 text-primary px-8 py-4 rounded-2xl font-black text-[10px] md:text-xs uppercase tracking-[0.2em] transition-all hover:scale-105 active:scale-95 border border-primary/20 cursor-pointer w-full sm:w-auto justify-center"
                    >
                        <Plus size={16} strokeWidth={3} />
                        Add New Table
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {filteredTables.map(table => (
                        <TableCard
                            key={table.id}
                            table={table}
                            isDownloading={isDownloading}
                            onEdit={(t) => { setEditingTable(t); setIsModalOpen(true); }}
                            onToggleActive={(t) => setConfirmModal({
                                isOpen: true,
                                tableId: t.id,
                                title: t.isActive ? "Deactivate?" : "Activate?",
                                message: t.isActive ? "Disable scanning?" : "Enable scanning?"
                            })}
                            onDelete={(t) => setConfirmModal({
                                isOpen: true,
                                tableId: t.id,
                                title: "Delete Table",
                                message: `Delete Table ${t.number} and all its data?`
                            })}
                            onEditUrl={(t) => setUrlEditModal({
                                isOpen: true,
                                tableId: t.id,
                                url: t.qrUrl
                            })}
                            onDownloadRaw={handleDownloadRawQR}
                            onDownloadBranded={handleDownloadBrandedCard}
                        />
                    ))}
                </div>
            )}


            <TableFormModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSubmit={handleFormSubmit}
                editingTable={editingTable}
            />

            <UrlEditModal
                isOpen={urlEditModal.isOpen}
                tableId={urlEditModal.tableId}
                url={urlEditModal.url}
                onClose={() => setUrlEditModal({ ...urlEditModal, isOpen: false })}
            />

            <ConfirmationModal
                isOpen={confirmModal.isOpen}
                onClose={() => setConfirmModal({ ...confirmModal, isOpen: false })}
                onConfirm={handleDelete}
                title={confirmModal.title}
                message={confirmModal.message}
                isLoading={isProcessing}
                confirmText={confirmModal.title === "Delete Table" ? "Delete" : (confirmModal.title === "Deactivate" ? "Deactivate" : "Activate")}
                variant={confirmModal.title === "Delete Table" ? "danger" : (confirmModal.title === "Deactivate" ? "danger" : "primary")}
            />

            {isDesignModalOpen && (
                <QRDesignModal
                    onClose={() => setIsDesignModalOpen(false)}
                    config={mockupConfig}
                    onSave={async (newConfig: MockupConfig) => {
                        await setDoc(doc(db, 'settings', 'qr_mockup'), newConfig, { merge: true });
                        setMockupConfig(newConfig);
                    }}
                />
            )}
        </div>
    );
}
