import { useState, useRef, useMemo } from 'react';
import { 
    X, 
    FileSpreadsheet, 
    CheckCircle2, 
    ArrowRight, 
    Loader2, 
    Search, 
    Sparkles, 
    RefreshCw, 
    Database, 
    Sliders, 
    AlertCircle,
    Check,
    HelpCircle,
    Building,
    Plus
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
import { createNewCompany, getOrCreateCompanyByName } from '../../utils/companyUtils';
import { createNewCategory, getOrCreateCategoryByName } from '../../utils/categoryUtils';
import { isTauriEnvironment } from '../../utils/tauriUtils';

if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;
}

export interface DataUpdateModalProps {
    isOpen: boolean;
    onClose: () => void;
    targetEntity?: 'items' | 'companies' | 'categories';
    onUpdateSuccess?: () => void;
}

interface UpdateableFieldDefinition {
    key: string;
    label: string;
    type: 'number' | 'string' | 'array';
    aliases: string[];
}

const UPDATEABLE_ITEM_FIELDS: UpdateableFieldDefinition[] = [
    { key: 'price', label: 'Sale Price / Retail Rate', type: 'number', aliases: ['sale price', 'selling price', 'price', 'rate', 'retail price', 'retail rate', 'unit price', 's.price', 's_price', 'mrp'] },
    { key: 'wholesalePrice', label: 'Wholesale Price / Thok Rate', type: 'number', aliases: ['wholesale price', 'wholesale rate', 'thok price', 'thok rate', 'w.price', 'w_price', 'wholesaleprice', 'ws price', 'w.rate', 'ws rate'] },
    { key: 'companyPrice', label: 'Company Price / Rate', type: 'number', aliases: ['company price', 'company rate', 'cp price', 'cp rate', 'c.price', 'c_price', 'cp', 'companyprice'] },
    { key: 'costPrice', label: 'Cost Price / Purchase Rate', type: 'number', aliases: ['cost price', 'purchase price', 'buying price', 'cost', 'cost rate', 'c.price', 'c_price', 'p.price', 'trade price', 'tp'] },
    { key: 'stock', label: 'Stock / Quantity', type: 'number', aliases: ['stock', 'qty', 'quantity', 'c.q', 'cq', 'balance', 'current stock'] },
    { key: 'title', label: 'Item Name / Title', type: 'string', aliases: ['item name', 'name', 'title', 'product name', 'item description', 'description', 'particulars'] },
    { key: 'titleUrdu', label: 'Urdu Name', type: 'string', aliases: ['urdu name', 'title urdu', 'name urdu', 'urdu', 'نام'] },
    { key: 'category', label: 'Category', type: 'string', aliases: ['category', 'cat', 'group', 'dept', 'department'] },
    { key: 'company', label: 'Company / Brand', type: 'string', aliases: ['company', 'brand', 'make', 'manufacturer', 'vendor'] },
    { key: 'barcode', label: 'Barcodes', type: 'array', aliases: ['barcode', 'bar code', 'barcodes', 'sku', 'upc', 'ean', 'b.code', 'part no', 'item code', 'product code'] },
    { key: 'qrcode', label: 'QR Codes', type: 'array', aliases: ['qrcode', 'qr code', 'qrcodes', 'qr'] },
    { key: 'models', label: 'Models / Spare Parts', type: 'array', aliases: ['models', 'model', 'vehicle model'] },
    { key: 'formulas', label: 'Formulas / Active Ingredients', type: 'array', aliases: ['formulas', 'formula', 'composition', 'salt'] },
    { key: 'order', label: 'Display Number / Serial No / Item Code', type: 'number', aliases: ['order', 'display order', 'display number', 'displayno', 'display_order', 'display_number', 'seq', 'serial', 's#', 'sr#', 'item code', 'order no', 'code no'] },
];

const UPDATEABLE_CATEGORY_FIELDS: UpdateableFieldDefinition[] = [
    { key: 'label', label: 'Category Name', type: 'string', aliases: ['category name', 'name', 'label', 'category', 'cat name'] },
    { key: 'order', label: 'Display Order / Serial No', type: 'number', aliases: ['order', 'display order', 'seq', 'serial', 's#', 'sr#'] },
];

const UPDATEABLE_COMPANY_FIELDS: UpdateableFieldDefinition[] = [
    { key: 'name', label: 'Company / Brand Name', type: 'string', aliases: ['company name', 'brand name', 'company', 'brand', 'name', 'make', 'manufacturer'] },
    { key: 'code', label: 'Company Code / Short Code', type: 'string', aliases: ['code', 'company code', 'short code', 'company id'] },
    { key: 'phone', label: 'Phone Number', type: 'string', aliases: ['phone', 'mobile', 'contact', 'phone number'] },
    { key: 'address', label: 'Address', type: 'string', aliases: ['address', 'location', 'city'] },
];

type MatchKeyType = 'barcode' | 'title' | 'name' | 'code' | 'id';

export default function DataUpdateModal({ isOpen, onClose, targetEntity = 'items', onUpdateSuccess }: DataUpdateModalProps) {
    const { activeBranchId, businessId, isFirebaseLegacy, user } = useAuth();
    const { settings } = useConfig();
    const { products: dbProducts, companies, categories, sync: syncMenu } = useMenuStore();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [activeTargetEntity, setActiveTargetEntity] = useState<'items' | 'companies' | 'categories'>(targetEntity);

    const updateableFields = useMemo(() => {
        if (activeTargetEntity === 'items') return UPDATEABLE_ITEM_FIELDS;
        if (activeTargetEntity === 'companies') return UPDATEABLE_COMPANY_FIELDS;
        return UPDATEABLE_CATEGORY_FIELDS;
    }, [activeTargetEntity]);

    // Step 1: Upload, Step 2: Mapping, Step 3: Company Selection, Step 4: Diff Preview, Step 5: Execution
    const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);

    // Company Allocation State
    const [companySelectionMode, setCompanySelectionMode] = useState<'file' | 'override'>('file');
    const [selectedCompanyId, setSelectedCompanyId] = useState<string>('');
    const [isAddingNewCompany, setIsAddingNewCompany] = useState<boolean>(false);
    const [newCompanyNameInput, setNewCompanyNameInput] = useState<string>('');
    const [creatingCompanyLoading, setCreatingCompanyLoading] = useState<boolean>(false);

    // Category Allocation State
    const [categorySelectionMode, setCategorySelectionMode] = useState<'file' | 'override'>('file');
    const [selectedCategoryName, setSelectedCategoryName] = useState<string>('');
    const [isAddingNewCategory, setIsAddingNewCategory] = useState<boolean>(false);
    const [newCategoryNameInput, setNewCategoryNameInput] = useState<string>('');
    const [creatingCategoryLoading, setCreatingCategoryLoading] = useState<boolean>(false);

    // Raw File Data
    const [fileName, setFileName] = useState<string>('');
    const [rawHeaders, setRawHeaders] = useState<string[]>([]);
    const [rawRows, setRawRows] = useState<Record<string, any>[]>([]);
    const [parsingError, setParsingError] = useState<string | null>(null);

    // Key Match Configuration
    const [matchKeyType, setMatchKeyType] = useState<MatchKeyType>('barcode');
    const [matchKeyFileColumn, setMatchKeyFileColumn] = useState<string>('');

    // Field Mapping: fileHeader -> targetFieldKey (or 'ignore')
    const [fieldMapping, setFieldMapping] = useState<Record<string, string>>({});

    // Step 4 Filtering & Selection
    const [previewSearch, setPreviewSearch] = useState<string>('');
    const [previewFilter, setPreviewFilter] = useState<'all' | 'matched' | 'unmatched'>('all');
    const [excludedRowIndices, setExcludedRowIndices] = useState<Set<number>>(new Set());

    // Step 5 Execution State
    const [isUpdating, setIsUpdating] = useState<boolean>(false);
    const [updateProgress, setUpdateProgress] = useState<number>(0);
    const [updateResult, setUpdateResult] = useState<{ updated: number; skipped: number; failed: number } | null>(null);

    const cancelRef = useRef<boolean>(false);

    // --- RESET STATE ---
    const handleReset = () => {
        setStep(1);
        setFileName('');
        setRawHeaders([]);
        setRawRows([]);
        setParsingError(null);
        setMatchKeyType('barcode');
        setMatchKeyFileColumn('');
        setFieldMapping({});
        setCompanySelectionMode('file');
        setSelectedCompanyId('');
        setIsAddingNewCompany(false);
        setNewCompanyNameInput('');
        setCategorySelectionMode('file');
        setSelectedCategoryName('');
        setIsAddingNewCategory(false);
        setNewCategoryNameInput('');
        setPreviewSearch('');
        setPreviewFilter('all');
        setExcludedRowIndices(new Set());
        setIsUpdating(false);
        setUpdateProgress(0);
        setUpdateResult(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    // --- INLINE COMPANY CREATION ---
    const handleCreateInlineCompany = async () => {
        if (!newCompanyNameInput.trim()) return;
        setCreatingCompanyLoading(true);
        try {
            const created = await createNewCompany(newCompanyNameInput, activeBranchId, businessId);
            setSelectedCompanyId(created.id);
            setCompanySelectionMode('override');
            setNewCompanyNameInput('');
            setIsAddingNewCompany(false);
        } catch (err: any) {
            alert(`Failed to create company: ${err.message || 'Unknown error'}`);
        } finally {
            setCreatingCompanyLoading(false);
        }
    };

    // --- INLINE CATEGORY CREATION ---
    const handleCreateInlineCategory = async () => {
        if (!newCategoryNameInput.trim()) return;
        setCreatingCategoryLoading(true);
        try {
            const created = await createNewCategory(newCategoryNameInput, activeBranchId, businessId);
            setSelectedCategoryName(created.id);
            setCategorySelectionMode('override');
            setNewCategoryNameInput('');
            setIsAddingNewCategory(false);
        } catch (err: any) {
            alert(`Failed to create category: ${err.message || 'Unknown error'}`);
        } finally {
            setCreatingCategoryLoading(false);
        }
    };

    // --- AUTOMATIC FIELD & KEY MATCHING ---
    const autoDetectMappingAndKey = (headers: string[], fieldsToUse = updateableFields) => {
        const mapping: Record<string, string> = {};
        let detectedMatchKeyCol = '';
        let initialMatchKey: MatchKeyType = 'name';

        if (activeTargetEntity === 'items') {
            initialMatchKey = 'barcode';
        } else {
            initialMatchKey = 'name';
        }

        headers.forEach(header => {
            const cleanHeader = header.toLowerCase().trim();

            if (!detectedMatchKeyCol) {
                if (activeTargetEntity === 'items') {
                    if (['barcode', 'bar code', 'code', 'sku', 'upc', 'b.code'].includes(cleanHeader)) {
                        initialMatchKey = 'barcode';
                        detectedMatchKeyCol = header;
                    } else if (['item description', 'description', 'title', 'item name', 'product name', 'name', 'item'].includes(cleanHeader)) {
                        initialMatchKey = 'title';
                        detectedMatchKeyCol = header;
                    }
                } else if (activeTargetEntity === 'companies') {
                    if (['company name', 'brand name', 'company', 'brand', 'name'].includes(cleanHeader)) {
                        initialMatchKey = 'name';
                        detectedMatchKeyCol = header;
                    } else if (['code', 'company code', 'short code'].includes(cleanHeader)) {
                        initialMatchKey = 'code';
                        detectedMatchKeyCol = header;
                    }
                } else if (activeTargetEntity === 'categories') {
                    if (['category name', 'name', 'label', 'category', 'cat name'].includes(cleanHeader)) {
                        initialMatchKey = 'name';
                        detectedMatchKeyCol = header;
                    }
                }
            }

            // Auto-map fields
            let matchedField = 'ignore';
            for (const field of fieldsToUse) {
                const isAlias = field.aliases.some(alias => cleanHeader === alias || cleanHeader.includes(alias));
                if (isAlias) {
                    matchedField = field.key;
                    break;
                }
            }
            mapping[header] = matchedField;
        });

        setMatchKeyType(initialMatchKey);
        setMatchKeyFileColumn(detectedMatchKeyCol || headers[0] || '');
        setFieldMapping(mapping);
    };

    const handleTargetEntityChange = (newEntity: 'items' | 'companies' | 'categories') => {
        setActiveTargetEntity(newEntity);
        let fields = UPDATEABLE_ITEM_FIELDS;
        if (newEntity === 'companies') fields = UPDATEABLE_COMPANY_FIELDS;
        else if (newEntity === 'categories') fields = UPDATEABLE_CATEGORY_FIELDS;

        if (rawHeaders.length > 0) {
            autoDetectMappingAndKey(rawHeaders, fields);
        }
    };

    // --- FILE PARSING HANDLER ---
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
                        autoDetectMappingAndKey(results.meta.fields);
                        setStep(2);
                    } else {
                        setParsingError('Could not detect header columns in CSV file.');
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
                        autoDetectMappingAndKey(headers);
                        setStep(2);
                    } else {
                        setParsingError('Excel file appears empty or missing data rows.');
                    }
                } catch (err: any) {
                    setParsingError(`Excel read error: ${err.message}`);
                }
            };
            reader.readAsArrayBuffer(file);
        } else {
            setParsingError('Unsupported file format. Please upload Excel (.xlsx, .xls) or CSV (.csv) file.');
        }
    };

    // --- COMPUTE MATCHES AND DIFFS ---
    const parsedMatchedItems = useMemo(() => {
        if (!matchKeyFileColumn || rawRows.length === 0) return [];

        return rawRows.map((row, index) => {
            const keyValue = String(row[matchKeyFileColumn] || '').trim();
            let matchedDbItem: any = null;

            if (keyValue) {
                const cleanKeyLower = keyValue.toLowerCase();

                if (activeTargetEntity === 'items') {
                    if (matchKeyType === 'barcode') {
                        const splitKeys = cleanKeyLower.split(/[,;]/).map(s => s.trim()).filter(Boolean);
                        matchedDbItem = dbProducts.find(p => {
                            const pBarcodeClean = p.barcode ? String(p.barcode).trim().toLowerCase() : '';
                            const pBarcodesClean = (p.barcodes && Array.isArray(p.barcodes)) ? p.barcodes.map((bc: string) => String(bc).trim().toLowerCase()) : [];
                            return splitKeys.some(sk => (pBarcodeClean && pBarcodeClean === sk) || pBarcodesClean.includes(sk));
                        });
                    } else if (matchKeyType === 'title') {
                        matchedDbItem = dbProducts.find(p => 
                            (p.title && String(p.title).trim().toLowerCase() === cleanKeyLower) ||
                            (p.description && String(p.description).trim().toLowerCase() === cleanKeyLower)
                        );
                    } else if (matchKeyType === 'id') {
                        matchedDbItem = dbProducts.find(p => String(p.id).trim().toLowerCase() === cleanKeyLower);
                    }
                } else if (activeTargetEntity === 'companies') {
                    if (matchKeyType === 'name' || matchKeyType === 'title') {
                        matchedDbItem = companies.find(c => (c.name && String(c.name).trim().toLowerCase() === cleanKeyLower));
                    } else if (matchKeyType === 'code') {
                        matchedDbItem = companies.find(c => (c.code && String(c.code).trim().toLowerCase() === cleanKeyLower));
                    } else if (matchKeyType === 'id') {
                        matchedDbItem = companies.find(c => String(c.id).trim().toLowerCase() === cleanKeyLower);
                    }
                } else if (activeTargetEntity === 'categories') {
                    if (matchKeyType === 'name' || matchKeyType === 'title') {
                        matchedDbItem = categories.find(c => ((c.label || c.name) && String(c.label || c.name).trim().toLowerCase() === cleanKeyLower));
                    } else if (matchKeyType === 'id') {
                        matchedDbItem = categories.find(c => String(c.id).trim().toLowerCase() === cleanKeyLower);
                    }
                }
            }

            // Extract updates from mapped fields
            const proposedUpdates: Record<string, { oldValue: any; newValue: any }> = {};
            let hasChanges = false;

            if (matchedDbItem) {
                if (activeTargetEntity === 'items' && companySelectionMode === 'override' && selectedCompanyId) {
                    const currentCompanyVal = matchedDbItem.company || '';
                    if (currentCompanyVal !== selectedCompanyId) {
                        hasChanges = true;
                        const currentComp = companies.find(c => c.id === currentCompanyVal || c.name === currentCompanyVal);
                        const targetComp = companies.find(c => c.id === selectedCompanyId || c.name === selectedCompanyId);
                        proposedUpdates['company'] = {
                            oldValue: currentComp ? currentComp.name : (currentCompanyVal || '—'),
                            newValue: targetComp ? targetComp.name : selectedCompanyId
                        };
                    }
                }

                if (activeTargetEntity === 'items' && categorySelectionMode === 'override' && selectedCategoryName) {
                    const currentCatVal = matchedDbItem.category || '';
                    if (currentCatVal !== selectedCategoryName) {
                        hasChanges = true;
                        proposedUpdates['category'] = {
                            oldValue: currentCatVal || '—',
                            newValue: selectedCategoryName
                        };
                    }
                }

                Object.entries(fieldMapping).forEach(([fileCol, dbFieldKey]) => {
                    if (!dbFieldKey || dbFieldKey === 'ignore' || fileCol === matchKeyFileColumn) return;

                    const rawVal = row[fileCol];
                    if (rawVal === undefined || rawVal === '') return;

                    const fieldDef = updateableFields.find(f => f.key === dbFieldKey);
                    let formattedVal: any = rawVal;

                    if (fieldDef?.type === 'number') {
                        formattedVal = parseFloat(String(rawVal).replace(/[^0-9.]/g, ''));
                        if (isNaN(formattedVal)) return;
                    } else if (fieldDef?.type === 'array') {
                        formattedVal = String(rawVal).split(/[,;]/).map(s => s.trim()).filter(Boolean);
                    } else {
                        formattedVal = String(rawVal).trim();
                    }

                    // Get current value from matched item
                    let currentVal: any = matchedDbItem[dbFieldKey];
                    if (dbFieldKey === 'barcode' || dbFieldKey === 'barcodes') {
                        currentVal = (matchedDbItem.barcodes && Array.isArray(matchedDbItem.barcodes) && matchedDbItem.barcodes.length > 0)
                            ? matchedDbItem.barcodes
                            : (matchedDbItem.barcode ? [matchedDbItem.barcode] : []);
                    } else if (dbFieldKey === 'qrcode' || dbFieldKey === 'qrcodes') {
                        currentVal = (matchedDbItem.qrcodes && Array.isArray(matchedDbItem.qrcodes) && matchedDbItem.qrcodes.length > 0)
                            ? matchedDbItem.qrcodes
                            : (matchedDbItem.qrcode ? [matchedDbItem.qrcode] : []);
                    } else if (dbFieldKey === 'stock') {
                        currentVal = matchedDbItem.inventoryConfig?.currentStock ?? 0;
                    }

                    // Compare values to highlight changes
                    const isDifferent = JSON.stringify(currentVal) !== JSON.stringify(formattedVal);
                    if (isDifferent) {
                        hasChanges = true;
                        proposedUpdates[dbFieldKey] = {
                            oldValue: currentVal ?? '—',
                            newValue: formattedVal
                        };
                    }
                });
            }

            return {
                rowIndex: index,
                rawRow: row,
                keyValue,
                matchedDbItem,
                isMatched: !!matchedDbItem,
                hasChanges,
                proposedUpdates,
                isExcluded: excludedRowIndices.has(index)
            };
        });
    }, [rawRows, matchKeyFileColumn, matchKeyType, fieldMapping, dbProducts, companies, categories, excludedRowIndices, companySelectionMode, selectedCompanyId, categorySelectionMode, selectedCategoryName, activeTargetEntity, updateableFields]);

    const matchedCount = parsedMatchedItems.filter(i => i.isMatched).length;
    const itemsWithChangesCount = parsedMatchedItems.filter(i => i.isMatched && i.hasChanges && !i.isExcluded).length;
    const unmatchedCount = parsedMatchedItems.length - matchedCount;

    // Analyze companies present in the uploaded file for update
    const fileCompanyAnalysis = useMemo(() => {
        const compHeader = Object.keys(fieldMapping).find(k => fieldMapping[k] === 'company');
        if (!compHeader) {
            return { isCompanyMapped: false, compHeader: '', existingList: [], newList: [], totalUnique: 0 };
        }

        const countsMap: Record<string, number> = {};
        rawRows.forEach(row => {
            const rawVal = String(row[compHeader] || '').trim();
            if (rawVal) {
                countsMap[rawVal] = (countsMap[rawVal] || 0) + 1;
            }
        });

        const existingList: Array<{ name: string; count: number }> = [];
        const newList: Array<{ name: string; count: number }> = [];

        Object.entries(countsMap).forEach(([compName, count]) => {
            const lower = compName.toLowerCase();
            const found = companies.find(c => c.id === compName || (c.name && c.name.toLowerCase() === lower));
            if (found) {
                existingList.push({ name: found.name, count });
            } else {
                newList.push({ name: compName, count });
            }
        });

        return {
            isCompanyMapped: true,
            compHeader,
            totalUnique: Object.keys(countsMap).length,
            existingList,
            newList
        };
    }, [fieldMapping, rawRows, companies]);

    // Analyze categories present in the uploaded file for update
    const fileCategoryAnalysis = useMemo(() => {
        const catHeader = Object.keys(fieldMapping).find(k => fieldMapping[k] === 'category');
        if (!catHeader) {
            return { isCategoryMapped: false, catHeader: '', existingList: [], newList: [], totalUnique: 0 };
        }

        const countsMap: Record<string, number> = {};
        rawRows.forEach(row => {
            const rawVal = String(row[catHeader] || '').trim();
            if (rawVal) {
                countsMap[rawVal] = (countsMap[rawVal] || 0) + 1;
            }
        });

        const existingList: Array<{ name: string; count: number }> = [];
        const newList: Array<{ name: string; count: number }> = [];

        Object.entries(countsMap).forEach(([catName, count]) => {
            const lower = catName.toLowerCase();
            const found = categories.find(c => c.id === catName || ((c.label || c.name || '').toLowerCase() === lower));
            if (found) {
                existingList.push({ name: found.label || found.name || catName, count });
            } else {
                newList.push({ name: catName, count });
            }
        });

        return {
            isCategoryMapped: true,
            catHeader,
            totalUnique: Object.keys(countsMap).length,
            existingList,
            newList
        };
    }, [fieldMapping, rawRows, categories]);

    // Filter Step 4 Rows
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

    // --- EXECUTE BULK UPDATE ---
    const handleExecuteUpdate = async () => {
        setStep(5);
        setIsUpdating(true);
        setUpdateProgress(0);
        cancelRef.current = false;

        const isTauri = isTauriEnvironment();
        const itemsToUpdate = parsedMatchedItems.filter(i => i.isMatched && i.hasChanges && !i.isExcluded);
        const { isSqliteLocalEnabled, isMongoLocalEnabled, mongoIp, isSqliteCloudSyncEnabled } = useLocalServerStore.getState();

        let updatedCount = 0;
        let failedCount = 0;
        const autoCreatedCompaniesCache = new Map<string, string>();
        const autoCreatedCategoriesCache = new Map<string, string>();

        for (let i = 0; i < itemsToUpdate.length; i++) {
            const item = itemsToUpdate[i];
            const targetId = item.matchedDbItem.id;

            try {
                // Build updated object payload
                const updatesPayload: Record<string, any> = {
                    updatedAt: new Date().toISOString(),
                    businessId: isFirebaseLegacy ? null : businessId
                };

                if (activeTargetEntity === 'items') {
                    if (companySelectionMode === 'override' && selectedCompanyId) {
                        updatesPayload.company = selectedCompanyId;
                    } else if (item.proposedUpdates.company?.newValue) {
                        const rawVal = String(item.proposedUpdates.company.newValue).trim();
                        if (rawVal) {
                            const realCompId = await getOrCreateCompanyByName(
                                rawVal,
                                companies,
                                autoCreatedCompaniesCache,
                                activeBranchId,
                                businessId
                            );
                            updatesPayload.company = realCompId;
                        }
                    }

                    if (categorySelectionMode === 'override' && selectedCategoryName) {
                        updatesPayload.category = selectedCategoryName;
                    } else if (item.proposedUpdates.category?.newValue) {
                        const rawVal = String(item.proposedUpdates.category.newValue).trim();
                        if (rawVal) {
                            const realCatName = await getOrCreateCategoryByName(
                                rawVal,
                                categories,
                                autoCreatedCategoriesCache,
                                activeBranchId,
                                businessId
                            );
                            updatesPayload.category = realCatName;
                        }
                    }

                    Object.entries(item.proposedUpdates).forEach(([fieldKey, diff]) => {
                        if (fieldKey === 'barcode' || fieldKey === 'barcodes') {
                            const rawVal = diff.newValue;
                            let splitBcs: string[] = [];
                            if (Array.isArray(rawVal)) {
                                splitBcs = rawVal.map(s => String(s).trim()).filter(Boolean);
                            } else if (rawVal) {
                                splitBcs = String(rawVal).split(/[,;]/).map(s => s.trim()).filter(Boolean);
                            }
                            const uniqueBcs = Array.from(new Set(splitBcs));
                            if (uniqueBcs.length > 0) {
                                const nonZero = uniqueBcs.find(bc => !/^0+$/.test(bc));
                                updatesPayload.barcode = nonZero || uniqueBcs[0];
                                updatesPayload.barcodes = uniqueBcs;
                            } else {
                                updatesPayload.barcode = '';
                                updatesPayload.barcodes = [];
                            }
                        } else if (fieldKey === 'qrcode' || fieldKey === 'qrcodes') {
                            const rawVal = diff.newValue;
                            let splitQrs: string[] = [];
                            if (Array.isArray(rawVal)) {
                                splitQrs = rawVal.map(s => String(s).trim()).filter(Boolean);
                            } else if (rawVal) {
                                splitQrs = String(rawVal).split(/[,;]/).map(s => s.trim()).filter(Boolean);
                            }
                            const uniqueQrs = Array.from(new Set(splitQrs));
                            updatesPayload.qrcode = uniqueQrs[0] || '';
                            updatesPayload.qrcodes = uniqueQrs;
                        } else if (fieldKey === 'stock') {
                            const newStockVal = Number(diff.newValue) || 0;
                            updatesPayload.inventoryConfig = {
                                ...(item.matchedDbItem.inventoryConfig || {}),
                                mode: newStockVal > 0 ? 'stock' : (item.matchedDbItem.inventoryConfig?.mode || 'none'),
                                currentStock: newStockVal,
                                totalStock: newStockVal
                            };
                        } else {
                            updatesPayload[fieldKey] = diff.newValue;
                        }
                    });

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
                                    console.error('[SQLite Update Sync] Firestore sync error:', fbErr);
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

                    // Record Inventory Transaction Log if stock was updated
                    if (item.proposedUpdates.stock) {
                        const oldStock = Number(item.proposedUpdates.stock.oldValue) || 0;
                        const newStock = Number(item.proposedUpdates.stock.newValue) || 0;
                        const currentBusinessDate = settings?.businessDate || new Date().toISOString().split('T')[0];

                        await logInventoryTransaction({
                            type: 'manual_update',
                            itemId: targetId,
                            itemName: item.matchedDbItem.title || 'Product Stock Update',
                            quantity: newStock - oldStock,
                            previousQuantity: oldStock,
                            newQuantity: newStock,
                            trackingMode: 'stock',
                            itemCategory: 'menu_item',
                            branchId: activeBranchId || 'global',
                            userId: user?.uid || 'admin',
                            userName: user?.displayName || user?.email || 'Admin User',
                            notes: `Bulk Stock Update from file "${fileName}"`,
                            businessDate: currentBusinessDate,
                            items: [
                                {
                                    itemId: targetId,
                                    itemName: item.matchedDbItem.title || 'Product Stock Update',
                                    quantityChange: newStock - oldStock,
                                    previousQuantity: oldStock,
                                    newQuantity: newStock,
                                    trackingMode: 'stock',
                                    itemCategory: 'menu_item'
                                }
                            ]
                        });
                    }
                } else if (activeTargetEntity === 'categories') {
                    Object.entries(item.proposedUpdates).forEach(([fieldKey, diff]) => {
                        updatesPayload[fieldKey] = diff.newValue;
                        if (fieldKey === 'label') {
                            updatesPayload.name = diff.newValue;
                        }
                    });

                    if (isTauri) {
                        const { mongoService } = await import('../../services/mongoService');
                        const rows = await mongoService.find('categories', { id: targetId }).catch(() => []);
                        const existingData = rows.length > 0 ? rows[0] : (item.matchedDbItem || {});
                        const mergedData = { ...existingData, ...updatesPayload };
                        await mongoService.updateOne('categories', { id: targetId }, mergedData, true);
                    } else if (isSqliteLocalEnabled) {
                        const { sqliteService } = await import('../../services/sqliteService');
                        await sqliteService.initialize();
                        const rows = await sqliteService.query('SELECT data FROM categories WHERE id = ?', [targetId]);
                        if (rows.length > 0) {
                            const existingData = JSON.parse(rows[0].data);
                            const mergedData = { ...existingData, ...updatesPayload };
                            let syncStatus = 'pending';
                            if (isSqliteCloudSyncEnabled && navigator.onLine) {
                                try {
                                    await updateDoc(doc(db, 'categories', targetId), {
                                        ...updatesPayload,
                                        updatedAt: serverTimestamp()
                                    });
                                    syncStatus = 'synced';
                                } catch (fbErr) {
                                    console.error('[SQLite Category Update Sync] Firestore sync error:', fbErr);
                                }
                            }
                            await sqliteService.run(
                                'INSERT INTO categories (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                [targetId, JSON.stringify(mergedData), new Date().toISOString(), syncStatus]
                            );
                        }
                    } else if (isMongoLocalEnabled) {
                        await axios.put(`http://${mongoIp || 'localhost'}:3001/api/categories/${targetId}`, updatesPayload, { timeout: 4000 });
                    } else {
                        await updateDoc(doc(db, 'categories', targetId), {
                            ...updatesPayload,
                            updatedAt: serverTimestamp()
                        });
                    }
                } else if (activeTargetEntity === 'companies') {
                    Object.entries(item.proposedUpdates).forEach(([fieldKey, diff]) => {
                        updatesPayload[fieldKey] = diff.newValue;
                    });

                    if (isTauri) {
                        const { mongoService } = await import('../../services/mongoService');
                        const rows = await mongoService.find('companies', { id: targetId }).catch(() => []);
                        const existingData = rows.length > 0 ? rows[0] : (item.matchedDbItem || {});
                        const mergedData = { ...existingData, ...updatesPayload };
                        await mongoService.updateOne('companies', { id: targetId }, mergedData, true);
                    } else if (isSqliteLocalEnabled) {
                        const { sqliteService } = await import('../../services/sqliteService');
                        await sqliteService.initialize();
                        const rows = await sqliteService.query('SELECT data FROM companies WHERE id = ?', [targetId]);
                        if (rows.length > 0) {
                            const existingData = JSON.parse(rows[0].data);
                            const mergedData = { ...existingData, ...updatesPayload };
                            let syncStatus = 'pending';
                            if (isSqliteCloudSyncEnabled && navigator.onLine) {
                                try {
                                    await updateDoc(doc(db, 'companies', targetId), {
                                        ...updatesPayload,
                                        updatedAt: serverTimestamp()
                                    });
                                    syncStatus = 'synced';
                                } catch (fbErr) {
                                    console.error('[SQLite Company Update Sync] Firestore sync error:', fbErr);
                                }
                            }
                            await sqliteService.run(
                                'INSERT INTO companies (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                [targetId, JSON.stringify(mergedData), new Date().toISOString(), syncStatus]
                            );
                        }
                    } else if (isMongoLocalEnabled) {
                        await axios.put(`http://${mongoIp || 'localhost'}:3001/api/companies/${targetId}`, updatesPayload, { timeout: 4000 });
                    } else {
                        await updateDoc(doc(db, 'companies', targetId), {
                            ...updatesPayload,
                            updatedAt: serverTimestamp()
                        });
                    }
                }

                // Record Inventory Transaction Log if stock was updated
                if (item.proposedUpdates.stock) {
                    const oldStock = Number(item.proposedUpdates.stock.oldValue) || 0;
                    const newStock = Number(item.proposedUpdates.stock.newValue) || 0;
                    const currentBusinessDate = settings?.businessDate || new Date().toISOString().split('T')[0];

                    await logInventoryTransaction({
                        type: 'manual_update',
                        itemId: targetId,
                        itemName: item.matchedDbItem.title || 'Product Stock Update',
                        quantity: newStock - oldStock,
                        previousQuantity: oldStock,
                        newQuantity: newStock,
                        trackingMode: 'stock',
                        itemCategory: 'menu_item',
                        branchId: activeBranchId || 'global',
                        userId: user?.uid || 'admin',
                        userName: user?.displayName || user?.email || 'Admin User',
                        notes: `Bulk Stock Update from file "${fileName}"`,
                        businessDate: currentBusinessDate,
                        items: [
                            {
                                itemId: targetId,
                                itemName: item.matchedDbItem.title || 'Product Stock Update',
                                quantityChange: newStock - oldStock,
                                previousQuantity: oldStock,
                                newQuantity: newStock,
                                trackingMode: 'stock',
                                itemCategory: 'menu_item'
                            }
                        ]
                    });
                }

                updatedCount++;
            } catch (err) {
                console.error(`Update failed for product ${targetId}:`, err);
                failedCount++;
            }

            if (cancelRef.current) {
                console.log('[DataUpdate] Update stopped by user cancellation.');
                break;
            }

            setUpdateProgress(Math.round(((i + 1) / itemsToUpdate.length) * 100));
        }

        setIsUpdating(false);
        setUpdateResult({
            updated: updatedCount,
            skipped: parsedMatchedItems.length - updatedCount,
            failed: failedCount
        });

        // Trigger real-time store sync
        syncMenu('bulk-update-complete', null, businessId, isFirebaseLegacy, true);
        if (onUpdateSuccess) onUpdateSuccess();
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-300">
            <div className="bg-surface border border-border-subtle rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-text-main">

                {/* Header */}
                <div className="px-6 py-4 bg-surface-light border-b border-border-subtle flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400">
                            <RefreshCw className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className="text-base font-bold uppercase tracking-tight text-text-main flex items-center gap-2">
                                Bulk Update {activeTargetEntity === 'items' ? 'Items' : activeTargetEntity === 'companies' ? 'Companies & Brands' : 'Categories'} Data
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-400 font-black">
                                    Price / Stock / Info Mapper
                                </span>
                            </h2>
                            <p className="text-xs text-text-muted">
                                Match {activeTargetEntity} and update fields in bulk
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
                    {(activeTargetEntity === 'items' ? [
                        { num: 1, label: 'Upload File' },
                        { num: 2, label: 'Key & Field Mapping' },
                        { num: 3, label: 'Company' },
                        { num: 4, label: 'Diff & Review' },
                        { num: 5, label: 'Update Progress' },
                    ] : [
                        { num: 1, label: 'Upload File' },
                        { num: 2, label: 'Key & Field Mapping' },
                        { num: 4, label: 'Diff & Review' },
                        { num: 5, label: 'Update Progress' },
                    ]).map((st, idx, arr) => (
                        <div key={st.num} className="flex items-center gap-2">
                            <div className={`size-6 rounded-full flex items-center justify-center text-[10px] font-black transition-all ${step === st.num ? 'bg-blue-500 text-black scale-110 shadow-lg shadow-blue-500/20' : step > st.num ? 'bg-green-500 text-black' : 'bg-surface-light text-text-muted'}`}>
                                {step > st.num ? <CheckCircle2 className="w-3.5 h-3.5" /> : st.num}
                            </div>
                            <span className={step === st.num ? 'text-text-main font-bold' : ''}>{st.label}</span>
                            {idx < arr.length - 1 && <ArrowRight className="w-3.5 h-3.5 text-text-muted opacity-40 ml-2" />}
                        </div>
                    ))}
                </div>

                {/* Body Area */}
                <div className="p-6 flex-1 overflow-y-auto custom-scrollbar">

                    {/* Target Data Entity Selection */}
                    <div className="p-4 rounded-2xl bg-surface-light border border-border-subtle space-y-3 shadow-sm mb-6">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border-subtle/40 pb-2.5">
                            <div className="flex items-center gap-2">
                                <Sparkles className="w-4 h-4 text-blue-400 shrink-0" />
                                <div>
                                    <h4 className="text-xs font-black uppercase tracking-wider text-text-main">Data Type to Bulk Update</h4>
                                    <p className="text-[10px] text-text-muted">Select entity category to match and update</p>
                                </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => handleTargetEntityChange('items')}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${activeTargetEntity === 'items' ? 'bg-blue-500 text-black shadow-md font-black' : 'bg-surface text-text-muted hover:text-text-main border border-border-subtle'}`}
                                >
                                    📦 Items & Menu
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleTargetEntityChange('companies')}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${activeTargetEntity === 'companies' ? 'bg-blue-500 text-black shadow-md font-black' : 'bg-surface text-text-muted hover:text-text-main border border-border-subtle'}`}
                                >
                                    🏢 Companies / Brands
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleTargetEntityChange('categories')}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${activeTargetEntity === 'categories' ? 'bg-blue-500 text-black shadow-md font-black' : 'bg-surface text-text-muted hover:text-text-main border border-border-subtle'}`}
                                >
                                    📁 Categories
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* STEP 1: FILE UPLOAD */}
                    {step === 1 && (
                        <div className="space-y-6 py-6 max-w-xl mx-auto text-center">
                            <div
                                onClick={() => fileInputRef.current?.click()}
                                className="border-2 border-dashed border-border-subtle hover:border-blue-500/60 bg-surface-lighter/50 hover:bg-surface-lighter rounded-3xl p-10 transition-all cursor-pointer flex flex-col items-center justify-center space-y-4 group"
                            >
                                <div className="size-16 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 group-hover:scale-110 transition-transform">
                                    <FileSpreadsheet className="w-8 h-8" />
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-text-main">
                                        Click to Browse or Drag File Here
                                    </h3>
                                    <p className="text-xs text-text-muted mt-1">
                                        Supports Excel (.xlsx, .xls) and CSV (.csv) files
                                    </p>
                                </div>
                                <span className="px-4 py-2 bg-blue-500 text-black rounded-xl text-xs font-black uppercase tracking-wider hover:bg-white transition-all shadow-lg shadow-blue-500/10">
                                    Select File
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
                                    <Sparkles className="w-4 h-4 text-blue-400" />
                                    How Data Update Works:
                                </div>
                                <p className="text-text-muted leading-relaxed">
                                    1. Upload your price list or stock file.<br />
                                    2. Choose how to match items (e.g. by Barcode or Item Name).<br />
                                    3. Map columns or select Company to update.<br />
                                    4. Review changes in side-by-side diff before applying updates.
                                </p>
                            </div>
                        </div>
                    )}

                    {/* STEP 2: KEY MATCH & COLUMN MAPPING */}
                    {step === 2 && (
                        <div className="space-y-6">
                            {/* Key Identifier Selection Box */}
                            <div className="p-5 bg-blue-500/10 border border-blue-500/20 rounded-2xl space-y-4">
                                <div className="flex items-center gap-2">
                                    <Database className="w-5 h-5 text-blue-400" />
                                    <h3 className="text-sm font-bold text-text-main uppercase tracking-wider">
                                        1. Select Match Key Identifier
                                    </h3>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="text-[10px] font-bold uppercase tracking-widest text-text-muted block mb-1">
                                            Match Existing {activeTargetEntity === 'items' ? 'Products' : activeTargetEntity === 'companies' ? 'Companies' : 'Categories'} By:
                                        </label>
                                        <select
                                            value={matchKeyType}
                                            onChange={(e) => setMatchKeyType(e.target.value as MatchKeyType)}
                                            className="w-full bg-surface border border-border-subtle rounded-xl py-2.5 px-3 text-xs font-bold text-text-main outline-none focus:border-blue-500 cursor-pointer"
                                        >
                                            {activeTargetEntity === 'items' && (
                                                <>
                                                    <option value="barcode">Barcode / SKU / Code</option>
                                                    <option value="title">Item Name / Title</option>
                                                    <option value="id">Product ID</option>
                                                </>
                                            )}
                                            {activeTargetEntity === 'companies' && (
                                                <>
                                                    <option value="name">Company / Brand Name</option>
                                                    <option value="code">Company Code / Short Code</option>
                                                    <option value="id">Company ID</option>
                                                </>
                                            )}
                                            {activeTargetEntity === 'categories' && (
                                                <>
                                                    <option value="name">Category Name</option>
                                                    <option value="id">Category ID</option>
                                                </>
                                            )}
                                        </select>
                                    </div>

                                    <div>
                                        <label className="text-[10px] font-bold uppercase tracking-widest text-text-muted block mb-1">
                                            File Column Containing Match Key:
                                        </label>
                                        <select
                                            value={matchKeyFileColumn}
                                            onChange={(e) => setMatchKeyFileColumn(e.target.value)}
                                            className="w-full bg-surface border border-border-subtle rounded-xl py-2.5 px-3 text-xs font-bold text-text-main outline-none focus:border-blue-500 cursor-pointer"
                                        >
                                            {rawHeaders.map((hdr) => (
                                                <option key={hdr} value={hdr}>
                                                    {hdr}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            </div>

                            {/* Column Field Mapping Grid */}
                            <div className="space-y-3">
                                <div className="flex justify-between items-center">
                                    <h3 className="text-sm font-bold text-text-main uppercase tracking-wider flex items-center gap-2">
                                        <Sliders className="w-4 h-4 text-blue-400" />
                                        2. Map File Columns to Update Fields
                                    </h3>
                                    <span className="text-xs text-text-muted font-mono">
                                        File: {fileName} ({rawRows.length} rows)
                                    </span>
                                </div>

                                <div className="border border-border-subtle rounded-2xl overflow-hidden bg-surface">
                                    <table className="w-full text-left text-xs">
                                        <thead className="bg-surface-light border-b border-border-subtle text-[10px] font-bold uppercase tracking-wider text-text-muted">
                                            <tr>
                                                <th className="py-3 px-4">File Column</th>
                                                <th className="py-3 px-4">Sample Data</th>
                                                <th className="py-3 px-4">Target Field to Update</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-border-subtle/50">
                                            {rawHeaders.map((header) => {
                                                const isMatchKeyCol = header === matchKeyFileColumn;
                                                const sampleVal = String(rawRows[0]?.[header] ?? '');

                                                return (
                                                    <tr key={header} className={isMatchKeyCol ? 'bg-blue-500/5' : 'hover:bg-surface-lighter'}>
                                                        <td className="py-2.5 px-4 font-bold text-text-main flex items-center gap-2">
                                                            {header}
                                                            {isMatchKeyCol && (
                                                                <span className="px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-400 text-[9px] font-black uppercase">
                                                                    Match Key
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="py-2.5 px-4 font-mono text-text-muted max-w-[200px] truncate">
                                                            {sampleVal || <span className="italic opacity-40">empty</span>}
                                                        </td>
                                                        <td className="py-2.5 px-4">
                                                            <select
                                                                value={fieldMapping[header] || 'ignore'}
                                                                onChange={(e) => setFieldMapping({ ...fieldMapping, [header]: e.target.value })}
                                                                className="w-full max-w-xs bg-surface-lighter border border-border-subtle rounded-xl py-1.5 px-3 text-xs text-text-main outline-none focus:border-blue-500 cursor-pointer"
                                                            >
                                                                <option value="ignore">-- Skip / Do Not Update --</option>
                                                                {updateableFields.map((f) => (
                                                                    <option key={f.key} value={f.key}>
                                                                        {f.label}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            <div className="flex justify-end gap-3 pt-4 border-t border-border-subtle">
                                <button
                                    type="button"
                                    onClick={() => setStep(1)}
                                    className="px-5 py-2.5 rounded-xl border border-border-subtle text-xs font-bold hover:bg-surface-light transition-all cursor-pointer"
                                >
                                    Back
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setStep(activeTargetEntity === 'items' ? 3 : 4)}
                                    className="px-6 py-2.5 rounded-xl bg-blue-500 text-black text-xs font-black uppercase tracking-wider hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer shadow-lg shadow-blue-500/20"
                                >
                                    {activeTargetEntity === 'items' ? 'Proceed to Company Selection' : `Proceed to Diff & Review (${rawRows.length} Rows)`}
                                </button>
                            </div>
                        </div>
                    )}

                    {/* STEP 3: COMPANY SELECTION */}
                    {step === 3 && activeTargetEntity === 'items' && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                            <div className="p-5 rounded-2xl bg-blue-500/10 border border-blue-500/20 space-y-4">
                                <div className="flex items-center gap-3 border-b border-blue-500/20 pb-3">
                                    <div className="p-2.5 rounded-xl bg-blue-500/20 text-blue-400 border border-blue-500/30">
                                        <Building className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-black uppercase tracking-wider text-text-main">
                                            Update / Assign Company for Matched Items
                                        </h3>
                                        <p className="text-xs text-text-muted">
                                            Choose whether to set/update company for all matched items or keep existing data
                                        </p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                                    {/* Option 1: Keep file/existing */}
                                    <div
                                        onClick={() => setCompanySelectionMode('file')}
                                        className={`p-4 rounded-2xl border cursor-pointer transition-all ${companySelectionMode === 'file' ? 'bg-blue-500/20 border-blue-500 shadow-md' : 'bg-surface border-border-subtle hover:border-blue-500/40'}`}
                                    >
                                        <div className="flex items-center gap-3">
                                            <input
                                                type="radio"
                                                name="companyUpdateMode"
                                                checked={companySelectionMode === 'file'}
                                                onChange={() => setCompanySelectionMode('file')}
                                                className="text-blue-500 focus:ring-blue-500 size-4"
                                            />
                                            <div>
                                                <h4 className="text-xs font-bold text-text-main">Do Not Override Company</h4>
                                                <p className="text-[10px] text-text-muted mt-0.5">
                                                    Keep existing product company in database or use mapped column if selected in Step 2
                                                </p>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Option 2: Specific Company */}
                                    <div
                                        onClick={() => setCompanySelectionMode('override')}
                                        className={`p-4 rounded-2xl border cursor-pointer transition-all ${companySelectionMode === 'override' ? 'bg-blue-500/20 border-blue-500 shadow-md' : 'bg-surface border-border-subtle hover:border-blue-500/40'}`}
                                    >
                                        <div className="flex items-center gap-3">
                                            <input
                                                type="radio"
                                                name="companyUpdateMode"
                                                checked={companySelectionMode === 'override'}
                                                onChange={() => setCompanySelectionMode('override')}
                                                className="text-blue-500 focus:ring-blue-500 size-4"
                                            />
                                            <div>
                                                <h4 className="text-xs font-bold text-text-main">Assign Selected Company to ALL Updated Products</h4>
                                                <p className="text-[10px] text-text-muted mt-0.5">
                                                    Update company/brand field for all matched products in this list
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Dynamic Breakdown of Companies in File */}
                                {companySelectionMode === 'file' && (
                                    <div className="p-4 rounded-2xl bg-surface border border-border-subtle space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
                                        {!fileCompanyAnalysis.isCompanyMapped ? (
                                            <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-xs text-amber-400 font-medium flex items-center gap-2">
                                                <AlertCircle className="w-4 h-4 shrink-0" />
                                                <span>
                                                    No column was mapped to <strong>"Company / Brand"</strong> in Step 2. Existing product companies will be preserved unless you choose <strong>"Assign Selected Company to ALL Updated Products"</strong> above.
                                                </span>
                                            </div>
                                        ) : (
                                            <div className="space-y-3">
                                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle/60 pb-2.5">
                                                    <span className="text-xs font-bold text-text-main flex items-center gap-2">
                                                        <Sparkles className="w-4 h-4 text-blue-400" />
                                                        Mapped Company Column: <span className="font-mono text-blue-400 px-2 py-0.5 rounded bg-blue-500/10 border border-blue-500/20">{fileCompanyAnalysis.compHeader}</span>
                                                    </span>
                                                    <div className="flex gap-2 text-[10px] font-bold">
                                                        <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                                            {fileCompanyAnalysis.existingList.length} Existing in DB
                                                        </span>
                                                        <span className="px-2.5 py-1 rounded-full bg-blue-500/15 text-blue-400 border border-blue-500/30">
                                                            {fileCompanyAnalysis.newList.length} Will Auto-Create as New
                                                        </span>
                                                    </div>
                                                </div>

                                                {/* Breakdown Grid */}
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                    {/* Existing Companies in DB */}
                                                    <div className="p-3.5 bg-surface-lighter rounded-xl border border-border-subtle space-y-2">
                                                        <div className="flex items-center justify-between text-[11px] font-bold text-emerald-400 border-b border-border-subtle/40 pb-1.5">
                                                            <span className="flex items-center gap-1.5 uppercase tracking-wider">
                                                                <CheckCircle2 className="w-3.5 h-3.5" />
                                                                Existing in Database ({fileCompanyAnalysis.existingList.length})
                                                            </span>
                                                            <span className="text-[10px] text-text-muted">Will link directly</span>
                                                        </div>

                                                        {fileCompanyAnalysis.existingList.length === 0 ? (
                                                            <p className="text-[11px] text-text-muted italic py-1">None of the file's companies exist in DB yet.</p>
                                                        ) : (
                                                            <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto custom-scrollbar p-0.5">
                                                                {fileCompanyAnalysis.existingList.map(item => (
                                                                    <span key={item.name} className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-[11px] font-bold flex items-center gap-1">
                                                                        <span>{item.name}</span>
                                                                        <span className="text-[9px] px-1 py-0.2 rounded bg-emerald-500/20 font-mono text-emerald-300">({item.count} items)</span>
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>

                                                    {/* New Companies to be Auto-Created */}
                                                    <div className="p-3.5 bg-surface-lighter rounded-xl border border-border-subtle space-y-2">
                                                        <div className="flex items-center justify-between text-[11px] font-bold text-blue-400 border-b border-border-subtle/40 pb-1.5">
                                                            <span className="flex items-center gap-1.5 uppercase tracking-wider">
                                                                <Plus className="w-3.5 h-3.5" />
                                                                Will Auto-Create as New ({fileCompanyAnalysis.newList.length})
                                                            </span>
                                                            <span className="text-[10px] text-text-muted">Creates 1x in DB</span>
                                                        </div>

                                                        {fileCompanyAnalysis.newList.length === 0 ? (
                                                            <p className="text-[11px] text-text-muted italic py-1">All companies in file already exist in DB!</p>
                                                        ) : (
                                                            <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto custom-scrollbar p-0.5">
                                                                {fileCompanyAnalysis.newList.map(item => (
                                                                    <span key={item.name} className="px-2.5 py-1 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-300 text-[11px] font-bold flex items-center gap-1">
                                                                        <span>+ {item.name}</span>
                                                                        <span className="text-[9px] px-1 py-0.2 rounded bg-blue-500/20 font-mono text-blue-300">({item.count} items)</span>
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Company Selector & Inline Add Box */}
                                {companySelectionMode === 'override' && (
                                    <div className="p-4 rounded-2xl bg-surface border border-border-subtle space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                            <label className="text-xs font-bold uppercase tracking-wider text-text-muted">
                                                Select Company to Assign:
                                            </label>

                                            <button
                                                type="button"
                                                onClick={() => setIsAddingNewCompany(!isAddingNewCompany)}
                                                className="text-xs font-bold text-blue-400 hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                                            >
                                                <Plus className="w-3.5 h-3.5" />
                                                {isAddingNewCompany ? 'Cancel New Company' : '+ Add New Company'}
                                            </button>
                                        </div>

                                        {isAddingNewCompany ? (
                                            <div className="flex flex-col sm:flex-row gap-2 bg-surface-lighter p-3 rounded-xl border border-border-subtle">
                                                <input
                                                    type="text"
                                                    value={newCompanyNameInput}
                                                    onChange={(e) => setNewCompanyNameInput(e.target.value)}
                                                    placeholder="Enter new company name (e.g. Unilever, Dawn, Guard)"
                                                    className="flex-1 px-3 py-2 text-xs bg-surface border border-border-subtle rounded-xl text-text-main outline-none focus:border-blue-500"
                                                />
                                                <button
                                                    type="button"
                                                    disabled={creatingCompanyLoading || !newCompanyNameInput.trim()}
                                                    onClick={handleCreateInlineCompany}
                                                    className="px-4 py-2 bg-blue-500 text-black text-xs font-black uppercase rounded-xl hover:scale-105 transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5 justify-center shrink-0"
                                                >
                                                    {creatingCompanyLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                                    Save & Select
                                                </button>
                                            </div>
                                        ) : (
                                            <select
                                                value={selectedCompanyId}
                                                onChange={(e) => setSelectedCompanyId(e.target.value)}
                                                className="w-full px-3.5 py-2.5 text-xs font-bold rounded-xl bg-surface-lighter border border-border-subtle text-text-main focus:outline-none focus:border-blue-500 cursor-pointer"
                                            >
                                                <option value="">-- Choose Company from List --</option>
                                                {companies.map(comp => (
                                                    <option key={comp.id} value={comp.id}>
                                                        {comp.name}
                                                    </option>
                                                ))}
                                            </select>
                                        )}

                                        {/* Company Quick Badges */}
                                        {companies.length > 0 && (
                                            <div className="space-y-1.5 pt-1">
                                                <span className="text-[10px] text-text-muted font-semibold uppercase tracking-wider block">
                                                    Quick Select from Existing Companies ({companies.length}):
                                                </span>
                                                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto custom-scrollbar p-1">
                                                    {companies.map(comp => {
                                                        const isSelected = selectedCompanyId === comp.id;
                                                        return (
                                                            <button
                                                                key={comp.id}
                                                                type="button"
                                                                onClick={() => {
                                                                    setSelectedCompanyId(comp.id);
                                                                    setCompanySelectionMode('override');
                                                                }}
                                                                className={`px-3 py-1 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${isSelected ? 'bg-blue-500 text-black border-blue-500 font-black shadow-sm' : 'bg-surface-lighter border-border-subtle text-text-muted hover:text-text-main hover:border-blue-500/40'}`}
                                                            >
                                                                {comp.name}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* CATEGORY ALLOCATION SECTION */}
                            <div className="p-5 rounded-2xl bg-blue-500/10 border border-blue-500/20 space-y-4">
                                <div className="flex items-center gap-3 border-b border-blue-500/20 pb-3">
                                    <div className="p-2.5 rounded-xl bg-blue-500/20 text-blue-400 border border-blue-500/30">
                                        <Sliders className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-black uppercase tracking-wider text-text-main">
                                            Update / Assign Category for Matched Items
                                        </h3>
                                        <p className="text-xs text-text-muted">
                                            Choose whether to set/update category for all matched items or keep existing data
                                        </p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                                    {/* Option 1: Keep file/existing */}
                                    <div
                                        onClick={() => setCategorySelectionMode('file')}
                                        className={`p-4 rounded-2xl border cursor-pointer transition-all ${categorySelectionMode === 'file' ? 'bg-blue-500/20 border-blue-500 shadow-md' : 'bg-surface border-border-subtle hover:border-blue-500/40'}`}
                                    >
                                        <div className="flex items-center gap-3">
                                            <input
                                                type="radio"
                                                name="categoryUpdateMode"
                                                checked={categorySelectionMode === 'file'}
                                                onChange={() => setCategorySelectionMode('file')}
                                                className="text-blue-500 focus:ring-blue-500 size-4"
                                            />
                                            <div>
                                                <h4 className="text-xs font-bold text-text-main">Do Not Override Category</h4>
                                                <p className="text-[10px] text-text-muted mt-0.5">
                                                    Keep existing product category in database or use mapped column if selected in Step 2
                                                </p>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Option 2: Specific Category */}
                                    <div
                                        onClick={() => setCategorySelectionMode('override')}
                                        className={`p-4 rounded-2xl border cursor-pointer transition-all ${categorySelectionMode === 'override' ? 'bg-blue-500/20 border-blue-500 shadow-md' : 'bg-surface border-border-subtle hover:border-blue-500/40'}`}
                                    >
                                        <div className="flex items-center gap-3">
                                            <input
                                                type="radio"
                                                name="categoryUpdateMode"
                                                checked={categorySelectionMode === 'override'}
                                                onChange={() => setCategorySelectionMode('override')}
                                                className="text-blue-500 focus:ring-blue-500 size-4"
                                            />
                                            <div>
                                                <h4 className="text-xs font-bold text-text-main">Assign Selected Category to ALL Updated Products</h4>
                                                <p className="text-[10px] text-text-muted mt-0.5">
                                                    Update category field for all matched products in this list
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Dynamic Breakdown of Categories in File */}
                                {categorySelectionMode === 'file' && (
                                    <div className="p-4 rounded-2xl bg-surface border border-border-subtle space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
                                        {!fileCategoryAnalysis.isCategoryMapped ? (
                                            <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-xs text-amber-400 font-medium flex items-center gap-2">
                                                <AlertCircle className="w-4 h-4 shrink-0" />
                                                <span>
                                                    No column was mapped to <strong>"Category"</strong> in Step 2. Existing product categories will be preserved unless you choose <strong>"Assign Selected Category to ALL Updated Products"</strong> above.
                                                </span>
                                            </div>
                                        ) : (
                                            <div className="space-y-3">
                                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle/60 pb-2.5">
                                                    <span className="text-xs font-bold text-text-main flex items-center gap-2">
                                                        <Sparkles className="w-4 h-4 text-blue-400" />
                                                        Mapped Category Column: <span className="font-mono text-blue-400 px-2 py-0.5 rounded bg-blue-500/10 border border-blue-500/20">{fileCategoryAnalysis.catHeader}</span>
                                                    </span>
                                                    <div className="flex gap-2 text-[10px] font-bold">
                                                        <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                                            {fileCategoryAnalysis.existingList.length} Existing in DB
                                                        </span>
                                                        <span className="px-2.5 py-1 rounded-full bg-blue-500/15 text-blue-400 border border-blue-500/30">
                                                            {fileCategoryAnalysis.newList.length} Will Auto-Create as New
                                                        </span>
                                                    </div>
                                                </div>

                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                    <div className="p-3.5 bg-surface-lighter rounded-xl border border-border-subtle space-y-2">
                                                        <div className="flex items-center justify-between text-[11px] font-bold text-emerald-400 border-b border-border-subtle/40 pb-1.5">
                                                            <span className="flex items-center gap-1.5 uppercase tracking-wider">
                                                                <CheckCircle2 className="w-3.5 h-3.5" />
                                                                Existing in Database ({fileCategoryAnalysis.existingList.length})
                                                            </span>
                                                            <span className="text-[10px] text-text-muted">Will link directly</span>
                                                        </div>

                                                        {fileCategoryAnalysis.existingList.length === 0 ? (
                                                            <p className="text-[11px] text-text-muted italic py-1">None of the file's categories exist in DB yet.</p>
                                                        ) : (
                                                            <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto custom-scrollbar p-0.5">
                                                                {fileCategoryAnalysis.existingList.map(item => (
                                                                    <span key={item.name} className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-[11px] font-bold flex items-center gap-1">
                                                                        <span>{item.name}</span>
                                                                        <span className="text-[9px] px-1 py-0.2 rounded bg-emerald-500/20 font-mono text-emerald-300">({item.count} items)</span>
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>

                                                    <div className="p-3.5 bg-surface-lighter rounded-xl border border-border-subtle space-y-2">
                                                        <div className="flex items-center justify-between text-[11px] font-bold text-blue-400 border-b border-border-subtle/40 pb-1.5">
                                                            <span className="flex items-center gap-1.5 uppercase tracking-wider">
                                                                <Plus className="w-3.5 h-3.5" />
                                                                Will Auto-Create as New ({fileCategoryAnalysis.newList.length})
                                                            </span>
                                                            <span className="text-[10px] text-text-muted">Creates 1x in DB</span>
                                                        </div>

                                                        {fileCategoryAnalysis.newList.length === 0 ? (
                                                            <p className="text-[11px] text-text-muted italic py-1">All categories in file already exist in DB!</p>
                                                        ) : (
                                                            <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto custom-scrollbar p-0.5">
                                                                {fileCategoryAnalysis.newList.map(item => (
                                                                    <span key={item.name} className="px-2.5 py-1 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-300 text-[11px] font-bold flex items-center gap-1">
                                                                        <span>+ {item.name}</span>
                                                                        <span className="text-[9px] px-1 py-0.2 rounded bg-blue-500/20 font-mono text-blue-300">({item.count} items)</span>
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Category Selector & Inline Add Box */}
                                {categorySelectionMode === 'override' && (
                                    <div className="p-4 rounded-2xl bg-surface border border-border-subtle space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                            <label className="text-xs font-bold uppercase tracking-wider text-text-muted">
                                                Select Category to Assign:
                                            </label>

                                            <button
                                                type="button"
                                                onClick={() => setIsAddingNewCategory(!isAddingNewCategory)}
                                                className="text-xs font-bold text-blue-400 hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                                            >
                                                <Plus className="w-3.5 h-3.5" />
                                                {isAddingNewCategory ? 'Cancel New Category' : '+ Add New Category'}
                                            </button>
                                        </div>

                                        {isAddingNewCategory ? (
                                            <div className="flex flex-col sm:flex-row gap-2 bg-surface-lighter p-3 rounded-xl border border-border-subtle">
                                                <input
                                                    type="text"
                                                    value={newCategoryNameInput}
                                                    onChange={(e) => setNewCategoryNameInput(e.target.value)}
                                                    placeholder="Enter new category name (e.g. Beverages, Snacks, Grocery)"
                                                    className="flex-1 px-3 py-2 text-xs bg-surface border border-border-subtle rounded-xl text-text-main outline-none focus:border-blue-500"
                                                />
                                                <button
                                                    type="button"
                                                    disabled={creatingCategoryLoading || !newCategoryNameInput.trim()}
                                                    onClick={handleCreateInlineCategory}
                                                    className="px-4 py-2 bg-blue-500 text-black text-xs font-black uppercase rounded-xl hover:scale-105 transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5 justify-center shrink-0"
                                                >
                                                    {creatingCategoryLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                                    Save & Select
                                                </button>
                                            </div>
                                        ) : (
                                            <select
                                                value={selectedCategoryName}
                                                onChange={(e) => setSelectedCategoryName(e.target.value)}
                                                className="w-full px-3.5 py-2.5 text-xs font-bold rounded-xl bg-surface-lighter border border-border-subtle text-text-main focus:outline-none focus:border-blue-500 cursor-pointer"
                                            >
                                                <option value="">-- Choose Category from List --</option>
                                                {categories.map(cat => (
                                                    <option key={cat.id} value={cat.id}>
                                                        {cat.label || cat.name}
                                                    </option>
                                                ))}
                                            </select>
                                        )}

                                        {/* Category Quick Badges */}
                                        {categories.length > 0 && (
                                            <div className="space-y-1.5 pt-1">
                                                <span className="text-[10px] text-text-muted font-semibold uppercase tracking-wider block">
                                                    Quick Select from Existing Categories ({categories.length}):
                                                </span>
                                                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto custom-scrollbar p-1">
                                                    {categories.map(cat => {
                                                        const catName = cat.label || cat.name;
                                                        const isSelected = selectedCategoryName === cat.id;
                                                        return (
                                                            <button
                                                                key={cat.id}
                                                                type="button"
                                                                onClick={() => {
                                                                    setSelectedCategoryName(cat.id);
                                                                    setCategorySelectionMode('override');
                                                                }}
                                                                className={`px-3 py-1 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${isSelected ? 'bg-blue-500 text-black border-blue-500 font-black shadow-sm' : 'bg-surface-lighter border-border-subtle text-text-muted hover:text-text-main hover:border-blue-500/40'}`}
                                                            >
                                                                {catName}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* STEP 4: DIFF & MATCH PREVIEW */}
                    {step === 4 && (
                        <div className="space-y-4">
                            {/* Summary Banner */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="p-3.5 bg-green-500/10 border border-green-500/20 rounded-2xl flex items-center justify-between">
                                    <div>
                                        <div className="text-[10px] font-bold uppercase tracking-wider text-green-400">Ready to Update</div>
                                        <div className="text-xl font-black text-green-400">{itemsWithChangesCount} Items</div>
                                    </div>
                                    <CheckCircle2 className="w-7 h-7 text-green-400/40" />
                                </div>

                                <div className="p-3.5 bg-blue-500/10 border border-blue-500/20 rounded-2xl flex items-center justify-between">
                                    <div>
                                        <div className="text-[10px] font-bold uppercase tracking-wider text-blue-400">Total Matched in DB</div>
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
                                        placeholder="Search preview..."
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
                                                    ? 'bg-blue-500 text-black shadow-md'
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

                            {/* Diff Table */}
                            <div className="border border-border-subtle rounded-2xl overflow-hidden bg-surface max-h-[350px] overflow-y-auto custom-scrollbar">
                                <table className="w-full text-left text-xs">
                                    <thead className="bg-surface-light border-b border-border-subtle text-[10px] font-bold uppercase tracking-wider text-text-muted sticky top-0 z-10">
                                        <tr>
                                            <th className="py-3 px-4">Match Key</th>
                                            <th className="py-3 px-4">Matched DB Item</th>
                                            <th className="py-3 px-4">Proposed Field Changes (Diff)</th>
                                            <th className="py-3 px-4 text-right">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border-subtle/50">
                                        {filteredPreviewItems.map((item) => (
                                            <tr key={item.rowIndex} className={`hover:bg-surface-lighter ${!item.isMatched ? 'bg-amber-500/5' : item.hasChanges ? 'bg-green-500/5' : ''}`}>
                                                <td className="py-2.5 px-4 font-mono font-bold text-text-main">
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

                                                <td className="py-2.5 px-4">
                                                    {item.isMatched && item.hasChanges ? (
                                                        <div className="flex flex-wrap gap-2">
                                                            {Object.entries(item.proposedUpdates).map(([fieldKey, diff]) => {
                                                                const label = updateableFields.find(f => f.key === fieldKey)?.label || fieldKey;
                                                                return (
                                                                    <div key={fieldKey} className="px-2.5 py-1 rounded-lg bg-surface border border-green-500/30 text-[11px] font-mono">
                                                                        <span className="font-bold text-text-muted mr-1">{label}:</span>
                                                                        <span className="text-red-400 line-through mr-1">{String(diff.oldValue)}</span>
                                                                        <span className="text-green-400 font-bold">➔ {String(diff.newValue)}</span>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    ) : item.isMatched ? (
                                                        <span className="text-text-muted italic text-[11px]">No price/stock changes detected</span>
                                                    ) : (
                                                        <span className="text-text-muted/50">—</span>
                                                    )}
                                                </td>

                                                <td className="py-2.5 px-4 text-right">
                                                    {item.isMatched && item.hasChanges ? (
                                                        <span className="px-2.5 py-1 rounded-full bg-green-500/20 text-green-400 text-[10px] font-black uppercase">
                                                            Ready to Update
                                                        </span>
                                                    ) : item.isMatched ? (
                                                        <span className="px-2.5 py-1 rounded-full bg-surface-lighter text-text-muted text-[10px] font-bold">
                                                            No Changes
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

                    {/* STEP 5: EXECUTION PROGRESS */}
                    {step === 5 && (
                        <div className="py-12 max-w-md mx-auto text-center space-y-6">
                            {isUpdating ? (
                                <div className="space-y-4">
                                    <div className="size-16 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 mx-auto animate-pulse">
                                        <Loader2 className="w-8 h-8 animate-spin" />
                                    </div>
                                    <h3 className="text-lg font-bold text-text-main">
                                        Updating Products in Database...
                                    </h3>
                                    <div className="w-full bg-surface-lighter rounded-full h-3 border border-border-subtle overflow-hidden">
                                        <div
                                            className="bg-blue-500 h-full rounded-full transition-all duration-300"
                                            style={{ width: `${updateProgress}%` }}
                                        />
                                    </div>
                                    <p className="text-xs text-text-muted font-mono">{updateProgress}% Complete</p>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            cancelRef.current = true;
                                            setIsUpdating(false);
                                        }}
                                        className="mt-2 px-6 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-bold hover:bg-red-500/20 transition-all cursor-pointer shadow-sm"
                                    >
                                        Cancel Update
                                    </button>
                                </div>
                            ) : updateResult ? (
                                <div className="space-y-4 animate-in zoom-in-95 duration-300">
                                    <div className="size-16 rounded-2xl bg-green-500/10 border border-green-500/20 flex items-center justify-center text-green-400 mx-auto">
                                        <Check className="w-8 h-8" />
                                    </div>
                                    <h3 className="text-xl font-black text-text-main">
                                        Bulk Update Completed Successfully!
                                    </h3>
                                    <div className="p-4 bg-surface-lighter border border-border-subtle rounded-2xl text-xs space-y-1 text-text-muted">
                                        <div>Updated Products: <strong className="text-green-400">{updateResult.updated}</strong></div>
                                        <div>Skipped / Unchanged: <strong className="text-text-main">{updateResult.skipped}</strong></div>
                                        {updateResult.failed > 0 && (
                                            <div>Failed: <strong className="text-red-400">{updateResult.failed}</strong></div>
                                        )}
                                    </div>
                                </div>
                            ) : null}
                        </div>
                    )}
                </div>

                {/* Footer Controls */}
                <div className="px-6 py-4 bg-surface-light border-t border-border-subtle flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        {step > 1 && step < 5 && (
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
                        {step === 5 && !isUpdating ? (
                            <button
                                type="button"
                                onClick={() => {
                                    handleReset();
                                    onClose();
                                }}
                                className="px-6 py-2.5 bg-blue-500 text-black font-black rounded-xl text-xs uppercase tracking-wider hover:bg-white transition-all cursor-pointer shadow-lg shadow-blue-500/20"
                            >
                                Done
                            </button>
                        ) : step === 2 ? (
                            <button
                                type="button"
                                onClick={() => setStep(3)}
                                className="px-6 py-2.5 bg-blue-500 text-black font-black rounded-xl text-xs uppercase tracking-wider hover:bg-white transition-all cursor-pointer flex items-center gap-2 shadow-lg shadow-blue-500/20"
                            >
                                Proceed to Company Selection
                                <ArrowRight className="w-4 h-4" />
                            </button>
                        ) : step === 3 ? (
                            <button
                                type="button"
                                onClick={() => setStep(4)}
                                className="px-6 py-2.5 bg-blue-500 text-black font-black rounded-xl text-xs uppercase tracking-wider hover:bg-white transition-all cursor-pointer flex items-center gap-2 shadow-lg shadow-blue-500/20"
                            >
                                Preview Diff Changes
                                <ArrowRight className="w-4 h-4" />
                            </button>
                        ) : step === 4 ? (
                            <button
                                type="button"
                                onClick={handleExecuteUpdate}
                                disabled={itemsWithChangesCount === 0}
                                className="px-6 py-2.5 bg-green-500 text-black font-black rounded-xl text-xs uppercase tracking-wider hover:bg-white transition-all cursor-pointer flex items-center gap-2 shadow-lg shadow-green-500/20 disabled:opacity-50"
                            >
                                Apply {itemsWithChangesCount} Updates
                                <ArrowRight className="w-4 h-4" />
                            </button>
                        ) : null}
                    </div>
                </div>

            </div>
        </div>
    );
}
