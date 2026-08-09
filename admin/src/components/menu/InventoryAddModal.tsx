import { useState, useRef, useMemo } from 'react';
import { 
    X, 
    FileSpreadsheet, 
    CheckCircle2, 
    ArrowRight, 
    Loader2, 
    Search, 
    Sparkles, 
    Boxes, 
    Database, 
    Sliders, 
    AlertCircle,
    Check,
    HelpCircle,
    PlusCircle,
    Trash2
} from 'lucide-react';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import axios from 'axios';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useConfig } from '../../context/ConfigContext';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import { useMenuStore } from '../../store/useMenuStore';
import { logInventoryTransaction } from '../../utils/inventory_control';
import { isTauriEnvironment } from '../../utils/tauriUtils';

if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;
}

export interface InventoryAddModalProps {
    isOpen: boolean;
    onClose: () => void;
    onAddSuccess?: () => void;
}

export interface MatchRule {
    id: string;
    targetField: 'barcode' | 'title' | 'model' | 'category' | 'id';
    fileColumn: string;
}

export default function InventoryAddModal({ isOpen, onClose, onAddSuccess }: InventoryAddModalProps) {
    const { activeBranchId, businessId, isFirebaseLegacy, user } = useAuth();
    const { settings } = useConfig();
    const { products: dbProducts, sync: syncMenu } = useMenuStore();
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Step 1: Upload, Step 2: Mapping, Step 3: Diff Preview, Step 4: Progress
    const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

    // Raw File Data
    const [fileName, setFileName] = useState<string>('');
    const [rawHeaders, setRawHeaders] = useState<string[]>([]);
    const [rawRows, setRawRows] = useState<Record<string, any>[]>([]);
    const [parsingError, setParsingError] = useState<string | null>(null);

    // Dynamic Multi-Column Match Rules
    const [matchRules, setMatchRules] = useState<MatchRule[]>([
        { id: 'rule-1', targetField: 'title', fileColumn: '' }
    ]);

    // Quantity & Attributes Mappings
    const [quantityFileColumn, setQuantityFileColumn] = useState<string>('');
    const [retailPriceFileColumn, setRetailPriceFileColumn] = useState<string>('');
    const [wholesalePriceFileColumn, setWholesalePriceFileColumn] = useState<string>('');
    const [companyPriceFileColumn, setCompanyPriceFileColumn] = useState<string>('');
    const [costPriceFileColumn, setCostPriceFileColumn] = useState<string>('');
    const [batchFileColumn, setBatchFileColumn] = useState<string>('');
    const [expiryFileColumn, setExpiryFileColumn] = useState<string>('');

    // Step 3 Filtering
    const [previewSearch, setPreviewSearch] = useState<string>('');
    const [previewFilter, setPreviewFilter] = useState<'all' | 'matched' | 'unmatched'>('all');
    const [excludedRowIndices, setExcludedRowIndices] = useState<Set<number>>(new Set());

    // Step 4 Execution State
    const [isExecuting, setIsExecuting] = useState<boolean>(false);
    const [executionProgress, setExecutionProgress] = useState<number>(0);
    const [executionResult, setExecutionResult] = useState<{ updated: number; skipped: number; failed: number } | null>(null);

    const cancelRef = useRef<boolean>(false);

    // --- RESET STATE ---
    const handleReset = () => {
        setStep(1);
        setFileName('');
        setRawHeaders([]);
        setRawRows([]);
        setParsingError(null);
        setMatchRules([{ id: 'rule-1', targetField: 'title', fileColumn: '' }]);
        setQuantityFileColumn('');
        setRetailPriceFileColumn('');
        setWholesalePriceFileColumn('');
        setCompanyPriceFileColumn('');
        setCostPriceFileColumn('');
        setBatchFileColumn('');
        setExpiryFileColumn('');
        setPreviewSearch('');
        setPreviewFilter('all');
        setExcludedRowIndices(new Set());
        setIsExecuting(false);
        setExecutionProgress(0);
        setExecutionResult(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    // --- FIELD MATCH CHECKER ---
    const normalizeStr = (s: any): string => {
        return String(s || '').trim().toLowerCase();
    };

    const normalizeCompact = (s: any): string => {
        return String(s || '').replace(/[\s\-_/()]/g, '').toLowerCase();
    };

    const checkFieldMatch = (product: any, targetField: MatchRule['targetField'], fileVal: string): boolean => {
        const cleanVal = normalizeStr(fileVal);
        if (!cleanVal) return true;

        const compactVal = normalizeCompact(fileVal);

        if (targetField === 'barcode') {
            const barcodeMatch = product.barcode && (normalizeStr(product.barcode) === cleanVal || normalizeCompact(product.barcode) === compactVal);
            const barcodesArrayMatch = product.barcodes && Array.isArray(product.barcodes) && product.barcodes.some((bc: any) => normalizeStr(bc) === cleanVal || normalizeCompact(bc) === compactVal);
            const qrcodeMatch = product.qrcode && (normalizeStr(product.qrcode) === cleanVal || normalizeCompact(product.qrcode) === compactVal);
            return Boolean(barcodeMatch || barcodesArrayMatch || qrcodeMatch);
        }

        if (targetField === 'title') {
            const titleMatch = product.title && (normalizeStr(product.title) === cleanVal || normalizeCompact(product.title) === compactVal);
            const descMatch = product.description && (normalizeStr(product.description) === cleanVal || normalizeCompact(product.description) === compactVal);
            const nameMatch = product.name && (normalizeStr(product.name) === cleanVal || normalizeCompact(product.name) === compactVal);
            const urduMatch = product.urduTitle && (normalizeStr(product.urduTitle) === cleanVal || normalizeCompact(product.urduTitle) === compactVal);
            return Boolean(titleMatch || descMatch || nameMatch || urduMatch);
        }

        if (targetField === 'model') {
            const modelStrMatch = product.model && (normalizeStr(product.model) === cleanVal || normalizeCompact(product.model) === compactVal);
            const modelsArrayMatch = product.models && Array.isArray(product.models) && product.models.some((m: any) => normalizeStr(m) === cleanVal || normalizeCompact(m) === compactVal);
            const formulaStrMatch = product.formula && (normalizeStr(product.formula) === cleanVal || normalizeCompact(product.formula) === compactVal);
            const formulasArrayMatch = product.formulas && Array.isArray(product.formulas) && product.formulas.some((f: any) => normalizeStr(f) === cleanVal || normalizeCompact(f) === compactVal);
            const modelNumMatch = product.modelNumber && (normalizeStr(product.modelNumber) === cleanVal || normalizeCompact(product.modelNumber) === compactVal);
            const subtitleMatch = product.subtitle && (normalizeStr(product.subtitle) === cleanVal || normalizeCompact(product.subtitle) === compactVal);

            return Boolean(modelStrMatch || modelsArrayMatch || formulaStrMatch || formulasArrayMatch || modelNumMatch || subtitleMatch);
        }

        if (targetField === 'category') {
            const catMatch = product.category && (normalizeStr(product.category) === cleanVal || normalizeCompact(product.category) === compactVal);
            const vendorMatch = product.vendor && (normalizeStr(product.vendor) === cleanVal || normalizeCompact(product.vendor) === compactVal);
            return Boolean(catMatch || vendorMatch);
        }

        if (targetField === 'id') {
            return Boolean(normalizeStr(product.id) === cleanVal);
        }

        return false;
    };

    // --- AUTO DETECT COLUMNS ---
    const autoDetectColumns = (headers: string[]) => {
        let matchColBarcode = '';
        let matchColTitle = '';
        let matchColModel = '';
        let qtyCol = '';
        let retailCol = '';
        let wholesaleCol = '';
        let companyPriceCol = '';
        let costCol = '';
        let batchCol = '';
        let expCol = '';

        headers.forEach(header => {
            const clean = header.toLowerCase().trim();

            if (!matchColBarcode && ['barcode', 'bar code', 'sku', 'code', 'b.code', 'upc'].includes(clean)) {
                matchColBarcode = header;
            }
            if (!matchColTitle && ['item description', 'description', 'title', 'item name', 'product name', 'name'].includes(clean)) {
                matchColTitle = header;
            }
            if (!matchColModel && ['model', 'formula', 'model no', 'model number', 'subtitle'].includes(clean)) {
                matchColModel = header;
            }

            if (!qtyCol && ['qty', 'quantity', 'stock', 'c.q', 'cq', 'add qty', 'count', 'units'].some(alias => clean.includes(alias))) {
                qtyCol = header;
            }

            if (!retailCol && ['retail price', 'selling price', 'sale price', 'retail rate', 'retail', 'r.price', 'r.rate', 'price', 'rate'].some(alias => clean.includes(alias))) {
                retailCol = header;
            }

            if (!wholesaleCol && ['wholesale price', 'wholesale rate', 'ws price', 'w.price', 'thok rate', 'thok price', 'w.rate'].some(alias => clean.includes(alias))) {
                wholesaleCol = header;
            }

            if (!companyPriceCol && ['company price', 'company rate', 'cp price', 'cp rate', 'c.price', 'cp'].some(alias => clean.includes(alias))) {
                companyPriceCol = header;
            }

            if (!costCol && ['cost price', 'cost', 'purchase price', 'buying price', 'cost rate', 'p.price', 'c.price', 'trade price', 'tp'].some(alias => clean.includes(alias))) {
                costCol = header;
            }

            if (!batchCol && ['batch', 'batch no', 'lot', 'lot no'].some(alias => clean.includes(alias))) {
                batchCol = header;
            }

            if (!expCol && ['expiry', 'exp date', 'expiry date', 'exp'].some(alias => clean.includes(alias))) {
                expCol = header;
            }
        });

        const detectedRules: MatchRule[] = [];
        if (matchColBarcode) detectedRules.push({ id: `rule-${Date.now()}-1`, targetField: 'barcode', fileColumn: matchColBarcode });
        if (matchColTitle) detectedRules.push({ id: `rule-${Date.now()}-2`, targetField: 'title', fileColumn: matchColTitle });
        if (matchColModel) detectedRules.push({ id: `rule-${Date.now()}-3`, targetField: 'model', fileColumn: matchColModel });

        if (detectedRules.length === 0) {
            detectedRules.push({ id: 'rule-1', targetField: 'title', fileColumn: headers[0] || '' });
        }

        setMatchRules(detectedRules);
        setQuantityFileColumn(qtyCol || headers[1] || headers[0] || '');
        setRetailPriceFileColumn(retailCol);
        setWholesalePriceFileColumn(wholesaleCol);
        setCompanyPriceFileColumn(companyPriceCol);
        setCostPriceFileColumn(costCol);
        setBatchFileColumn(batchCol);
        setExpiryFileColumn(expCol);
    };

    // --- FILE UPLOAD HANDLER ---
    const handleFileUpload = async (file: File) => {
        setParsingError(null);
        setFileName(file.name);
        const extension = file.name.split('.').pop()?.toLowerCase();

        if (extension === 'csv') {
            Papa.parse(file, {
                header: true,
                skipEmptyLines: true,
                complete: (results) => {
                    if (results.meta.fields && results.meta.fields.length > 0) {
                        setRawHeaders(results.meta.fields);
                        setRawRows(results.data as Record<string, any>[]);
                        autoDetectColumns(results.meta.fields);
                        setStep(2);
                    } else {
                        setParsingError('Could not detect headers in CSV file.');
                    }
                },
                error: (err) => setParsingError(`CSV parsing error: ${err.message}`)
            });
        } else if (extension === 'xlsx' || extension === 'xls') {
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const data = new Uint8Array(e.target?.result as ArrayBuffer);
                    const workbook = XLSX.read(data, { type: 'array' });
                    const sheetName = workbook.SheetNames[0];
                    const worksheet = workbook.Sheets[sheetName];
                    const jsonData = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, { header: 1 });

                    if (jsonData.length > 1) {
                        const headers = (jsonData[0] as any[]).map(h => String(h).trim()).filter(Boolean);
                        const rows = jsonData.slice(1).map((rowArray: any) => {
                            const rowObj: Record<string, any> = {};
                            headers.forEach((h, idx) => {
                                rowObj[h] = (rowArray as any[])[idx] ?? '';
                            });
                            return rowObj;
                        }).filter((row: any) => Object.values(row).some(v => String(v).trim() !== ''));

                        setRawHeaders(headers);
                        setRawRows(rows);
                        autoDetectColumns(headers);
                        setStep(2);
                    } else {
                        setParsingError('Excel file appears empty or missing rows.');
                    }
                } catch (err: any) {
                    setParsingError(`Excel read error: ${err.message}`);
                }
            };
            reader.readAsArrayBuffer(file);
        } else {
            setParsingError('Unsupported format. Please upload Excel (.xlsx, .xls) or CSV (.csv) file.');
        }
    };

    // --- COMPUTE INCREMENTAL STOCK & PRICES ---
    const parsedMatchedItems = useMemo(() => {
        if (matchRules.length === 0 || !quantityFileColumn || rawRows.length === 0) return [];

        const activeRules = matchRules.filter(r => r.fileColumn.trim() !== '');

        return rawRows.map((row, index) => {
            const rawQtyVal = row[quantityFileColumn];
            const addedQty = parseFloat(String(rawQtyVal || '0').replace(/[^0-9.]/g, '')) || 0;

            let matchedDbItem: any = null;

            if (activeRules.length > 0) {
                matchedDbItem = dbProducts.find(product => {
                    const rulesWithVal = activeRules.filter(r => normalizeStr(row[r.fileColumn]) !== '');
                    if (rulesWithVal.length === 0) return false;

                    return rulesWithVal.every(rule => {
                        const rowVal = String(row[rule.fileColumn] || '');
                        return checkFieldMatch(product, rule.targetField, rowVal);
                    });
                });
            }

            const currentStock = matchedDbItem ? (matchedDbItem.inventoryConfig?.currentStock ?? 0) : 0;
            const newTotalStock = currentStock + addedQty;

            // Optional Prices
            const newRetailPrice = retailPriceFileColumn && row[retailPriceFileColumn] !== undefined && String(row[retailPriceFileColumn]).trim() !== ''
                ? parseFloat(String(row[retailPriceFileColumn]).replace(/[^0-9.]/g, ''))
                : undefined;

            const newWholesalePrice = wholesalePriceFileColumn && row[wholesalePriceFileColumn] !== undefined && String(row[wholesalePriceFileColumn]).trim() !== ''
                ? parseFloat(String(row[wholesalePriceFileColumn]).replace(/[^0-9.]/g, ''))
                : undefined;

            const newCompanyPrice = companyPriceFileColumn && row[companyPriceFileColumn] !== undefined && String(row[companyPriceFileColumn]).trim() !== ''
                ? parseFloat(String(row[companyPriceFileColumn]).replace(/[^0-9.]/g, ''))
                : undefined;

            const newCostPrice = costPriceFileColumn && row[costPriceFileColumn] !== undefined && String(row[costPriceFileColumn]).trim() !== ''
                ? parseFloat(String(row[costPriceFileColumn]).replace(/[^0-9.]/g, ''))
                : undefined;

            const batchNo = batchFileColumn ? String(row[batchFileColumn] || '').trim() : undefined;
            const expiryDate = expiryFileColumn ? String(row[expiryFileColumn] || '').trim() : undefined;

            const primaryMatchVal = activeRules.map(r => String(row[r.fileColumn] || '')).filter(Boolean).join(' | ');

            return {
                rowIndex: index,
                rawRow: row,
                keyValue: primaryMatchVal,
                addedQty,
                currentStock,
                newTotalStock,
                newRetailPrice: !isNaN(newRetailPrice as number) ? newRetailPrice : undefined,
                newWholesalePrice: !isNaN(newWholesalePrice as number) ? newWholesalePrice : undefined,
                newCompanyPrice: !isNaN(newCompanyPrice as number) ? newCompanyPrice : undefined,
                newCostPrice: !isNaN(newCostPrice as number) ? newCostPrice : undefined,
                batchNo,
                expiryDate,
                matchedDbItem,
                isMatched: !!matchedDbItem,
                isValidAddition: addedQty > 0,
                isExcluded: excludedRowIndices.has(index)
            };
        });
    }, [rawRows, matchRules, quantityFileColumn, retailPriceFileColumn, wholesalePriceFileColumn, companyPriceFileColumn, costPriceFileColumn, batchFileColumn, expiryFileColumn, dbProducts, excludedRowIndices]);

    const matchedCount = parsedMatchedItems.filter(i => i.isMatched).length;
    const validAdditionsCount = parsedMatchedItems.filter(i => i.isMatched && i.isValidAddition && !i.isExcluded).length;
    const unmatchedCount = parsedMatchedItems.length - matchedCount;

    // Filter Step 3 Rows
    const filteredPreviewItems = useMemo(() => {
        return parsedMatchedItems.filter(item => {
            if (previewFilter === 'matched' && !item.isMatched) return false;
            if (previewFilter === 'unmatched' && item.isMatched) return false;

            if (previewSearch.trim() !== '') {
                const query = previewSearch.toLowerCase().trim();
                const keyMatch = item.keyValue.toLowerCase().includes(query);
                const titleMatch = String(item.matchedDbItem?.title || '').toLowerCase().includes(query);
                return keyMatch || titleMatch;
            }
            return true;
        });
    }, [parsedMatchedItems, previewFilter, previewSearch]);

    // --- EXECUTE BULK INVENTORY ADDITION & RECORD TRANSACTIONS ---
    const handleExecuteInventoryAdd = async () => {
        setStep(4);
        setIsExecuting(true);
        setExecutionProgress(0);
        cancelRef.current = false;

        const isTauri = isTauriEnvironment();
        const itemsToAdd = parsedMatchedItems.filter(i => i.isMatched && i.isValidAddition && !i.isExcluded);
        const { isSqliteLocalEnabled, isMongoLocalEnabled, mongoIp, isSqliteCloudSyncEnabled } = useLocalServerStore.getState();

        let updatedCount = 0;
        let failedCount = 0;

        for (let i = 0; i < itemsToAdd.length; i++) {
            const item = itemsToAdd[i];
            const targetId = item.matchedDbItem.id;
            const currentStock = item.currentStock;
            const newStock = item.newTotalStock;
            const addedQty = item.addedQty;

            try {
                // 1. Prepare Product Inventory Update Payload
                const currentInventoryConfig = item.matchedDbItem.inventoryConfig || {};
                const currentTotalStock = currentInventoryConfig.totalStock ?? currentStock;
                const newTotalLimit = Math.max(currentTotalStock, newStock);

                const updatesPayload: Record<string, any> = {
                    updatedAt: new Date().toISOString(),
                    businessId: isFirebaseLegacy ? null : businessId,
                    inventoryConfig: {
                        ...currentInventoryConfig,
                        mode: 'stock',
                        currentStock: newStock,
                        totalStock: newTotalLimit,
                        expiryDate: item.expiryDate || currentInventoryConfig.expiryDate || ''
                    }
                };

                // Prices update
                if (item.newRetailPrice !== undefined && item.newRetailPrice > 0) {
                    updatesPayload.price = item.newRetailPrice;
                }
                if (item.newWholesalePrice !== undefined && item.newWholesalePrice > 0) {
                    updatesPayload.wholesalePrice = item.newWholesalePrice;
                }
                if (item.newCompanyPrice !== undefined && item.newCompanyPrice > 0) {
                    updatesPayload.companyPrice = item.newCompanyPrice;
                }
                if (item.newCostPrice !== undefined && item.newCostPrice > 0) {
                    updatesPayload.costPrice = item.newCostPrice;
                }

                if (item.batchNo) {
                    const currentBatches = Array.isArray(item.matchedDbItem.batches) ? item.matchedDbItem.batches : [];
                    if (!currentBatches.includes(item.batchNo)) {
                        updatesPayload.batches = [...currentBatches, item.batchNo];
                    }
                }

                // 2. Perform Product Update in DB
                if (isTauri) {
                    const { mongoService } = await import('../../services/mongoService');
                    const rows = await mongoService.find('products', { id: targetId }).catch(() => []);
                    const existingData = rows.length > 0 ? rows[0] : (item.matchedDbItem || {});
                    const mergedData = { ...existingData, ...updatesPayload };
                    await mongoService.updateOne('products', { id: targetId }, mergedData, true);
                } else if (isSqliteLocalEnabled) {
                    const { sqliteService } = await import('../../services/sqliteService');
                    await sqliteService.initialize();

                    const rows = await sqliteService.query('SELECT data FROM products WHERE id = ?', [targetId]);
                    if (rows.length > 0) {
                        const existingData = JSON.parse(rows[0].data);
                        const mergedData = { ...existingData, ...updatesPayload };

                        let syncStatus = 'pending';
                        if (isSqliteCloudSyncEnabled && navigator.onLine) {
                            try {
                                await updateDoc(doc(db, 'products', targetId), {
                                    ...updatesPayload,
                                    updatedAt: serverTimestamp()
                                });
                                syncStatus = 'synced';
                            } catch (fbErr) {
                                console.error('[SQLite Add Inventory Sync] Firestore sync error:', fbErr);
                            }
                        }

                        await sqliteService.run(
                            'INSERT INTO products (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                            [targetId, JSON.stringify(mergedData), new Date().toISOString(), syncStatus]
                        );
                    }
                } else if (isMongoLocalEnabled) {
                    await axios.put(`http://${mongoIp || 'localhost'}:3001/api/products/${targetId}`, updatesPayload, { timeout: 4000 });
                } else {
                    await updateDoc(doc(db, 'products', targetId), {
                        ...updatesPayload,
                        updatedAt: serverTimestamp()
                    });
                }

                // 3. RECORD INVENTORY HISTORY TRANSACTION LOG
                const currentBusinessDate = settings?.businessDate || new Date().toISOString().split('T')[0];
                await logInventoryTransaction({
                    type: 'add',
                    itemId: targetId,
                    itemName: item.matchedDbItem.title || 'Product Stock Add',
                    quantity: addedQty,
                    previousQuantity: currentStock,
                    newQuantity: newStock,
                    trackingMode: 'stock',
                    itemCategory: 'menu_item',
                    branchId: activeBranchId || 'global',
                    userId: user?.uid || 'admin',
                    userName: user?.displayName || user?.email || 'Admin User',
                    notes: `Bulk Inventory Add from file "${fileName}" (Added +${addedQty} units)`,
                    businessDate: currentBusinessDate,
                    items: [
                        {
                            itemId: targetId,
                            itemName: item.matchedDbItem.title || 'Product Stock Add',
                            quantityChange: addedQty,
                            previousQuantity: currentStock,
                            newQuantity: newStock,
                            trackingMode: 'stock',
                            itemCategory: 'menu_item'
                        }
                    ]
                });

                updatedCount++;
            } catch (err) {
                console.error(`Inventory addition failed for ${targetId}:`, err);
                failedCount++;
            }

            if (cancelRef.current) {
                console.log('[InventoryAdd] Addition stopped by user cancellation.');
                break;
            }

            setExecutionProgress(Math.round(((i + 1) / itemsToAdd.length) * 100));
        }

        setIsExecuting(false);
        setExecutionResult({
            updated: updatedCount,
            skipped: parsedMatchedItems.length - updatedCount,
            failed: failedCount
        });

        // Trigger real-time store sync
        syncMenu('inventory-add-complete', null, businessId, isFirebaseLegacy, true);
        if (onAddSuccess) onAddSuccess();
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-300">
            <div className="bg-surface border border-border-subtle rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-text-main">

                {/* Header */}
                <div className="px-6 py-4 bg-surface-light border-b border-border-subtle flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                            <Boxes className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className="text-base font-bold uppercase tracking-tight text-text-main flex items-center gap-2">
                                Bulk Add Stock & Inventory
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-black">
                                    Incremental Addition & Audit Logs
                                </span>
                            </h2>
                            <p className="text-xs text-text-muted">
                                Add stock quantities & update prices (Retail, Wholesale, Cost) from file onto current inventory levels
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        type="button"
                        className="p-2 rounded-xl text-text-muted hover:text-text-main hover:bg-surface-lighter transition-all cursor-pointer"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Step Progress */}
                <div className="px-6 py-3 bg-surface border-b border-border-subtle flex items-center justify-between text-xs font-semibold text-text-muted">
                    {[
                        { num: 1, label: 'Upload File' },
                        { num: 2, label: 'Select Columns' },
                        { num: 3, label: 'Calculation Diff' },
                        { num: 4, label: 'Stock Added' },
                    ].map((st, idx) => (
                        <div key={st.num} className="flex items-center gap-2">
                            <div className={`size-6 rounded-full flex items-center justify-center text-[10px] font-black transition-all ${step === st.num ? 'bg-emerald-500 text-black scale-110 shadow-lg shadow-emerald-500/20' : step > st.num ? 'bg-green-500 text-black' : 'bg-surface-light text-text-muted'}`}>
                                {step > st.num ? <CheckCircle2 className="w-3.5 h-3.5" /> : st.num}
                            </div>
                            <span className={step === st.num ? 'text-text-main font-bold' : ''}>{st.label}</span>
                            {idx < 3 && <ArrowRight className="w-3.5 h-3.5 text-text-muted opacity-40 ml-2" />}
                        </div>
                    ))}
                </div>

                {/* Body Area */}
                <div className="p-6 flex-1 overflow-y-auto custom-scrollbar">

                    {/* STEP 1: UPLOAD FILE */}
                    {step === 1 && (
                        <div className="space-y-6 py-6 max-w-xl mx-auto text-center">
                            <div
                                onClick={() => fileInputRef.current?.click()}
                                className="border-2 border-dashed border-border-subtle hover:border-emerald-500/60 bg-surface-lighter/50 hover:bg-surface-lighter rounded-3xl p-10 transition-all cursor-pointer flex flex-col items-center justify-center space-y-4 group"
                            >
                                <div className="size-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 group-hover:scale-110 transition-transform">
                                    <FileSpreadsheet className="w-8 h-8" />
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-text-main">
                                        Select Stock Addition File (.xlsx / .csv)
                                    </h3>
                                    <p className="text-xs text-text-muted mt-1">
                                        Upload invoice or inventory restock sheet
                                    </p>
                                </div>
                                <span className="px-4 py-2 bg-emerald-500 text-black rounded-xl text-xs font-black uppercase tracking-wider hover:bg-white transition-all shadow-lg shadow-emerald-500/10">
                                    Browse Stock File
                                </span>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept=".xlsx,.xls,.csv"
                                    className="hidden"
                                    onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) handleFileUpload(file);
                                    }}
                                />
                            </div>

                            {parsingError && (
                                <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-2xl text-red-400 text-xs font-medium flex items-center gap-3 text-left">
                                    <AlertCircle className="w-5 h-5 shrink-0" />
                                    <span>{parsingError}</span>
                                </div>
                            )}

                            <div className="p-4 bg-surface-lighter/60 border border-border-subtle rounded-2xl text-left text-xs space-y-2">
                                <div className="font-bold text-text-main flex items-center gap-1.5">
                                    <Sparkles className="w-4 h-4 text-emerald-400" />
                                    How Stock Addition Works:
                                </div>
                                <p className="text-text-muted leading-relaxed">
                                    • Upload stock file with item names, barcodes, models, or categories.<br />
                                    • Multi-column filters allow exact product matching even without barcodes.<br />
                                    • Uploaded Qty will be <strong>ADDED to existing physical stock</strong>.<br />
                                    • Option to update <strong>Retail Price, Wholesale Rate, and Purchase Cost</strong>.<br />
                                    • Every addition automatically creates an audit transaction log in <strong>Inventory History</strong>.
                                </p>
                            </div>
                        </div>
                    )}

                    {/* STEP 2: SELECT COLUMNS */}
                    {step === 2 && (
                        <div className="space-y-6">
                            {/* Match Key & Stock Qty Selectors */}
                            <div className="p-5 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl space-y-4">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <Database className="w-5 h-5 text-emerald-400" />
                                        <h3 className="text-sm font-bold text-text-main uppercase tracking-wider">
                                            1. Multi-Column Item Matching & Stock Quantity
                                        </h3>
                                    </div>
                                    <div className="w-full sm:w-64">
                                        <label className="text-[10px] font-bold uppercase tracking-widest text-emerald-400 block mb-1">
                                            Stock Quantity to ADD (+):
                                        </label>
                                        <select
                                            value={quantityFileColumn}
                                            onChange={(e) => setQuantityFileColumn(e.target.value)}
                                            className="w-full bg-surface border border-emerald-500/50 rounded-xl py-2 px-3 text-xs font-bold text-emerald-400 outline-none focus:border-emerald-500 cursor-pointer"
                                        >
                                            {rawHeaders.map((hdr) => (
                                                <option key={hdr} value={hdr}>{hdr}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                <div className="space-y-3 pt-2">
                                    <p className="text-xs text-text-muted">
                                        Add multiple match rules so products match exactly (e.g. Title = Column 1 AND Model = Column 2):
                                    </p>

                                    {matchRules.map((rule, idx) => (
                                        <div key={rule.id} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 bg-surface border border-border-subtle p-3 rounded-xl">
                                            <div className="flex-1">
                                                <label className="text-[10px] font-bold uppercase tracking-widest text-text-muted block mb-1">
                                                    Match Rule #{idx + 1} - Item Attribute:
                                                </label>
                                                <select
                                                    value={rule.targetField}
                                                    onChange={(e) => {
                                                        const newField = e.target.value as MatchRule['targetField'];
                                                        setMatchRules(prev => prev.map(r => r.id === rule.id ? { ...r, targetField: newField } : r));
                                                    }}
                                                    className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2 px-3 text-xs font-bold text-text-main outline-none focus:border-emerald-500 cursor-pointer"
                                                >
                                                    <option value="title">Item Name / Title</option>
                                                    <option value="barcode">Barcode / SKU / Code</option>
                                                    <option value="model">Model / Subtitle / Formula</option>
                                                    <option value="category">Category / Vendor</option>
                                                    <option value="id">Product ID</option>
                                                </select>
                                            </div>

                                            <div className="flex-1">
                                                <label className="text-[10px] font-bold uppercase tracking-widest text-text-muted block mb-1">
                                                    File Column (Match Key):
                                                </label>
                                                <select
                                                    value={rule.fileColumn}
                                                    onChange={(e) => {
                                                        const newCol = e.target.value;
                                                        setMatchRules(prev => prev.map(r => r.id === rule.id ? { ...r, fileColumn: newCol } : r));
                                                    }}
                                                    className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2 px-3 text-xs font-bold text-text-main outline-none focus:border-emerald-500 cursor-pointer"
                                                >
                                                    <option value="">-- Select File Column --</option>
                                                    {rawHeaders.map((hdr) => (
                                                        <option key={hdr} value={hdr}>{hdr}</option>
                                                    ))}
                                                </select>
                                            </div>

                                            {matchRules.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => setMatchRules(prev => prev.filter(r => r.id !== rule.id))}
                                                    className="self-end sm:self-center p-2.5 rounded-xl text-red-400 hover:bg-red-500/10 border border-transparent hover:border-red-500/20 transition-all cursor-pointer"
                                                    title="Remove match condition"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>
                                    ))}

                                    <button
                                        type="button"
                                        onClick={() => setMatchRules(prev => [...prev, { id: `rule-${Date.now()}`, targetField: 'model', fileColumn: '' }])}
                                        className="px-4 py-2 rounded-xl bg-surface border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer w-fit"
                                    >
                                        <PlusCircle className="w-4 h-4" />
                                        Add Match Rule (Filter)
                                    </button>
                                </div>
                            </div>

                            {/* Optional Extra & Pricing Fields */}
                            <div className="p-4 bg-surface-lighter rounded-2xl border border-border-subtle space-y-4">
                                <h4 className="text-xs font-bold uppercase tracking-wider text-text-main flex items-center gap-2">
                                    <Sliders className="w-4 h-4 text-emerald-400" />
                                    2. Optional Attributes & Price Updates (Retail / Wholesale / Cost)
                                </h4>

                                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                                    <div>
                                        <label className="text-[9px] font-bold uppercase text-emerald-400 block mb-1">
                                            Retail / Sale Price Column
                                        </label>
                                        <select
                                            value={retailPriceFileColumn}
                                            onChange={(e) => setRetailPriceFileColumn(e.target.value)}
                                            className="w-full bg-surface border border-border-subtle rounded-xl py-2 px-2.5 text-xs text-text-main outline-none cursor-pointer"
                                        >
                                            <option value="">-- None / Skip --</option>
                                            {rawHeaders.map((hdr) => (
                                                <option key={hdr} value={hdr}>{hdr}</option>
                                            ))}
                                        </select>
                                    </div>

                                    <div>
                                        <label className="text-[9px] font-bold uppercase text-blue-400 block mb-1">
                                            Wholesale Rate Column
                                        </label>
                                        <select
                                            value={wholesalePriceFileColumn}
                                            onChange={(e) => setWholesalePriceFileColumn(e.target.value)}
                                            className="w-full bg-surface border border-border-subtle rounded-xl py-2 px-2.5 text-xs text-text-main outline-none cursor-pointer"
                                        >
                                            <option value="">-- None / Skip --</option>
                                            {rawHeaders.map((hdr) => (
                                                <option key={hdr} value={hdr}>{hdr}</option>
                                            ))}
                                        </select>
                                    </div>

                                    <div>
                                        <label className="text-[9px] font-bold uppercase text-emerald-400 block mb-1">
                                            Company Rate Column
                                        </label>
                                        <select
                                            value={companyPriceFileColumn}
                                            onChange={(e) => setCompanyPriceFileColumn(e.target.value)}
                                            className="w-full bg-surface border border-border-subtle rounded-xl py-2 px-2.5 text-xs text-text-main outline-none cursor-pointer"
                                        >
                                            <option value="">-- None / Skip --</option>
                                            {rawHeaders.map((hdr) => (
                                                <option key={hdr} value={hdr}>{hdr}</option>
                                            ))}
                                        </select>
                                    </div>

                                    <div>
                                        <label className="text-[9px] font-bold uppercase text-amber-400 block mb-1">
                                            Purchase / Cost Price Column
                                        </label>
                                        <select
                                            value={costPriceFileColumn}
                                            onChange={(e) => setCostPriceFileColumn(e.target.value)}
                                            className="w-full bg-surface border border-border-subtle rounded-xl py-2 px-2.5 text-xs text-text-main outline-none cursor-pointer"
                                        >
                                            <option value="">-- None / Skip --</option>
                                            {rawHeaders.map((hdr) => (
                                                <option key={hdr} value={hdr}>{hdr}</option>
                                            ))}
                                        </select>
                                    </div>

                                    <div>
                                        <label className="text-[9px] font-bold uppercase text-text-muted block mb-1">Batch No Column</label>
                                        <select
                                            value={batchFileColumn}
                                            onChange={(e) => setBatchFileColumn(e.target.value)}
                                            className="w-full bg-surface border border-border-subtle rounded-xl py-2 px-2.5 text-xs text-text-main outline-none cursor-pointer"
                                        >
                                            <option value="">-- None / Skip --</option>
                                            {rawHeaders.map((hdr) => (
                                                <option key={hdr} value={hdr}>{hdr}</option>
                                            ))}
                                        </select>
                                    </div>

                                    <div>
                                        <label className="text-[9px] font-bold uppercase text-text-muted block mb-1">Expiry Date Column</label>
                                        <select
                                            value={expiryFileColumn}
                                            onChange={(e) => setExpiryFileColumn(e.target.value)}
                                            className="w-full bg-surface border border-border-subtle rounded-xl py-2 px-2.5 text-xs text-text-main outline-none cursor-pointer"
                                        >
                                            <option value="">-- None / Skip --</option>
                                            {rawHeaders.map((hdr) => (
                                                <option key={hdr} value={hdr}>{hdr}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* STEP 3: CALCULATION DIFF PREVIEW */}
                    {step === 3 && (
                        <div className="space-y-4">
                            {/* Summary Cards */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl flex items-center justify-between">
                                    <div>
                                        <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">Valid Stock Additions</div>
                                        <div className="text-xl font-black text-emerald-400">{validAdditionsCount} Items</div>
                                    </div>
                                    <PlusCircle className="w-7 h-7 text-emerald-400/40" />
                                </div>

                                <div className="p-3.5 bg-blue-500/10 border border-blue-500/20 rounded-2xl flex items-center justify-between">
                                    <div>
                                        <div className="text-[10px] font-bold uppercase tracking-wider text-blue-400">Matched in Database</div>
                                        <div className="text-xl font-black text-blue-400">{matchedCount} / {parsedMatchedItems.length}</div>
                                    </div>
                                    <Database className="w-7 h-7 text-blue-400/40" />
                                </div>

                                <div className="p-3.5 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex items-center justify-between">
                                    <div>
                                        <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400">Not Found in DB</div>
                                        <div className="text-xl font-black text-amber-400">{unmatchedCount} Items</div>
                                    </div>
                                    <HelpCircle className="w-7 h-7 text-amber-400/40" />
                                </div>
                            </div>

                            {/* Search and Filters */}
                            <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-lighter p-2 rounded-2xl border border-border-subtle">
                                <div className="flex items-center gap-2 bg-surface px-3 py-1.5 rounded-xl border border-border-subtle w-full sm:w-64">
                                    <Search className="w-4 h-4 text-text-muted shrink-0" />
                                    <input
                                        type="text"
                                        placeholder="Search items..."
                                        value={previewSearch}
                                        onChange={(e) => setPreviewSearch(e.target.value)}
                                        className="bg-transparent text-xs text-text-main outline-none w-full placeholder:text-text-muted/50"
                                    />
                                </div>

                                <div className="flex items-center gap-2">
                                    {(['all', 'matched', 'unmatched'] as const).map((filterType) => (
                                        <button
                                            key={filterType}
                                            onClick={() => setPreviewFilter(filterType)}
                                            className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                                                previewFilter === filterType
                                                    ? 'bg-emerald-500 text-black shadow-md'
                                                    : 'text-text-muted hover:text-text-main hover:bg-surface'
                                            }`}
                                        >
                                            {filterType === 'all' && `All (${parsedMatchedItems.length})`}
                                            {filterType === 'matched' && `Matched (${matchedCount})`}
                                            {filterType === 'unmatched' && `Unmatched (${unmatchedCount})`}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Calculation Table */}
                            <div className="border border-border-subtle rounded-2xl overflow-hidden bg-surface max-h-[350px] overflow-y-auto custom-scrollbar">
                                <table className="w-full text-left text-xs">
                                    <thead className="bg-surface-light border-b border-border-subtle text-[10px] font-bold uppercase tracking-wider text-text-muted sticky top-0 z-10">
                                        <tr>
                                            <th className="py-3 px-4">Match Criteria</th>
                                            <th className="py-3 px-4">Matched DB Item</th>
                                            <th className="py-3 px-3 text-center">Current</th>
                                            <th className="py-3 px-3 text-center">Add</th>
                                            <th className="py-3 px-3 text-center">Total</th>
                                            <th className="py-3 px-4 text-center">Price Updates</th>
                                            <th className="py-3 px-4 text-right">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border-subtle/50">
                                        {filteredPreviewItems.map((item) => (
                                            <tr key={item.rowIndex} className={`hover:bg-surface-lighter ${!item.isMatched ? 'bg-amber-500/5' : item.isValidAddition ? 'bg-emerald-500/5' : ''}`}>
                                                <td className="py-2.5 px-4 font-mono font-bold text-text-main text-[11px]">
                                                    {item.keyValue || <span className="italic opacity-40">missing</span>}
                                                </td>

                                                <td className="py-2.5 px-4">
                                                    {item.isMatched ? (
                                                        <div>
                                                            <div className="font-bold text-text-main">{item.matchedDbItem.title}</div>
                                                            <div className="text-[10px] text-text-muted font-mono">{item.matchedDbItem.category || 'General'}</div>
                                                        </div>
                                                    ) : (
                                                        <span className="text-amber-400 italic text-[11px]">No matching product found</span>
                                                    )}
                                                </td>

                                                <td className="py-2.5 px-3 text-center font-mono font-semibold text-text-muted">
                                                    {item.isMatched ? item.currentStock.toLocaleString() : '—'}
                                                </td>

                                                <td className="py-2.5 px-3 text-center font-mono font-bold text-emerald-400">
                                                    {item.isMatched && item.isValidAddition ? `+${item.addedQty.toLocaleString()}` : '0'}
                                                </td>

                                                <td className="py-2.5 px-3 text-center font-mono font-black text-text-main text-xs">
                                                    {item.isMatched ? item.newTotalStock.toLocaleString() : '—'}
                                                </td>

                                                <td className="py-2.5 px-4 text-center font-mono text-[10px]">
                                                    {item.isMatched ? (
                                                        <div className="space-y-0.5">
                                                            {item.newRetailPrice !== undefined && (
                                                                <div className="text-emerald-400">
                                                                    Retail: {item.matchedDbItem.price || 0} → <strong>{item.newRetailPrice}</strong>
                                                                </div>
                                                            )}
                                                            {item.newWholesalePrice !== undefined && (
                                                                <div className="text-blue-400">
                                                                    WS: {item.matchedDbItem.wholesalePrice || 0} → <strong>{item.newWholesalePrice}</strong>
                                                                </div>
                                                            )}
                                                            {item.newCostPrice !== undefined && (
                                                                <div className="text-amber-400">
                                                                    Cost: {item.matchedDbItem.costPrice || 0} → <strong>{item.newCostPrice}</strong>
                                                                </div>
                                                            )}
                                                            {item.newRetailPrice === undefined && item.newWholesalePrice === undefined && item.newCostPrice === undefined && (
                                                                <span className="text-text-muted opacity-50">—</span>
                                                            )}
                                                        </div>
                                                    ) : '—'}
                                                </td>

                                                <td className="py-2.5 px-4 text-right">
                                                    {item.isMatched && item.isValidAddition ? (
                                                        <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px] font-black uppercase">
                                                            Ready
                                                        </span>
                                                    ) : item.isMatched ? (
                                                        <span className="px-2.5 py-1 rounded-full bg-surface-lighter text-text-muted text-[10px] font-bold">
                                                            0 Qty
                                                        </span>
                                                    ) : (
                                                        <span className="px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-400 text-[10px] font-bold">
                                                            Will Skip
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* STEP 4: EXECUTION PROGRESS */}
                    {step === 4 && (
                        <div className="py-12 max-w-md mx-auto text-center space-y-6">
                            {isExecuting ? (
                                <div className="space-y-4">
                                    <div className="size-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 mx-auto animate-pulse">
                                        <Loader2 className="w-8 h-8 animate-spin" />
                                    </div>
                                    <h3 className="text-lg font-bold text-text-main">
                                        Adding Stock & Recording Transactions...
                                    </h3>
                                    <div className="w-full bg-surface-lighter rounded-full h-3 border border-border-subtle overflow-hidden">
                                        <div
                                            className="bg-emerald-500 h-full rounded-full transition-all duration-300"
                                            style={{ width: `${executionProgress}%` }}
                                        />
                                    </div>
                                    <p className="text-xs text-text-muted font-mono">{executionProgress}% Complete</p>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            cancelRef.current = true;
                                            setIsExecuting(false);
                                        }}
                                        className="mt-2 px-6 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-bold hover:bg-red-500/20 transition-all cursor-pointer shadow-sm"
                                    >
                                        Cancel Inventory Add
                                    </button>
                                </div>
                            ) : executionResult ? (
                                <div className="space-y-4 animate-in zoom-in-95 duration-300">
                                    <div className="size-16 rounded-2xl bg-green-500/10 border border-green-500/20 flex items-center justify-center text-green-400 mx-auto">
                                        <Check className="w-8 h-8" />
                                    </div>
                                    <h3 className="text-xl font-black text-text-main">
                                        Stock Added & Inventory Logs Created!
                                    </h3>
                                    <div className="p-4 bg-surface-lighter border border-border-subtle rounded-2xl text-xs space-y-1 text-text-muted">
                                        <div>Items Restocked: <strong className="text-emerald-400">{executionResult.updated}</strong></div>
                                        <div>Skipped / 0 Qty: <strong className="text-text-main">{executionResult.skipped}</strong></div>
                                        {executionResult.failed > 0 && (
                                            <div>Failed: <strong className="text-red-400">{executionResult.failed}</strong></div>
                                        )}
                                        <div className="pt-2 text-[10px] text-emerald-400 font-bold uppercase tracking-wider">
                                            ✓ Inventory Transaction Logs & Prices updated
                                        </div>
                                    </div>
                                </div>
                            ) : null}
                        </div>
                    )}
                </div>

                {/* Footer Controls */}
                <div className="px-6 py-4 bg-surface-light border-t border-border-subtle flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        {step > 1 && step < 4 && (
                            <button
                                type="button"
                                onClick={() => setStep((step - 1) as any)}
                                className="px-5 py-2.5 rounded-xl border border-border-subtle text-text-muted text-xs font-bold hover:text-text-main hover:bg-surface-lighter transition-all cursor-pointer"
                            >
                                Back
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2.5 rounded-xl border border-red-500/20 bg-red-500/5 text-red-400 text-xs font-bold hover:bg-red-500/15 transition-all cursor-pointer"
                        >
                            Cancel
                        </button>
                    </div>

                    <div className="flex items-center gap-3">
                        {step === 4 && !isExecuting ? (
                            <button
                                type="button"
                                onClick={() => {
                                    handleReset();
                                    onClose();
                                }}
                                className="px-6 py-2.5 bg-emerald-500 text-black font-black rounded-xl text-xs uppercase tracking-wider hover:bg-white transition-all cursor-pointer shadow-lg shadow-emerald-500/20"
                            >
                                Done
                            </button>
                        ) : step === 2 ? (
                            <button
                                type="button"
                                onClick={() => setStep(3)}
                                className="px-6 py-2.5 bg-emerald-500 text-black font-black rounded-xl text-xs uppercase tracking-wider hover:bg-white transition-all cursor-pointer flex items-center gap-2 shadow-lg shadow-emerald-500/20"
                            >
                                Calculate Stock Addition Diff
                                <ArrowRight className="w-4 h-4" />
                            </button>
                        ) : step === 3 ? (
                            <button
                                type="button"
                                onClick={handleExecuteInventoryAdd}
                                disabled={validAdditionsCount === 0}
                                className="px-6 py-2.5 bg-emerald-500 text-black font-black rounded-xl text-xs uppercase tracking-wider hover:bg-white transition-all cursor-pointer flex items-center gap-2 shadow-lg shadow-emerald-500/20 disabled:opacity-50"
                            >
                                Add Stock to {validAdditionsCount} Items & Record History
                                <ArrowRight className="w-4 h-4" />
                            </button>
                        ) : null}
                    </div>
                </div>

            </div>
        </div>
    );
}
