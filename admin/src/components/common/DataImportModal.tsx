import { useState, useRef, useMemo } from 'react';
import { X, Upload, FileSpreadsheet, CheckCircle2, AlertTriangle, ArrowRight, Loader2, Search, RotateCcw, Sparkles, Layers, Store, Check, Building, Plus, Download, RefreshCw } from 'lucide-react';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import axios from 'axios';
import { collection, addDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import { useMenuStore } from '../../store/useMenuStore';
import { createNewCompany, getOrCreateCompanyByName } from '../../utils/companyUtils';
import { createNewCategory, getOrCreateCategoryByName } from '../../utils/categoryUtils';
import { isTauriEnvironment } from '../../utils/tauriUtils';

if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;
}

export interface DataImportModalProps {
    isOpen: boolean;
    onClose: () => void;
    targetEntity?: 'items' | 'companies' | 'categories' | 'customers';
    onImportSuccess?: () => void;
}

interface TargetFieldDefinition {
    key: string;
    label: string;
    required: boolean;
    aliases: string[];
}

const ITEM_FIELDS: TargetFieldDefinition[] = [
    { key: 'title', label: 'Item Name *', required: true, aliases: ['item description', 'description', 'title', 'name', 'item', 'product', 'item name', 'product name', 'particulars', 'goods description'] },
    { key: 'titleUrdu', label: 'Item Name (Urdu)', required: false, aliases: ['urdu name', 'title urdu', 'name urdu', 'titleurdu', 'nameurdu', 'urdu title', 'urdu', 'نام'] },
    { key: 'price', label: 'Sale Price / Rate (Price) *', required: true, aliases: ['dealer price', 'price', 'rate', 'retail price', 'sale price', 'selling price', 'unit price', 'mrp', 's.price', 's_price', 'sales price', 'dealer'] },
    { key: 'wholesalePrice', label: 'Wholesale Price / Thok Price (WholesalePrice)', required: false, aliases: ['wholesale price', 'wholesaleprice', 'thok price', 'thok rate', 'wholesale rate', 'w.price', 'w_price', 'ws price', 'w.rate', 'ws rate'] },
    { key: 'companyPrice', label: 'Company Price / Rate (CompanyPrice)', required: false, aliases: ['company price', 'companyprice', 'company rate', 'cp price', 'cp rate', 'c.price', 'c_price', 'cp'] },
    { key: 'costPrice', label: 'Cost Price / Purchase Price (CostPrice)', required: false, aliases: ['cost price', 'costprice', 'cost', 'purchase price', 'buying price', 'p.price', 'cost rate', 'purchase rate', 'c.price', 'c_price', 'trade price', 'tp'] },
    { key: 'barcode', label: 'Barcodes (Multi-Barcode)', required: false, aliases: ['bar code', 'barcode', 'code', 'sku', 'item code', 'product code', 'b.code', 'upc', 'ean', 'part no', 'barcodes', 'additional barcodes', 'other barcodes', 'alt barcode'] },
    { key: 'barcodes', label: 'Additional Barcodes', required: false, aliases: ['additional barcodes', 'other barcodes', 'barcodes', 'alt barcode'] },
    { key: 'qrcode', label: 'QR Codes (Multi-QR)', required: false, aliases: ['qr code', 'qrcode', 'qr', 'qrcodes', 'alt qrcode', 'other qrcodes'] },
    { key: 'qrcodes', label: 'Additional QR Codes', required: false, aliases: ['additional qrcodes', 'other qrcodes', 'qrcodes', 'alt qrcode'] },
    { key: 'category', label: 'Category', required: false, aliases: ['category', 'group', 'dept', 'department', 'cat'] },
    { key: 'company', label: 'Company / Brand / Manufacturer', required: false, aliases: ['company', 'brand', 'make', 'manufacturer', 'vendor', 'supplier'] },
    { key: 'description', label: 'Detailed Description', required: false, aliases: ['detailed description', 'full description', 'item details', 'specs', 'specification'] },
    { key: 'models', label: 'Models / Spare Parts', required: false, aliases: ['models', 'model', 'vehicle model'] },
    { key: 'formulas', label: 'Formulas / Active Ingredients', required: false, aliases: ['formulas', 'formula', 'composition', 'salt'] },
    { key: 'batches', label: 'Batches / Lot Nos', required: false, aliases: ['batches', 'batch', 'batch no', 'lot no'] },
    { key: 'stock', label: 'Stock Quantity', required: false, aliases: ['stock', 'qty', 'quantity', 'c.q', 'cq', 'current stock', 'balance'] },
    { key: 'lowStockThreshold', label: 'Low Stock Alert Threshold', required: false, aliases: ['low stock limit', 'min stock', 'alert qty', 'reorder level'] },
    { key: 'expiryDate', label: 'Expiry Date', required: false, aliases: ['expiry date', 'exp date', 'expiry', 'exp', 'expiration'] },
    { key: 'tags', label: 'Marketing Badges / Tags', required: false, aliases: ['tags', 'badges', 'labels', 'keywords'] },
    { key: 'order', label: 'Display Number / Serial No / Item Code (Order)', required: false, aliases: ['s#', 's.no', 'sr#', 'sr no', 'serial no', 'order', 'seq', 'display order', 'display number', 'display_order', 'display_number', 'displayno', 'item code', 'item order', 'code no', 'order no'] },
    { key: 'discountValue', label: 'Discount Value / Amount', required: false, aliases: ['discount', 'discount value', 'disc', 'discount amount', 'off'] },
    { key: 'discountType', label: 'Discount Type (% or Fixed)', required: false, aliases: ['discount type', 'disc type'] },
    { key: 'isOpenPrice', label: 'Open Price Flag', required: false, aliases: ['open price', 'is open price'] },
];

const CUSTOMER_FIELDS: TargetFieldDefinition[] = [
    { key: 'displayName', label: 'Customer Name', required: true, aliases: ['name', 'customer name', 'display name', 'full name', 'party name'] },
    { key: 'phoneNumber', label: 'Phone Number', required: true, aliases: ['phone', 'mobile', 'phone number', 'contact', 'whatsapp', 'cell'] },
    { key: 'email', label: 'Email Address', required: false, aliases: ['email', 'email address', 'mail'] },
    { key: 'address', label: 'Address', required: false, aliases: ['address', 'location', 'city'] },
    { key: 'notes', label: 'Notes / Remarks', required: false, aliases: ['notes', 'remarks', 'scheme', 'points'] },
];

const CATEGORY_FIELDS: TargetFieldDefinition[] = [
    { key: 'label', label: 'Category Name *', required: true, aliases: ['category name', 'category', 'cat name', 'name', 'group name', 'dept name', 'label', 'cat'] },
    { key: 'order', label: 'Display Order / Serial No', required: false, aliases: ['order', 'seq', 'serial', 's#', 'sr#', 'order no', 'display order', 'seq#'] },
];

const COMPANY_FIELDS: TargetFieldDefinition[] = [
    { key: 'name', label: 'Company / Brand Name *', required: true, aliases: ['company name', 'brand name', 'company', 'brand', 'make', 'manufacturer', 'name', 'vendor', 'supplier'] },
    { key: 'code', label: 'Company Code / Short Code', required: false, aliases: ['code', 'company code', 'short code', 'company id', 'brand code'] },
    { key: 'phone', label: 'Phone / Contact Number', required: false, aliases: ['phone', 'mobile', 'contact', 'phone number', 'cell'] },
    { key: 'address', label: 'Address / Location', required: false, aliases: ['address', 'location', 'city'] },
];

export interface FailedRowDetail {
    row: Record<string, any>;
    reason: string;
    originalIndex: number;
}

export default function DataImportModal({ isOpen, onClose, targetEntity = 'items', onImportSuccess }: DataImportModalProps) {
    const { activeBranchId, role, branchAccess, businessId, isFirebaseLegacy } = useAuth();
    const { branches: allBranches, companies, categories } = useMenuStore();
    const isSuperAdmin = role === 'superadmin';
    const branches = isSuperAdmin ? allBranches : allBranches.filter(b => (branchAccess || []).includes(b.id));

    // Dynamic Target Entity state
    const [activeTargetEntity, setActiveTargetEntity] = useState<'items' | 'companies' | 'categories' | 'customers'>(targetEntity);

    const fileInputRef = useRef<HTMLInputElement>(null);

    // Branch selection for import
    const [importShowOnAllBranches, setImportShowOnAllBranches] = useState<boolean>(true);
    const [selectedBranchIds, setSelectedBranchIds] = useState<string[]>([]);

    // Wizard Step State: 1 = Upload, 2 = Mapping, 3 = Company & Category Selection (items only), 4 = Preview, 5 = Importing/Done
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

    // Raw file data
    const [fileName, setFileName] = useState<string>('');
    const [rawHeaders, setRawHeaders] = useState<string[]>([]);
    const [rawRows, setRawRows] = useState<Record<string, any>[]>([]);

    // Column Mapping: fileHeader -> targetFieldKey (or 'ignore')
    const [columnMapping, setColumnMapping] = useState<Record<string, string>>({});

    // Step 4 Search & Filtering
    const [searchQueryStep3, setSearchQueryStep3] = useState<string>('');
    const [statusFilterStep3, setStatusFilterStep3] = useState<'all' | 'valid' | 'invalid'>('all');

    // Manual Validity Overrides: rowIndex -> boolean (true = valid, false = invalid)
    const [manualOverrides, setManualOverrides] = useState<Record<number, boolean>>({});

    // Bulk Action Prompt for similar items
    const [similarPrompt, setSimilarPrompt] = useState<{
        title: string;
        targetValid: boolean;
        indicesToToggle: number[];
    } | null>(null);

    // Import Execution
    const [isImporting, setIsImporting] = useState<boolean>(false);
    const [importProgress, setImportProgress] = useState<number>(0);
    const [importResult, setImportResult] = useState<{ success: number; failed: number } | null>(null);
    const [parsingError, setParsingError] = useState<string | null>(null);
    const [failedRowsDetails, setFailedRowsDetails] = useState<FailedRowDetail[]>([]);
    const [showFailedModal, setShowFailedModal] = useState<boolean>(false);

    const cancelRef = useRef<boolean>(false);

    const availableTargetFields = useMemo(() => {
        if (activeTargetEntity === 'items') return ITEM_FIELDS;
        if (activeTargetEntity === 'companies') return COMPANY_FIELDS;
        if (activeTargetEntity === 'categories') return CATEGORY_FIELDS;
        return CUSTOMER_FIELDS;
    }, [activeTargetEntity]);

    // Compute actively mapped fields (preserving target field order)
    const mappedTargetFields = useMemo(() => {
        const activeKeys = new Set(Object.values(columnMapping).filter(k => k && k !== 'ignore'));
        if (activeTargetEntity === 'items' && companySelectionMode === 'override' && selectedCompanyId) {
            activeKeys.add('company');
        }
        return availableTargetFields.filter(f => activeKeys.has(f.key));
    }, [columnMapping, availableTargetFields, activeTargetEntity, companySelectionMode, selectedCompanyId]);

    // Analyze companies present in the uploaded file
    const fileCompanyAnalysis = useMemo(() => {
        const compHeader = Object.keys(columnMapping).find(k => columnMapping[k] === 'company');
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
    }, [columnMapping, rawRows, companies]);

    // Analyze categories present in the uploaded file
    const fileCategoryAnalysis = useMemo(() => {
        const catHeader = Object.keys(columnMapping).find(k => columnMapping[k] === 'category');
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
    }, [columnMapping, rawRows, categories]);

    // --- RESET ALL STATE FOR NEW IMPORT ---
    const handleResetAndImportAnother = () => {
        setStep(1);
        setFileName('');
        setRawHeaders([]);
        setRawRows([]);
        setColumnMapping({});
        setCompanySelectionMode('file');
        setSelectedCompanyId('');
        setIsAddingNewCompany(false);
        setNewCompanyNameInput('');
        setCategorySelectionMode('file');
        setSelectedCategoryName('');
        setIsAddingNewCategory(false);
        setNewCategoryNameInput('');
        setIsImporting(false);
        setImportProgress(0);
        setImportResult(null);
        setParsingError(null);
        setSearchQueryStep3('');
        setStatusFilterStep3('all');
        setManualOverrides({});
        setSimilarPrompt(null);
        setFailedRowsDetails([]);
        setShowFailedModal(false);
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

    // --- AUTO MATCHING ALGORITHM ---
    const autoMapColumns = (headers: string[], fieldsToUse = availableTargetFields) => {
        const mapping: Record<string, string> = {};
        const usedFields = new Set<string>();

        headers.forEach(header => {
            const cleanHeader = header.toLowerCase().trim();
            let matchedFieldKey = 'ignore';

            for (const field of fieldsToUse) {
                if (usedFields.has(field.key)) continue;
                const isAliasMatch = field.aliases.some(alias => cleanHeader === alias || cleanHeader.includes(alias) || alias.includes(cleanHeader));
                if (isAliasMatch) {
                    matchedFieldKey = field.key;
                    usedFields.add(field.key);
                    break;
                }
            }
            mapping[header] = matchedFieldKey;
        });

        setColumnMapping(mapping);
    };

    const handleTargetEntityChange = (newEntity: 'items' | 'companies' | 'categories' | 'customers') => {
        setActiveTargetEntity(newEntity);
        let fields = ITEM_FIELDS;
        if (newEntity === 'companies') fields = COMPANY_FIELDS;
        else if (newEntity === 'categories') fields = CATEGORY_FIELDS;
        else if (newEntity === 'customers') fields = CUSTOMER_FIELDS;

        if (rawHeaders.length > 0) {
            autoMapColumns(rawHeaders, fields);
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
                        autoMapColumns(results.meta.fields);
                        setStep(2);
                    } else {
                        setParsingError('Could not detect header columns in CSV file.');
                    }
                },
                error: (err) => {
                    setParsingError(`CSV Parsing error: ${err.message}`);
                }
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
                        }).filter((row: any) => Object.values(row).some(v => v !== ''));

                        setRawHeaders(headers);
                        setRawRows(rows);
                        autoMapColumns(headers);
                        setStep(2);
                    } else {
                        setParsingError('The Excel file appears to be empty or missing data rows.');
                    }
                } catch (err: any) {
                    setParsingError(`Excel read error: ${err.message}`);
                }
            };
            reader.readAsArrayBuffer(file);
        } else if (extension === 'pdf') {
            try {
                const arrayBuffer = await file.arrayBuffer();
                const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
                const pdf = await loadingTask.promise;

                interface PdfItem { str: string; x: number; y: number; page: number }
                const allItems: PdfItem[] = [];

                for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
                    const page = await pdf.getPage(pageNum);
                    const textContent = await page.getTextContent();

                    for (const item of textContent.items) {
                        if ('str' in item && typeof item.str === 'string' && item.str.trim().length > 0) {
                            allItems.push({
                                str: item.str.trim(),
                                x: item.transform[4],
                                y: item.transform[5],
                                page: pageNum
                            });
                        }
                    }
                }

                if (allItems.length === 0) {
                    setParsingError('PDF contains no readable text.');
                    return;
                }

                // 1. Group items on Page 1 into Y-lines to find Header row and Column X-boundaries
                const page1Items = allItems.filter(i => i.page === 1).sort((a, b) => b.y - a.y || a.x - b.x);

                const linesPage1: PdfItem[][] = [];
                let curLine: PdfItem[] = [];
                let curY: number | null = null;

                for (const item of page1Items) {
                    if (curY === null || Math.abs(item.y - curY) > 4) {
                        if (curLine.length > 0) linesPage1.push(curLine);
                        curLine = [item];
                        curY = item.y;
                    } else {
                        curLine.push(item);
                    }
                }
                if (curLine.length > 0) linesPage1.push(curLine);

                // Find header line by scoring candidate lines on Page 1
                let bestHeaderLineIdx = 0;
                let maxScore = -1;
                const headerKeywords = ['s#', 'bar code', 'barcode', 'code', 'model', 'item description', 'description', 'dealer', 'dealer price', 'price', 'c.q', 'cq', 'schem', 'scheme', 'points', 'qty', 'rate', 'unit price'];

                for (let l = 0; l < Math.min(15, linesPage1.length); l++) {
                    const line = linesPage1[l];
                    const lineText = line.map(i => i.str.toLowerCase()).join(' ');

                    // Count matching header keywords
                    const matchCount = headerKeywords.filter(kw => lineText.includes(kw)).length;

                    // Count distinct column positions on this line
                    let colCount = 0;
                    let lastX = -999;
                    line.slice().sort((a, b) => a.x - b.x).forEach(item => {
                        if (item.x - lastX > 10) {
                            colCount++;
                            lastX = item.x;
                        }
                    });

                    // Score calculation: matching keywords + column count
                    const score = (matchCount * 15) + colCount;

                    if (score > maxScore && colCount >= 3) {
                        maxScore = score;
                        bestHeaderLineIdx = l;
                    }
                }

                // If no line with >=3 columns matched, fallback to line with maximum items
                if (maxScore < 0) {
                    let maxCols = 0;
                    linesPage1.slice(0, 10).forEach((line, idx) => {
                        if (line.length > maxCols) {
                            maxCols = line.length;
                            bestHeaderLineIdx = idx;
                        }
                    });
                }

                const headerLine = linesPage1[bestHeaderLineIdx].sort((a, b) => a.x - b.x);

                // Extract Header column names and their X-starting positions
                interface HeaderCol { name: string; x: number }
                const headerCols: HeaderCol[] = [];
                let tempName = '';
                let tempX = headerLine[0]?.x || 0;
                let prevItem: PdfItem | null = null;

                for (const item of headerLine) {
                    if (prevItem && (item.x - (prevItem.x + prevItem.str.length * 4.5)) > 10) {
                        headerCols.push({ name: tempName.trim(), x: tempX });
                        tempName = item.str;
                        tempX = item.x;
                    } else {
                        tempName += (tempName ? ' ' : '') + item.str;
                    }
                    prevItem = item;
                }
                if (tempName.trim()) {
                    headerCols.push({ name: tempName.trim(), x: tempX });
                }

                // Compute X boundaries for each column
                const colBounds: { minX: number; maxX: number }[] = headerCols.map((col, idx) => {
                    const minX = idx === 0 ? 0 : (headerCols[idx - 1].x + col.x) / 2;
                    const maxX = idx === headerCols.length - 1 ? 99999 : (col.x + headerCols[idx + 1].x) / 2;
                    return { minX, maxX };
                });

                // Function to find column index for any X coordinate
                const getColIdx = (x: number): number => {
                    for (let c = 0; c < colBounds.length; c++) {
                        if (x >= colBounds[c].minX && x < colBounds[c].maxX) {
                            return c;
                        }
                    }
                    return colBounds.length - 1;
                };

                // 2. Parse all pages row-by-row using X-boundaries and smart multi-line continuation
                const extractedRows: string[][] = [];

                for (let p = 1; p <= pdf.numPages; p++) {
                    const pageItems = allItems.filter(i => i.page === p).sort((a, b) => b.y - a.y || a.x - b.x);
                    
                    const pageLines: PdfItem[][] = [];
                    let pCurLine: PdfItem[] = [];
                    let pCurY: number | null = null;

                    for (const item of pageItems) {
                        if (pCurY === null || Math.abs(item.y - pCurY) > 3.5) {
                            if (pCurLine.length > 0) pageLines.push(pCurLine);
                            pCurLine = [item];
                            pCurY = item.y;
                        } else {
                            pCurLine.push(item);
                        }
                    }
                    if (pCurLine.length > 0) pageLines.push(pCurLine);

                    let activeRow: string[] | null = null;
                    let lastRowY: number | null = null;

                    for (const line of pageLines) {
                        line.sort((a, b) => a.x - b.x);
                        const lineText = line.map(i => i.str.toLowerCase()).join(' ');

                        // Skip repeated header line on pages
                        if (headerKeywords.filter(kw => lineText.includes(kw)).length >= 3) {
                            continue;
                        }

                        // Determine if line starts a NEW table row or is a continuation line
                        // Check if col 0 or col 1 contains digits (e.g. S# like '559' or Barcode like '04017')
                        let hasRowMarker = false;
                        for (const item of line) {
                            const cIdx = getColIdx(item.x);
                            if ((cIdx === 0 || cIdx === 1) && /^\d+$/.test(item.str)) {
                                hasRowMarker = true;
                                break;
                            }
                        }

                        const lineY = line[0].y;
                        const yGap = lastRowY !== null ? Math.abs(lastRowY - lineY) : 999;

                        // New row if has row marker or Y-gap > 13px or no active row
                        if (hasRowMarker || yGap > 13 || activeRow === null) {
                            if (activeRow && activeRow.some(cell => cell.trim() !== '')) {
                                extractedRows.push(activeRow);
                            }
                            activeRow = new Array(headerCols.length).fill('');
                            lastRowY = lineY;
                        }

                        // Assign items in line to activeRow columns
                        for (const item of line) {
                            const cIdx = getColIdx(item.x);
                            activeRow[cIdx] = (activeRow[cIdx] ? activeRow[cIdx] + ' ' + item.str : item.str).trim();
                        }
                    }

                    if (activeRow && activeRow.some(cell => cell.trim() !== '')) {
                        extractedRows.push(activeRow);
                    }
                }

                if (extractedRows.length === 0) {
                    setParsingError('PDF layout could not be parsed into rows. Please convert to Excel or CSV.');
                    return;
                }

                const headers = headerCols.map((c, idx) => c.name.trim() || `Col_${idx + 1}`);

                const rows: Record<string, any>[] = extractedRows.map(rowArray => {
                    const rowObj: Record<string, any> = {};
                    headers.forEach((h, idx) => {
                        rowObj[h] = rowArray[idx]?.trim() || '';
                    });
                    return rowObj;
                }).filter(row => Object.values(row).some(v => v !== ''));

                setRawHeaders(headers);
                setRawRows(rows);
                autoMapColumns(headers);
                setStep(2);
            } catch (err: any) {
                setParsingError(`PDF extraction error: ${err.message || 'Failed to parse PDF.'}`);
            }
        } else {
            setParsingError('Unsupported file format. Please upload an Excel (.xlsx, .xls), CSV (.csv), or PDF file.');
        }
    };

    // --- TRANSFORM DATA USING MAPPING ---
    const getMappedParsedRows = () => {
        return rawRows.map((row, index) => {
            const mappedObj: Record<string, any> = { _originalRowIndex: index };

            Object.entries(columnMapping).forEach(([fileHeader, targetKey]) => {
                if (targetKey && targetKey !== 'ignore') {
                    mappedObj[targetKey] = row[fileHeader];
                }
            });

            // Clean numerical fields
            if (activeTargetEntity === 'items') {
                mappedObj.price = parseFloat(String(mappedObj.price || '0').replace(/[^0-9.]/g, '')) || 0;
                mappedObj.wholesalePrice = parseFloat(String(mappedObj.wholesalePrice || '0').replace(/[^0-9.]/g, '')) || 0;
                mappedObj.companyPrice = parseFloat(String(mappedObj.companyPrice || '0').replace(/[^0-9.]/g, '')) || 0;
                mappedObj.costPrice = parseFloat(String(mappedObj.costPrice || '0').replace(/[^0-9.]/g, '')) || 0;
                mappedObj.stock = parseInt(String(mappedObj.stock || '0').replace(/[^0-9]/g, '')) || 0;
                if (mappedObj.order !== undefined && mappedObj.order !== '') {
                    mappedObj.order = parseInt(String(mappedObj.order).replace(/[^0-9]/g, '')) || 0;
                }
                if (companySelectionMode === 'override' && selectedCompanyId) {
                    mappedObj.company = selectedCompanyId;
                }
            }

            // Validation check
            let isValid = true;
            const errors: string[] = [];

            if (activeTargetEntity === 'items') {
                const titleStr = String(mappedObj.title || '').trim();
                const titleLower = titleStr.toLowerCase();

                // 1. Missing Title/Name is INVALID
                if (!mappedObj.title || titleStr === '' || titleStr === '-') {
                    isValid = false;
                    errors.push('Missing Item Name');
                } 
                // 2. Header Row Detected is INVALID
                else if (['item description', 'description', 'particulars', 'goods description', 'item name', 'product name', 'title', 'bar code', 'code', 's#'].includes(titleLower)) {
                    isValid = false;
                    errors.push('Header Row Detected');
                }

                // Price check: only invalid if explicitly negative or NaN
                if (mappedObj.price !== undefined && (isNaN(mappedObj.price) || mappedObj.price < 0)) {
                    isValid = false;
                    errors.push('Invalid Price');
                }
            } else if (activeTargetEntity === 'categories') {
                const labelStr = String(mappedObj.label || '').trim();
                const labelLower = labelStr.toLowerCase();

                if (!mappedObj.label || labelStr === '' || labelStr === '-') {
                    isValid = false;
                    errors.push('Missing Category Name');
                } else if (['category name', 'category', 'cat name', 'name', 'group name', 'dept name', 'label'].includes(labelLower)) {
                    isValid = false;
                    errors.push('Header Row Detected');
                }
            } else if (activeTargetEntity === 'companies') {
                const nameStr = String(mappedObj.name || '').trim();
                const nameLower = nameStr.toLowerCase();

                if (!mappedObj.name || nameStr === '' || nameStr === '-') {
                    isValid = false;
                    errors.push('Missing Company Name');
                } else if (['company name', 'brand name', 'company', 'brand', 'make', 'manufacturer', 'name'].includes(nameLower)) {
                    isValid = false;
                    errors.push('Header Row Detected');
                }
            } else {
                const nameStr = String(mappedObj.displayName || '').trim();
                if (!mappedObj.displayName || nameStr === '' || nameStr === '-') {
                    isValid = false;
                    errors.push('Missing Customer Name');
                }
                if (!mappedObj.phoneNumber || String(mappedObj.phoneNumber).trim() === '') {
                    isValid = false;
                    errors.push('Missing Phone Number');
                }
            }

            // Apply manual override if user explicitly toggled this row
            if (manualOverrides[index] !== undefined) {
                isValid = manualOverrides[index];
                if (!isValid) {
                    if (errors.length === 0) errors.push('Manually Flagged Invalid');
                } else {
                    // Forced valid by user
                    errors.length = 0;
                }
            }

            mappedObj._isValid = isValid;
            mappedObj._errors = errors;
            return mappedObj;
        });
    };

    const mappedRows = getMappedParsedRows();
    const validRowsCount = mappedRows.filter(r => r._isValid).length;
    const invalidRowsCount = mappedRows.length - validRowsCount;

    // --- MANUAL TOGGLE & BULK SIMILAR ACTION ---
    const handleToggleRowValidity = (rowIndex: number, currentValid: boolean) => {
        const targetValid = !currentValid;

        // 1. Update this specific row's override
        setManualOverrides(prev => ({
            ...prev,
            [rowIndex]: targetValid
        }));

        // 2. Find similar rows with matching item name/title
        const targetRow = mappedRows[rowIndex];
        const rawTitle = String(targetEntity === 'items' ? targetRow.title : targetRow.displayName || '').trim();
        const titleToMatch = rawTitle.toLowerCase();

        if (titleToMatch && titleToMatch !== '-') {
            const matchingIndices = mappedRows
                .map((r, idx) => ({ r, idx }))
                .filter(({ r, idx }) => {
                    if (idx === rowIndex) return false;
                    const rTitle = String(targetEntity === 'items' ? r.title : r.displayName || '').trim().toLowerCase();
                    return rTitle === titleToMatch && r._isValid !== targetValid;
                })
                .map(({ idx }) => idx);

            if (matchingIndices.length > 0) {
                setSimilarPrompt({
                    title: rawTitle,
                    targetValid,
                    indicesToToggle: matchingIndices
                });
            }
        }
    };

    const handleApplyBulkSimilar = () => {
        if (!similarPrompt) return;
        const { targetValid, indicesToToggle } = similarPrompt;

        setManualOverrides(prev => {
            const next = { ...prev };
            indicesToToggle.forEach(idx => {
                next[idx] = targetValid;
            });
            return next;
        });

        setSimilarPrompt(null);
    };

    const handleFlagHeaderRowsInvalid = () => {
        const headerIndices: number[] = [];
        mappedRows.forEach((r, idx) => {
            const t = String(r.title || '').trim().toLowerCase();
            if (['item description', 'description', 'particulars', 'goods description', 'item name', 'product name', 'title', 'bar code', 'code', 's#'].includes(t)) {
                headerIndices.push(idx);
            }
        });

        if (headerIndices.length > 0) {
            setManualOverrides(prev => {
                const next = { ...prev };
                headerIndices.forEach(idx => {
                    next[idx] = false;
                });
                return next;
            });
        }
    };

    // Filter Step 3 Rows
    const filteredMappedRows = mappedRows.filter(row => {
        if (statusFilterStep3 === 'valid' && !row._isValid) return false;
        if (statusFilterStep3 === 'invalid' && row._isValid) return false;

        if (searchQueryStep3.trim() !== '') {
            const query = searchQueryStep3.toLowerCase().trim();
            const titleMatch = String(row.title || row.displayName || '').toLowerCase().includes(query);
            const barcodeMatch = String(row.barcode || row.phoneNumber || '').toLowerCase().includes(query);
            const categoryMatch = String(row.category || row.address || '').toLowerCase().includes(query);
            const errorMatch = (row._errors || []).some((e: string) => e.toLowerCase().includes(query));

            return titleMatch || barcodeMatch || categoryMatch || errorMatch;
        }

        return true;
    });

    // --- EXECUTE BULK IMPORT ---
    const handleExecuteImport = async (targetRowsToImport?: Record<string, any>[]) => {
        setStep(5);
        setIsImporting(true);
        setImportProgress(0);
        cancelRef.current = false;

        const isTauri = isTauriEnvironment();
        const { isSqliteLocalEnabled, isMongoLocalEnabled, isLocalServerEnabled, mongoIp, localServerIp } = useLocalServerStore.getState();

        const isEmbeddedSqlite = isSqliteLocalEnabled ||
            localStorage.getItem('sqlite_local_enabled') === 'true';

        const isLocalServerActive = !isEmbeddedSqlite && (
            isMongoLocalEnabled ||
            isLocalServerEnabled ||
            localStorage.getItem('mongo_local_enabled') === 'true' ||
            localStorage.getItem('local_server_enabled') === 'true'
        );

        const targetServerIp = mongoIp || localServerIp || 'localhost';

        const isRetry = !!targetRowsToImport;
        const rowsToProcess = targetRowsToImport || mappedRows.filter(r => r._isValid);
        let successCount = isRetry ? (importResult?.success || 0) : 0;
        let newFailedList: FailedRowDetail[] = [];
        const autoCreatedCompaniesCache = new Map<string, string>();
        const autoCreatedCategoriesCache = new Map<string, string>();

        for (let i = 0; i < rowsToProcess.length; i++) {
            const row = rowsToProcess[i];
            try {
                if (activeTargetEntity === 'items') {
                    const itemTitle = String(row.title || '').trim();
                    const itemTitleUrdu = row.titleUrdu ? String(row.titleUrdu).trim() : (row.nameUrdu ? String(row.nameUrdu).trim() : '');
                    
                    let assignedCompany = '';
                    if (companySelectionMode === 'override' && selectedCompanyId) {
                        assignedCompany = selectedCompanyId;
                    } else if (row.company && String(row.company).trim()) {
                        const rawCompName = String(row.company).trim();
                        assignedCompany = await getOrCreateCompanyByName(
                            rawCompName,
                            companies,
                            autoCreatedCompaniesCache,
                            activeBranchId,
                            businessId
                        );
                    }

                    let assignedCategory = 'General';
                    if (categorySelectionMode === 'override' && selectedCategoryName) {
                        assignedCategory = selectedCategoryName;
                    } else if (row.category && String(row.category).trim()) {
                        const rawCatName = String(row.category).trim();
                        assignedCategory = await getOrCreateCategoryByName(
                            rawCatName,
                            categories,
                            autoCreatedCategoriesCache,
                            activeBranchId,
                            businessId
                        );
                    }

                    // Extract & Parse Multi-Barcodes
                    const rawBc1 = row.barcode ? String(row.barcode).trim() : '';
                    const rawBc2 = row.barcodes ? String(row.barcodes).trim() : '';
                    const combinedBcStr = [rawBc1, rawBc2].filter(Boolean).join(',');
                    let parsedBarcodes: string[] = [];
                    if (combinedBcStr) {
                        parsedBarcodes = Array.from(new Set(combinedBcStr.split(/[,;]/).map(s => s.trim()).filter(Boolean)));
                    }
                    let primaryBc = '';
                    if (parsedBarcodes.length > 0) {
                        const nonZero = parsedBarcodes.find(bc => !/^0+$/.test(bc));
                        primaryBc = nonZero || parsedBarcodes[0];
                    }

                    // Extract & Parse Multi-QR Codes
                    const rawQr1 = row.qrcode ? String(row.qrcode).trim() : '';
                    const rawQr2 = row.qrcodes ? String(row.qrcodes).trim() : '';
                    const combinedQrStr = [rawQr1, rawQr2].filter(Boolean).join(',');
                    let parsedQrcodes: string[] = [];
                    if (combinedQrStr) {
                        parsedQrcodes = Array.from(new Set(combinedQrStr.split(/[,;]/).map(s => s.trim()).filter(Boolean)));
                    }
                    let primaryQr = parsedQrcodes[0] || '';

                    const itemData: Record<string, any> = {
                        title: itemTitle,
                        name: itemTitle,
                        titleUrdu: itemTitleUrdu,
                        nameUrdu: itemTitleUrdu,
                        price: row.price || 0,
                        wholesalePrice: row.wholesalePrice || 0,
                        companyPrice: row.companyPrice || 0,
                        costPrice: row.costPrice || 0,
                        barcode: primaryBc,
                        barcodes: parsedBarcodes,
                        category: assignedCategory,
                        company: assignedCompany,
                        description: row.description ? String(row.description).trim() : itemTitle,
                        qrcode: primaryQr,
                        qrcodes: parsedQrcodes,
                        isAvailable: true,
                        isCustomizable: false,
                        isOpenPrice: row.isOpenPrice ? true : false,
                        maxItems: 0,
                        order: row.order ? (parseInt(String(row.order).replace(/[^0-9]/g, '')) || i + 1) : (i + 1),
                        discountValue: row.discountValue ? (parseFloat(String(row.discountValue).replace(/[^0-9.]/g, '')) || 0) : 0,
                        discountType: row.discountType ? String(row.discountType).trim() : 'percentage',
                        branchId: importShowOnAllBranches ? 'all' : (selectedBranchIds[0] || activeBranchId || 'all'),
                        branchIds: importShowOnAllBranches ? ['all'] : (selectedBranchIds.length > 0 ? selectedBranchIds : ['all']),
                        showOnAllBranches: importShowOnAllBranches,
                        businessId: isFirebaseLegacy ? null : businessId,
                        createdAt: new Date().toISOString(),
                        updatedAt: new Date().toISOString(),
                        lastUpdated: new Date().toISOString(),
                        inventoryConfig: {
                            mode: row.stock > 0 ? 'stock' : 'none',
                            currentStock: row.stock || 0,
                            totalStock: row.stock || 0,
                            lowStockThreshold: row.lowStockThreshold ? (parseInt(String(row.lowStockThreshold).replace(/[^0-9]/g, '')) || 5) : 5,
                            expiryDate: row.expiryDate ? String(row.expiryDate).trim() : ''
                        }
                    };

                    if (row.models) {
                        const arr = String(row.models).split(/[,;]/).map(s => s.trim()).filter(Boolean);
                        if (arr.length > 0) itemData.models = arr;
                    }
                    if (row.formulas) {
                        const arr = String(row.formulas).split(/[,;]/).map(s => s.trim()).filter(Boolean);
                        if (arr.length > 0) itemData.formulas = arr;
                    }
                    if (row.batches) {
                        const arr = String(row.batches).split(/[,;]/).map(s => s.trim()).filter(Boolean);
                        if (arr.length > 0) itemData.batches = arr;
                    }
                    if (row.tags) {
                        const arr = String(row.tags).split(/[,;]/).map(s => s.trim()).filter(Boolean);
                        if (arr.length > 0) itemData.tags = arr;
                    }

                    if (isTauri) {
                        const { mongoService } = await import('../../services/mongoService');
                        const id = `item_${Date.now()}_${i}`;
                        await mongoService.updateOne('products', { id }, { id, ...itemData }, true);
                    } else if (isLocalServerActive) {
                        await axios.post(`http://${targetServerIp}:3001/api/products`, {
                            ...itemData,
                            id: `item_${Date.now()}_${i}`
                        }, { timeout: 5000 });
                    } else if (isEmbeddedSqlite) {
                        const { sqliteService } = await import('../../services/sqliteService');
                        await sqliteService.initialize();
                        const id = `item_${Date.now()}_${i}`;
                        await sqliteService.run(
                            'INSERT INTO products (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                            [id, JSON.stringify({ id, ...itemData }), new Date().toISOString(), 'pending']
                        );
                    } else {
                        await addDoc(collection(db, 'products'), itemData);
                    }
                } else if (activeTargetEntity === 'categories') {
                    const categoryLabel = String(row.label || '').trim();
                    const categoryOrder = row.order ? (parseInt(String(row.order).replace(/[^0-9]/g, '')) || i + 1) : (i + 1);
                    const categoryId = `category_${Date.now()}_${i}`;

                    const categoryData = {
                        id: categoryId,
                        label: categoryLabel,
                        name: categoryLabel,
                        order: categoryOrder,
                        branchIds: importShowOnAllBranches ? ['all'] : (selectedBranchIds.length > 0 ? selectedBranchIds : ['all']),
                        branchId: importShowOnAllBranches ? 'all' : (selectedBranchIds[0] || activeBranchId || 'all'),
                        businessId: isFirebaseLegacy ? null : businessId,
                        createdAt: new Date().toISOString(),
                        updatedAt: new Date().toISOString(),
                    };

                    if (isTauri) {
                        const { mongoService } = await import('../../services/mongoService');
                        await mongoService.updateOne('categories', { id: categoryId }, categoryData, true);
                    } else if (isLocalServerActive) {
                        await axios.post(`http://${targetServerIp}:3001/api/categories`, categoryData, { timeout: 5000 });
                    } else if (isEmbeddedSqlite) {
                        const { sqliteService } = await import('../../services/sqliteService');
                        await sqliteService.initialize();
                        await sqliteService.run(
                            'INSERT INTO categories (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                            [categoryId, JSON.stringify(categoryData), new Date().toISOString(), 'pending']
                        );
                    } else {
                        await addDoc(collection(db, 'categories'), categoryData);
                    }
                } else if (activeTargetEntity === 'companies') {
                    const companyName = String(row.name || '').trim();
                    const companyCode = row.code ? String(row.code).trim() : '';
                    const companyPhone = row.phone ? String(row.phone).trim() : '';
                    const companyAddress = row.address ? String(row.address).trim() : '';
                    const companyId = `company_${Date.now()}_${i}`;

                    const companyData = {
                        id: companyId,
                        name: companyName,
                        code: companyCode,
                        phone: companyPhone,
                        address: companyAddress,
                        branchId: importShowOnAllBranches ? 'all' : (selectedBranchIds[0] || activeBranchId || 'all'),
                        businessId: isFirebaseLegacy ? null : businessId,
                        createdAt: new Date().toISOString(),
                        updatedAt: new Date().toISOString(),
                    };

                    if (isTauri) {
                        const { mongoService } = await import('../../services/mongoService');
                        await mongoService.updateOne('companies', { id: companyId }, companyData, true);
                    } else if (isLocalServerActive) {
                        await axios.post(`http://${targetServerIp}:3001/api/companies`, companyData, { timeout: 5000 });
                    } else if (isEmbeddedSqlite) {
                        const { sqliteService } = await import('../../services/sqliteService');
                        await sqliteService.initialize();
                        await sqliteService.run(
                            'INSERT INTO companies (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                            [companyId, JSON.stringify(companyData), new Date().toISOString(), 'pending']
                        );
                    } else {
                        await addDoc(collection(db, 'companies'), companyData);
                    }
                } else {
                    const customerData = {
                        displayName: String(row.displayName || '').trim(),
                        phoneNumber: String(row.phoneNumber || '').trim(),
                        email: row.email ? String(row.email).trim() : '',
                        address: row.address ? String(row.address).trim() : '',
                        notes: row.notes ? String(row.notes).trim() : '',
                        totalSpent: 0,
                        totalOrders: 0,
                        createdAt: new Date().toISOString(),
                        businessId: isFirebaseLegacy ? null : businessId,
                    };

                    if (isTauri) {
                        const { mongoService } = await import('../../services/mongoService');
                        const id = `cust_${Date.now()}_${i}`;
                        await mongoService.updateOne('customers', { id }, { id, ...customerData }, true);
                    } else if (isLocalServerActive) {
                        await axios.post(`http://${targetServerIp}:3001/api/customers`, {
                            ...customerData,
                            id: `cust_${Date.now()}_${i}`
                        }, { timeout: 5000 });
                    } else if (isEmbeddedSqlite) {
                        const { sqliteService } = await import('../../services/sqliteService');
                        await sqliteService.initialize();
                        const id = `cust_${Date.now()}_${i}`;
                        await sqliteService.run(
                            'INSERT INTO customers (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                            [id, JSON.stringify({ id, ...customerData }), new Date().toISOString(), 'pending']
                        );
                    } else {
                        await addDoc(collection(db, 'users'), customerData);
                    }
                }
                successCount++;
            } catch (err: any) {
                console.error(`Import failed for row ${i}:`, err);
                const reason = err?.message || err?.response?.data?.message || 'Database / Network write error';
                newFailedList.push({
                    row,
                    reason,
                    originalIndex: row._originalRowIndex !== undefined ? row._originalRowIndex : i
                });
            }

            if (cancelRef.current) {
                console.log('[DataImport] Import stopped by user cancellation.');
                break;
            }

            setImportProgress(Math.round(((i + 1) / rowsToProcess.length) * 100));
        }

        setIsImporting(false);
        setFailedRowsDetails(newFailedList);
        setImportResult({ success: successCount, failed: newFailedList.length });

        if (['items', 'categories', 'companies'].includes(activeTargetEntity)) {
            useMenuStore.getState().sync('import-complete', null, businessId, isFirebaseLegacy, true);
        } else {
            localStorage.removeItem('admin_customers_cache');
        }

        if (onImportSuccess) onImportSuccess();
    };

    const handleExportFailedToCsv = () => {
        if (failedRowsDetails.length === 0) return;
        const exportData = failedRowsDetails.map((f, idx) => ({
            '#' : idx + 1,
            'Item Title / Name': f.row.title || f.row.displayName || f.row.label || f.row.name || 'Unnamed Record',
            'Code / Barcode': f.row.barcode || f.row.code || f.row.phoneNumber || '',
            'Price': f.row.price !== undefined ? f.row.price : '',
            'Category': f.row.category || '',
            'Failure Reason': f.reason
        }));
        const worksheet = XLSX.utils.json_to_sheet(exportData);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Failed_Records');
        XLSX.writeFile(workbook, `failed_import_records_${Date.now()}.xlsx`);
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-300">
            <div className="bg-surface border border-border-subtle rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-text-main">
                
                {/* Header Bar */}
                <div className="px-6 py-5 bg-surface-light border-b border-border-subtle flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-primary/10 border border-primary/20 text-primary">
                            <Upload className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className="text-base font-black uppercase tracking-tight text-text-main flex items-center gap-2">
                                Bulk Import {activeTargetEntity === 'items' ? 'Items & Menu' : activeTargetEntity === 'companies' ? 'Companies & Brands' : activeTargetEntity === 'categories' ? 'Categories' : 'Customers'}
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/20 text-primary font-bold">PDF / Excel / CSV</span>
                            </h2>
                            <p className="text-xs text-text-muted">Fast multi-format file importer with smart column mapping</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 rounded-xl text-text-muted hover:text-text-main hover:bg-surface-lighter transition-all cursor-pointer"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Step Progress Indicator */}
                <div className="px-6 py-3 bg-surface border-b border-border-subtle flex items-center justify-between text-xs font-semibold text-text-muted">
                    {(activeTargetEntity === 'items' ? [
                        { num: 1, label: 'Upload File' },
                        { num: 2, label: 'Column Mapping' },
                        { num: 3, label: 'Company' },
                        { num: 4, label: 'Preview & Validate' },
                        { num: 5, label: 'Import Complete' },
                    ] : [
                        { num: 1, label: 'Upload File' },
                        { num: 2, label: 'Column Mapping' },
                        { num: 4, label: 'Preview & Validate' },
                        { num: 5, label: 'Import Complete' },
                    ]).map((st, idx, arr) => (
                        <div key={st.num} className="flex items-center gap-2">
                            <div className={`size-6 rounded-full flex items-center justify-center text-[10px] font-black transition-all ${step === st.num ? 'bg-primary text-black scale-110 shadow-lg shadow-primary/20' : step > st.num ? 'bg-green-500 text-black' : 'bg-surface-light text-text-muted'}`}>
                                {step > st.num ? <CheckCircle2 className="w-3.5 h-3.5" /> : st.num === 5 ? 4 : st.num}
                            </div>
                            <span className={step === st.num ? 'text-text-main font-bold' : ''}>{st.label}</span>
                            {idx < arr.length - 1 && <ArrowRight className="w-3.5 h-3.5 text-text-muted opacity-40 ml-2" />}
                        </div>
                    ))}
                </div>

                {/* Main Body */}
                <div className="p-6 overflow-y-auto flex-1 space-y-6 custom-scrollbar">

                    {/* Target Data Entity Selection */}
                    <div className="p-4 rounded-2xl bg-surface-light border border-border-subtle space-y-3 shadow-sm">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border-subtle/40 pb-2.5">
                            <div className="flex items-center gap-2">
                                <Sparkles className="w-4 h-4 text-primary shrink-0" />
                                <div>
                                    <h4 className="text-xs font-black uppercase tracking-wider text-text-main">Data Type to Import</h4>
                                    <p className="text-[10px] text-text-muted">Choose what type of entities are inside your file</p>
                                </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => handleTargetEntityChange('items')}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${activeTargetEntity === 'items' ? 'bg-primary text-black shadow-md font-black' : 'bg-surface text-text-muted hover:text-text-main border border-border-subtle'}`}
                                >
                                    📦 Items & Menu
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleTargetEntityChange('companies')}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${activeTargetEntity === 'companies' ? 'bg-primary text-black shadow-md font-black' : 'bg-surface text-text-muted hover:text-text-main border border-border-subtle'}`}
                                >
                                    🏢 Companies / Brands
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleTargetEntityChange('categories')}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${activeTargetEntity === 'categories' ? 'bg-primary text-black shadow-md font-black' : 'bg-surface text-text-muted hover:text-text-main border border-border-subtle'}`}
                                >
                                    📁 Categories
                                </button>
                                {targetEntity === 'customers' && (
                                    <button
                                        type="button"
                                        onClick={() => handleTargetEntityChange('customers')}
                                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${activeTargetEntity === 'customers' ? 'bg-primary text-black shadow-md font-black' : 'bg-surface text-text-muted hover:text-text-main border border-border-subtle'}`}
                                    >
                                        👥 Customers
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                    
                    {/* STEP 1: UPLOAD & TEMPLATE */}
                    {step === 1 && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                            {/* Target Branch Selection */}
                            <div className="p-4.5 rounded-2xl bg-surface-light border border-border-subtle space-y-3 shadow-sm">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border-subtle/40 pb-3">
                                    <div className="flex items-center gap-2">
                                        <div className="p-2 rounded-xl bg-primary/10 text-primary">
                                            <Store className="w-4 h-4" />
                                        </div>
                                        <div>
                                            <h4 className="text-xs font-black uppercase tracking-wider text-text-main">Target Branch Allocation</h4>
                                            <p className="text-[10px] text-text-muted">Choose which branches can access these imported items</p>
                                        </div>
                                    </div>
                                    <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-text-main bg-surface px-3 py-1.5 rounded-xl border border-border-subtle hover:border-primary/40 transition-colors shrink-0">
                                        <input
                                            type="checkbox"
                                            checked={importShowOnAllBranches}
                                            onChange={(e) => {
                                                const checked = e.target.checked;
                                                setImportShowOnAllBranches(checked);
                                                if (checked) setSelectedBranchIds([]);
                                            }}
                                            className="rounded border-border-subtle text-primary focus:ring-primary size-4"
                                        />
                                        <span>Assign to All Branches</span>
                                    </label>
                                </div>

                                {!importShowOnAllBranches && (
                                    <div className="space-y-2 pt-1 animate-in fade-in slide-in-from-top-1 duration-200">
                                        <p className="text-[11px] text-text-muted font-semibold">Select specific branch(es) for this import:</p>
                                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                            {branches.map(branch => {
                                                const isChecked = selectedBranchIds.includes(branch.id);
                                                return (
                                                    <label
                                                        key={branch.id}
                                                        className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs font-bold cursor-pointer transition-all ${isChecked ? 'bg-primary/10 border-primary text-primary shadow-sm' : 'bg-surface border-border-subtle text-text-muted hover:text-text-main'}`}
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            checked={isChecked}
                                                            onChange={(e) => {
                                                                if (e.target.checked) {
                                                                    setSelectedBranchIds(prev => [...prev, branch.id]);
                                                                } else {
                                                                    setSelectedBranchIds(prev => prev.filter(id => id !== branch.id));
                                                                }
                                                            }}
                                                            className="sr-only"
                                                        />
                                                        <div className={`size-4 rounded-md border flex items-center justify-center transition-all ${isChecked ? 'bg-primary border-primary text-black' : 'border-border-subtle bg-surface-lighter'}`}>
                                                            {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                                                        </div>
                                                        <span className="truncate">{branch.name}</span>
                                                    </label>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {parsingError && (
                                <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-3 animate-pulse">
                                    <AlertTriangle className="w-5 h-5 shrink-0" />
                                    <p>{parsingError}</p>
                                </div>
                            )}

                            {/* Dropzone */}
                            <div
                                onClick={() => fileInputRef.current?.click()}
                                className="border-2 border-dashed border-border-subtle hover:border-primary/50 bg-surface-light/40 hover:bg-surface-light rounded-3xl p-10 text-center transition-all cursor-pointer group flex flex-col items-center justify-center gap-4 shadow-inner"
                            >
                                <input
                                    type="file"
                                    ref={fileInputRef}
                                    onChange={(e) => {
                                        if (e.target.files && e.target.files[0]) {
                                            handleFileUpload(e.target.files[0]);
                                        }
                                    }}
                                    accept=".xlsx, .xls, .csv, .pdf"
                                    className="hidden"
                                />
                                <div className="size-16 rounded-2xl bg-primary/10 group-hover:scale-110 border border-primary/20 text-primary flex items-center justify-center transition-transform shadow-md">
                                    <FileSpreadsheet className="w-8 h-8" />
                                </div>
                                <div>
                                    <h3 className="text-sm font-bold text-text-main">Click or Drag File to Upload</h3>
                                    <p className="text-xs text-text-muted mt-1">Supports Excel (.xlsx, .xls), CSV (.csv), and PDF documents</p>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* STEP 2: COLUMN MAPPING */}
                    {step === 2 && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                            <div className="flex items-center justify-between">
                                <div>
                                    <h3 className="text-sm font-bold text-text-main">Match File Columns to System Fields</h3>
                                    <p className="text-xs text-text-muted">Detected {rawHeaders.length} headers in "{fileName}". Adjust mapping as needed.</p>
                                </div>
                                <button
                                    onClick={() => setStep(1)}
                                    className="text-xs font-bold text-text-muted hover:text-text-main underline cursor-pointer"
                                >
                                    Re-upload File
                                </button>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {rawHeaders.map((header) => {
                                    const sampleVal = rawRows[0]?.[header] ?? 'N/A';
                                    const currentMapped = columnMapping[header] || 'ignore';

                                    return (
                                        <div key={header} className="p-4 rounded-2xl bg-surface-light border border-border-subtle space-y-2">
                                            <div className="flex items-center justify-between">
                                                <span className="text-xs font-bold text-text-main truncate">{header}</span>
                                                <span className="text-[10px] px-2 py-0.5 rounded-md bg-surface border border-border-subtle text-text-muted font-mono truncate max-w-[150px]">
                                                    Sample: {String(sampleVal)}
                                                </span>
                                            </div>

                                            <select
                                                value={currentMapped}
                                                onChange={(e) => setColumnMapping(prev => ({ ...prev, [header]: e.target.value }))}
                                                className="w-full px-3 py-2 text-xs rounded-xl bg-surface border border-border-subtle text-text-main focus:outline-none focus:border-primary"
                                            >
                                                <option value="ignore">-- Skip / Ignore Column --</option>
                                                {availableTargetFields.map(field => (
                                                    <option key={field.key} value={field.key}>
                                                        {field.label} {field.required ? '*' : ''}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="flex justify-end gap-3 pt-4 border-t border-border-subtle">
                                <button
                                    onClick={() => setStep(1)}
                                    className="px-5 py-2.5 rounded-xl border border-border-subtle text-xs font-bold hover:bg-surface-light transition-all cursor-pointer"
                                >
                                    Back
                                </button>
                                <button
                                    onClick={() => setStep(activeTargetEntity === 'items' ? 3 : 4)}
                                    className="px-6 py-2.5 rounded-xl bg-primary text-black text-xs font-black uppercase tracking-wider hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer shadow-lg shadow-primary/20"
                                >
                                    {activeTargetEntity === 'items' ? 'Proceed to Company Selection' : `Proceed to Preview (${mappedRows.length} Rows)`}
                                </button>
                            </div>
                        </div>
                    )}

                    {/* STEP 3: COMPANY SELECTION (Items Only) */}
                    {step === 3 && activeTargetEntity === 'items' && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                            <div className="p-5 rounded-2xl bg-surface-light border border-border-subtle space-y-4">
                                <div className="flex items-center gap-3 border-b border-border-subtle pb-3">
                                    <div className="p-2.5 rounded-xl bg-primary/10 text-primary border border-primary/20">
                                        <Building className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-black uppercase tracking-wider text-text-main">
                                            Attach Company / Brand to Items
                                        </h3>
                                        <p className="text-xs text-text-muted">
                                            Select which company these items belong to, or create a new company inline
                                        </p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                                    {/* Option 1: File column */}
                                    <div
                                        onClick={() => setCompanySelectionMode('file')}
                                        className={`p-4 rounded-2xl border cursor-pointer transition-all ${companySelectionMode === 'file' ? 'bg-primary/10 border-primary shadow-md' : 'bg-surface border-border-subtle hover:border-primary/40'}`}
                                    >
                                        <div className="flex items-center gap-3">
                                            <input
                                                type="radio"
                                                name="companyMode"
                                                checked={companySelectionMode === 'file'}
                                                onChange={() => setCompanySelectionMode('file')}
                                                className="text-primary focus:ring-primary size-4"
                                            />
                                            <div>
                                                <h4 className="text-xs font-bold text-text-main">Use Company from File Column</h4>
                                                <p className="text-[10px] text-text-muted mt-0.5">
                                                    Assign company dynamically from file column (if mapped in Step 2)
                                                </p>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Option 2: Specific Company */}
                                    <div
                                        onClick={() => setCompanySelectionMode('override')}
                                        className={`p-4 rounded-2xl border cursor-pointer transition-all ${companySelectionMode === 'override' ? 'bg-primary/10 border-primary shadow-md' : 'bg-surface border-border-subtle hover:border-primary/40'}`}
                                    >
                                        <div className="flex items-center gap-3">
                                            <input
                                                type="radio"
                                                name="companyMode"
                                                checked={companySelectionMode === 'override'}
                                                onChange={() => setCompanySelectionMode('override')}
                                                className="text-primary focus:ring-primary size-4"
                                            />
                                            <div>
                                                <h4 className="text-xs font-bold text-text-main">Assign Single Company to ALL Items</h4>
                                                <p className="text-[10px] text-text-muted mt-0.5">
                                                    Attach a master company name/brand to every item in this import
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
                                                <AlertTriangle className="w-4 h-4 shrink-0" />
                                                <span>
                                                    No column was mapped to <strong>"Company / Brand"</strong> in Step 2. Items will be imported without company assignment unless you select <strong>"Assign Single Company to ALL Items"</strong> above.
                                                </span>
                                            </div>
                                        ) : (
                                            <div className="space-y-3">
                                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle/60 pb-2.5">
                                                    <span className="text-xs font-bold text-text-main flex items-center gap-2">
                                                        <Sparkles className="w-4 h-4 text-primary" />
                                                        Mapped Company Column: <span className="font-mono text-primary px-2 py-0.5 rounded bg-primary/10 border border-primary/20">{fileCompanyAnalysis.compHeader}</span>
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
                                                    <div className="p-3.5 bg-surface-light rounded-xl border border-border-subtle space-y-2">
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
                                                    <div className="p-3.5 bg-surface-light rounded-xl border border-border-subtle space-y-2">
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

                                {/* Company Selector & Creation Box */}
                                {companySelectionMode === 'override' && (
                                    <div className="p-4 rounded-2xl bg-surface border border-border-subtle space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                            <label className="text-xs font-bold uppercase tracking-wider text-text-muted">
                                                Select Company:
                                            </label>

                                            <button
                                                type="button"
                                                onClick={() => setIsAddingNewCompany(!isAddingNewCompany)}
                                                className="text-xs font-bold text-primary hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                                            >
                                                <Plus className="w-3.5 h-3.5" />
                                                {isAddingNewCompany ? 'Cancel New Company' : '+ Add New Company'}
                                            </button>
                                        </div>

                                        {isAddingNewCompany ? (
                                            <div className="flex flex-col sm:flex-row gap-2 bg-surface-light p-3 rounded-xl border border-border-subtle">
                                                <input
                                                    type="text"
                                                    value={newCompanyNameInput}
                                                    onChange={(e) => setNewCompanyNameInput(e.target.value)}
                                                    placeholder="Enter new company name (e.g. Nestle, Pepsi, Shan)"
                                                    className="flex-1 px-3 py-2 text-xs bg-surface border border-border-subtle rounded-xl text-text-main outline-none focus:border-primary"
                                                />
                                                <button
                                                    type="button"
                                                    disabled={creatingCompanyLoading || !newCompanyNameInput.trim()}
                                                    onClick={handleCreateInlineCompany}
                                                    className="px-4 py-2 bg-primary text-black text-xs font-black uppercase rounded-xl hover:scale-105 transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5 justify-center shrink-0"
                                                >
                                                    {creatingCompanyLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                                    Save & Select
                                                </button>
                                            </div>
                                        ) : (
                                            <select
                                                value={selectedCompanyId}
                                                onChange={(e) => setSelectedCompanyId(e.target.value)}
                                                className="w-full px-3.5 py-2.5 text-xs font-bold rounded-xl bg-surface-light border border-border-subtle text-text-main focus:outline-none focus:border-primary cursor-pointer"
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
                                                                className={`px-3 py-1 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${isSelected ? 'bg-primary text-black border-primary font-black shadow-sm' : 'bg-surface-light border-border-subtle text-text-muted hover:text-text-main hover:border-primary/40'}`}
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
                            <div className="p-5 rounded-2xl bg-surface-light border border-border-subtle space-y-4">
                                <div className="flex items-center gap-3 border-b border-border-subtle pb-3">
                                    <div className="p-2.5 rounded-xl bg-primary/10 text-primary border border-primary/20">
                                        <Layers className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-black uppercase tracking-wider text-text-main">
                                            Attach Category to Items
                                        </h3>
                                        <p className="text-xs text-text-muted">
                                            Assign category dynamically from file column or override with a single category
                                        </p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                                    {/* Option 1: File column */}
                                    <div
                                        onClick={() => setCategorySelectionMode('file')}
                                        className={`p-4 rounded-2xl border cursor-pointer transition-all ${categorySelectionMode === 'file' ? 'bg-primary/10 border-primary shadow-md' : 'bg-surface border-border-subtle hover:border-primary/40'}`}
                                    >
                                        <div className="flex items-center gap-3">
                                            <input
                                                type="radio"
                                                name="categoryMode"
                                                checked={categorySelectionMode === 'file'}
                                                onChange={() => setCategorySelectionMode('file')}
                                                className="text-primary focus:ring-primary size-4"
                                            />
                                            <div>
                                                <h4 className="text-xs font-bold text-text-main">Use Category from File Column</h4>
                                                <p className="text-[10px] text-text-muted mt-0.5">
                                                    Assign category dynamically from file column (if mapped in Step 2)
                                                </p>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Option 2: Specific Category */}
                                    <div
                                        onClick={() => setCategorySelectionMode('override')}
                                        className={`p-4 rounded-2xl border cursor-pointer transition-all ${categorySelectionMode === 'override' ? 'bg-primary/10 border-primary shadow-md' : 'bg-surface border-border-subtle hover:border-primary/40'}`}
                                    >
                                        <div className="flex items-center gap-3">
                                            <input
                                                type="radio"
                                                name="categoryMode"
                                                checked={categorySelectionMode === 'override'}
                                                onChange={() => setCategorySelectionMode('override')}
                                                className="text-primary focus:ring-primary size-4"
                                            />
                                            <div>
                                                <h4 className="text-xs font-bold text-text-main">Assign Single Category to ALL Items</h4>
                                                <p className="text-[10px] text-text-muted mt-0.5">
                                                    Attach a master category name to every item in this import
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
                                                <AlertTriangle className="w-4 h-4 shrink-0" />
                                                <span>
                                                    No column was mapped to <strong>"Category"</strong> in Step 2. Items will be set to <strong>"General"</strong> unless you select <strong>"Assign Single Category to ALL Items"</strong> above.
                                                </span>
                                            </div>
                                        ) : (
                                            <div className="space-y-3">
                                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle/60 pb-2.5">
                                                    <span className="text-xs font-bold text-text-main flex items-center gap-2">
                                                        <Sparkles className="w-4 h-4 text-primary" />
                                                        Mapped Category Column: <span className="font-mono text-primary px-2 py-0.5 rounded bg-primary/10 border border-primary/20">{fileCategoryAnalysis.catHeader}</span>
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
                                                    <div className="p-3.5 bg-surface-light rounded-xl border border-border-subtle space-y-2">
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

                                                    <div className="p-3.5 bg-surface-light rounded-xl border border-border-subtle space-y-2">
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

                                {/* Category Selector & Creation Box */}
                                {categorySelectionMode === 'override' && (
                                    <div className="p-4 rounded-2xl bg-surface border border-border-subtle space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                            <label className="text-xs font-bold uppercase tracking-wider text-text-muted">
                                                Select Category:
                                            </label>

                                            <button
                                                type="button"
                                                onClick={() => setIsAddingNewCategory(!isAddingNewCategory)}
                                                className="text-xs font-bold text-primary hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                                            >
                                                <Plus className="w-3.5 h-3.5" />
                                                {isAddingNewCategory ? 'Cancel New Category' : '+ Add New Category'}
                                            </button>
                                        </div>

                                        {isAddingNewCategory ? (
                                            <div className="flex flex-col sm:flex-row gap-2 bg-surface-light p-3 rounded-xl border border-border-subtle">
                                                <input
                                                    type="text"
                                                    value={newCategoryNameInput}
                                                    onChange={(e) => setNewCategoryNameInput(e.target.value)}
                                                    placeholder="Enter new category name (e.g. Beverages, Snacks, Grocery)"
                                                    className="flex-1 px-3 py-2 text-xs bg-surface border border-border-subtle rounded-xl text-text-main outline-none focus:border-primary"
                                                />
                                                <button
                                                    type="button"
                                                    disabled={creatingCategoryLoading || !newCategoryNameInput.trim()}
                                                    onClick={handleCreateInlineCategory}
                                                    className="px-4 py-2 bg-primary text-black text-xs font-black uppercase rounded-xl hover:scale-105 transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5 justify-center shrink-0"
                                                >
                                                    {creatingCategoryLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                                    Save & Select
                                                </button>
                                            </div>
                                        ) : (
                                            <select
                                                value={selectedCategoryName}
                                                onChange={(e) => setSelectedCategoryName(e.target.value)}
                                                className="w-full px-3.5 py-2.5 text-xs font-bold rounded-xl bg-surface-light border border-border-subtle text-text-main focus:outline-none focus:border-primary cursor-pointer"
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
                                                                className={`px-3 py-1 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${isSelected ? 'bg-primary text-black border-primary font-black shadow-sm' : 'bg-surface-light border-border-subtle text-text-muted hover:text-text-main hover:border-primary/40'}`}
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

                            <div className="flex justify-between items-center pt-4 border-t border-border-subtle">
                                <button
                                    type="button"
                                    onClick={() => setStep(2)}
                                    className="px-5 py-2.5 rounded-xl border border-border-subtle text-xs font-bold hover:bg-surface-light transition-all cursor-pointer"
                                >
                                    Back to Mapping
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setStep(4)}
                                    className="px-6 py-2.5 rounded-xl bg-primary text-black text-xs font-black uppercase tracking-wider hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer shadow-lg shadow-primary/20"
                                >
                                    Proceed to Preview ({mappedRows.length} Rows)
                                </button>
                            </div>
                        </div>
                    )}

                    {/* STEP 4: PREVIEW & VALIDATION */}
                    {step === 4 && (
                        <div className="space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-300">
                            {/* Summary & Quick Tools Header */}
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-4 rounded-2xl bg-surface-light border border-border-subtle">
                                <div className="flex items-center gap-4">
                                    <div className="text-center px-3.5 py-1.5 rounded-xl bg-green-500/10 border border-green-500/20 text-green-500">
                                        <span className="block text-base font-black">{validRowsCount}</span>
                                        <span className="text-[9px] uppercase font-bold tracking-wider">Valid</span>
                                    </div>
                                    <div className="text-center px-3.5 py-1.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400">
                                        <span className="block text-base font-black">{invalidRowsCount}</span>
                                        <span className="text-[9px] uppercase font-bold tracking-wider">Invalid</span>
                                    </div>
                                    <div className="text-center px-3.5 py-1.5 rounded-xl bg-primary/10 border border-primary/20 text-primary">
                                        <span className="block text-base font-black">{mappedRows.length}</span>
                                        <span className="text-[9px] uppercase font-bold tracking-wider">Total</span>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={handleFlagHeaderRowsInvalid}
                                        className="px-3 py-2 rounded-xl bg-surface border border-border-subtle text-[11px] font-bold text-text-muted hover:text-red-400 hover:border-red-500/30 transition-all flex items-center gap-1.5 cursor-pointer shrink-0"
                                        title="Auto-flag rows containing header text ('Item Description', 'Bar Code', etc.) as Invalid"
                                    >
                                        <Layers className="w-3.5 h-3.5 text-primary" />
                                        Flag Header Rows Invalid
                                    </button>
                                </div>
                            </div>

                            {/* Similar Items Toast Prompt */}
                            {similarPrompt && (
                                <div className="p-3.5 rounded-2xl bg-primary/10 border border-primary/30 text-text-main text-xs flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-300">
                                    <div className="flex items-center gap-2">
                                        <Sparkles className="w-4 h-4 text-primary shrink-0 animate-bounce" />
                                        <span>
                                            Found <strong>{similarPrompt.indicesToToggle.length}</strong> other rows matching <strong>"{similarPrompt.title}"</strong>.
                                            Mark all as {similarPrompt.targetValid ? <span className="font-bold text-green-500">Valid</span> : <span className="font-bold text-red-400">Invalid</span>}?
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <button
                                            type="button"
                                            onClick={handleApplyBulkSimilar}
                                            className="px-3 py-1.5 rounded-lg bg-primary text-black text-xs font-black hover:scale-105 transition-all cursor-pointer shadow-md shadow-primary/20"
                                        >
                                            Apply to All ({similarPrompt.indicesToToggle.length + 1})
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setSimilarPrompt(null)}
                                            className="p-1 rounded-lg text-text-muted hover:text-text-main transition-colors cursor-pointer"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Search Bar & Filter Tabs */}
                            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-surface-light/50 p-2.5 rounded-2xl border border-border-subtle">
                                {/* Search input */}
                                <div className="relative flex-1 w-full">
                                    <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
                                    <input
                                        type="text"
                                        value={searchQueryStep3}
                                        onChange={(e) => setSearchQueryStep3(e.target.value)}
                                        placeholder="Search by title, barcode, error or category..."
                                        className="w-full pl-9 pr-8 py-2 text-xs rounded-xl bg-surface border border-border-subtle text-text-main focus:outline-none focus:border-primary transition-all placeholder:text-text-muted/50"
                                    />
                                    {searchQueryStep3 && (
                                        <button
                                            type="button"
                                            onClick={() => setSearchQueryStep3('')}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-main p-1"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                </div>

                                {/* Filter Buttons */}
                                <div className="flex items-center gap-1.5 shrink-0 bg-surface p-1 rounded-xl border border-border-subtle">
                                    {[
                                        { id: 'all', label: `All (${mappedRows.length})` },
                                        { id: 'valid', label: `Valid (${validRowsCount})` },
                                        { id: 'invalid', label: `Invalid (${invalidRowsCount})` },
                                    ].map(tab => (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            onClick={() => setStatusFilterStep3(tab.id as any)}
                                            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase transition-all cursor-pointer ${statusFilterStep3 === tab.id
                                                ? 'bg-primary text-black shadow-sm'
                                                : 'text-text-muted hover:text-text-main'
                                                }`}
                                        >
                                            {tab.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Dynamic Data Table */}
                            <div className="border border-border-subtle rounded-2xl overflow-hidden max-h-[350px] overflow-y-auto custom-scrollbar">
                                <table className="w-full text-left text-xs">
                                    <thead className="bg-surface-light border-b border-border-subtle text-[10px] uppercase font-black tracking-wider text-text-muted sticky top-0 z-10">
                                        <tr>
                                            <th className="px-4 py-3 shrink-0">Status & Action</th>
                                            {mappedTargetFields.map(field => (
                                                <th key={field.key} className="px-4 py-3">{field.label}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y border-border-subtle">
                                        {filteredMappedRows.length === 0 ? (
                                            <tr>
                                                <td colSpan={mappedTargetFields.length + 1} className="py-12 text-center text-text-muted text-xs font-semibold">
                                                    No rows matched your search or status filter.
                                                </td>
                                            </tr>
                                        ) : (
                                            filteredMappedRows.map((row) => {
                                                const originalIndex = row._originalRowIndex;
                                                return (
                                                    <tr
                                                        key={originalIndex}
                                                        className={`transition-colors ${row._isValid ? 'hover:bg-surface-light/60' : 'bg-red-500/10 hover:bg-red-500/15'}`}
                                                    >
                                                        <td className="px-4 py-2.5 shrink-0">
                                                            <button
                                                                type="button"
                                                                onClick={() => handleToggleRowValidity(originalIndex, row._isValid)}
                                                                className={`inline-flex items-center gap-1.5 text-[10px] font-extrabold px-2.5 py-1 rounded-full border transition-all cursor-pointer ${row._isValid
                                                                    ? 'bg-green-500/10 text-green-500 border-green-500/30 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/30'
                                                                    : 'bg-red-500/20 text-red-400 border-red-500/30 hover:bg-green-500/10 hover:text-green-500 hover:border-green-500/30'
                                                                    }`}
                                                                title="Click to toggle between Valid and Invalid status"
                                                            >
                                                                {row._isValid ? (
                                                                    <>
                                                                        <CheckCircle2 className="w-3 h-3 text-green-500" />
                                                                        <span>Valid</span>
                                                                    </>
                                                                ) : (
                                                                    <>
                                                                        <AlertTriangle className="w-3 h-3 text-red-400" />
                                                                        <span>{row._errors[0] || 'Invalid'}</span>
                                                                    </>
                                                                )}
                                                            </button>
                                                        </td>
                                                        {mappedTargetFields.map(field => {
                                                            const val = row[field.key];
                                                            const isMono = ['barcode', 'costPrice', 'price', 'phoneNumber', 'stock'].includes(field.key);
                                                            const isBold = ['title', 'displayName', 'price'].includes(field.key);
                                                            const isPrice = field.key === 'price';

                                                            let displayVal = val !== undefined && val !== null && val !== '' ? String(val) : '-';
                                                            if (field.key === 'company') {
                                                                const comp = companies.find(c => c.id === val || c.name === val);
                                                                displayVal = comp ? comp.name : (val || '-');
                                                            } else if (field.key === 'models' || field.key === 'formulas' || field.key === 'batches') {
                                                                displayVal = Array.isArray(val) ? val.join(', ') : displayVal;
                                                            }

                                                            return (
                                                                <td
                                                                    key={field.key}
                                                                    className={`px-4 py-2.5 ${isMono ? 'font-mono' : ''} ${isBold ? 'font-bold' : ''} ${isPrice ? 'text-primary' : 'text-text-main'}`}
                                                                >
                                                                    {displayVal}
                                                                </td>
                                                            );
                                                        })}
                                                    </tr>
                                                );
                                            })
                                        )}
                                    </tbody>
                                </table>
                            </div>

                            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-border-subtle">
                                <button
                                    type="button"
                                    onClick={() => setStep(targetEntity === 'items' ? 3 : 2)}
                                    className="px-5 py-2.5 rounded-xl border border-border-subtle text-xs font-bold hover:bg-surface-light transition-all cursor-pointer w-full sm:w-auto"
                                >
                                    Back {targetEntity === 'items' ? 'to Company Selection' : 'to Mapping'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleExecuteImport()}
                                    disabled={validRowsCount === 0}
                                    className="px-6 py-2.5 rounded-xl bg-primary text-black text-xs font-black uppercase tracking-wider hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-40 shadow-xl shadow-primary/20 w-full sm:w-auto"
                                >
                                    Import {validRowsCount} Valid Records Now
                                </button>
                            </div>
                        </div>
                    )}

                    {/* STEP 5: IMPORT PROGRESS & DONE */}
                    {step === 5 && (
                        <div className="py-12 flex flex-col items-center justify-center text-center space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                            {isImporting ? (
                                <>
                                    <div className="size-20 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-primary animate-spin shadow-xl">
                                        <Loader2 className="w-10 h-10" />
                                    </div>
                                    <div className="space-y-3 max-w-sm w-full">
                                        <h3 className="text-base font-black uppercase text-text-main tracking-widest">Importing Data...</h3>
                                        <div className="w-full h-3.5 bg-surface-light rounded-full overflow-hidden border border-border-subtle p-0.5">
                                            <div
                                                className="h-full bg-primary rounded-full transition-all duration-300 shadow-md"
                                                style={{ width: `${importProgress}%` }}
                                            ></div>
                                        </div>
                                        <span className="text-xs font-mono text-text-muted block font-bold">{importProgress}% Completed</span>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                cancelRef.current = true;
                                                setIsImporting(false);
                                            }}
                                            className="mt-4 px-6 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-bold hover:bg-red-500/20 transition-all cursor-pointer shadow-sm"
                                        >
                                            Cancel Import
                                        </button>
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div className="size-20 rounded-full bg-green-500/10 border border-green-500/20 flex items-center justify-center text-green-500 animate-in zoom-in-75 duration-300 shadow-xl">
                                        <CheckCircle2 className="w-10 h-10" />
                                    </div>
                                    <div className="space-y-2">
                                        <h3 className="text-xl font-black uppercase text-text-main tracking-wider">Import Successful!</h3>
                                        <p className="text-xs text-text-muted max-w-md mx-auto leading-relaxed">
                                            Successfully imported <span className="font-bold text-green-500 text-sm">{importResult?.success}</span> records into your database.
                                            {importResult?.failed ? (
                                                <div className="mt-3">
                                                    <button
                                                        type="button"
                                                        onClick={() => setShowFailedModal(true)}
                                                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-bold hover:bg-red-500/20 hover:border-red-500/50 transition-all cursor-pointer shadow-sm animate-pulse"
                                                    >
                                                        <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                                                        <span>{importResult.failed} records failed — Click to View & Retry</span>
                                                        <ArrowRight className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            ) : null}
                                        </p>
                                    </div>
                                    <div className="flex flex-col sm:flex-row items-center gap-3 pt-4">
                                        <button
                                            type="button"
                                            onClick={handleResetAndImportAnother}
                                            className="px-6 py-3 rounded-xl border border-border-subtle text-xs font-bold hover:bg-surface-light transition-all cursor-pointer flex items-center gap-2 w-full sm:w-auto justify-center"
                                        >
                                            <RotateCcw className="w-4 h-4 text-primary" />
                                            Import Another File
                                        </button>
                                        <button
                                            type="button"
                                            onClick={onClose}
                                            className="px-8 py-3 rounded-xl bg-primary text-black text-xs font-black uppercase tracking-wider hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer shadow-xl shadow-primary/20 w-full sm:w-auto justify-center"
                                        >
                                            Close & View Records
                                        </button>
                                    </div>
                                </>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Failed Records Details Modal Overlay */}
            {showFailedModal && (
                <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
                    <div className="bg-surface border border-border-subtle rounded-3xl w-full max-w-3xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden text-text-main">
                        {/* Modal Header */}
                        <div className="px-6 py-4 bg-surface-light border-b border-border-subtle flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500">
                                    <AlertTriangle className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="text-base font-black uppercase text-text-main flex items-center gap-2">
                                        Failed Import Records
                                        <span className="text-xs px-2.5 py-0.5 rounded-full bg-red-500/20 text-red-400 font-bold">
                                            {failedRowsDetails.length} Failed
                                        </span>
                                    </h3>
                                    <p className="text-xs text-text-muted">Review the failure reason for each record and retry importing</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowFailedModal(false)}
                                className="p-2 rounded-xl text-text-muted hover:text-text-main hover:bg-surface-lighter transition-all cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Modal Body List */}
                        <div className="p-6 overflow-y-auto flex-1 space-y-4 custom-scrollbar">
                            <div className="border border-border-subtle rounded-2xl overflow-hidden">
                                <table className="w-full text-left text-xs">
                                    <thead className="bg-surface-light border-b border-border-subtle text-[10px] uppercase font-black tracking-wider text-text-muted">
                                        <tr>
                                            <th className="px-4 py-3">#</th>
                                            <th className="px-4 py-3">Record Title / Identifier</th>
                                            <th className="px-4 py-3">Failure Reason</th>
                                            <th className="px-4 py-3 text-right">Details</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y border-border-subtle">
                                        {failedRowsDetails.map((fItem, idx) => {
                                            const titleStr = String(fItem.row.title || fItem.row.displayName || fItem.row.label || fItem.row.name || `Row #${fItem.originalIndex + 1}`).trim();
                                            const codeStr = fItem.row.barcode || fItem.row.code || fItem.row.phoneNumber || '';
                                            return (
                                                <tr key={idx} className="hover:bg-surface-light/50 transition-colors">
                                                    <td className="px-4 py-3 font-mono text-text-muted text-[11px] font-bold">
                                                        {idx + 1}
                                                    </td>
                                                    <td className="px-4 py-3 font-bold text-text-main">
                                                        <div>{titleStr}</div>
                                                        {codeStr && <span className="text-[10px] font-mono text-text-muted font-normal block mt-0.5">Code: {codeStr}</span>}
                                                    </td>
                                                    <td className="px-4 py-3 text-red-400 font-semibold">
                                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-500/10 border border-red-500/20 text-[11px]">
                                                            <AlertTriangle className="w-3 h-3 text-red-400 shrink-0" />
                                                            {fItem.reason}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-3 text-right text-text-muted font-mono text-[11px]">
                                                        {fItem.row.price !== undefined && fItem.row.price !== null ? `Rs. ${fItem.row.price}` : fItem.row.category ? fItem.row.category : '-'}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="px-6 py-4 bg-surface-light border-t border-border-subtle flex flex-col sm:flex-row items-center justify-between gap-3">
                            <button
                                type="button"
                                onClick={handleExportFailedToCsv}
                                className="px-4 py-2.5 rounded-xl border border-border-subtle text-xs font-bold text-text-muted hover:text-text-main hover:bg-surface-lighter transition-all flex items-center gap-2 cursor-pointer w-full sm:w-auto justify-center"
                            >
                                <Download className="w-4 h-4 text-primary" />
                                Download Failed Records (Excel)
                            </button>

                            <div className="flex items-center gap-2 w-full sm:w-auto">
                                <button
                                    type="button"
                                    onClick={() => setShowFailedModal(false)}
                                    className="px-4 py-2.5 rounded-xl border border-border-subtle text-xs font-bold text-text-muted hover:text-text-main hover:bg-surface-lighter transition-all cursor-pointer flex-1 sm:flex-none justify-center"
                                >
                                    Close
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowFailedModal(false);
                                        handleExecuteImport(failedRowsDetails.map(f => f.row));
                                    }}
                                    className="px-6 py-2.5 rounded-xl bg-primary text-black text-xs font-black uppercase tracking-wider hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2 shadow-xl shadow-primary/20 flex-1 sm:flex-none justify-center"
                                >
                                    <RefreshCw className="w-4 h-4" />
                                    Retry {failedRowsDetails.length} Failed Records
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
