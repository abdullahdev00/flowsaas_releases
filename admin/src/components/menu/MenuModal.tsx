import { useState, useEffect, useRef, type FormEvent } from 'react';
import { db } from '../../firebase';
import { collection, addDoc, updateDoc, doc, serverTimestamp, query, getDocs, orderBy, onSnapshot, where, setDoc } from 'firebase/firestore';
import { X, Image, List, Plus, CheckCircle2, XCircle, Trash2, ShieldCheck, Zap, ScrollText, ChevronDown } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMenuStore } from '../../store/useMenuStore';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import axios from 'axios';
import SearchableSelect from '../ui/SearchableSelect';
import { generateUniqueBarcode } from '../../utils/barcodeUtils';
import { useNotificationStore } from '../../store/useNotificationStore';
import CategoryModal from './CategoryModal';
import CompanyManagementModal from './CompanyManagementModal';
import StockAdjustModal from '../inventory/StockAdjustModal';
import InventoryHistoryModal from '../inventory/InventoryHistoryModal';

interface Variant {
    id: string;
    label: string;
    labelUrdu?: string;
    nameUrdu?: string;
    price: number;
    wholesalePrice?: number;
    companyPrice?: number;
    costPrice: number;
    isAvailable: boolean;
    isOpenPrice?: boolean;
    inventoryConfig?: {
        mode: 'none' | 'stock' | 'recipe' | 'ready';
        currentStock?: number;
        totalStock?: number;
        recipe: { ingredientId: string, quantity: number }[];
        lowStockThreshold?: number;
        expiryDate?: string;
        nearExpiryDaysThreshold?: number;
    };
    branchOverrides?: Record<string, { price?: number, costPrice?: number, isAvailable?: boolean }>;
    showOverrides?: boolean;
    platformPrices?: Record<string, number>;
    barcode?: string;
}

interface Flavor {
    id: string;
    label: string;
    isAvailable: boolean;
}

const extractBarcodes = (item: any): string[] => {
    const list: string[] = [];
    if (item?.barcodes && Array.isArray(item.barcodes)) {
        item.barcodes.forEach((b: any) => {
            const trimmed = String(b || '').trim();
            if (trimmed && !list.includes(trimmed)) list.push(trimmed);
        });
    }
    if (item?.barcode) {
        const trimmed = String(item.barcode).trim();
        if (trimmed && !list.includes(trimmed)) list.push(trimmed);
    }
    return list;
};

const extractQrcodes = (item: any): string[] => {
    const list: string[] = [];
    if (item?.qrcodes && Array.isArray(item.qrcodes)) {
        item.qrcodes.forEach((q: any) => {
            const trimmed = String(q || '').trim();
            if (trimmed && !list.includes(trimmed)) list.push(trimmed);
        });
    }
    if (item?.qrcode) {
        const trimmed = String(item.qrcode).trim();
        if (trimmed && !list.includes(trimmed)) list.push(trimmed);
    }
    return list;
};

interface MenuModalProps {
    onClose: () => void;
    editingItem: any;
    categories: any[];
    menuItems: any[];
    onEditItem?: (item: any) => void;
}

export default function MenuModal({ onClose, editingItem, categories, menuItems, onEditItem }: MenuModalProps) {
    const { activeBranchId, role, branchAccess, businessId } = useAuth();
    const isSuperAdmin = role === 'superadmin';

    const [isOnline, setIsOnline] = useState(navigator.onLine);
    useEffect(() => {
        const handleOnline = () => setIsOnline(true);
        const handleOffline = () => setIsOnline(false);
        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, []);

    // Fetch delivery partners from Firestore collection (scoped to active branch)
    const [deliveryPartners, setDeliveryPartners] = useState<{ id: string; name: string }[]>([]);
    useEffect(() => {
        const scopeKey = activeBranchId || 'global';
        const q = query(collection(db, 'delivery_partners'), where('scope', '==', scopeKey));
        const unsub = onSnapshot(q, (snap) => {
            setDeliveryPartners(snap.docs.map(d => ({ id: d.id, name: (d.data() as any).name || '' })));
        });
        return () => unsub();
    }, [activeBranchId]);
    const [loading, setLoading] = useState(false);

    const [formData, setFormData] = useState({
        title: editingItem?.title || '',
        titleUrdu: editingItem?.titleUrdu || editingItem?.nameUrdu || '',
        price: editingItem?.price || 0,
        wholesalePrice: editingItem?.wholesalePrice || 0,
        companyPrice: editingItem?.companyPrice || 0,
        costPrice: editingItem?.costPrice || 0,
        category: editingItem?.category || (categories.length > 0 ? categories[0].id : ''),
        company: editingItem?.company || '',
        description: editingItem?.description || '',
        imageUrl: editingItem?.imageUrl || '',
        isAvailable: editingItem?.id ? editingItem.isAvailable : true,
        tags: (editingItem?.tags || []) as string[],
        variants: (editingItem?.variants || []) as Variant[],
        flavors: (editingItem?.flavors || []) as Flavor[],
        inventoryConfig: {
            mode: editingItem?.inventoryConfig?.mode || 'none', // 'none' | 'stock' | 'recipe' | 'ready'
            currentStock: editingItem?.inventoryConfig?.currentStock || 0,
            totalStock: editingItem?.inventoryConfig?.totalStock || 0,
            recipe: (editingItem?.inventoryConfig?.recipe || []) as { ingredientId: string, quantity: number }[],
            lowStockThreshold: editingItem?.inventoryConfig?.lowStockThreshold ?? 5,
            expiryDate: editingItem?.inventoryConfig?.expiryDate || '',
            nearExpiryDaysThreshold: editingItem?.inventoryConfig?.nearExpiryDaysThreshold ?? 7
        },
        order: editingItem?.order || (menuItems.length > 0 ? Math.max(...menuItems.map(i => i.order || 0)) + 1 : 1),
        branchIds: (editingItem?.branchIds || (editingItem?.branchId ? [editingItem.branchId] : [])) as string[],
        showOnAllBranches: editingItem?.id
            ? ((editingItem.branchIds || []).includes('all') || (!editingItem.branchIds?.length && editingItem.branchId === 'all'))
            : true,
        isCustomizable: editingItem?.isCustomizable || false,
        maxItems: editingItem?.maxItems || 0,
        branchOverrides: (editingItem?.branchOverrides || {}) as Record<string, { price?: number, costPrice?: number, isAvailable?: boolean }>,
        platformPrices: (editingItem?.platformPrices || {}) as Record<string, number>,
        barcode: editingItem?.barcode || '',
        barcodes: extractBarcodes(editingItem),
        qrcode: editingItem?.qrcode || '',
        qrcodes: extractQrcodes(editingItem),
        models: (editingItem?.models || []) as string[],
        formulas: (editingItem?.formulas || []) as string[],
        batches: (editingItem?.batches || []) as string[],
        discountType: editingItem?.discountType || 'percentage',
        discountValue: editingItem?.discountValue || 0,
        isOpenPrice: editingItem?.isOpenPrice || false,
        businessId: editingItem?.businessId || businessId || ''
    });
    const { branches: allBranches, companies } = useMenuStore();
    const branches = isSuperAdmin ? allBranches : allBranches.filter(b => branchAccess.includes(b.id));
    const [orderError, setOrderError] = useState('');
    const [barcodeError, setBarcodeError] = useState('');
    const [qrcodeError, setQrcodeError] = useState('');
    const [orderDuplicateItem, setOrderDuplicateItem] = useState<any | null>(null);
    const [barcodeDuplicateItem, setBarcodeDuplicateItem] = useState<any | null>(null);
    const [qrcodeDuplicateItem, setQrcodeDuplicateItem] = useState<any | null>(null);
    const [inventoryItems, setInventoryItems] = useState<any[]>([]);
    const [newBarcodeVal, setNewBarcodeVal] = useState('');
    const [newQrcodeVal, setNewQrcodeVal] = useState('');
    const [isBarcodeDropdownOpen, setIsBarcodeDropdownOpen] = useState(false);
    const [isQrcodeDropdownOpen, setIsQrcodeDropdownOpen] = useState(false);
    const [isModelDropdownOpen, setIsModelDropdownOpen] = useState(false);
    const [isFormulaDropdownOpen, setIsFormulaDropdownOpen] = useState(false);
    const [isBatchDropdownOpen, setIsBatchDropdownOpen] = useState(false);
    const [isBranchPricingOpen, setIsBranchPricingOpen] = useState(false);
    const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
    const [isCompanyModalOpen, setIsCompanyModalOpen] = useState(false);
    const [isStockAdjustModalOpen, setIsStockAdjustModalOpen] = useState(false);
    const [isItemHistoryOpen, setIsItemHistoryOpen] = useState(false);
    const barcodeDropdownRef = useRef<HTMLDivElement>(null);
    const qrcodeDropdownRef = useRef<HTMLDivElement>(null);
    const modelDropdownRef = useRef<HTMLDivElement>(null);
    const formulaDropdownRef = useRef<HTMLDivElement>(null);
    const batchDropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (barcodeDropdownRef.current && !barcodeDropdownRef.current.contains(event.target as Node)) {
                setIsBarcodeDropdownOpen(false);
            }
            if (qrcodeDropdownRef.current && !qrcodeDropdownRef.current.contains(event.target as Node)) {
                setIsQrcodeDropdownOpen(false);
            }
            if (modelDropdownRef.current && !modelDropdownRef.current.contains(event.target as Node)) {
                setIsModelDropdownOpen(false);
            }
            if (formulaDropdownRef.current && !formulaDropdownRef.current.contains(event.target as Node)) {
                setIsFormulaDropdownOpen(false);
            }
            if (batchDropdownRef.current && !batchDropdownRef.current.contains(event.target as Node)) {
                setIsBatchDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleAddBarcode = (valToAdd?: string) => {
        const cleaned = (valToAdd !== undefined ? valToAdd : newBarcodeVal).trim();
        if (!cleaned) return;
        
        if ((formData.barcodes || []).some(bc => bc.toLowerCase() === cleaned.toLowerCase())) {
            useNotificationStore.getState().addNotification({
                title: 'Duplicate Barcode',
                message: `Barcode "${cleaned}" is already added to this item.`,
                type: 'warning'
            });
            return;
        }

        setFormData(prev => ({
            ...prev,
            barcodes: [...(prev.barcodes || []), cleaned]
        }));
        setNewBarcodeVal('');
        if (barcodeError) setBarcodeError('');
        if (barcodeDuplicateItem) setBarcodeDuplicateItem(null);
    };

    const handleRemoveBarcode = (bcToRemove: string) => {
        setFormData(prev => ({
            ...prev,
            barcodes: (prev.barcodes || []).filter(bc => bc !== bcToRemove)
        }));
    };

    const handleAddQrcode = () => {
        const cleaned = newQrcodeVal.trim();
        if (!cleaned) return;
        
        if ((formData.qrcodes || []).some(qr => qr.toLowerCase() === cleaned.toLowerCase())) {
            useNotificationStore.getState().addNotification({
                title: 'Duplicate QR Code',
                message: `QR Code "${cleaned}" is already added to this item.`,
                type: 'warning'
            });
            return;
        }

        setFormData(prev => ({
            ...prev,
            qrcodes: [...(prev.qrcodes || []), cleaned]
        }));
        setNewQrcodeVal('');
        if (qrcodeError) setQrcodeError('');
        if (qrcodeDuplicateItem) setQrcodeDuplicateItem(null);
    };

    const handleRemoveQrcode = (qrToRemove: string) => {
        setFormData(prev => ({
            ...prev,
            qrcodes: (prev.qrcodes || []).filter(qr => qr !== qrToRemove)
        }));
    };

    const [newModelVal, setNewModelVal] = useState('');
    const [newFormulaVal, setNewFormulaVal] = useState('');
    const [newBatchVal, setNewBatchVal] = useState('');

    const handleAddModel = () => {
        const cleaned = newModelVal.trim();
        if (!cleaned) return;
        if ((formData.models || []).some(m => m.toLowerCase() === cleaned.toLowerCase())) {
            useNotificationStore.getState().addNotification({
                title: 'Duplicate Model',
                message: `Model "${cleaned}" is already added.`,
                type: 'warning'
            });
            return;
        }
        setFormData(prev => ({ ...prev, models: [...(prev.models || []), cleaned] }));
        setNewModelVal('');
    };

    const handleRemoveModel = (modelToRemove: string) => {
        setFormData(prev => ({ ...prev, models: (prev.models || []).filter(m => m !== modelToRemove) }));
    };

    const handleAddFormula = () => {
        const cleaned = newFormulaVal.trim();
        if (!cleaned) return;
        if ((formData.formulas || []).some(f => f.toLowerCase() === cleaned.toLowerCase())) {
            useNotificationStore.getState().addNotification({
                title: 'Duplicate Formula',
                message: `Formula "${cleaned}" is already added.`,
                type: 'warning'
            });
            return;
        }
        setFormData(prev => ({ ...prev, formulas: [...(prev.formulas || []), cleaned] }));
        setNewFormulaVal('');
    };

    const handleRemoveFormula = (formulaToRemove: string) => {
        setFormData(prev => ({ ...prev, formulas: (prev.formulas || []).filter(f => f !== formulaToRemove) }));
    };

    const handleAddBatch = () => {
        const cleaned = newBatchVal.trim();
        if (!cleaned) return;
        if ((formData.batches || []).some(b => b.toLowerCase() === cleaned.toLowerCase())) {
            useNotificationStore.getState().addNotification({
                title: 'Duplicate Batch',
                message: `Batch "${cleaned}" is already added.`,
                type: 'warning'
            });
            return;
        }
        setFormData(prev => ({ ...prev, batches: [...(prev.batches || []), cleaned] }));
        setNewBatchVal('');
    };

    const handleRemoveBatch = (batchToRemove: string) => {
        setFormData(prev => ({ ...prev, batches: (prev.batches || []).filter(b => b !== batchToRemove) }));
    };

    useEffect(() => {
        if (editingItem) {
            setFormData({
                title: editingItem.title || '',
                titleUrdu: editingItem.titleUrdu || editingItem.nameUrdu || '',
                price: editingItem.price || 0,
                wholesalePrice: editingItem.wholesalePrice || 0,
                companyPrice: editingItem.companyPrice || 0,
                costPrice: editingItem.costPrice || 0,
                category: editingItem.category || (categories.length > 0 ? categories[0].id : ''),
                company: editingItem.company || '',
                description: editingItem.description || '',
                imageUrl: editingItem.imageUrl || '',
                isAvailable: editingItem.id ? editingItem.isAvailable : true,
                tags: (editingItem.tags || []) as string[],
                variants: (editingItem.variants || []) as Variant[],
                flavors: (editingItem.flavors || []) as Flavor[],
                inventoryConfig: {
                    mode: editingItem.inventoryConfig?.mode || 'none',
                    currentStock: editingItem.inventoryConfig?.currentStock || 0,
                    totalStock: editingItem.inventoryConfig?.totalStock || 0,
                    recipe: (editingItem.inventoryConfig?.recipe || []) as { ingredientId: string, quantity: number }[],
                    lowStockThreshold: editingItem.inventoryConfig?.lowStockThreshold ?? 5,
                    expiryDate: editingItem.inventoryConfig?.expiryDate || '',
                    nearExpiryDaysThreshold: editingItem.inventoryConfig?.nearExpiryDaysThreshold ?? 7
                },
                order: editingItem.order || 0,
                branchIds: (editingItem.branchIds || (editingItem.branchId ? [editingItem.branchId] : [])) as string[],
                showOnAllBranches: editingItem.id
                    ? ((editingItem.branchIds || []).includes('all') || (!editingItem.branchIds?.length && editingItem.branchId === 'all'))
                    : true,
                isCustomizable: editingItem.isCustomizable || false,
                maxItems: editingItem.maxItems || 0,
                branchOverrides: (editingItem.branchOverrides || {}) as Record<string, { price?: number, costPrice?: number, isAvailable?: boolean }>,
                platformPrices: (editingItem.platformPrices || {}) as Record<string, number>,
                barcode: editingItem.barcode || '',
                barcodes: extractBarcodes(editingItem),
                qrcode: editingItem.qrcode || '',
                qrcodes: extractQrcodes(editingItem),
                models: (editingItem.models || []) as string[],
                formulas: (editingItem.formulas || []) as string[],
                batches: (editingItem.batches || []) as string[],
                discountType: editingItem.discountType || 'percentage',
                discountValue: editingItem.discountValue || 0,
                isOpenPrice: editingItem.isOpenPrice || false,
                businessId: editingItem.businessId || businessId || ''
            });
            const hasOverrides = editingItem.branchOverrides && Object.keys(editingItem.branchOverrides).length > 0;
            setIsBranchPricingOpen(!!hasOverrides);
            setOrderError('');
            setBarcodeError('');
            setQrcodeError('');
            setOrderDuplicateItem(null);
            setBarcodeDuplicateItem(null);
            setQrcodeDuplicateItem(null);

            // Calculate exact max order from database if creating a new item
            if (!editingItem?.id) {
                (async () => {
                    try {
                        const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled } = useLocalServerStore.getState();
                        let maxOrd = 0;

                        if (isSqliteLocalEnabled) {
                            const { sqliteService } = await import('../../services/sqliteService');
                            await sqliteService.initialize();
                            const rows = await sqliteService.query('SELECT data FROM products');
                            const allProds = rows.map((r: any) => JSON.parse(r.data));
                            maxOrd = allProds.reduce((max: number, p: any) => Math.max(max, p.order || 0), 0);
                        } else if (isMongoLocalEnabled) {
                            const resp = await axios.get(`http://${mongoIp}:3001/api/products`, { timeout: 3000 });
                            const allProds = resp.data.products || resp.data || [];
                            maxOrd = allProds.reduce((max: number, p: any) => Math.max(max, p.order || 0), 0);
                        } else {
                            maxOrd = menuItems.reduce((max: number, p: any) => Math.max(max, p.order || 0), 0);
                        }
                        setFormData(prev => ({ ...prev, order: maxOrd + 1 }));
                    } catch (err) {
                        console.error('Failed to calculate max order:', err);
                        const fallbackMax = menuItems.reduce((max: number, p: any) => Math.max(max, p.order || 0), 0);
                        setFormData(prev => ({ ...prev, order: fallbackMax + 1 }));
                    }
                })();
            }
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [editingItem?.id]);

    useEffect(() => {
        const fetchInventory = async () => {
            try {
                const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled } = useLocalServerStore.getState();
                let allData: any[] = [];

                if (isSqliteLocalEnabled) {
                    const { sqliteService } = await import('../../services/sqliteService');
                    await sqliteService.initialize();
                    const rows = await sqliteService.query('SELECT id, data FROM inventories');
                    allData = rows.map((r: any) => {
                        const parsed = JSON.parse(r.data);
                        return { id: r.id, ...parsed };
                    });
                } else if (isMongoLocalEnabled) {
                    const res = await fetch(`http://${mongoIp}:3001/api/inventory`);
                    if (res.ok) {
                        const data = await res.json();
                        allData = Array.isArray(data) ? data : (data.data || []);
                    }
                } else {
                    // Fetch all items and filter client-side for consistency and to catch 'all' branches
                    const q = query(collection(db, 'inventory'), orderBy('name', 'asc'));
                    const snap = await getDocs(q);
                    allData = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                }

                // Sort alphabetically by name
                allData.sort((a: any, b: any) => (a.name || '').localeCompare(b.name || ''));

                const filtered = activeBranchId && activeBranchId !== 'all'
                    ? allData.filter((item: any) =>
                        item.branchId === activeBranchId ||
                        item.branchId === 'all' ||
                        (item.branchIds && Array.isArray(item.branchIds) && (item.branchIds.includes(activeBranchId) || item.branchIds.includes('all')))
                    )
                    : allData;

                setInventoryItems(filtered);
            } catch (err) {
                console.error("Failed to fetch inventory:", err);
            }
        };
        fetchInventory();
    }, [activeBranchId]);


    const addVariant = () => {
        const newVariant: Variant = {
            id: Math.random().toString(36).substr(2, 9),
            label: '',
            labelUrdu: '',
            price: 0,
            wholesalePrice: 0,
            companyPrice: 0,
            costPrice: 0,
            isAvailable: true,
            isOpenPrice: false,
            barcode: '',
            inventoryConfig: {
                mode: 'none',
                currentStock: 0,
                totalStock: 0,
                recipe: [],
                lowStockThreshold: 5,
                expiryDate: '',
                nearExpiryDaysThreshold: 7
            }
        };
        setFormData(prev => ({
            ...prev,
            variants: [...prev.variants, newVariant]
        }));
    };

    const removeVariant = (id: string) => {
        setFormData(prev => ({
            ...prev,
            variants: prev.variants.filter(v => v.id !== id)
        }));
    };

    const updateVariant = (id: string, field: keyof Variant, value: any) => {
        setFormData(prev => ({
            ...prev,
            variants: prev.variants.map(v => v.id === id ? { ...v, [field]: value } : v)
        }));
    };

    const addFlavor = () => {
        const newFlavor: Flavor = {
            id: Math.random().toString(36).substr(2, 9),
            label: '',
            isAvailable: true,
        };
        setFormData(prev => ({
            ...prev,
            flavors: [...prev.flavors, newFlavor]
        }));
    };

    const removeFlavor = (id: string) => {
        setFormData(prev => ({
            ...prev,
            flavors: prev.flavors.filter(f => f.id !== id)
        }));
    };

    const updateFlavor = (id: string, field: keyof Flavor, value: any) => {
        setFormData(prev => ({
            ...prev,
            flavors: prev.flavors.map(f => f.id === id ? { ...f, [field]: value } : f)
        }));
    };

    const [isUploading, setIsUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsUploading(true);

        try {
            // Compress and convert image file to Base64 Data URL (max 400x400)
            const reader = new FileReader();
            reader.onload = (event) => {
                const img = new window.Image();
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    const MAX_WIDTH = 400;
                    const MAX_HEIGHT = 400;
                    let width = img.width;
                    let height = img.height;

                    if (width > height) {
                        if (width > MAX_WIDTH) {
                            height *= MAX_WIDTH / width;
                            width = MAX_WIDTH;
                        }
                    } else {
                        if (height > MAX_HEIGHT) {
                            width *= MAX_HEIGHT / height;
                            height = MAX_HEIGHT;
                        }
                    }

                    canvas.width = width;
                    canvas.height = height;
                    const ctx = canvas.getContext('2d');
                    if (ctx) {
                        ctx.drawImage(img, 0, 0, width, height);
                        // Convert to lightweight JPEG Base64 data URL
                        const base64Url = canvas.toDataURL('image/jpeg', 0.75);
                        setFormData(prev => ({ ...prev, imageUrl: base64Url }));
                    }
                    setIsUploading(false);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                };
                img.onerror = () => {
                    setIsUploading(false);
                    useNotificationStore.getState().addNotification({
                        title: 'Invalid Image',
                        message: 'Failed to read image file.',
                        type: 'error'
                    });
                };
                img.src = event.target?.result as string;
            };
            reader.readAsDataURL(file);
        } catch (error: any) {
            setIsUploading(false);
            useNotificationStore.getState().addNotification({
                title: 'Upload Failed',
                message: `Failed to process image: ${error.message}`,
                type: 'error'
            });
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setLoading(true);

        const duplicateItem = menuItems.find(item => item.id !== editingItem?.id && item.order === formData.order && formData.order > 0);
        if (duplicateItem) {
            setOrderError(`Order #${formData.order} is already assigned to `);
            setOrderDuplicateItem(duplicateItem);
            setLoading(false);
            setTimeout(() => {
                const el = document.getElementById('order-input');
                el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                el?.focus();
            }, 50);
            return;
        }

        if (formData.order < 1) {
            setOrderError(`Order number must be 1 or greater.`);
            setLoading(false);
            setTimeout(() => {
                const el = document.getElementById('order-input');
                el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                el?.focus();
            }, 50);
            return;
        }

        // Validate barcode uniqueness (Items and Variants)
        const otherProductBarcodes = new Map<string, any>(); // barcode -> product
        const otherVariantBarcodes = new Map<string, { product: any, variant: any }>(); // barcode -> { product, variant }

        menuItems.forEach(item => {
            if (item.id === editingItem?.id) return; // Skip currently editing product
            
            if (item.barcode) {
                const bc = String(item.barcode).trim().toLowerCase();
                if (bc) otherProductBarcodes.set(bc, item);
            }
            if (item.barcodes && Array.isArray(item.barcodes)) {
                item.barcodes.forEach((bcStr: string) => {
                    const bc = String(bcStr || '').trim().toLowerCase();
                    if (bc) otherProductBarcodes.set(bc, item);
                });
            }
            if (item.variants && Array.isArray(item.variants)) {
                item.variants.forEach((v: any) => {
                    if (v.barcode) {
                        const bc = String(v.barcode || '').trim().toLowerCase();
                        if (bc) otherVariantBarcodes.set(bc, { product: item, variant: v });
                    }
                });
            }
        });

        // Collect all barcodes for this product
        const allProductBarcodes = (formData.barcodes || [])
            .map(bc => String(bc || '').trim().toLowerCase())
            .filter(Boolean);

        // Check self-collision in this product's barcodes
        const selfDupBarcode = allProductBarcodes.find((bc, idx) => allProductBarcodes.indexOf(bc) !== idx);
        if (selfDupBarcode) {
            setBarcodeError(`The barcode "${selfDupBarcode}" is duplicated in this product's inputs.`);
            setLoading(false);
            return;
        }

        // Validate all product barcodes against other products and variants
        for (const bc of allProductBarcodes) {
            // Check other products
            const dupProduct = otherProductBarcodes.get(bc);
            if (dupProduct) {
                setBarcodeError(`Barcode "${bc}" is already assigned to item "${dupProduct.title}"`);
                setBarcodeDuplicateItem(dupProduct);
                setLoading(false);
                setTimeout(() => {
                    const el = document.getElementById('barcode-input');
                    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    el?.focus();
                }, 50);
                return;
            }
            // Check other variants
            const dupVariant = otherVariantBarcodes.get(bc);
            if (dupVariant) {
                setBarcodeError(`Barcode "${bc}" is already assigned to variant "${dupVariant.variant.label}" of "${dupVariant.product.title}"`);
                setLoading(false);
                setTimeout(() => {
                    const el = document.getElementById('barcode-input');
                    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    el?.focus();
                }, 50);
                return;
            }
        }

        // Validate Variants Barcodes
        const currentVariantBarcodes = new Set<string>();
        if (formData.variants && Array.isArray(formData.variants)) {
            for (const v of formData.variants) {
                const vBarcode = String(v.barcode || '').trim().toLowerCase();
                if (!vBarcode) continue;

                // Check self-collision with product barcodes
                if (allProductBarcodes.includes(vBarcode)) {
                    useNotificationStore.getState().addNotification({
                        title: 'Barcode Collision',
                        message: `Variant "${v.label || 'Unnamed'}" cannot have the same barcode as the product itself.`,
                        type: 'warning'
                    });
                    setLoading(false);
                    return;
                }

                // Check self-collision with other variants in this same form
                if (currentVariantBarcodes.has(vBarcode)) {
                    useNotificationStore.getState().addNotification({
                        title: 'Duplicate Barcodes',
                        message: `Multiple variants in this form share the same barcode: "${v.barcode}"`,
                        type: 'warning'
                    });
                    setLoading(false);
                    return;
                }
                currentVariantBarcodes.add(vBarcode);

                // Check collision with other products' barcodes
                const dupProduct = otherProductBarcodes.get(vBarcode);
                if (dupProduct) {
                    useNotificationStore.getState().addNotification({
                        title: 'Barcode Already Assigned',
                        message: `Variant "${v.label}" barcode "${v.barcode}" is already assigned to item "${dupProduct.title}"`,
                        type: 'warning'
                    });
                    setLoading(false);
                    return;
                }

                // Check collision with other products' variants
                const dupVariant = otherVariantBarcodes.get(vBarcode);
                if (dupVariant) {
                    useNotificationStore.getState().addNotification({
                        title: 'Barcode Already Assigned',
                        message: `Variant "${v.label}" barcode "${v.barcode}" is already assigned to variant "${dupVariant.variant.label}" of "${dupVariant.product.title}"`,
                        type: 'warning'
                    });
                    setLoading(false);
                    return;
                }
            }
        }

        // Validate qrcode uniqueness (Items)
        const otherProductQrcodes = new Map<string, any>(); // qrcode -> product
        menuItems.forEach(item => {
            if (item.id === editingItem?.id) return;
            if (item.qrcode) {
                const qr = String(item.qrcode).trim().toLowerCase();
                if (qr) otherProductQrcodes.set(qr, item);
            }
            if (item.qrcodes && Array.isArray(item.qrcodes)) {
                item.qrcodes.forEach((qrStr: string) => {
                    const qr = String(qrStr || '').trim().toLowerCase();
                    if (qr) otherProductQrcodes.set(qr, item);
                });
            }
        });

        const allProductQrcodes = (formData.qrcodes || [])
            .map(qr => String(qr || '').trim().toLowerCase())
            .filter(Boolean);

        const selfDupQrcode = allProductQrcodes.find((qr, idx) => allProductQrcodes.indexOf(qr) !== idx);
        if (selfDupQrcode) {
            setQrcodeError(`The QR Code "${selfDupQrcode}" is duplicated in this product's inputs.`);
            setLoading(false);
            return;
        }

        for (const qr of allProductQrcodes) {
            const dupProduct = otherProductQrcodes.get(qr);
            if (dupProduct) {
                setQrcodeError(`QR Code "${qr}" is already assigned to item "${dupProduct.title}"`);
                setQrcodeDuplicateItem(dupProduct);
                setLoading(false);
                setTimeout(() => {
                    const el = document.getElementById('qrcode-input');
                    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    el?.focus();
                }, 50);
                return;
            }
        }

        try {
            // Helper to clean data for Firestore (recursively removes undefined, null, NaN, empty strings, and empty arrays)
            const cleanData = (data: any): any => {
                if (data === null || data === undefined) return undefined;
                if (typeof data !== 'object' || data instanceof Date) return (typeof data === 'number' && isNaN(data)) ? undefined : data;

                if (Array.isArray(data)) {
                    const cleanedArr = data
                        .map(v => cleanData(v))
                        .filter(v => v !== undefined && v !== '' && (typeof v !== 'string' || v.trim() !== ''));
                    return cleanedArr.length > 0 ? cleanedArr : undefined;
                }

                const clean: any = {};
                Object.entries(data).forEach(([key, value]) => {
                    const sanitized = cleanData(value);
                    if (sanitized !== undefined && sanitized !== '' && !(Array.isArray(sanitized) && sanitized.length === 0)) {
                        clean[key] = sanitized;
                    }
                });
                return Object.keys(clean).length > 0 ? clean : undefined;
            };

            const dataToSave = {
                ...formData,
                barcodes: formData.barcodes || [],
                barcode: formData.barcodes?.[0] || '',
                qrcodes: formData.qrcodes || [],
                qrcode: formData.qrcodes?.[0] || '',
            };

            // Handle global visibility first to satisfy validation
            if (formData.showOnAllBranches) {
                dataToSave.branchIds = ['all'];
                (dataToSave as any).branchId = 'all';
            } else {
                // Remove 'all' (case-insensitive and trimmed) to ensure no conflicts
                dataToSave.branchIds = (dataToSave.branchIds || []).filter((id: any) => 
                    id && String(id).trim().toLowerCase() !== 'all'
                );
                (dataToSave as any).branchId = dataToSave.branchIds[0] || (activeBranchId !== 'all' ? activeBranchId : '');
            }

            // Fallback to active branch if none selected and not global
            if (dataToSave.branchIds.length === 0 && activeBranchId && activeBranchId !== 'all') {
                dataToSave.branchIds = [activeBranchId];
                (dataToSave as any).branchId = activeBranchId;
            }

            delete (dataToSave as any).showOnAllBranches;

            if (dataToSave.branchIds.length === 0) {
                useNotificationStore.getState().addNotification({
                    title: 'Branch Required',
                    message: 'Please select at least one branch for this item.',
                    type: 'warning'
                });
                setLoading(false);
                return;
            }

            if (dataToSave.isCustomizable) {
                dataToSave.variants = dataToSave.variants || [];
                dataToSave.flavors = dataToSave.flavors || [];
                dataToSave.price = 0;
                dataToSave.costPrice = 0;
            }

            // Explicitly filter branchOverrides to match current selection
            if (dataToSave.branchOverrides) {
                const filteredOverrides: Record<string, any> = {};
                Object.entries(dataToSave.branchOverrides).forEach(([branchId, overrides]: [string, any]) => {
                    const isSelected = formData.showOnAllBranches ? true : formData.branchIds.includes(branchId);
                    if (isSelected) filteredOverrides[branchId] = overrides;
                });
                dataToSave.branchOverrides = filteredOverrides;
            }

            // Explicitly filter variant branchOverrides & map Urdu names
            if (dataToSave.variants && Array.isArray(dataToSave.variants)) {
                dataToSave.variants = dataToSave.variants.map(v => {
                    const { showOverrides, ...vCopy } = v;
                    if (vCopy.labelUrdu) {
                        vCopy.nameUrdu = vCopy.labelUrdu;
                    }
                    if (vCopy.branchOverrides) {
                        const filteredVOverrides: Record<string, any> = {};
                        Object.entries(vCopy.branchOverrides).forEach(([branchId, overrides]: [string, any]) => {
                            const isSelected = formData.showOnAllBranches ? true : formData.branchIds.includes(branchId);
                            if (isSelected) filteredVOverrides[branchId] = overrides;
                        });
                        vCopy.branchOverrides = filteredVOverrides;
                    }
                    return vCopy;
                });
            }

            // Map Urdu title to dataToSave if present, or remove if empty
            if (formData.titleUrdu && formData.titleUrdu.trim()) {
                (dataToSave as any).titleUrdu = formData.titleUrdu.trim();
                (dataToSave as any).nameUrdu = formData.titleUrdu.trim();
            } else {
                delete (dataToSave as any).titleUrdu;
                delete (dataToSave as any).nameUrdu;
            }

            // Final deep sanitize to catch any undefined/NaN/null
            const cleanedData = cleanData(dataToSave) || {};
            const itemData = {
                ...cleanedData,
                businessId: formData.businessId || businessId,
                updatedAt: serverTimestamp(),
            };

            const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore.getState();
            let savedLocally = false;

            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../../services/sqliteService');
                    await sqliteService.initialize();

                    const productId = editingItem?.id || `product_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                    const productData = {
                        id: productId,
                        ...cleanData(dataToSave),
                        businessId: formData.businessId || businessId,
                        updatedAt: new Date().toISOString(),
                        createdAt: editingItem?.createdAt || new Date().toISOString()
                    };

                    let syncStatus = 'pending';
                    if (isSqliteCloudSyncEnabled && isOnline) {
                        try {
                            const fbData = {
                                ...cleanData(dataToSave),
                                businessId: formData.businessId || businessId,
                            };
                            if (editingItem?.id) {
                                await updateDoc(doc(db, 'products', editingItem.id), fbData);
                            } else {
                                await setDoc(doc(db, 'products', productId), {
                                    ...fbData,
                                    createdAt: serverTimestamp(),
                                });
                            }
                            syncStatus = 'synced';
                        } catch (fbErr) {
                            console.error('[Menu SQLite Sync] Firestore product save failed, leaving pending:', fbErr);
                        }
                    }

                    await sqliteService.run(
                        'INSERT INTO products (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [productId, JSON.stringify(productData), new Date().toISOString(), syncStatus]
                    );

                    // Trigger immediate sync/refetch
                    useMenuStore.getState().sync('menu-page', activeBranchId, businessId, false, true);

                    onClose();
                    return;
                } catch (err: any) {
                    console.error("SQLite product save failed:", err);
                    useNotificationStore.getState().addNotification({
                        title: 'Save Failed',
                        message: `Failed to save product locally: ${err.message}`,
                        type: 'error'
                    });
                    setLoading(false);
                    return;
                }
            }

            if (isMongoLocalEnabled) {
                try {
                    const productId = editingItem?.id || `product_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                    const localData = {
                        id: productId,
                        ...cleanData(dataToSave),
                        businessId: formData.businessId || businessId,
                        name: dataToSave.title, // Schema expects 'name'
                        title: dataToSave.title,
                        updatedAt: new Date().toISOString(),
                        createdAt: editingItem?.createdAt || new Date().toISOString()
                    };

                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    if (isTauri) {
                        const { mongoService } = await import('../../services/mongoService');
                        await mongoService.updateOne('products', { id: productId }, localData, true);
                        savedLocally = true;

                        const { products } = useMenuStore.getState();
                        const savedProduct = localData;
                        
                        if (editingItem?.id) {
                            useMenuStore.setState({ 
                                products: products.map(p => p.id === savedProduct.id ? { ...p, ...savedProduct } : p) 
                            });
                        } else {
                            useMenuStore.setState({ 
                                products: [...products, savedProduct].sort((a, b) => (a.order || 0) - (b.order || 0)) 
                            });
                        }

                        useMenuStore.getState().sync('menu-page', activeBranchId, businessId, false, true);
                    } else {
                        const response = await axios.post(`http://${mongoIp}:3001/api/products`, localData, {
                            timeout: 3000
                        });

                        if (response.data && response.data.success) {
                            savedLocally = true;
                            const { products } = useMenuStore.getState();
                            const savedProduct = response.data.data || localData;
                            
                            if (editingItem?.id) {
                                useMenuStore.setState({ 
                                    products: products.map(p => p.id === savedProduct.id ? { ...p, ...savedProduct } : p) 
                                });
                            } else {
                                useMenuStore.setState({ 
                                    products: [...products, savedProduct].sort((a, b) => (a.order || 0) - (b.order || 0)) 
                                });
                            }

                            useMenuStore.getState().sync('menu-page', activeBranchId, businessId, false, true);
                        }
                    }
                } catch (err: any) {
                    console.error("⚠️ Failed to save to local MongoDB:", err);
                    useNotificationStore.getState().addNotification({
                        title: 'Save Failed',
                        message: `Failed to save menu item locally: ${err?.message || 'Connection error'}`,
                        type: 'error'
                    });
                    setLoading(false);
                    return;
                }

                if (!savedLocally) {
                    useNotificationStore.getState().addNotification({
                        title: 'Save Failed',
                        message: 'Local server returned failure.',
                        type: 'error'
                    });
                    setLoading(false);
                    return;
                }
            }

            if (!isMongoLocalEnabled && !isSqliteLocalEnabled) {
                if (editingItem?.id) {
                    await updateDoc(doc(db, 'products', editingItem.id), itemData);
                } else {
                    await addDoc(collection(db, 'products'), {
                        ...itemData,
                        createdAt: serverTimestamp(),
                    });
                }
                console.log("✅ Product saved to Firebase Firestore");
            }

            // Log manual direct stock adjustment if stock mode is active
            if (dataToSave.inventoryConfig?.mode === 'stock') {
                const prevStock = editingItem?.inventoryConfig?.currentStock || 0;
                const newStock = dataToSave.inventoryConfig?.currentStock || 0;
                const change = newStock - prevStock;
                if (change !== 0 || !editingItem?.id) {
                    const { logInventoryTransaction } = await import('../../utils/inventory_control');
                    await logInventoryTransaction({
                        type: 'manual_update',
                        itemId: editingItem?.id || 'new_item',
                        itemName: `${dataToSave.title} (Direct Stock)`,
                        quantity: change,
                        previousQuantity: prevStock,
                        newQuantity: newStock,
                        trackingMode: 'stock',
                        itemCategory: 'menu_item',
                        branchId: (dataToSave.branchIds && dataToSave.branchIds[0]) || activeBranchId || 'global',
                        notes: editingItem?.id ? `Manual stock update for ${dataToSave.title}` : `Initial stock set for ${dataToSave.title}`
                    });
                }
            }

            onClose();
        } catch (error) {
            console.error("Error saving menu item:", error);
            useNotificationStore.getState().addNotification({
                title: 'Save Error',
                message: 'Error saving item.',
                type: 'error'
            });
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-md" onClick={onClose}></div>
            <div className="relative bg-surface border border-border-subtle w-full max-w-4xl rounded-2xl sm:rounded-3xl p-4 sm:p-6 md:p-8 shadow-2xl overflow-y-auto max-h-[95vh] no-scrollbar">
                <div className="flex justify-between items-center mb-4 px-1">
                    <h2 className="text-base sm:text-xl font-black text-text-main uppercase tracking-widest leading-none">
                        {editingItem?.id ? 'Edit Menu Item' : 'Add New Item'}
                    </h2>
                    <button onClick={onClose} className="size-8 sm:size-10 rounded-full bg-surface-lighter flex items-center justify-center text-text-muted hover:text-red-500 transition-all cursor-pointer hover:bg-surface-light border border-border-subtle">
                        <X className="w-4 h-4 sm:w-5 sm:h-5" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-8">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div className="space-y-4">
                            <div className="flex items-center justify-between px-1">
                                <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest">Product Media</label>
                                <span className="text-[8px] font-black bg-primary/10 text-primary px-2 py-0.5 rounded-full uppercase tracking-tighter">Base64 / URL Mode</span>
                            </div>

                            <input
                                type="file"
                                ref={fileInputRef}
                                onChange={handleFileUpload}
                                accept="image/*"
                                className="hidden"
                            />

                            <div
                                onClick={() => {
                                    if (!isUploading) fileInputRef.current?.click();
                                }}
                                className={`aspect-video md:aspect-square w-full rounded-xl sm:rounded-2xl border border-border-subtle overflow-hidden relative bg-surface-lighter group transition-all flex items-center justify-center cursor-pointer hover:border-primary/50 ${isUploading ? 'cursor-wait opacity-70' : ''} `}
                            >
                                {isUploading ? (
                                    <div className="flex flex-col items-center gap-3">
                                        <div className="size-10 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                                        <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Processing Image...</p>
                                    </div>
                                ) : formData.imageUrl ? (
                                    <>
                                        <img src={formData.imageUrl} className="w-full h-full object-cover transition-opacity" alt="Preview" />
                                        <div className="absolute inset-0 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/50 backdrop-blur-xs">
                                            <Plus className="w-8 h-8 text-primary mb-2" />
                                            <span className="text-[10px] font-bold uppercase text-white">Change Image</span>
                                        </div>
                                    </>
                                ) : (
                                    <div className="absolute inset-0 flex flex-col items-center justify-center text-text-muted gap-4 transition-colors">
                                        <div className="size-16 rounded-full bg-surface-light flex items-center justify-center border border-border-subtle group-hover:border-primary/30 group-hover:text-primary transition-all">
                                            <Image className="w-8 h-8 opacity-60" />
                                        </div>
                                        <div className="text-center px-4">
                                            <p className="text-[11px] font-black uppercase tracking-widest text-text-main">
                                                Click to Upload Image
                                            </p>
                                            <p className="text-[9px] text-text-muted/70 mt-1 uppercase italic">
                                                Converts to Base64 (No Cloud Storage Needed)
                                            </p>
                                        </div>
                                    </div>
                                )}
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">Image URL</label>
                                <input
                                    className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2.5 sm:py-3 px-4 text-text-main text-[11px] sm:text-xs focus:ring-1 focus:ring-primary outline-none placeholder:text-text-muted/50"
                                    value={formData.imageUrl}
                                    onChange={e => setFormData({ ...formData, imageUrl: e.target.value })}
                                    placeholder="Paste direct image link here..."
                                />
                            </div>
                        </div>

                        <div className="space-y-4 sm:space-y-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">Item Name (English)</label>
                                    <input
                                        required
                                        className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2.5 sm:py-3 px-4 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none placeholder:text-text-muted/50"
                                        value={formData.title}
                                        onChange={e => setFormData({ ...formData, title: e.target.value })}
                                        placeholder="e.g. Signature Ribeye"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-primary uppercase tracking-widest ml-1 flex items-center justify-between">
                                        <span>نام (Urdu Name)</span>
                                        <span className="text-[9px] font-bold text-text-muted">اردو</span>
                                    </label>
                                    <input
                                        dir="rtl"
                                        className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2.5 sm:py-3 px-4 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none placeholder:text-text-muted/40 font-serif"
                                        value={formData.titleUrdu || ''}
                                        onChange={e => setFormData({ ...formData, titleUrdu: e.target.value })}
                                        placeholder="مثال: چکن کڑاہی"
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <div className="flex justify-between items-center">
                                    <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1 text-primary">Display Order / Serial No / Item Code (No.)</label>
                                    {orderError && (
                                        <span className="text-[8px] font-black text-red-500 uppercase animate-pulse">
                                            {orderError}
                                            {orderDuplicateItem && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        if (onEditItem) {
                                                            onEditItem(orderDuplicateItem);
                                                        }
                                                    }}
                                                    className="underline hover:text-white cursor-pointer ml-1 font-black transition-colors"
                                                >
                                                    &ldquo;{orderDuplicateItem.title}&rdquo;
                                                </button>
                                            )}
                                        </span>
                                    )}
                                </div>
                                <input
                                    id="order-input"
                                    type="number"
                                    min="1"
                                    className={`w-full bg-surface-lighter border rounded-xl py-2.5 sm:py-3 px-4 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none placeholder:text-text-muted/50 font-mono transition-colors ${orderError ? 'border-red-500' : 'border-border-subtle'} `}
                                    value={formData.order}
                                    onChange={e => {
                                        const val = parseInt(e.target.value) || 0;
                                        setFormData({ ...formData, order: val });
                                        if (orderError) setOrderError('');
                                        if (orderDuplicateItem) setOrderDuplicateItem(null);
                                    }}
                                    placeholder="e.g. 1533"
                                />
                                <p className="text-[8px] text-text-muted font-bold uppercase tracking-widest ml-1 opacity-60 italic">Items can be searched by this number/code in Order Taker & POS.</p>
                            </div>

                            {/* Barcodes Array Section */}
                            <div ref={barcodeDropdownRef} className="space-y-2 relative">
                                <div className="flex justify-between items-center px-1">
                                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest flex items-center gap-1">
                                        <span>Barcodes</span>
                                    </label>
                                    {formData.barcodes && formData.barcodes.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setIsBarcodeDropdownOpen(!isBarcodeDropdownOpen)}
                                            className="text-[9px] font-extrabold uppercase text-primary hover:underline cursor-pointer flex items-center gap-0.5"
                                        >
                                            View List ({formData.barcodes.length})
                                            <ChevronDown className={`size-3 transition-transform ${isBarcodeDropdownOpen ? 'rotate-180' : ''}`} />
                                        </button>
                                    )}
                                </div>
                                <div className="flex gap-2">
                                    <div className="relative flex-1">
                                        <input
                                            id="barcode-input"
                                            type="text"
                                            value={newBarcodeVal}
                                            onChange={e => {
                                                setNewBarcodeVal(e.target.value);
                                                setIsBarcodeDropdownOpen(true);
                                                if (barcodeError) setBarcodeError('');
                                                if (barcodeDuplicateItem) setBarcodeDuplicateItem(null);
                                            }}
                                            onFocus={() => setIsBarcodeDropdownOpen(true)}
                                            placeholder="Scan or type barcode..."
                                            className={`w-full bg-surface-lighter border rounded-xl py-2.5 sm:py-3 pl-4 pr-10 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none placeholder:text-text-muted/30 font-mono transition-colors ${barcodeError ? 'border-red-500' : 'border-border-subtle'}`}
                                            onKeyDown={e => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    handleAddBarcode();
                                                }
                                            }}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const unique = generateUniqueBarcode(menuItems);
                                                handleAddBarcode(unique);
                                            }}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-primary hover:text-primary-light hover:bg-surface-light transition-all cursor-pointer flex items-center justify-center"
                                            title="Auto-generate unique barcode and add"
                                        >
                                            <Zap className="size-4" />
                                        </button>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => handleAddBarcode()}
                                        className="px-6 py-2.5 sm:py-3 rounded-xl bg-primary text-black text-sm font-black hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-1 shrink-0"
                                    >
                                        <Plus className="size-4" />
                                        Add
                                    </button>
                                </div>
                                {barcodeError && (
                                    <p className="text-[9px] font-extrabold text-red-500 uppercase tracking-wide ml-1 mt-1 animate-pulse">
                                        {barcodeError}
                                        {barcodeDuplicateItem && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (onEditItem) {
                                                        onEditItem(barcodeDuplicateItem);
                                                    }
                                                }}
                                                className="underline hover:text-white cursor-pointer ml-1 font-black transition-colors"
                                            >
                                                &ldquo;{barcodeDuplicateItem.title}&rdquo;
                                            </button>
                                        )}
                                    </p>
                                )}

                                {isBarcodeDropdownOpen && formData.barcodes && formData.barcodes.length > 0 && (
                                    <div className="mt-2 bg-surface-lighter/80 border border-border-subtle rounded-xl p-2 space-y-1.5 animate-in fade-in slide-in-from-top-2 duration-200 max-h-48 overflow-y-auto thin-scrollbar">
                                        {formData.barcodes.map((bc, idx) => (
                                            <div
                                                key={idx}
                                                className="flex items-center justify-between p-2.5 bg-surface-lighter hover:bg-surface-light border border-border-subtle/50 rounded-lg transition-all group"
                                            >
                                                <span className="text-xs font-mono text-text-main tracking-wider truncate mr-2">
                                                    {bc}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveBarcode(bc)}
                                                    className="p-1.5 text-text-muted hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
                                                    title="Delete Barcode"
                                                >
                                                    <X className="size-3.5" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* QR Codes Array Section */}
                            <div ref={qrcodeDropdownRef} className="space-y-2 relative">
                                <div className="flex justify-between items-center px-1">
                                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest flex items-center gap-1">
                                        <span>QR Codes</span>
                                    </label>
                                    {formData.qrcodes && formData.qrcodes.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setIsQrcodeDropdownOpen(!isQrcodeDropdownOpen)}
                                            className="text-[9px] font-extrabold uppercase text-primary hover:underline cursor-pointer flex items-center gap-0.5"
                                        >
                                            View List ({formData.qrcodes.length})
                                            <ChevronDown className={`size-3 transition-transform ${isQrcodeDropdownOpen ? 'rotate-180' : ''}`} />
                                        </button>
                                    )}
                                </div>
                                <div className="flex gap-2">
                                    <input
                                        id="qrcode-input"
                                        type="text"
                                        value={newQrcodeVal}
                                        onChange={e => {
                                            setNewQrcodeVal(e.target.value);
                                            setIsQrcodeDropdownOpen(true);
                                            if (qrcodeError) setQrcodeError('');
                                            if (qrcodeDuplicateItem) setQrcodeDuplicateItem(null);
                                        }}
                                        onFocus={() => setIsQrcodeDropdownOpen(true)}
                                        placeholder="Scan or type QR code..."
                                        className={`w-full bg-surface-lighter border rounded-xl py-2.5 sm:py-3 px-4 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none placeholder:text-text-muted/30 font-mono transition-colors ${qrcodeError ? 'border-red-500' : 'border-border-subtle'}`}
                                        onKeyDown={e => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                handleAddQrcode();
                                            }
                                        }}
                                    />
                                    <button
                                        type="button"
                                        onClick={handleAddQrcode}
                                        className="px-6 py-2.5 sm:py-3 rounded-xl bg-primary text-black text-sm font-black hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-1 shrink-0"
                                    >
                                        <Plus className="size-4" />
                                        Add
                                    </button>
                                </div>
                                {qrcodeError && (
                                    <p className="text-[9px] font-extrabold text-red-500 uppercase tracking-wide ml-1 mt-1 animate-pulse">
                                        {qrcodeError}
                                        {qrcodeDuplicateItem && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (onEditItem) {
                                                        onEditItem(qrcodeDuplicateItem);
                                                    }
                                                }}
                                                className="underline hover:text-white cursor-pointer ml-1 font-black transition-colors"
                                            >
                                                &ldquo;{qrcodeDuplicateItem.title}&rdquo;
                                            </button>
                                        )}
                                    </p>
                                )}

                                {isQrcodeDropdownOpen && formData.qrcodes && formData.qrcodes.length > 0 && (
                                    <div className="mt-2 bg-surface-lighter/80 border border-border-subtle rounded-xl p-2 space-y-1.5 animate-in fade-in slide-in-from-top-2 duration-200 max-h-48 overflow-y-auto thin-scrollbar">
                                        {formData.qrcodes.map((qr, idx) => (
                                            <div
                                                key={idx}
                                                className="flex items-center justify-between p-2.5 bg-surface-lighter hover:bg-surface-light border border-border-subtle/50 rounded-lg transition-all group"
                                            >
                                                <span className="text-xs font-mono text-text-main tracking-wider truncate mr-2">
                                                    {qr}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveQrcode(qr)}
                                                    className="p-1.5 text-text-muted hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
                                                    title="Delete QR Code"
                                                >
                                                    <X className="size-3.5" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Models (Spare Parts) Section */}
                            <div ref={modelDropdownRef} className="space-y-2 relative">
                                <div className="flex justify-between items-center px-1">
                                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest">
                                        <span className="text-primary">Model</span> (Spare Parts)
                                    </label>
                                    {formData.models && formData.models.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setIsModelDropdownOpen(!isModelDropdownOpen)}
                                            className="text-[9px] font-extrabold uppercase text-primary hover:underline cursor-pointer flex items-center gap-0.5"
                                        >
                                            View List ({formData.models.length})
                                            <ChevronDown className={`size-3 transition-transform ${isModelDropdownOpen ? 'rotate-180' : ''}`} />
                                        </button>
                                    )}
                                </div>
                                <div className="flex gap-2">
                                    <input
                                        type="text"
                                        value={newModelVal}
                                        onChange={e => {
                                            setNewModelVal(e.target.value);
                                            setIsModelDropdownOpen(true);
                                        }}
                                        onFocus={() => setIsModelDropdownOpen(true)}
                                        placeholder="Scan or type model..."
                                        className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2.5 sm:py-3 px-4 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none placeholder:text-text-muted/30 font-mono transition-colors"
                                        onKeyDown={e => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                handleAddModel();
                                            }
                                        }}
                                    />
                                    <button
                                        type="button"
                                        onClick={handleAddModel}
                                        className="px-6 py-2.5 sm:py-3 rounded-xl bg-primary text-black text-sm font-black hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-1 shrink-0"
                                    >
                                        <Plus className="size-4" />
                                        Add
                                    </button>
                                </div>

                                {isModelDropdownOpen && formData.models && formData.models.length > 0 && (
                                    <div className="mt-2 bg-surface-lighter/80 border border-border-subtle rounded-xl p-2 space-y-1.5 animate-in fade-in slide-in-from-top-2 duration-200 max-h-48 overflow-y-auto thin-scrollbar">
                                        {formData.models.map((m, idx) => (
                                            <div
                                                key={idx}
                                                className="flex items-center justify-between p-2.5 bg-surface-lighter hover:bg-surface-light border border-border-subtle/50 rounded-lg transition-all group"
                                            >
                                                <span className="text-xs font-mono text-text-main tracking-wider truncate mr-2">
                                                    {m}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveModel(m)}
                                                    className="p-1.5 text-text-muted hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
                                                    title="Delete Model"
                                                >
                                                    <X className="size-3.5" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Formulas (Medicine) Section */}
                            <div ref={formulaDropdownRef} className="space-y-2 relative">
                                <div className="flex justify-between items-center px-1">
                                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest">
                                        <span className="text-primary">Formula</span> (Medicine)
                                    </label>
                                    {formData.formulas && formData.formulas.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setIsFormulaDropdownOpen(!isFormulaDropdownOpen)}
                                            className="text-[9px] font-extrabold uppercase text-primary hover:underline cursor-pointer flex items-center gap-0.5"
                                        >
                                            View List ({formData.formulas.length})
                                            <ChevronDown className={`size-3 transition-transform ${isFormulaDropdownOpen ? 'rotate-180' : ''}`} />
                                        </button>
                                    )}
                                </div>
                                <div className="flex gap-2">
                                    <input
                                        type="text"
                                        value={newFormulaVal}
                                        onChange={e => {
                                            setNewFormulaVal(e.target.value);
                                            setIsFormulaDropdownOpen(true);
                                        }}
                                        onFocus={() => setIsFormulaDropdownOpen(true)}
                                        placeholder="Scan or type formula..."
                                        className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2.5 sm:py-3 px-4 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none placeholder:text-text-muted/30 font-mono transition-colors"
                                        onKeyDown={e => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                handleAddFormula();
                                            }
                                        }}
                                    />
                                    <button
                                        type="button"
                                        onClick={handleAddFormula}
                                        className="px-6 py-2.5 sm:py-3 rounded-xl bg-primary text-black text-sm font-black hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-1 shrink-0"
                                    >
                                        <Plus className="size-4" />
                                        Add
                                    </button>
                                </div>

                                {isFormulaDropdownOpen && formData.formulas && formData.formulas.length > 0 && (
                                    <div className="mt-2 bg-surface-lighter/80 border border-border-subtle rounded-xl p-2 space-y-1.5 animate-in fade-in slide-in-from-top-2 duration-200 max-h-48 overflow-y-auto thin-scrollbar">
                                        {formData.formulas.map((f, idx) => (
                                            <div
                                                key={idx}
                                                className="flex items-center justify-between p-2.5 bg-surface-lighter hover:bg-surface-light border border-border-subtle/50 rounded-lg transition-all group"
                                            >
                                                <span className="text-xs font-mono text-text-main tracking-wider truncate mr-2">
                                                    {f}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveFormula(f)}
                                                    className="p-1.5 text-text-muted hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
                                                    title="Delete Formula"
                                                >
                                                    <X className="size-3.5" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Batches (Items) Section */}
                            <div ref={batchDropdownRef} className="space-y-2 relative">
                                <div className="flex justify-between items-center px-1">
                                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest">
                                        <span className="text-primary">Batch</span> (Items)
                                    </label>
                                    {formData.batches && formData.batches.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setIsBatchDropdownOpen(!isBatchDropdownOpen)}
                                            className="text-[9px] font-extrabold uppercase text-primary hover:underline cursor-pointer flex items-center gap-0.5"
                                        >
                                            View List ({formData.batches.length})
                                            <ChevronDown className={`size-3 transition-transform ${isBatchDropdownOpen ? 'rotate-180' : ''}`} />
                                        </button>
                                    )}
                                </div>
                                <div className="flex gap-2">
                                    <input
                                        type="text"
                                        value={newBatchVal}
                                        onChange={e => {
                                            setNewBatchVal(e.target.value);
                                            setIsBatchDropdownOpen(true);
                                        }}
                                        onFocus={() => setIsBatchDropdownOpen(true)}
                                        placeholder="Scan or type batch..."
                                        className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2.5 sm:py-3 px-4 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none placeholder:text-text-muted/30 font-mono transition-colors"
                                        onKeyDown={e => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                handleAddBatch();
                                            }
                                        }}
                                    />
                                    <button
                                        type="button"
                                        onClick={handleAddBatch}
                                        className="px-6 py-2.5 sm:py-3 rounded-xl bg-primary text-black text-sm font-black hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-1 shrink-0"
                                    >
                                        <Plus className="size-4" />
                                        Add
                                    </button>
                                </div>

                                {isBatchDropdownOpen && formData.batches && formData.batches.length > 0 && (
                                    <div className="mt-2 bg-surface-lighter/80 border border-border-subtle rounded-xl p-2 space-y-1.5 animate-in fade-in slide-in-from-top-2 duration-200 max-h-48 overflow-y-auto thin-scrollbar">
                                        {formData.batches.map((b, idx) => (
                                            <div
                                                key={idx}
                                                className="flex items-center justify-between p-2.5 bg-surface-lighter hover:bg-surface-light border border-border-subtle/50 rounded-lg transition-all group"
                                            >
                                                <span className="text-xs font-mono text-text-main tracking-wider truncate mr-2">
                                                    {b}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveBatch(b)}
                                                    className="p-1.5 text-text-muted hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
                                                    title="Delete Batch"
                                                >
                                                    <X className="size-3.5" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                                       {/* Item Pricing / Rates Section */}
                            {!formData.isCustomizable && (
                                <div className="space-y-1.5">
                                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 block">Item Pricing & Rates</label>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        {/* Retail Price */}
                                        <div className="space-y-1.5">
                                            <div className="flex justify-between items-center px-1 h-4">
                                                <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest truncate">Retail Price</label>
                                                <label className="inline-flex items-center gap-1 cursor-pointer text-[8px] font-bold text-text-muted uppercase tracking-wider shrink-0">
                                                    <input
                                                        type="checkbox"
                                                        className="sr-only peer"
                                                        checked={formData.isOpenPrice || false}
                                                        onChange={e => {
                                                            const isChecked = e.target.checked;
                                                            setFormData({
                                                                ...formData,
                                                                isOpenPrice: isChecked,
                                                                price: isChecked ? 0 : formData.price
                                                            });
                                                        }}
                                                    />
                                                    <div className="relative w-6 h-3.5 bg-border-subtle rounded-full peer peer-focus:outline-none peer-checked:after:translate-x-2.5 peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-2.5 after:w-2.5 after:transition-all peer-checked:bg-primary"></div>
                                                    <span>Open</span>
                                                </label>
                                            </div>
                                            <input
                                                required={!formData.isOpenPrice}
                                                disabled={formData.isOpenPrice}
                                                type="number"
                                                step="0.01"
                                                className={`w-full bg-surface-lighter border border-border-subtle rounded-xl py-2.5 px-3 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none font-mono ${formData.isOpenPrice ? 'opacity-50 cursor-not-allowed' : 'placeholder:text-text-muted/50'}`}
                                                value={formData.isOpenPrice ? '' : (formData.price || '')}
                                                placeholder={formData.isOpenPrice ? "Flexible" : "0.00"}
                                                onChange={e => {
                                                    const val = e.target.value;
                                                    setFormData({ ...formData, price: val === '' ? 0 : parseFloat(val) });
                                                }}
                                            />
                                        </div>

                                        {/* Wholesale Price */}
                                        <div className="space-y-1.5">
                                            <div className="flex justify-between items-center px-1 h-4">
                                                <label className="text-[10px] font-bold text-blue-400 uppercase tracking-widest truncate">Wholesale Rate</label>
                                            </div>
                                            <input
                                                type="number"
                                                step="0.01"
                                                className="w-full bg-surface-lighter border border-blue-500/30 rounded-xl py-2.5 px-3 text-text-main text-sm focus:ring-1 focus:ring-blue-500 outline-none placeholder:text-text-muted/50 font-mono"
                                                value={formData.wholesalePrice || ''}
                                                placeholder="0.00"
                                                onChange={e => {
                                                    const val = e.target.value;
                                                    setFormData({ ...formData, wholesalePrice: val === '' ? 0 : parseFloat(val) });
                                                }}
                                            />
                                        </div>

                                        {/* Company Price */}
                                        <div className="space-y-1.5">
                                            <div className="flex justify-between items-center px-1 h-4">
                                                <label className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest truncate">Company Rate</label>
                                            </div>
                                            <input
                                                type="number"
                                                step="0.01"
                                                className="w-full bg-surface-lighter border border-emerald-500/30 rounded-xl py-2.5 px-3 text-text-main text-sm focus:ring-1 focus:ring-emerald-500 outline-none placeholder:text-text-muted/50 font-mono"
                                                value={formData.companyPrice || ''}
                                                placeholder="0.00"
                                                onChange={e => {
                                                    const val = e.target.value;
                                                    setFormData({ ...formData, companyPrice: val === '' ? 0 : parseFloat(val) });
                                                }}
                                            />
                                        </div>

                                        {/* Cost Price */}
                                        <div className="space-y-1.5">
                                            <div className="flex justify-between items-center px-1 h-4">
                                                <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest truncate">Cost Price</label>
                                                {!formData.isOpenPrice && formData.price > 0 && formData.costPrice > 0 && (
                                                    <span className={`text-[8px] font-black uppercase ${(formData.price - formData.costPrice) >= 0 ? 'text-green-500' : 'text-red-500'} truncate`}>
                                                        Prof: {(formData.price - formData.costPrice).toFixed(0)}
                                                    </span>
                                                )}
                                            </div>
                                            <input
                                                type="number"
                                                step="0.01"
                                                className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2.5 px-3 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none placeholder:text-text-muted/50 font-mono"
                                                value={formData.costPrice || ''}
                                                placeholder="0.00"
                                                onChange={e => {
                                                    const val = e.target.value;
                                                    setFormData({ ...formData, costPrice: val === '' ? 0 : parseFloat(val) });
                                                }}
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Discounts Grid */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">Discount Type</label>
                                    <select
                                        className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2.5 px-3 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none"
                                        value={formData.discountType || 'percentage'}
                                        onChange={e => setFormData({ ...formData, discountType: e.target.value as 'percentage' | 'fixed' })}
                                    >
                                        <option value="percentage">Percentage (%)</option>
                                        <option value="fixed">Fixed Amount (PKR)</option>
                                    </select>
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">Discount Value</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2.5 px-3 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none placeholder:text-text-muted/50 font-mono"
                                        value={formData.discountValue || ''}
                                        onChange={e => {
                                            const val = e.target.value;
                                            setFormData({ ...formData, discountValue: val === '' ? 0 : parseFloat(val) });
                                        }}
                                        placeholder="0"
                                    />
                                </div>
                            </div>

                            {/* Platform Pricing Overrides */}
                            {deliveryPartners.length > 0 && !formData.isCustomizable && (
                                <div className="space-y-4 bg-surface-lighter/50 p-4 rounded-3xl border border-border-subtle group/overrides animate-in fade-in slide-in-from-top-4 duration-500">
                                    <div className="flex items-center justify-between">
                                        <div className="flex flex-col gap-1">
                                            <h4 className="text-[10px] font-black text-text-main uppercase tracking-widest leading-none flex items-center gap-2">
                                                <Zap className="size-3.5 text-primary" />
                                                Platform Prices (e.g. Foodpanda)
                                            </h4>
                                            <p className="text-[8px] text-text-muted font-bold uppercase tracking-widest italic opacity-60 ml-5">Items will use base price unless overridden below</p>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pl-5 border-l-2 border-border-subtle/50 group-hover/overrides:border-primary/30 transition-colors">
                                        {deliveryPartners.map(partner => (
                                            <div key={partner.id} className="flex items-center gap-2">
                                                <div className="flex-1 space-y-1">
                                                    <label className="text-[9px] font-bold text-text-muted uppercase tracking-wider pl-1">{partner.name} Price</label>
                                                    <input
                                                        type="number"
                                                        className="w-full bg-surface border border-border-subtle rounded-lg py-2 px-3 text-text-main text-xs focus:ring-1 focus:ring-primary outline-none placeholder:text-text-muted/30 font-mono"
                                                        placeholder={`Base: ${formData.price}`}
                                                        value={formData.platformPrices?.[partner.name] ?? ''}
                                                        onChange={e => {
                                                            const val = e.target.value;
                                                            setFormData(prev => ({
                                                                ...prev,
                                                                platformPrices: {
                                                                    ...(prev.platformPrices || {}),
                                                                    [partner.name]: val === '' ? undefined : parseFloat(val)
                                                                } as Record<string, number>
                                                            }));
                                                        }}
                                                    />
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Branch Pricing Overrides */}
                            {((formData.branchIds.length > ((formData.branchIds.includes('all') || formData.showOnAllBranches) ? 0 : 1)) || formData.showOnAllBranches) && !formData.isCustomizable && (
                                <div className="space-y-4 bg-surface-lighter/50 p-4 rounded-3xl border border-border-subtle group/overrides animate-in fade-in slide-in-from-top-4 duration-500">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-[10px] font-black text-text-main uppercase tracking-widest leading-none flex items-center gap-2">
                                            <Zap className="size-3.5 text-primary" />
                                            Location Based Price Adjustments
                                        </h4>
                                        <button
                                            type="button"
                                            onClick={() => setIsBranchPricingOpen(!isBranchPricingOpen)}
                                            className="p-1.5 rounded-lg bg-surface hover:bg-surface-light border border-border-subtle text-text-muted hover:text-primary transition-all cursor-pointer flex items-center justify-center shrink-0"
                                            title={isBranchPricingOpen ? 'Collapse' : 'Expand Options'}
                                        >
                                            <ChevronDown className={`size-4 transition-transform duration-200 ${isBranchPricingOpen ? 'rotate-180 text-primary' : ''}`} />
                                        </button>
                                    </div>

                                    {isBranchPricingOpen && (
                                        <div className="grid grid-cols-1 gap-2.5 max-h-72 overflow-y-auto pr-1 thin-scrollbar mt-3 animate-in fade-in slide-in-from-top-2 duration-300">
                                            {branches.filter(b => formData.showOnAllBranches || formData.branchIds.includes(b.id)).map(branch => {
                                                const override = formData.branchOverrides[branch.id] || {};
                                                return (
                                                    <div key={branch.id} className="p-4 bg-surface rounded-2xl border border-border-subtle shadow-sm transition-all hover:border-primary/40 hover:shadow-md space-y-3">
                                                        {/* Branch Name Header */}
                                                        <div className="flex items-center gap-2 border-b border-border-subtle/50 pb-2">
                                                            <div className="size-2 rounded-full bg-primary/20 flex items-center justify-center">
                                                                <div className="size-1 rounded-full bg-primary" />
                                                            </div>
                                                            <span className="text-[10px] font-black text-text-main uppercase tracking-tighter">{branch.name}</span>
                                                        </div>

                                                        {/* Override Inputs Side-by-Side */}
                                                        <div className="grid grid-cols-2 gap-3">
                                                            <div className="flex flex-col gap-1.5">
                                                                <label className="text-[8px] font-black text-primary uppercase tracking-widest ml-1">Override Price</label>
                                                                <input
                                                                    type="number"
                                                                    className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2 px-3 text-[11px] font-mono outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all placeholder:text-text-muted/30"
                                                                    placeholder={`Base: ${formData.price}`}
                                                                    value={override.price ?? ''}
                                                                    onChange={e => {
                                                                        const val = e.target.value;
                                                                        setFormData({
                                                                            ...formData,
                                                                            branchOverrides: {
                                                                                ...formData.branchOverrides,
                                                                                [branch.id]: { ...override, price: val === '' ? undefined : parseFloat(val) }
                                                                            }
                                                                        });
                                                                    }}
                                                                />
                                                            </div>
                                                            <div className="flex flex-col gap-1.5">
                                                                <label className="text-[8px] font-black text-text-muted uppercase tracking-widest ml-1">Override Cost</label>
                                                                <input
                                                                    type="number"
                                                                    className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2 px-3 text-[11px] font-mono outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all placeholder:text-text-muted/30"
                                                                    placeholder={`Base: ${formData.costPrice}`}
                                                                    value={override.costPrice ?? ''}
                                                                    onChange={e => {
                                                                        const val = e.target.value;
                                                                        setFormData({
                                                                            ...formData,
                                                                            branchOverrides: {
                                                                                ...formData.branchOverrides,
                                                                                [branch.id]: { ...override, costPrice: val === '' ? undefined : parseFloat(val) }
                                                                            }
                                                                        });
                                                                    }}
                                                                />
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Category & Company Grid */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">Category</label>
                                    <SearchableSelect
                                        options={[
                                            ...categories.map(cat => ({ value: cat.id, label: cat.label })),
                                            { value: 'uncategorized', label: 'Uncategorized' }
                                        ]}
                                        value={formData.category}
                                        onChange={val => setFormData({ ...formData, category: val })}
                                        placeholder="Select Category..."
                                        onCreateClick={() => setIsCategoryModalOpen(true)}
                                        createLabel="Create New Category"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">Company</label>
                                    <SearchableSelect
                                        options={[
                                            { value: '', label: 'Select Company...' },
                                            ...companies.map(comp => ({ value: comp.id, label: comp.name }))
                                        ]}
                                        value={formData.company || ''}
                                        onChange={val => setFormData({ ...formData, company: val })}
                                        placeholder="Select Company..."
                                        onCreateClick={() => setIsCompanyModalOpen(true)}
                                        createLabel="Create / Manage Companies"
                                    />
                                </div>
                            </div>

                            {/* Business ID & Branch Selection */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">Business ID</label>
                                    <input
                                        className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2.5 px-4 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none placeholder:text-text-muted/50"
                                        value={formData.businessId}
                                        onChange={e => setFormData({ ...formData, businessId: e.target.value })}
                                        placeholder="e.g. hafiz_sons"
                                    />
                                </div>

                                {isSuperAdmin && (
                                    <div className="flex items-center justify-between bg-surface-lighter p-3 rounded-xl border border-border-subtle h-[46px]">
                                        <div className="flex flex-col gap-0.5">
                                            <label className="text-[10px] font-black text-text-main uppercase tracking-widest leading-none">Show on All Branches</label>
                                            <p className="text-[8px] text-text-muted font-bold uppercase tracking-tighter">Visible everywhere</p>
                                        </div>
                                        <label className="inline-flex items-center cursor-pointer shrink-0">
                                            <input
                                                type="checkbox"
                                                className="sr-only peer"
                                                checked={formData.showOnAllBranches}
                                                onChange={e => {
                                                     const isGlobal = e.target.checked;
                                                     setFormData(prev => ({
                                                         ...prev,
                                                         showOnAllBranches: isGlobal,
                                                         branchIds: isGlobal ? ['all'] : prev.branchIds.filter((id: string) => id !== 'all')
                                                     }));
                                                 }}
                                            />
                                            <div className="relative w-8 h-4 bg-border-subtle peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-primary"></div>
                                        </label>
                                    </div>
                                )}
                            </div>

                            {(!formData.showOnAllBranches || !isSuperAdmin) && (
                                <div className="space-y-2 animate-in fade-in slide-in-from-top-2 duration-300">
                                    <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1 text-primary">Target Branches</label>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-1 max-h-40 overflow-y-auto no-scrollbar p-1">
                                        {branches.map(b => (
                                            <label key={b.id} className={`flex items-center gap-2 p-3 bg-surface-lighter border rounded-xl cursor-pointer hover:border-primary/50 transition-all ${formData.branchIds.includes(b.id) ? 'border-primary bg-primary/5' : 'border-border-subtle'} `}>
                                                <input
                                                    type="checkbox"
                                                    className="sr-only"
                                                    checked={formData.branchIds.includes(b.id)}
                                                    onChange={(e) => {
                                                        const newIds = e.target.checked
                                                            ? [...formData.branchIds.filter(id => id !== 'all'), b.id]
                                                            : formData.branchIds.filter(id => id !== b.id && id !== 'all');
                                                        setFormData({ ...formData, branchIds: newIds });
                                                    }}
                                                />
                                                <div className={`size-3.5 rounded border flex items-center justify-center transition-all ${formData.branchIds.includes(b.id) ? 'bg-primary border-primary' : 'bg-surface border-border-subtle'} `}>
                                                    {formData.branchIds.includes(b.id) && <X size={10} className="text-black rotate-45" />}
                                                </div>
                                                <span className="text-[10px] font-bold text-text-main uppercase tracking-tight line-clamp-1">{b.name}</span>
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            )}                     </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">Description</label>
                                <textarea
                                    rows={3}
                                    className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2.5 sm:py-3 px-4 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none resize-none placeholder:text-text-muted/50"
                                    value={formData.description}
                                    onChange={e => setFormData({ ...formData, description: e.target.value })}
                                    placeholder="Describe the item..."
                                />
                            </div>

                            <div className="flex items-center gap-2">
                                <label className="inline-flex items-center cursor-pointer">
                                    <input
                                        className="sr-only peer"
                                        type="checkbox"
                                        checked={formData.isAvailable}
                                        onChange={e => setFormData({ ...formData, isAvailable: e.target.checked })}
                                    />
                                    <div className="relative w-9 h-5 bg-border-subtle peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-green-600"></div>
                                    <span className="ms-2 text-[10px] font-bold text-text-muted uppercase tracking-wider">Item Available Globally</span>
                                </label>
                            </div>

                            <div className="space-y-3 pt-2">
                                <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">Product Badges (Marketing)</label>
                                <div className="flex flex-wrap gap-2">
                                    {['Bestseller', 'Signature', 'New', 'Spicy', 'Limited'].map(tag => (
                                        <button
                                            key={tag}
                                            type="button"
                                            onClick={() => {
                                                const newTags = formData.tags.includes(tag)
                                                    ? formData.tags.filter(t => t !== tag)
                                                    : [...formData.tags, tag];
                                                setFormData({ ...formData, tags: newTags });
                                            }}
                                            className={`px-3 py-1.5 rounded-lg border text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer ${formData.tags.includes(tag)
                                                ? 'bg-primary text-black border-primary shadow-lg shadow-primary/20'
                                                : 'bg-surface-lighter border-border-subtle text-text-muted hover:border-text-muted/40'
                                                } `}
                                        >
                                            {tag}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Inventory Strategy Section */}
                    {formData.variants.length === 0 && !formData.isCustomizable && (
                        <div className="space-y-6 pt-6 border-t border-border-subtle animate-in fade-in slide-in-from-top-4 duration-500">

                            <div className="flex flex-col gap-1">
                                <h3 className="text-sm font-black text-text-main uppercase tracking-widest flex items-center gap-2">
                                    <ShieldCheck className="w-5 h-5 text-primary" />
                                    Inventory Operational Strategy
                                </h3>
                                <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest italic ml-7">Define how this product consumes stock on sale</p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                {[
                                    { id: 'none', label: 'No Tracking', icon: XCircle, desc: 'Sales wont affect stock' },
                                    { id: 'stock', label: 'Limited Stock', icon: Zap, desc: 'Direct unit tracking' },
                                    { id: 'recipe', label: 'Recipe Mode', icon: ScrollText, desc: 'Multiple ingredients' }
                                ].map((mode) => (
                                    <button
                                        key={mode.id}
                                        type="button"
                                        onClick={() => setFormData({
                                            ...formData,
                                            inventoryConfig: { ...formData.inventoryConfig, mode: mode.id as any }
                                        })}
                                        className={`flex flex-col items-center gap-3 p-4 rounded-2xl border transition-all text-left ${formData.inventoryConfig.mode === mode.id
                                            ? 'bg-primary/10 border-primary text-primary shadow-lg shadow-primary/5'
                                            : 'bg-surface-lighter border-border-subtle text-text-muted hover:border-text-muted/30'
                                            } `}
                                    >
                                        <mode.icon className="w-5 h-5" />
                                        <div className="text-center">
                                            <p className="text-[10px] font-black uppercase tracking-widest">{mode.label}</p>
                                            <p className="text-[8px] opacity-60 font-bold uppercase mt-1">{mode.desc}</p>
                                        </div>
                                    </button>
                                ))}
                            </div>

                            {/* Mode Specific Settings */}
                            {(formData.inventoryConfig.mode === 'stock' || formData.inventoryConfig.mode === 'ready') && (
                                <div className="bg-surface-lighter/50 p-6 rounded-3xl border border-border-subtle space-y-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <div className="flex items-center justify-between ml-1">
                                                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest text-primary">Current Stock</label>
                                                {editingItem?.id && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsItemHistoryOpen(true)}
                                                        className="text-[9px] font-black text-primary hover:underline uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                                                    >
                                                        <ScrollText className="size-3" /> View History
                                                    </button>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <input
                                                    type="number"
                                                    disabled={!!editingItem?.id}
                                                    placeholder="Units left..."
                                                    className={`flex-1 bg-surface-lighter border border-border-subtle rounded-xl py-3 px-4 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none font-mono ${editingItem?.id ? 'opacity-70 cursor-not-allowed bg-dark/40' : ''}`}
                                                    value={formData.inventoryConfig.currentStock || 0}
                                                    onChange={e => {
                                                        const val = Math.max(0, Number(e.target.value));
                                                        setFormData({
                                                            ...formData,
                                                            isAvailable: val > 0,
                                                            inventoryConfig: {
                                                                ...formData.inventoryConfig,
                                                                currentStock: val
                                                            }
                                                        });
                                                    }}
                                                />
                                                {editingItem?.id && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsStockAdjustModalOpen(true)}
                                                        className="px-3.5 py-3 rounded-xl bg-primary text-black text-xs font-black hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-1.5 shrink-0 shadow-md shadow-primary/10"
                                                    >
                                                        <Plus className="size-3.5" /> Adjust (+/-)
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Total Stock (Capacity)</label>
                                            <div className="flex items-center gap-3">
                                                <input
                                                    type="number"
                                                    placeholder="Total units..."
                                                    className="flex-1 bg-surface-lighter border border-border-subtle rounded-xl py-3 px-4 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none font-mono opacity-70"
                                                    value={formData.inventoryConfig.totalStock || 0}
                                                    onChange={e => {
                                                        const val = Math.max(0, Number(e.target.value));
                                                        setFormData({
                                                            ...formData,
                                                            inventoryConfig: {
                                                                ...formData.inventoryConfig,
                                                                totalStock: val
                                                            }
                                                        });
                                                    }}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-border-subtle/30 pt-4">
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Low Stock Limit</label>
                                            <input
                                                type="number"
                                                placeholder="Alert limit..."
                                                className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-3 px-4 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none font-mono"
                                                value={formData.inventoryConfig.lowStockThreshold ?? 5}
                                                onChange={e => {
                                                    const val = Math.max(0, Number(e.target.value));
                                                    setFormData({
                                                        ...formData,
                                                        inventoryConfig: {
                                                            ...formData.inventoryConfig,
                                                            lowStockThreshold: val
                                                        }
                                                    });
                                                }}
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Expiry Date</label>
                                            <input
                                                type="date"
                                                className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-3 px-4 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none font-mono"
                                                value={formData.inventoryConfig.expiryDate || ''}
                                                onChange={e => {
                                                    setFormData({
                                                        ...formData,
                                                        inventoryConfig: {
                                                            ...formData.inventoryConfig,
                                                            expiryDate: e.target.value
                                                        }
                                                    });
                                                }}
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Near Expiry Alert (Days)</label>
                                            <input
                                                type="number"
                                                placeholder="Days threshold..."
                                                className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-3 px-4 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none font-mono"
                                                value={formData.inventoryConfig.nearExpiryDaysThreshold ?? 7}
                                                onChange={e => {
                                                    const val = Math.max(0, Number(e.target.value));
                                                    setFormData({
                                                        ...formData,
                                                        inventoryConfig: {
                                                            ...formData.inventoryConfig,
                                                            nearExpiryDaysThreshold: val
                                                        }
                                                    });
                                                }}
                                            />
                                        </div>
                                    </div>
                                    <p className="text-[8px] text-text-muted font-bold uppercase tracking-widest ml-1 opacity-60">The item will automatically become <span className="text-red-500">unavailable</span> when current stock reaches 0.</p>
                                </div>
                            )}

                            {formData.inventoryConfig.mode === 'recipe' && (
                                <div className="bg-surface-lighter/50 p-6 rounded-3xl border border-border-subtle space-y-4">
                                    <div className="flex justify-between items-center mb-2">
                                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Product Recipe (Ingredients)</label>
                                        <button
                                            type="button"
                                            onClick={() => setFormData({
                                                ...formData,
                                                inventoryConfig: {
                                                    ...formData.inventoryConfig,
                                                    recipe: [...formData.inventoryConfig.recipe, { ingredientId: '', quantity: 0 }]
                                                }
                                            })}
                                            className="text-primary text-[10px] font-black uppercase tracking-widest flex items-center gap-1 hover:underline"
                                        >
                                            <Plus className="w-4 h-4" /> Add Ingredient
                                        </button>
                                    </div>

                                    {formData.inventoryConfig.recipe.length === 0 && (
                                        <div className="py-8 text-center border-2 border-dashed border-border-subtle rounded-2xl">
                                            <p className="text-[9px] text-text-muted font-bold uppercase tracking-widest">No ingredients added to this recipe.</p>
                                        </div>
                                    )}

                                    <div className="space-y-3">
                                        {formData.inventoryConfig.recipe.map((ing: any, idx: number) => (
                                            <div key={idx} className="grid grid-cols-12 gap-3 items-center">
                                                <div className="col-span-7">
                                                    <SearchableSelect
                                                        options={inventoryItems.map(item => ({
                                                            value: item.id,
                                                            label: `${item.name} (${item.unit})`
                                                        }))}
                                                        value={ing.ingredientId}
                                                        onChange={val => {
                                                            const newRecipe = [...formData.inventoryConfig.recipe];
                                                            newRecipe[idx].ingredientId = val;
                                                            setFormData({ ...formData, inventoryConfig: { ...formData.inventoryConfig, recipe: newRecipe } });
                                                        }}
                                                        placeholder="Select Ingredient..."
                                                        size="sm"
                                                    />
                                                </div>
                                                <div className="col-span-4">
                                                    <input
                                                        required
                                                        type="number"
                                                        step="0.001"
                                                        placeholder="Qty"
                                                        className="w-full bg-surface border border-border-subtle rounded-xl py-2 px-4 text-text-main text-xs focus:ring-1 focus:ring-primary outline-none"
                                                        value={ing.quantity || ''}
                                                        onChange={e => {
                                                            const newRecipe = [...formData.inventoryConfig.recipe];
                                                            newRecipe[idx].quantity = parseFloat(e.target.value) || 0;
                                                            setFormData({ ...formData, inventoryConfig: { ...formData.inventoryConfig, recipe: newRecipe } });
                                                        }}
                                                    />
                                                </div>
                                                <div className="col-span-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            const newRecipe = formData.inventoryConfig.recipe.filter((_: any, i: number) => i !== idx);
                                                            setFormData({ ...formData, inventoryConfig: { ...formData.inventoryConfig, recipe: newRecipe } });
                                                        }}
                                                        className="text-red-500 hover:bg-red-500/10 p-2 rounded-lg transition-colors"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}


                    {/* Universal Customizer Section */}
                    <div className="space-y-4 pt-6 border-t border-border-subtle animate-in fade-in slide-in-from-top-4 duration-700">
                        <div className="flex flex-col gap-1">
                            <h3 className="text-sm font-black text-text-main uppercase tracking-widest flex items-center gap-2">
                                <Zap className="w-5 h-5 text-primary" />
                                Universal Customizer (Bundling)
                            </h3>
                            <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest italic ml-7">Enable this to allow multi-item bundles / Ice Cream Cups / Platters</p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="flex items-center justify-between bg-surface-lighter p-3 rounded-xl border border-border-subtle">
                                <div className="flex flex-col gap-0.5">
                                    <label className="text-[10px] font-black text-text-main uppercase tracking-widest leading-none">Is Customizable</label>
                                    <p className="text-[9px] text-text-muted font-bold uppercase tracking-tighter">Enter customization mode on click</p>
                                </div>
                                <label className="inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        className="sr-only peer"
                                        checked={formData.isCustomizable}
                                        onChange={e => {
                                            const isChecked = e.target.checked;
                                            setFormData({
                                                ...formData,
                                                isCustomizable: isChecked,
                                                price: isChecked ? 0 : formData.price,
                                                costPrice: isChecked ? 0 : formData.costPrice,
                                                variants: isChecked ? [] : formData.variants,
                                                flavors: isChecked ? [] : formData.flavors,
                                                inventoryConfig: isChecked ? {
                                                    mode: 'none',
                                                    currentStock: 0,
                                                    totalStock: 0,
                                                    recipe: [],
                                                    lowStockThreshold: 5,
                                                    expiryDate: '',
                                                    nearExpiryDaysThreshold: 7
                                                } : formData.inventoryConfig
                                            });
                                        }}
                                    />
                                    <div className="relative w-9 h-5 bg-border-subtle peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary"></div>
                                </label>
                            </div>

                            {formData.isCustomizable && (
                                <div className="space-y-1.5 animate-in fade-in slide-in-from-top-2 duration-300">
                                    <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1 text-primary">Max Sub-Items (Optional)</label>
                                    <input
                                        type="number"
                                        min="0"
                                        placeholder="e.g. 3 (0 for no limit)"
                                        className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2.5 px-4 text-text-main text-xs focus:ring-1 focus:ring-primary outline-none font-mono"
                                        value={formData.maxItems || ''}
                                        onChange={e => setFormData({ ...formData, maxItems: parseInt(e.target.value) || 0 })}
                                    />
                                </div>
                            )}
                        </div>
                    </div>

                    {!formData.isCustomizable && (
                        <div className="space-y-4 pt-6 border-t border-border-subtle">
                            <div className="flex justify-between items-center">
                                <h3 className="text-sm font-black text-text-main uppercase tracking-widest flex items-center gap-2">
                                    <List className="w-5 h-5 text-primary" />
                                    Item Variants
                                </h3>
                                <button
                                    type="button"
                                    onClick={addVariant}
                                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 border border-primary/20 text-primary text-[10px] font-bold uppercase tracking-wider hover:bg-primary hover:text-black transition-all cursor-pointer"
                                >
                                    <Plus className="w-4 h-4" />
                                    Add Variant
                                </button>
                            </div>

                            {formData.variants.length === 0 ? (
                                <div className="py-8 text-center bg-surface-lighter/50 rounded-2xl border border-dashed border-border-subtle">
                                    <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest">No variants added.</p>
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {formData.variants.map((v) => (
                                        <div key={v.id} className="bg-surface-lighter rounded-2xl border border-border-subtle p-4 space-y-4 shadow-sm hover:border-border-subtle/80 transition-all">
                                            {/* Top Row: Availability, Labels, Barcode, Delete */}
                                            <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => updateVariant(v.id, 'isAvailable', !v.isAvailable)}
                                                        className={`flex items-center justify-center size-10 rounded-xl border transition-all cursor-pointer shrink-0 ${v.isAvailable ? 'bg-green-500/10 border-green-500/20 text-green-500' : 'bg-red-500/10 border-red-500/20 text-red-500'} `}
                                                        title={v.isAvailable ? 'Available' : 'Unavailable'}
                                                    >
                                                        {v.isAvailable ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
                                                    </button>
                                                    <div className="lg:hidden flex-1 flex justify-end">
                                                        <button
                                                            type="button"
                                                            onClick={() => removeVariant(v.id)}
                                                            className="size-10 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 hover:bg-red-500 hover:text-white transition-all flex items-center justify-center cursor-pointer shrink-0"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </div>

                                                <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                                    <input
                                                        required
                                                        placeholder="Variant Label (e.g. Half Plate)"
                                                        className="w-full bg-surface border border-border-subtle rounded-xl py-2.5 px-3.5 text-text-main text-xs focus:ring-1 focus:ring-primary outline-none placeholder:text-text-muted/50"
                                                        value={v.label}
                                                        onChange={e => updateVariant(v.id, 'label', e.target.value)}
                                                    />
                                                    <input
                                                        dir="rtl"
                                                        placeholder="Urdu Label (مثال: ہاف پلیٹ)"
                                                        className="w-full bg-surface border border-border-subtle rounded-xl py-2.5 px-3.5 text-text-main text-xs focus:ring-1 focus:ring-primary outline-none placeholder:text-text-muted/40 font-serif"
                                                        value={v.labelUrdu || v.nameUrdu || ''}
                                                        onChange={e => {
                                                            updateVariant(v.id, 'labelUrdu', e.target.value);
                                                            updateVariant(v.id, 'nameUrdu', e.target.value);
                                                        }}
                                                    />
                                                </div>

                                                <div className="w-full lg:w-60 relative flex items-center shrink-0">
                                                    <input
                                                        placeholder="Scan/Type Barcode"
                                                        className="w-full bg-surface border border-border-subtle rounded-xl py-2.5 pl-3 pr-9 text-text-main text-xs focus:ring-1 focus:ring-primary outline-none placeholder:text-text-muted/50 font-mono"
                                                        value={v.barcode || ''}
                                                        onChange={e => updateVariant(v.id, 'barcode', e.target.value)}
                                                        id={`variant-barcode-${v.id}`}
                                                        onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            const unique = generateUniqueBarcode(menuItems);
                                                            updateVariant(v.id, 'barcode', unique);
                                                        }}
                                                        className="absolute right-2.5 p-1 rounded-md text-primary hover:text-primary-light hover:bg-surface-lighter transition-all cursor-pointer flex items-center justify-center"
                                                        title="Auto-generate barcode"
                                                    >
                                                        <Zap className="size-3.5" />
                                                    </button>
                                                </div>

                                                <div className="hidden lg:block">
                                                    <button
                                                        type="button"
                                                        onClick={() => removeVariant(v.id)}
                                                        className="size-10 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 hover:bg-red-500 hover:text-white transition-all flex items-center justify-center cursor-pointer shrink-0"
                                                        title="Delete Variant"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </div>

                                            {/* Bottom Row: Pricing & Actions Grid */}
                                            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 pt-3 border-t border-border-subtle/50 items-end">
                                                {/* Sell Price */}
                                                <div className="space-y-1">
                                                    <div className="flex justify-between items-center px-0.5">
                                                        <span className="text-[9px] font-bold text-text-muted uppercase tracking-wider whitespace-nowrap">Sell Price</span>
                                                        <label className="inline-flex items-center gap-1 cursor-pointer text-[8px] font-black text-text-muted uppercase whitespace-nowrap">
                                                            <input
                                                                type="checkbox"
                                                                className="sr-only peer"
                                                                checked={v.isOpenPrice || false}
                                                                onChange={e => {
                                                                    const isChecked = e.target.checked;
                                                                    updateVariant(v.id, 'isOpenPrice', isChecked);
                                                                    if (isChecked) updateVariant(v.id, 'price', 0);
                                                                }}
                                                            />
                                                            <div className="relative w-4 h-2.5 bg-border-subtle rounded-full peer peer-focus:outline-none peer-checked:after:translate-x-1.5 peer-checked:after:border-white after:content-[''] after:absolute after:top-[1px] after:start-[1px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-2 after:w-2 after:transition-all peer-checked:bg-primary"></div>
                                                            <span>Open</span>
                                                        </label>
                                                    </div>
                                                    <input
                                                        required={!v.isOpenPrice}
                                                        disabled={v.isOpenPrice}
                                                        type="number"
                                                        placeholder={v.isOpenPrice ? "Open" : "0.00"}
                                                        className={`w-full bg-surface border border-border-subtle rounded-xl py-2 px-3 text-text-main text-xs focus:ring-1 focus:ring-primary outline-none font-mono ${v.isOpenPrice ? 'opacity-50 cursor-not-allowed' : ''}`}
                                                        value={v.isOpenPrice ? '' : (v.price || '')}
                                                        onChange={e => updateVariant(v.id, 'price', parseFloat(e.target.value) || 0)}
                                                    />
                                                </div>

                                                {/* Cost Price */}
                                                <div className="space-y-1">
                                                    <span className="text-[9px] font-bold text-text-muted uppercase tracking-wider px-0.5 block whitespace-nowrap">Cost Price</span>
                                                    <input
                                                        type="number"
                                                        placeholder="0.00"
                                                        className="w-full bg-surface border border-border-subtle rounded-xl py-2 px-3 text-text-main text-xs focus:ring-1 focus:ring-primary outline-none font-mono"
                                                        value={v.costPrice || ''}
                                                        onChange={e => updateVariant(v.id, 'costPrice', parseFloat(e.target.value) || 0)}
                                                    />
                                                </div>

                                                {/* Wholesale Rate */}
                                                <div className="space-y-1">
                                                    <span className="text-[9px] font-bold text-blue-400 uppercase tracking-wider px-0.5 block whitespace-nowrap">Wholesale</span>
                                                    <input
                                                        type="number"
                                                        placeholder="0.00"
                                                        className="w-full bg-surface border border-blue-500/30 rounded-xl py-2 px-3 text-text-main text-xs focus:ring-1 focus:ring-blue-500 outline-none font-mono"
                                                        value={v.wholesalePrice || ''}
                                                        onChange={e => updateVariant(v.id, 'wholesalePrice', parseFloat(e.target.value) || 0)}
                                                    />
                                                </div>

                                                {/* Company Rate */}
                                                <div className="space-y-1">
                                                    <span className="text-[9px] font-bold text-emerald-400 uppercase tracking-wider px-0.5 block whitespace-nowrap">Company</span>
                                                    <input
                                                        type="number"
                                                        placeholder="0.00"
                                                        className="w-full bg-surface border border-emerald-500/30 rounded-xl py-2 px-3 text-text-main text-xs focus:ring-1 focus:ring-emerald-500 outline-none font-mono"
                                                        value={v.companyPrice || ''}
                                                        onChange={e => updateVariant(v.id, 'companyPrice', parseFloat(e.target.value) || 0)}
                                                    />
                                                </div>

                                                {/* Profit Badge */}
                                                <div className="space-y-1">
                                                    <span className="text-[9px] font-bold text-text-muted uppercase tracking-wider px-0.5 block whitespace-nowrap">Profit</span>
                                                    <div className="flex items-center justify-center gap-1 bg-surface border border-border-subtle px-2 py-2 rounded-xl h-[36px]">
                                                        <span className={`text-xs font-black ${(!v.isOpenPrice && (v.price - v.costPrice) >= 0) ? 'text-green-500' : 'text-red-500'} `}>
                                                            {v.isOpenPrice ? '-' : (v.price - v.costPrice).toFixed(0)}
                                                        </span>
                                                    </div>
                                                </div>

                                                {/* Inventory Tracking */}
                                                <div className="col-span-1 space-y-1">
                                                    <span className="text-[9px] font-bold text-text-muted uppercase tracking-wider px-0.5 block whitespace-nowrap">Inventory</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            const current = v.inventoryConfig || { mode: 'none', currentStock: 0, stockIn: 0, recipe: [] };
                                                            updateVariant(v.id, 'inventoryConfig', {
                                                                ...current,
                                                                mode: current.mode === 'none' ? 'stock' : (current.mode === 'stock' ? 'recipe' : 'none')
                                                            });
                                                        }}
                                                        className={`w-full flex items-center justify-center h-[36px] px-2 rounded-xl border text-[9px] font-extrabold uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap truncate ${v.inventoryConfig?.mode === 'none' || !v.inventoryConfig?.mode
                                                            ? 'bg-surface border-border-subtle text-text-muted hover:border-text-muted/40'
                                                            : v.inventoryConfig?.mode === 'stock'
                                                                ? 'bg-blue-500/10 border-blue-500/20 text-blue-500 hover:bg-blue-500/20'
                                                                : 'bg-orange-500/10 border-orange-500/20 text-orange-500 hover:bg-orange-500/20'
                                                            } `}
                                                    >
                                                        {v.inventoryConfig?.mode === 'recipe' ? 'Recipe' : (v.inventoryConfig?.mode === 'stock' || v.inventoryConfig?.mode === 'ready' ? 'Stock' : 'No Stock')}
                                                    </button>
                                                </div>

                                                {/* Location Overrides */}
                                                <div className="col-span-1 space-y-1">
                                                    <span className="text-[9px] font-bold text-text-muted uppercase tracking-wider px-0.5 block whitespace-nowrap">Overrides</span>
                                                    {(formData.branchIds.length > ((formData.branchIds.includes('all') || formData.showOnAllBranches) ? 0 : 1)) ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => updateVariant(v.id, 'showOverrides', !v.showOverrides)}
                                                            className={`w-full flex items-center justify-center h-[36px] px-2 rounded-xl border text-[9px] font-extrabold uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap truncate ${v.branchOverrides && Object.keys(v.branchOverrides).length > 0
                                                                ? 'bg-primary/20 border-primary/30 text-primary hover:bg-primary/30'
                                                                : 'bg-surface border-border-subtle text-text-muted hover:border-primary/20 hover:text-primary'
                                                                } `}
                                                        >
                                                            {v.branchOverrides && Object.keys(v.branchOverrides).length > 0 ? 'Overrides' : 'Loc. Overrides'}
                                                        </button>
                                                    ) : (
                                                        <div className="h-[36px] bg-surface/50 border border-border-subtle/30 rounded-xl flex items-center justify-center">
                                                            <span className="text-[8px] text-text-muted/40 uppercase italic font-bold">Global</span>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Variant Branch & Platform Overrides Panel */}
                                            {v.showOverrides && (
                                                <div className="p-4 bg-primary/5 border-t border-primary/10 space-y-3 animate-in slide-in-from-top-2 duration-200">
                                                    <div className="flex items-center gap-2 mb-1">
                                                        <Zap className="size-3 text-primary" />
                                                        <span className="text-[9px] font-black text-text-main uppercase tracking-widest">Location & Platform Pricing for {v.label || 'this variant'}</span>
                                                    </div>
                                                    <div className="grid grid-cols-1 gap-2">
                                                        {branches.filter(b => formData.showOnAllBranches || formData.branchIds.includes(b.id)).map(branch => {
                                                            const o = v.branchOverrides?.[branch.id] || {};
                                                            return (
                                                                <div key={branch.id} className="flex items-center gap-3 p-2 bg-surface rounded-xl border border-border-subtle">
                                                                    <span className="text-[9px] font-bold text-text-main uppercase tracking-tighter flex-1 truncate">{branch.name}</span>
                                                                    <div className="flex items-center gap-2">
                                                                        <div className="relative">
                                                                            <input
                                                                                type="number"
                                                                                placeholder={`Sell: ${v.price}`}
                                                                                className="w-20 bg-surface-lighter border border-border-subtle rounded-lg py-1 px-2 text-[10px] font-mono outline-none focus:border-primary"
                                                                                value={o.price ?? ''}
                                                                                onChange={e => {
                                                                                    const val = e.target.value;
                                                                                    const newOv = { ...(v.branchOverrides || {}), [branch.id]: { ...o, price: val === '' ? undefined : parseFloat(val) } };
                                                                                    updateVariant(v.id, 'branchOverrides', newOv);
                                                                                }}
                                                                            />
                                                                        </div>
                                                                        <div className="relative">
                                                                            <input
                                                                                type="number"
                                                                                placeholder={`Cost: ${v.costPrice}`}
                                                                                className="w-20 bg-surface-lighter border border-border-subtle rounded-lg py-1 px-2 text-[10px] font-mono outline-none focus:border-primary"
                                                                                value={o.costPrice ?? ''}
                                                                                onChange={e => {
                                                                                    const val = e.target.value;
                                                                                    const newOv = { ...(v.branchOverrides || {}), [branch.id]: { ...o, costPrice: val === '' ? undefined : parseFloat(val) } };
                                                                                    updateVariant(v.id, 'branchOverrides', newOv);
                                                                                }}
                                                                            />
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>

                                                    {deliveryPartners.length > 0 && (
                                                        <>
                                                            <div className="w-full h-px bg-border-subtle/50 my-2" />
                                                            <div className="grid grid-cols-1 gap-2">
                                                                {deliveryPartners.map(partner => (
                                                                    <div key={partner.id} className="flex items-center gap-3 p-2 bg-surface rounded-xl border border-border-subtle">
                                                                        <span className="text-[9px] font-bold text-text-main uppercase tracking-tighter flex-1 truncate">{partner.name}</span>
                                                                        <div className="flex items-center gap-2">
                                                                            <div className="relative">
                                                                                <input
                                                                                    type="number"
                                                                                    placeholder={`Base: ${v.price}`}
                                                                                    className="w-20 bg-surface-lighter border border-border-subtle rounded-lg py-1 px-2 text-[10px] font-mono outline-none focus:border-primary"
                                                                                    value={v.platformPrices?.[partner.name] ?? ''}
                                                                                    onChange={e => {
                                                                                        const val = e.target.value;
                                                                                        const newPlatformPrices = { ...(v.platformPrices || {}), [partner.name]: val === '' ? undefined : parseFloat(val) } as Record<string, number>;
                                                                                        updateVariant(v.id, 'platformPrices', newPlatformPrices);
                                                                                    }}
                                                                                />
                                                                            </div>
                                                                        </div>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </>
                                                    )}
                                                </div>
                                            )}

                                            {/* Variant Specific Inventory Config */}
                                            {v.inventoryConfig && v.inventoryConfig.mode !== 'none' && (
                                                <div className="p-4 bg-surface-light/30 border-t border-border-subtle space-y-4">
                                                    {(v.inventoryConfig.mode === 'stock' || v.inventoryConfig.mode === 'ready') && (
                                                        <div className="space-y-4">
                                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                                <div className="space-y-2">
                                                                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 text-primary">Current Stock</label>
                                                                    <div className="flex items-center gap-2">
                                                                        <input
                                                                            type="number"
                                                                            placeholder="Units left..."
                                                                            className="flex-1 bg-surface border border-border-subtle rounded-xl py-2 px-4 text-text-main text-xs focus:ring-1 focus:ring-primary outline-none font-mono"
                                                                            value={v.inventoryConfig.currentStock ?? 0}
                                                                            onChange={e => {
                                                                                const val = Math.max(0, Number(e.target.value));
                                                                                updateVariant(v.id, 'isAvailable', val > 0);
                                                                                updateVariant(v.id, 'inventoryConfig', {
                                                                                    ...v.inventoryConfig!,
                                                                                    currentStock: val
                                                                                });
                                                                            }}
                                                                        />
                                                                    </div>
                                                                </div>
                                                                <div className="space-y-2">
                                                                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Total Stock</label>
                                                                    <div className="flex items-center gap-2">
                                                                        <input
                                                                            type="number"
                                                                            placeholder="Total..."
                                                                            className="flex-1 bg-surface border border-border-subtle rounded-xl py-2 px-4 text-text-main text-xs focus:ring-1 focus:ring-primary outline-none font-mono opacity-70"
                                                                            value={v.inventoryConfig.totalStock ?? 0}
                                                                            onChange={e => {
                                                                                const val = Math.max(0, Number(e.target.value));
                                                                                updateVariant(v.id, 'inventoryConfig', {
                                                                                    ...v.inventoryConfig!,
                                                                                    totalStock: val
                                                                                });
                                                                            }}
                                                                        />
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-border-subtle/20 pt-3">
                                                                <div className="space-y-2">
                                                                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Low Stock Limit</label>
                                                                    <input
                                                                        type="number"
                                                                        placeholder="Limit..."
                                                                        className="w-full bg-surface border border-border-subtle rounded-xl py-2 px-4 text-text-main text-xs focus:ring-1 focus:ring-primary outline-none font-mono"
                                                                        value={v.inventoryConfig.lowStockThreshold ?? 5}
                                                                        onChange={e => {
                                                                            const val = Math.max(0, Number(e.target.value));
                                                                            updateVariant(v.id, 'inventoryConfig', {
                                                                                ...v.inventoryConfig!,
                                                                                lowStockThreshold: val
                                                                            });
                                                                        }}
                                                                    />
                                                                </div>
                                                                <div className="space-y-2">
                                                                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Expiry Date</label>
                                                                    <input
                                                                        type="date"
                                                                        className="w-full bg-surface border border-border-subtle rounded-xl py-2 px-4 text-text-main text-xs focus:ring-1 focus:ring-primary outline-none font-mono"
                                                                        value={v.inventoryConfig.expiryDate || ''}
                                                                        onChange={e => {
                                                                            updateVariant(v.id, 'inventoryConfig', {
                                                                                ...v.inventoryConfig!,
                                                                                expiryDate: e.target.value
                                                                            });
                                                                        }}
                                                                    />
                                                                </div>
                                                                <div className="space-y-2">
                                                                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Near Expiry Alert (Days)</label>
                                                                    <input
                                                                        type="number"
                                                                        placeholder="Days..."
                                                                        className="w-full bg-surface border border-border-subtle rounded-xl py-2 px-4 text-text-main text-xs focus:ring-1 focus:ring-primary outline-none font-mono"
                                                                        value={v.inventoryConfig.nearExpiryDaysThreshold ?? 7}
                                                                        onChange={e => {
                                                                            const val = Math.max(0, Number(e.target.value));
                                                                            updateVariant(v.id, 'inventoryConfig', {
                                                                                ...v.inventoryConfig!,
                                                                                nearExpiryDaysThreshold: val
                                                                            });
                                                                        }}
                                                                    />
                                                                </div>
                                                            </div>
                                                        </div>
                                                    )}

                                                    {v.inventoryConfig.mode === 'recipe' && (
                                                        <div className="space-y-3">
                                                            <div className="flex justify-between items-center px-1">
                                                                <label className="text-[9px] font-black text-text-muted uppercase tracking-widest">Variant Recipe</label>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => updateVariant(v.id, 'inventoryConfig', {
                                                                        ...v.inventoryConfig!,
                                                                        recipe: [...(v.inventoryConfig?.recipe || []), { ingredientId: '', quantity: 0 }]
                                                                    })}
                                                                    className="text-primary text-[9px] font-black uppercase tracking-widest flex items-center gap-1"
                                                                >
                                                                    <Plus className="w-3 h-3" /> Add
                                                                </button>
                                                            </div>
                                                            {v.inventoryConfig.recipe.map((ing, ingIdx) => (
                                                                <div key={ingIdx} className="grid grid-cols-12 gap-2 items-center">
                                                                    <div className="col-span-7">
                                                                        <SearchableSelect
                                                                            options={inventoryItems.map(item => ({
                                                                                value: item.id,
                                                                                label: `${item.name} (${item.unit})`
                                                                            }))}
                                                                            value={ing.ingredientId}
                                                                            onChange={val => {
                                                                                const newRecipe = [...(v.inventoryConfig?.recipe || [])];
                                                                                newRecipe[ingIdx] = { ...newRecipe[ingIdx], ingredientId: val };
                                                                                updateVariant(v.id, 'inventoryConfig', { ...v.inventoryConfig!, recipe: newRecipe });
                                                                            }}
                                                                            placeholder="Ing..."
                                                                            size="sm"
                                                                        />
                                                                    </div>
                                                                    <div className="col-span-4">
                                                                        <input
                                                                            required
                                                                            type="number"
                                                                            step="0.001"
                                                                            placeholder="Qty"
                                                                            className="w-full bg-surface border border-border-subtle rounded-lg py-1.5 px-3 text-text-main text-[10px]"
                                                                            value={ing.quantity || ''}
                                                                            onChange={e => {
                                                                                const newRecipe = [...(v.inventoryConfig?.recipe || [])];
                                                                                newRecipe[ingIdx] = { ...newRecipe[ingIdx], quantity: parseFloat(e.target.value) || 0 };
                                                                                updateVariant(v.id, 'inventoryConfig', { ...v.inventoryConfig!, recipe: newRecipe });
                                                                            }}
                                                                        />
                                                                    </div>
                                                                    <div className="col-span-1">
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => {
                                                                                const newRecipe = (v.inventoryConfig!.recipe || []).filter((_, i) => i !== ingIdx);
                                                                                updateVariant(v.id, 'inventoryConfig', { ...v.inventoryConfig!, recipe: newRecipe });
                                                                            }}
                                                                            className="text-red-500"
                                                                        >
                                                                            <X className="w-3 h-3" />
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {!formData.isCustomizable && (
                        <div className="space-y-4 pt-6 border-t border-border-subtle">
                            <div className="flex justify-between items-center">
                                <h3 className="text-sm font-black text-text-main uppercase tracking-widest flex items-center gap-2">
                                    <Zap className="w-5 h-5 text-primary" />
                                    Item Flavors
                                </h3>
                                <button
                                    type="button"
                                    onClick={addFlavor}
                                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 border border-primary/20 text-primary text-[10px] font-bold uppercase tracking-wider hover:bg-primary hover:text-black transition-all cursor-pointer"
                                >
                                    <Plus className="w-4 h-4" />
                                    Add Flavor
                                </button>
                            </div>

                            {formData.flavors.length === 0 ? (
                                <div className="py-8 text-center bg-surface-lighter/50 rounded-2xl border border-dashed border-border-subtle">
                                    <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest">No flavors added.</p>
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {formData.flavors.map((f) => (
                                        <div key={f.id} className="bg-surface-lighter rounded-2xl border border-border-subtle overflow-hidden">
                                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 p-3 items-center">
                                                <div className="sm:col-span-1 flex justify-center">
                                                    <button
                                                        type="button"
                                                        onClick={() => updateFlavor(f.id, 'isAvailable', !f.isAvailable)}
                                                        className={`size-8 rounded-lg border flex items-center justify-center transition-all cursor-pointer ${f.isAvailable ? 'bg-green-500/10 border-green-500/20 text-green-500' : 'bg-red-500/10 border-red-500/20 text-red-500'} `}
                                                        title={f.isAvailable ? 'Available' : 'Unavailable'}
                                                    >
                                                        {f.isAvailable ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                                                    </button>
                                                </div>
                                                <div className="sm:col-span-10">
                                                    <input
                                                        required
                                                        placeholder="Flavor Name (e.g. Vanilla, Chocolate)"
                                                        className="w-full bg-surface border border-border-subtle rounded-xl py-2 px-4 text-text-main text-xs focus:ring-1 focus:ring-primary outline-none placeholder:text-text-muted/50"
                                                        value={f.label}
                                                        onChange={e => updateFlavor(f.id, 'label', e.target.value)}
                                                    />
                                                </div>
                                                <div className="sm:col-span-1 flex justify-center">
                                                    <button
                                                        type="button"
                                                        onClick={() => removeFlavor(f.id)}
                                                        className="size-8 rounded-lg bg-red-500/10 border border-red-500/20 text-red-500 hover:bg-red-500 hover:text-white transition-all flex items-center justify-center cursor-pointer"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    <div className="flex flex-col sm:flex-row justify-end gap-3 pt-8 border-t border-border-subtle">
                        <button
                            type="button"
                            onClick={onClose}
                            className="w-full sm:w-auto px-6 py-3 rounded-xl border border-border-subtle text-text-muted font-bold hover:text-text-main hover:bg-surface-lighter transition-all text-xs sm:text-sm cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={loading || (activeBranchId === 'all' && !formData.showOnAllBranches && formData.branchIds.length === 0)}
                            className={`flex-1 py-3 rounded-xl font-black uppercase tracking-widest text-[10px] hover:scale-[1.02] transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2 ${
                                (orderError || barcodeError || qrcodeError)
                                    ? 'bg-red-500 text-white hover:bg-red-600 border border-red-500 shadow-lg shadow-red-500/10'
                                    : 'bg-primary text-black'
                            }`}
                        >
                            {loading && <div className={`size-4 border-2 rounded-full animate-spin ${ (orderError || barcodeError || qrcodeError) ? 'border-white/30 border-t-white' : 'border-black/30 border-t-black'}`}></div>}
                            {(orderError || barcodeError || qrcodeError) ? (
                                <span>Fix Validation Errors ⚠️</span>
                            ) : (activeBranchId === 'all' && !formData.showOnAllBranches && formData.branchIds.length === 0) ? (
                                'Select Branch to Save'
                            ) : (
                                editingItem?.id ? 'Update Item' : 'Create Item'
                            )}
                        </button>
                    </div>
                </form>
            </div >

            {isCategoryModalOpen && (
                <CategoryModal
                    onClose={() => setIsCategoryModalOpen(false)}
                    editingCategory={null}
                    categories={categories}
                />
            )}

            {isCompanyModalOpen && (
                <CompanyManagementModal
                    onClose={() => setIsCompanyModalOpen(false)}
                />
            )}

            {isStockAdjustModalOpen && editingItem && (
                <StockAdjustModal
                    isOpen={isStockAdjustModalOpen}
                    onClose={() => setIsStockAdjustModalOpen(false)}
                    item={{
                        id: editingItem.id,
                        name: `${formData.title} (Direct Stock)`,
                        quantity: formData.inventoryConfig.currentStock || 0,
                        unit: 'units',
                        isMenuProduct: true
                    }}
                    activeBranchId={activeBranchId || 'all'}
                    onSuccess={(newQty) => {
                        if (typeof newQty === 'number') {
                            setFormData((prev: any) => ({
                                ...prev,
                                isAvailable: newQty > 0,
                                inventoryConfig: {
                                    ...prev.inventoryConfig,
                                    currentStock: newQty
                                }
                            }));
                        }
                        // Optimistically reload menu store to reflect newly adjusted stock
                        useMenuStore.getState().sync('menu-modal', activeBranchId, businessId, false, true);
                    }}
                />
            )}

            {isItemHistoryOpen && editingItem && (
                <InventoryHistoryModal
                    isOpen={isItemHistoryOpen}
                    onClose={() => setIsItemHistoryOpen(false)}
                    activeBranchId={activeBranchId || 'all'}
                    initialSearch={formData.title}
                />
            )}
        </div >
    );
}
