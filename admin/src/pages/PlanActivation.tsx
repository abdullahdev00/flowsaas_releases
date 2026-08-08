import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { db, firebaseConfig } from '../firebase';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import {
    doc,
    setDoc,
    addDoc,
    getDoc,
    deleteDoc,
    collection,
    serverTimestamp,
    Timestamp,
    getDocs,
    query,
    where,
    limit,
    writeBatch
} from 'firebase/firestore';
import {
    Infinity,
    Save,
    RefreshCw,
    AlertCircle,
    CheckCircle2,
    Settings2,
    Terminal,
    Key,
    Activity,
    ToggleRight,
    Building,
    Palette,
    Check,
    Search,
    Plus,
    Eye,
    EyeOff,
    Trash2
} from 'lucide-react';
import ConfirmationModal from '../components/ui/ConfirmationModal';
import { format } from 'date-fns';

const AVAILABLE_PERMISSIONS = [
    'analytics',
    'branches',
    'coupons',
    'customers',
    'dashboard',
    'deals',
    'delivery-partners',
    'dispatch',
    'display-settings',
    'expenses',
    'finance',
    'inventory',
    'kitchen',
    'menu-managment',
    'order-taker',
    'orders',
    'pickup-status',
    'receipt-settings',
    'settings',
    'staff',
    'suppliers',
    'tables',
    'tax-management',
    'cloud-backup',
    'cloud-backup-storage',
    'barcode-printer',
    'caller-id'
];

export default function PlanActivation() {
    const { businessId: authBusinessId } = useAuth();

    // Tab State
    const [activeTab, setActiveTab] = useState<'manage' | 'create'>('manage');

    // New Client Register Form State
    const [createForm, setCreateForm] = useState({
        businessId: '',
        name: '',
        ownerEmail: '',
        ownerPassword: '',
        slug: '',
        primaryColor: '#D4AF37',
        planType: 'premium' as 'basic' | 'standard' | 'premium',
        defaultProtocol: '',
        branchName: 'Main Branch',
        branchAddress: 'Main Branch Address',
        branchPhone: '+92 300 0000000',
        businessType: 'restaurant',
        defaultOrderStatus: 'pending'
    });
    const [createLoading, setCreateLoading] = useState(false);
    const [createSuccess, setCreateSuccess] = useState<string | null>(null);
    const [createError, setCreateError] = useState<string | null>(null);
    const [creationLogs, setCreationLogs] = useState<string[]>([]);
    const [showCreatePassword, setShowCreatePassword] = useState(false);

    // 1. Search/Target state
    const [inputBusinessId, setInputBusinessId] = useState('');
    const [searchBusinessId, setSearchBusinessId] = useState('');
    const [searchLoading, setSearchLoading] = useState(false);

    // Document IDs / Existence Trackers
    const [planDocId, setPlanDocId] = useState<string | null>(null);
    const [configDocId, setConfigDocId] = useState<string | null>(null);
    const [restDocId, setRestDocId] = useState<string | null>(null);
    const [businessExists, setBusinessExists] = useState(false);

    // Independent loading states
    const [planLoading, setPlanLoading] = useState(false);
    const [configLoading, setConfigLoading] = useState(false);
    const [businessLoading, setBusinessLoading] = useState(false);

    // Independent success states
    const [planSuccess, setPlanSuccess] = useState<string | null>(null);
    const [configSuccess, setConfigSuccess] = useState<string | null>(null);
    const [businessSuccess, setBusinessSuccess] = useState<string | null>(null);

    // Independent error states
    const [planError, setPlanError] = useState<string | null>(null);
    const [configError, setConfigError] = useState<string | null>(null);
    const [businessError, setBusinessError] = useState<string | null>(null);

    // 2. Card 1 Form State (businesses)
    const [businessForm, setBusinessForm] = useState({
        name: '',
        ownerEmail: '',
        slug: '',
        status: 'active' as 'active' | 'inactive',
        firebaseLegacy: false
    });

    // 3. Card 2 Form State (clientPlans)
    const [planForm, setPlanForm] = useState({
        planId: '',
        name: '',
        isLifetime: false,
        expiryDate: format(new Date(), "yyyy-MM-dd'T'HH:mm"),
        startDate: format(new Date(), "yyyy-MM-dd'T'HH:mm"),
        status: 'active' as 'active' | 'expired' | 'warning',
        allowedPermissions: [] as string[],
        maxBranches: 1,
        devNumber: '+92 3054288892',
        businessType: 'restaurant',
        features: {
            cloudBackup: false,
            cloudBackupStorage: false,
            barcodePrinting: false,
            defaultProtocol: '',
            sqliteProtocolAllowed: true,
            sqliteServerProtocolAllowed: true,
            mongoProtocolAllowed: true,
            electronBridgeAllowed: true,
            printBridgeAllowed: true,
            lockProtocolMode: false,
            callerIdDetection: false
        }
    });

    // 4. Card 3 Form State (clientConfigs)
    const [configForm, setConfigForm] = useState({
        restaurantName: '',
        primaryColor: '#D4AF37',
        onlinePayment: false,
        loyaltyPoints: false,
        tableOrdering: false,
        advancedAnalytics: true,
        inventoryManagement: true,
        expenseTracking: true,
        advancedAccounting: true,
        marketplace: false,
        onlineOrders: true,
        orderTaker: true,
        kitchenDisplay: true,
        dispatchPanel: true,
        directPrinting: true,
        kitchenSections: true,
        speechSearch: true,
        menuGridMode: true,
        taxIntegration: false,
        promoSystems: true,
        vipProtocol: true,
        orderCutoff: true,
        localServer: true,
        scanCentricMode: false,
        barcodePrinting: false,
        defaultOrderStatus: 'pending'
    });

    // 5. Branch Plugins State
    const [branchesList, setBranchesList] = useState<any[]>([]);
    const [branchesLoading, setBranchesLoading] = useState(false);
    const [branchesError, setBranchesError] = useState<string | null>(null);
    const [branchesSuccess, setBranchesSuccess] = useState<string | null>(null);

    // 6. Manual Branch creation state
    const [showAddBranch, setShowAddBranch] = useState(false);
    const [newBranchForm, setNewBranchForm] = useState({
        id: '',
        name: 'Main Branch',
        phone: '+92 300 0000000',
        address: 'Main Branch Address'
    });

    // 7. Delete Tenant State
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [deleteConfirmInput, setDeleteConfirmInput] = useState('');
    const [deleteLoading, setDeleteLoading] = useState(false);
    const [deleteLogs, setDeleteLogs] = useState<string[]>([]);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [deleteSuccess, setDeleteSuccess] = useState<string | null>(null);



    // Pre-populate with auth business ID on load and trigger search
    useEffect(() => {
        if (authBusinessId && !inputBusinessId) {
            setInputBusinessId(authBusinessId);
            setSearchBusinessId(authBusinessId);
            executeSearch(authBusinessId);
        }
    }, [authBusinessId]);

    const executeSearch = async (targetId: string) => {
        const cleanId = targetId.trim().toLowerCase();
        if (!cleanId) return;

        setSearchLoading(true);

        // Reset success and errors
        setPlanSuccess(null); setPlanError(null);
        setConfigSuccess(null); setConfigError(null);
        setBusinessSuccess(null); setBusinessError(null);

        try {
            // A. Fetch Business Registry from businesses
            const businessSnap = await getDoc(doc(db, 'businesses', cleanId));
            if (businessSnap.exists()) {
                const bData = businessSnap.data() as any;
                setBusinessExists(true);
                setBusinessForm({
                    name: bData.name || '',
                    ownerEmail: bData.ownerEmail || '',
                    slug: bData.slug || '',
                    status: bData.status || 'active',
                    firebaseLegacy: bData.firebaseLegacy || false
                });
            } else {
                setBusinessExists(false);
                setBusinessForm({
                    name: '',
                    ownerEmail: '',
                    slug: cleanId.replace(/^biz_/, '').replace(/^biz-/, ''),
                    status: 'active',
                    firebaseLegacy: false
                });
            }

            // B. Fetch Plan from clientPlans
            const planQ = query(
                collection(db, 'clientPlans'),
                where('businessId', '==', cleanId),
                limit(1)
            );
            const planSnap = await getDocs(planQ);
            if (!planSnap.empty) {
                const planData = planSnap.docs[0].data() as any;
                setPlanDocId(planSnap.docs[0].id);
                setPlanForm({
                    planId: planData.planId || '',
                    name: planData.name || '',
                    isLifetime: planData.isLifetime || false,
                    expiryDate: planData.expiryDate ? format(planData.expiryDate.toDate(), "yyyy-MM-dd'T'HH:mm") : format(new Date(), "yyyy-MM-dd'T'HH:mm"),
                    startDate: planData.startDate ? format(planData.startDate.toDate(), "yyyy-MM-dd'T'HH:mm") : format(new Date(), "yyyy-MM-dd'T'HH:mm"),
                    status: planData.status || 'active',
                    allowedPermissions: planData.allowedPermissions || [],
                    maxBranches: planData.maxBranches || 1,
                    devNumber: planData.devNumber || '+92 300 0000000',
                    businessType: planData.businessType || 'restaurant',
                    features: {
                        cloudBackup: false,
                        cloudBackupStorage: false,
                        defaultProtocol: '',
                        sqliteProtocolAllowed: true,
                        sqliteServerProtocolAllowed: true,
                        mongoProtocolAllowed: true,
                        electronBridgeAllowed: true,
                        printBridgeAllowed: true,
                        lockProtocolMode: false,
                        callerIdDetection: false,
                        ...planData.features
                    }
                });
            } else {
                setPlanDocId(null);
                setPlanForm({
                    planId: '',
                    name: '',
                    isLifetime: false,
                    expiryDate: format(new Date(), "yyyy-MM-dd'T'HH:mm"),
                    startDate: format(new Date(), "yyyy-MM-dd'T'HH:mm"),
                    status: 'active',
                    allowedPermissions: [],
                    maxBranches: 1,
                    devNumber: '+92 300 0000000',
                    businessType: 'restaurant',
                    features: {
                        cloudBackup: false,
                        cloudBackupStorage: false,
                        barcodePrinting: false,
                        defaultProtocol: '',
                        sqliteProtocolAllowed: true,
                        sqliteServerProtocolAllowed: true,
                        mongoProtocolAllowed: true,
                        electronBridgeAllowed: true,
                        printBridgeAllowed: true,
                        lockProtocolMode: false,
                        callerIdDetection: false
                    }
                });
            }

            // Fetch restaurantSettings defaultOrderStatus
            const restQ = query(
                collection(db, 'restaurantSettings'),
                where('businessId', '==', cleanId),
                limit(1)
            );
            const restSnap = await getDocs(restQ);
            let defaultStatus = 'pending';
            if (!restSnap.empty) {
                setRestDocId(restSnap.docs[0].id);
                defaultStatus = restSnap.docs[0].data().defaultOrderStatus || 'pending';
            } else {
                setRestDocId(null);
            }

            // C. Fetch Configuration from clientConfigs
            const configQ = query(
                collection(db, 'clientConfigs'),
                where('businessId', '==', cleanId),
                limit(1)
            );
            const configSnap = await getDocs(configQ);
            if (!configSnap.empty) {
                const configData = configSnap.docs[0].data() as any;
                setConfigDocId(configSnap.docs[0].id);
                setConfigForm({
                    restaurantName: configData.branding?.restaurantName || '',
                    primaryColor: configData.branding?.primaryColor || '#D4AF37',
                    onlinePayment: configData.features?.onlinePayment || false,
                    loyaltyPoints: configData.features?.loyaltyPoints || false,
                    tableOrdering: configData.features?.tableOrdering || false,
                    advancedAnalytics: configData.features?.advancedAnalytics ?? true,
                    inventoryManagement: configData.features?.inventoryManagement ?? true,
                    expenseTracking: configData.features?.expenseTracking ?? true,
                    advancedAccounting: configData.features?.advancedAccounting ?? true,
                    marketplace: configData.features?.marketplace || false,
                    onlineOrders: configData.features?.onlineOrders ?? true,
                    orderTaker: configData.features?.orderTaker ?? true,
                    kitchenDisplay: configData.features?.kitchenDisplay ?? true,
                    dispatchPanel: configData.features?.dispatchPanel ?? true,
                    directPrinting: configData.features?.directPrinting ?? true,
                    kitchenSections: configData.features?.kitchenSections ?? true,
                    speechSearch: configData.features?.speechSearch ?? true,
                    menuGridMode: configData.features?.menuGridMode ?? true,
                    taxIntegration: configData.features?.taxIntegration ?? false,
                    promoSystems: configData.features?.promoSystems ?? true,
                    vipProtocol: configData.features?.vipProtocol ?? true,
                    orderCutoff: configData.features?.orderCutoff ?? true,
                    localServer: configData.features?.localServer ?? true,
                    scanCentricMode: configData.features?.scanCentricMode || false,
                    barcodePrinting: configData.features?.barcodePrinting || false,
                    defaultOrderStatus: defaultStatus
                });
            } else {
                setConfigDocId(null);
                setConfigForm({
                    restaurantName: '',
                    primaryColor: '#D4AF37',
                    onlinePayment: false,
                    loyaltyPoints: false,
                    tableOrdering: false,
                    advancedAnalytics: true,
                    inventoryManagement: true,
                    expenseTracking: true,
                    advancedAccounting: true,
                    marketplace: false,
                    onlineOrders: true,
                    orderTaker: true,
                    kitchenDisplay: true,
                    dispatchPanel: true,
                    directPrinting: true,
                    kitchenSections: true,
                    speechSearch: true,
                    menuGridMode: true,
                    taxIntegration: false,
                    promoSystems: true,
                    vipProtocol: true,
                    orderCutoff: true,
                    localServer: true,
                    scanCentricMode: false,
                    barcodePrinting: false,
                    defaultOrderStatus: defaultStatus
                });
            }

            // D. Fetch branches for this business ID to configure plugins
            setBranchesLoading(true);
            setBranchesError(null);
            setBranchesSuccess(null);
            try {
                const branchQ = query(collection(db, 'branches'), where('businessId', '==', cleanId));
                const branchSnap = await getDocs(branchQ);
                let list = branchSnap.docs.map(doc => ({
                    id: doc.id,
                    name: doc.data().name || 'Unnamed Branch',
                    address: doc.data().address || '',
                    phone: doc.data().phone || '',
                    features: doc.data().features || {}
                }));

                // Fallback: If empty, fetch all and filter in memory (safeguard for indexes or older data)
                if (list.length === 0) {
                    const allBranchSnap = await getDocs(collection(db, 'branches'));
                    list = allBranchSnap.docs
                        .map(doc => ({ id: doc.id, ...doc.data() as any }))
                        .filter(b => b.businessId === cleanId)
                        .map(b => ({
                            id: b.id,
                            name: b.name || 'Unnamed Branch',
                            address: b.address || '',
                            phone: b.phone || '',
                            features: b.features || {}
                        }));
                }

                setBranchesList(list);
                setNewBranchForm({
                    id: `${cleanId}_main`,
                    name: 'Main Branch',
                    phone: '+92 300 0000000',
                    address: 'Main Branch Address'
                });
            } catch (branchErr: any) {
                console.error("Error loading branches for config manager:", branchErr);
                setBranchesError("Failed to load branches list: " + branchErr.message);
            } finally {
                setBranchesLoading(false);
            }
        } catch (err: any) {
            setPlanError('Error fetching tenant details: ' + err.message);
        } finally {
            setSearchLoading(false);
        }
    };

    const handleSearchSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const targetId = inputBusinessId.trim().toLowerCase();
        if (targetId) {
            setSearchBusinessId(targetId);
            executeSearch(targetId);
        }
    };

    // Save Card 1: Business Registry (businesses)
    const handleSaveBusiness = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!searchBusinessId) {
            setBusinessError('Business Unique ID is required.');
            return;
        }
        setBusinessLoading(true);
        setBusinessError(null);
        setBusinessSuccess(null);

        try {
            const businessData = {
                name: businessForm.name,
                ownerEmail: businessForm.ownerEmail,
                slug: businessForm.slug,
                status: businessForm.status,
                firebaseLegacy: businessForm.firebaseLegacy,
                updatedAt: serverTimestamp()
            };

            await setDoc(doc(db, 'businesses', searchBusinessId), {
                ...businessData,
                createdAt: serverTimestamp()
            }, { merge: true });

            setBusinessExists(true);
            setBusinessSuccess('Business registry saved successfully!');
        } catch (err: any) {
            setBusinessError('Failed to save business registry: ' + err.message);
        } finally {
            setBusinessLoading(false);
        }
    };

    // Save Card 2: Subscription Plan (clientPlans)
    const handleSavePlan = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!searchBusinessId) {
            setPlanError('Business Unique ID is required.');
            return;
        }
        setPlanLoading(true);
        setPlanError(null);
        setPlanSuccess(null);

        try {
            const planData = {
                businessId: searchBusinessId,
                planId: planForm.planId,
                name: planForm.name,
                isLifetime: planForm.isLifetime,
                expiryDate: Timestamp.fromDate(new Date(planForm.expiryDate)),
                startDate: Timestamp.fromDate(new Date(planForm.startDate)),
                status: planForm.status,
                allowedPermissions: planForm.allowedPermissions,
                maxBranches: planForm.maxBranches,
                devNumber: planForm.devNumber,
                businessType: planForm.businessType,
                features: planForm.features,
                updatedAt: serverTimestamp(),
                updatedBy: 'DevConsole'
            };

            if (planDocId) {
                await setDoc(doc(db, 'clientPlans', planDocId), planData, { merge: true });
            } else {
                const newDocRef = await addDoc(collection(db, 'clientPlans'), {
                    ...planData,
                    createdAt: serverTimestamp()
                });
                setPlanDocId(newDocRef.id);
            }

            setPlanSuccess('Subscription plan updated successfully!');
        } catch (err: any) {
            setPlanError('Failed to save subscription plan: ' + err.message);
        } finally {
            setPlanLoading(false);
        }
    };

    // Save Card 3: Client Config (clientConfigs)
    const handleSaveConfig = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!searchBusinessId) {
            setConfigError('Business Unique ID is required.');
            return;
        }
        setConfigLoading(true);
        setConfigError(null);
        setConfigSuccess(null);

        try {
            const configData = {
                businessId: searchBusinessId,
                branding: {
                    restaurantName: configForm.restaurantName,
                    primaryColor: configForm.primaryColor
                },
                features: {
                    onlinePayment: configForm.onlinePayment,
                    loyaltyPoints: configForm.loyaltyPoints,
                    tableOrdering: configForm.tableOrdering,
                    advancedAnalytics: configForm.advancedAnalytics,
                    inventoryManagement: configForm.inventoryManagement,
                    expenseTracking: configForm.expenseTracking,
                    advancedAccounting: configForm.advancedAccounting,
                    marketplace: configForm.marketplace,
                    onlineOrders: configForm.onlineOrders,
                    orderTaker: configForm.orderTaker,
                    kitchenDisplay: configForm.kitchenDisplay,
                    dispatchPanel: configForm.dispatchPanel,
                    directPrinting: configForm.directPrinting,
                    kitchenSections: configForm.kitchenSections,
                    speechSearch: configForm.speechSearch,
                    menuGridMode: configForm.menuGridMode,
                    taxIntegration: configForm.taxIntegration,
                    promoSystems: configForm.promoSystems,
                    vipProtocol: configForm.vipProtocol,
                    orderCutoff: configForm.orderCutoff,
                    localServer: configForm.localServer,
                    scanCentricMode: configForm.scanCentricMode,
                    barcodePrinting: configForm.barcodePrinting
                },
                updatedAt: serverTimestamp()
            };

            if (configDocId) {
                await setDoc(doc(db, 'clientConfigs', configDocId), configData, { merge: true });
            } else {
                const newDocRef = await addDoc(collection(db, 'clientConfigs'), {
                    ...configData,
                    createdAt: serverTimestamp()
                });
                setConfigDocId(newDocRef.id);
            }

            // F. Save restaurantSettings defaultOrderStatus
            const restSettingsData = {
                defaultOrderStatus: configForm.defaultOrderStatus || 'pending',
                updatedAt: serverTimestamp()
            };

            if (restDocId) {
                await setDoc(doc(db, 'restaurantSettings', restDocId), restSettingsData, { merge: true });
            } else {
                const newRestRef = await addDoc(collection(db, 'restaurantSettings'), {
                    ...restSettingsData,
                    businessId: searchBusinessId,
                    restaurantName: configForm.restaurantName,
                    isOpen: true,
                    createdAt: serverTimestamp()
                });
                setRestDocId(newRestRef.id);
            }

            setConfigSuccess('Client configurations updated successfully!');
        } catch (err: any) {
            setConfigError('Failed to save client configs: ' + err.message);
        } finally {
            setConfigLoading(false);
        }
    };

    const handleToggleBranchFeature = (branchId: string, featureKey: string) => {
        setBranchesList(prev => prev.map(b => {
            if (b.id !== branchId) return b;
            return {
                ...b,
                features: {
                    ...b.features,
                    [featureKey]: !b.features[featureKey]
                }
            };
        }));
    };

    const handleBranchFieldChange = (branchId: string, field: 'name' | 'phone' | 'address', value: string) => {
        setBranchesList(prev => prev.map(b => {
            if (b.id !== branchId) return b;
            return {
                ...b,
                [field]: value
            };
        }));
    };

    const handleSaveBranchData = async (branchId: string, name: string, phone: string, address: string, features: Record<string, boolean>) => {
        setBranchesError(null);
        setBranchesSuccess(null);
        try {
            const branchRef = doc(db, 'branches', branchId);
            await setDoc(branchRef, { 
                name,
                phone,
                address,
                features,
                updatedAt: serverTimestamp()
            }, { merge: true });
            setBranchesSuccess(`Branch '${name}' details saved successfully!`);
            setTimeout(() => setBranchesSuccess(null), 3000);
        } catch (err: any) {
            console.error("Failed to save branch details:", err);
            setBranchesError(`Failed to save branch details: ${err.message}`);
        }
    };

    const handleCreateBranchDirect = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!searchBusinessId) {
            setBranchesError('Business ID is required.');
            return;
        }

        const cleanBranchId = newBranchForm.id.trim().toLowerCase();
        const cleanName = newBranchForm.name.trim();
        const cleanPhone = newBranchForm.phone.trim();
        const cleanAddress = newBranchForm.address.trim();

        if (!cleanBranchId) {
            setBranchesError('Branch ID is required.');
            return;
        }
        if (!cleanName) {
            setBranchesError('Branch Name is required.');
            return;
        }

        setBranchesLoading(true);
        setBranchesError(null);
        setBranchesSuccess(null);

        try {
            // Check duplicate
            const branchSnap = await getDoc(doc(db, 'branches', cleanBranchId));
            if (branchSnap.exists()) {
                throw new Error(`Branch with ID '${cleanBranchId}' already exists!`);
            }

            const branchRef = doc(db, 'branches', cleanBranchId);
            await setDoc(branchRef, {
                id: cleanBranchId,
                businessId: searchBusinessId,
                name: cleanName,
                phone: cleanPhone,
                address: cleanAddress,
                status: 'active',
                isActive: true,
                isOpen: true,
                showInCustomerApp: true,
                features: {
                    receiptQrPayment: false
                },
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            });

            setBranchesSuccess(`Branch '${cleanName}' created successfully!`);
            setShowAddBranch(false);
            executeSearch(searchBusinessId);
        } catch (err: any) {
            console.error("Failed to create branch:", err);
            setBranchesError(`Failed to create branch: ${err.message}`);
        } finally {
            setBranchesLoading(false);
        }
    };

    const togglePermission = (perm: string) => {
        setPlanForm(prev => ({
            ...prev,
            allowedPermissions: prev.allowedPermissions.includes(perm)
                ? prev.allowedPermissions.filter(p => p !== perm)
                : [...prev.allowedPermissions, perm]
        }));
    };

    const selectAllPermissions = () => {
        setPlanForm(prev => ({ ...prev, allowedPermissions: [...AVAILABLE_PERMISSIONS] }));
    };

    const deselectAllPermissions = () => {
        setPlanForm(prev => ({ ...prev, allowedPermissions: [] }));
    };

    const logStep = (message: string) => {
        setCreationLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${message}`]);
    };

    const logDeleteStep = (message: string) => {
        setDeleteLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${message}`]);
    };

    // Collections that store tenant data keyed by businessId field
    const TENANT_COLLECTIONS = [
        'clientPlans',
        'clientConfigs',
        'branches',
        'restaurantSettings',
        'receiptSettings',
        'securityConfigs'
    ] as const;

    const handleDeleteTenant = async () => {
        if (!searchBusinessId) return;
        if (deleteConfirmInput !== searchBusinessId) return;

        setDeleteLoading(true);
        setDeleteError(null);
        setDeleteSuccess(null);
        setDeleteLogs([]);
        setShowDeleteConfirm(false);

        try {
            let totalDeleted = 0;

            // 1. Delete the business registry document
            logDeleteStep(`Checking businesses/${searchBusinessId}...`);
            const bizSnap = await getDoc(doc(db, 'businesses', searchBusinessId));
            if (bizSnap.exists()) {
                await deleteDoc(doc(db, 'businesses', searchBusinessId));
                totalDeleted++;
                logDeleteStep(`Deleted businesses/${searchBusinessId}`);
            } else {
                logDeleteStep(`businesses/${searchBusinessId} not found, skipping.`);
            }

            // 2. Delete all admin profiles tied to this businessId
            logDeleteStep(`Querying admins with businessId == ${searchBusinessId}...`);
            const adminsQ = query(collection(db, 'admins'), where('businessId', '==', searchBusinessId));
            const adminsSnap = await getDocs(adminsQ);
            if (!adminsSnap.empty) {
                const adminBatch = writeBatch(db);
                adminsSnap.docs.forEach(d => {
                    adminBatch.delete(d.ref);
                    totalDeleted++;
                });
                await adminBatch.commit();
                logDeleteStep(`Deleted ${adminsSnap.size} admin document(s).`);
            } else {
                logDeleteStep(`No admin documents found for this tenant.`);
            }

            // 3. Delete all docs from each tenant collection
            for (const colName of TENANT_COLLECTIONS) {
                logDeleteStep(`Querying ${colName} with businessId == ${searchBusinessId}...`);
                const q = query(collection(db, colName), where('businessId', '==', searchBusinessId));
                const snap = await getDocs(q);

                if (!snap.empty) {
                    // Firestore batches have a 500-op limit, chunk if needed
                    const chunks: typeof snap.docs[] = [];
                    for (let i = 0; i < snap.docs.length; i += 450) {
                        chunks.push(snap.docs.slice(i, i + 450));
                    }

                    for (const chunk of chunks) {
                        const batch = writeBatch(db);
                        chunk.forEach(d => {
                            batch.delete(d.ref);
                            totalDeleted++;
                        });
                        await batch.commit();
                    }
                    logDeleteStep(`Deleted ${snap.size} document(s) from ${colName}.`);
                } else {
                    logDeleteStep(`No documents found in ${colName}.`);
                }
            }

            logDeleteStep(`Tenant deletion complete. ${totalDeleted} total document(s) removed.`);
            setDeleteSuccess(`Tenant '${searchBusinessId}' has been fully deleted. ${totalDeleted} documents removed across all collections.`);

            // Reset the manage tab form state
            setBusinessExists(false);
            setPlanDocId(null);
            setConfigDocId(null);
            setBranchesList([]);
        } catch (err: any) {
            console.error('Tenant deletion failed:', err);
            logDeleteStep(`ERROR: ${err.message}`);
            setDeleteError(err.message || 'Failed to delete tenant data.');
        } finally {
            setDeleteLoading(false);
            setDeleteConfirmInput('');
        }
    };

    const handleCreateClient = async (e: React.FormEvent) => {
        e.preventDefault();
        setCreateLoading(true);
        setCreateError(null);
        setCreateSuccess(null);
        setCreationLogs([]);

        const { businessId, name, ownerEmail, ownerPassword, slug, primaryColor, planType, defaultProtocol, branchName, branchAddress, branchPhone } = createForm;

        const cleanBizId = businessId.trim().toLowerCase();
        const cleanEmail = ownerEmail.trim().toLowerCase();
        const cleanSlug = slug.trim().toLowerCase();

        if (!branchName.trim()) {
            setCreateError("Branch Name is required.");
            setCreateLoading(false);
            return;
        }

        if (!branchPhone.trim()) {
            setCreateError("Branch Phone Number is required.");
            setCreateLoading(false);
            return;
        }

        if (!branchAddress.trim()) {
            setCreateError("Branch Address is required.");
            setCreateLoading(false);
            return;
        }

        if (!cleanBizId.startsWith('biz_') && !cleanBizId.startsWith('biz-')) {
            setCreateError("Business Unique ID must start with 'biz_' or 'biz-' (e.g. biz_flowsaas)");
            setCreateLoading(false);
            return;
        }

        if (ownerPassword.length < 6) {
            setCreateError("Owner password must be at least 6 characters long.");
            setCreateLoading(false);
            return;
        }

        try {
            logStep(`Checking if Business ID '${cleanBizId}' already exists...`);
            const bizSnap = await getDoc(doc(db, 'businesses', cleanBizId));
            if (bizSnap.exists()) {
                throw new Error(`Business ID '${cleanBizId}' already exists in registry!`);
            }

            logStep(`Checking if user '${cleanEmail}' already exists...`);
            const adminSnap = await getDoc(doc(db, 'admins', cleanEmail));
            if (adminSnap.exists()) {
                throw new Error(`Admin profile with email '${cleanEmail}' already exists!`);
            }

            // 1. Create auth user in Firebase
            logStep(`Creating login user in Firebase Authentication...`);
            const tempApp = initializeApp(firebaseConfig, `temp-app-${Date.now()}`);
            const tempAuth = getAuth(tempApp);
            const userCredential = await createUserWithEmailAndPassword(tempAuth, cleanEmail, ownerPassword);
            const uid = userCredential.user.uid;
            logStep(`Authentication user successfully created. UID: ${uid}`);
            
            logStep(`Signing out from temporary App instance...`);
            await signOut(tempAuth);
            await deleteApp(tempApp);

            // 2. Prepare atomic write operations
            logStep(`Building Firestore configuration documents...`);
            const batch = writeBatch(db);

            // A. Businesses Registry
            logStep(`Queuing businesses registry document...`);
            const bizRef = doc(db, 'businesses', cleanBizId);
            batch.set(bizRef, {
                name: name,
                ownerEmail: cleanEmail,
                slug: cleanSlug,
                status: 'active',
                firebaseLegacy: false,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            });

            // B. Admins Registry (Superadmin Profile)
            logStep(`Queuing admin profile document...`);
            const adminRef = doc(db, 'admins', cleanEmail);
            batch.set(adminRef, {
                displayName: name,
                email: cleanEmail,
                role: 'superadmin',
                businessId: cleanBizId,
                permissions: AVAILABLE_PERMISSIONS,
                branchAccess: ['all'],
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
                isDeveloper: false,
                firebaseLegacy: false
            });

            // C. Subscription Plan (clientPlans)
            logStep(`Queuing subscription plan settings...`);
            const planRef = doc(collection(db, 'clientPlans'));
            const startDate = new Date();
            const expiryDate = new Date();
            expiryDate.setDate(expiryDate.getDate() + 365); // 1 Year default
            
            batch.set(planRef, {
                businessId: cleanBizId,
                planId: planType === 'premium' ? 'enterprise-gold' : planType === 'standard' ? 'standard-monthly' : 'basic-monthly',
                name: planType === 'premium' ? 'Premium Plan' : planType === 'standard' ? 'Standard Plan' : 'Basic Plan',
                isLifetime: false,
                startDate: Timestamp.fromDate(startDate),
                expiryDate: Timestamp.fromDate(expiryDate),
                status: 'active',
                maxBranches: planType === 'premium' ? 10 : planType === 'standard' ? 3 : 1,
                allowedPermissions: AVAILABLE_PERMISSIONS,
                devNumber: '+92 300 0000000',
                businessType: createForm.businessType || 'restaurant',
                features: {
                    cloudBackup: planType === 'premium' ? true : false,
                    cloudBackupStorage: planType === 'premium' ? true : false,
                    defaultProtocol: defaultProtocol || null,
                    callerIdDetection: planType === 'premium' ? true : false
                },
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
                updatedBy: 'DevConsole'
            });

            // D. Client configurations (clientConfigs)
            logStep(`Queuing branding & feature configurations...`);
            const configRef = doc(collection(db, 'clientConfigs'));
            batch.set(configRef, {
                businessId: cleanBizId,
                branding: {
                    restaurantName: name,
                    primaryColor: primaryColor
                },
                features: {
                    onlinePayment: false,
                    loyaltyPoints: true,
                    tableOrdering: false,
                    advancedAnalytics: planType !== 'basic',
                    inventoryManagement: true,
                    expenseTracking: true,
                    advancedAccounting: planType === 'premium',
                    marketplace: false,
                    onlineOrders: true,
                    orderTaker: true,
                    kitchenDisplay: true,
                    dispatchPanel: true,
                    directPrinting: true,
                    kitchenSections: true,
                    speechSearch: true,
                    menuGridMode: true,
                    taxIntegration: false,
                    promoSystems: true,
                    vipProtocol: true,
                    orderCutoff: true,
                    localServer: true,
                    scanCentricMode: false
                },
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            });

            // E. Default Main Branch
            logStep(`Queuing main branch registry...`);
            const branchRef = doc(db, 'branches', `${cleanBizId}_main`);
            batch.set(branchRef, {
                id: `${cleanBizId}_main`,
                businessId: cleanBizId,
                name: branchName,
                address: branchAddress,
                phone: branchPhone,
                status: 'active',
                isActive: true,
                isOpen: true,
                showInCustomerApp: true,
                features: {
                    receiptQrPayment: false
                },
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            });

            // F. Restaurant Settings
            logStep(`Queuing default restaurant settings...`);
            const restRef = doc(collection(db, 'restaurantSettings'));
            batch.set(restRef, {
                businessId: cleanBizId,
                restaurantName: name,
                address: branchAddress,
                phone: branchPhone,
                taxEnabled: false,
                taxPercentage: 0,
                packagingCharges: 0,
                deliveryCharges: 0,
                freeDeliveryMinOrder: 0,
                minimumOrderAmount: 0,
                businessDate: new Date().toISOString().split('T')[0],
                maintenancePin: '0000',
                isOpen: true,
                defaultOrderStatus: createForm.defaultOrderStatus || 'pending',
                orderVerification: {
                    staff: false,
                    customer: false
                },
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            });

            // G. Receipt Settings
            logStep(`Queuing receipt template settings...`);
            const rcRef = doc(collection(db, 'receiptSettings'));
            batch.set(rcRef, {
                businessId: cleanBizId,
                header: name,
                footer: 'Thank you for dining with us!',
                showLogo: false,
                printerType: 'esc-pos',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            });

            // H. Security configs
            logStep(`Queuing supervisor lock rules...`);
            const scRef = doc(collection(db, 'securityConfigs'));
            batch.set(scRef, {
                businessId: cleanBizId,
                voidRequireAdmin: true,
                discountRequireAdmin: true,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            });

            // Commit Batch
            logStep(`Executing Firestore batch transaction (8 documents)...`);
            await batch.commit();
            logStep(`All documents saved successfully!`);

            setCreateSuccess(`Client '${name}' has been initialized successfully. They can now log in with their email and password!`);
            setCreateForm({
                businessId: '',
                name: '',
                ownerEmail: '',
                ownerPassword: '',
                slug: '',
                primaryColor: '#D4AF37',
                planType: 'premium',
                defaultProtocol: '',
                branchName: 'Main Branch',
                branchAddress: 'Main Branch Address',
                branchPhone: '+92 300 0000000',
                businessType: 'restaurant',
                defaultOrderStatus: 'pending'
            });
        } catch (err: any) {
            console.error("Client registration error:", err);
            logStep(`ERROR: ${err.message}`);
            setCreateError(err.message || "Failed to initialize new client.");
        } finally {
            setCreateLoading(false);
        }
    };

    return (
        <div className="max-w-7xl mx-auto p-4 md:p-6 lg:p-8 animate-in fade-in duration-500">
            {/* Main Header */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4 pb-4 border-b border-b-border-subtle">
                <div className="flex items-center gap-3">
                    <div className="size-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shadow-sm">
                        <Terminal size={20} />
                    </div>
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-base font-black text-text-main tracking-tight uppercase leading-none">Developer Dashboard</h1>
                            <span className="px-1.5 py-0.5 rounded bg-text-main/5 border border-text-main/10 text-[9px] font-black text-text-muted uppercase tracking-tighter">Multi-Tenant Console</span>
                        </div>
                        <p className="text-[10px] text-text-muted font-bold mt-1 uppercase tracking-tight opacity-60">Initialize & edit tenant plans & configs separately</p>
                    </div>
                </div>

                {activeTab === 'manage' && (
                    <form onSubmit={handleSearchSubmit} className="flex items-center gap-3 w-full sm:w-auto">
                        {/* Target Business ID Search Box */}
                        <div className="flex-1 sm:w-64 relative">
                            <label className="absolute -top-1.5 left-2 px-1 text-[8px] font-black uppercase bg-surface text-primary tracking-widest leading-none">Target Tenant (Business ID)</label>
                            <input
                                type="text"
                                required
                                value={inputBusinessId}
                                onChange={e => setInputBusinessId(e.target.value.toLowerCase())}
                                className="w-full h-10 pl-3 pr-10 bg-surface-light border border-border-subtle rounded-xl text-xs font-black text-primary focus:border-primary/50 outline-none transition-all placeholder:text-text-muted/20"
                                placeholder="e.g. biz_hafizsons"
                            />
                            <button
                                type="submit"
                                className="absolute right-2 top-2 p-1 text-text-muted hover:text-primary transition-colors cursor-pointer"
                            >
                                <Search size={16} />
                            </button>
                        </div>

                        <div className="hidden md:flex items-center gap-2 px-2 py-1 rounded bg-text-main/[0.02] border border-text-main/5">
                            <Activity size={10} className={`${searchLoading ? 'text-primary animate-spin' : 'text-green-500 animate-pulse'}`} />
                            <span className="text-[9px] font-black text-text-muted uppercase tracking-tighter">{searchLoading ? 'Syncing...' : 'Ready'}</span>
                        </div>
                    </form>
                )}
            </div>

            {/* Tab Selection */}
            <div className="flex gap-4 mb-8 border-b border-b-border-subtle/30 pb-px">
                <button
                    onClick={() => setActiveTab('manage')}
                    className={`pb-3 px-2 text-[10px] font-black uppercase tracking-wider border-b-2 transition-all cursor-pointer ${activeTab === 'manage' ? 'border-primary text-primary' : 'border-transparent text-text-muted hover:text-text-main'}`}
                >
                    Manage Existing Tenants
                </button>
                <button
                    onClick={() => setActiveTab('create')}
                    className={`pb-3 px-2 text-[10px] font-black uppercase tracking-wider border-b-2 transition-all cursor-pointer ${activeTab === 'create' ? 'border-primary text-primary' : 'border-transparent text-text-muted hover:text-text-main'}`}
                >
                    Register New Tenant
                </button>
            </div>

            {activeTab === 'manage' && (
                <>
                    {/* Error and Success Notifications Global */}
                    {searchLoading && (
                        <div className="p-4 rounded-2xl bg-primary/10 border border-primary/20 text-primary text-xs font-bold flex items-center justify-center gap-3 mb-6 animate-pulse">
                            <RefreshCw size={16} className="animate-spin" /> Fetching tenant configuration from Firestore...
                        </div>
                    )}

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">

                {/* CARD 1: Business Registry (businesses) */}
                <form onSubmit={handleSaveBusiness} className="bg-surface border border-border-subtle rounded-3xl p-5 md:p-6 space-y-6 shadow-xl flex flex-col justify-between min-h-[420px]">
                    <div className="space-y-6">
                        <div className="flex items-center justify-between pb-3 border-b border-text-main/5">
                            <div className="flex items-center gap-3">
                                <Building size={18} className="text-indigo-400" />
                                <div>
                                    <h3 className="text-xs font-black text-text-main uppercase tracking-wider">1. Business Registry (`businesses`)</h3>
                                    <span className="text-[8px] text-text-muted font-bold uppercase tracking-widest">
                                        {businessExists ? `Document Found: businesses/${searchBusinessId}` : 'Document Not Registered'}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {businessSuccess && (
                            <div className="p-3 rounded-xl bg-green-500/10 border border-green-500/20 text-green-500 text-xs font-bold flex items-center gap-2">
                                <CheckCircle2 size={14} /> {businessSuccess}
                            </div>
                        )}
                        {businessError && (
                            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-bold flex items-center gap-2">
                                <AlertCircle size={14} /> {businessError}
                            </div>
                        )}

                        {!businessExists && searchBusinessId && (
                            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-500 text-[10px] font-bold uppercase flex items-center gap-2">
                                <AlertCircle size={14} /> Warning: Business registry document does not exist yet. Please fill fields below and save to create registry.
                            </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Business Display Name</label>
                                <input
                                    type="text"
                                    required
                                    value={businessForm.name}
                                    onChange={e => setBusinessForm({ ...businessForm, name: e.target.value })}
                                    className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all"
                                    placeholder="e.g. Hafiz Sons"
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Owner Email</label>
                                <input
                                    type="email"
                                    required
                                    value={businessForm.ownerEmail}
                                    onChange={e => setBusinessForm({ ...businessForm, ownerEmail: e.target.value })}
                                    className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all"
                                    placeholder="owner@domain.com"
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Slug</label>
                                <input
                                    type="text"
                                    required
                                    value={businessForm.slug}
                                    onChange={e => setBusinessForm({ ...businessForm, slug: e.target.value.toLowerCase().replace(/\s+/g, '') })}
                                    className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all"
                                    placeholder="e.g. hafizsons"
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Status</label>
                                <select
                                    value={businessForm.status}
                                    onChange={e => setBusinessForm({ ...businessForm, status: e.target.value as any })}
                                    className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all cursor-pointer"
                                >
                                    <option value="active">Active</option>
                                    <option value="inactive">Inactive</option>
                                </select>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={() => setBusinessForm(prev => ({ ...prev, firebaseLegacy: !prev.firebaseLegacy }))}
                            className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border transition-all cursor-pointer ${businessForm.firebaseLegacy ? 'bg-primary/10 border-primary/30 text-primary' : 'bg-transparent border-border-subtle text-text-muted'}`}
                        >
                            <div className="flex items-center gap-3">
                                <Building size={16} />
                                <div className="text-left">
                                    <p className="text-[9px] font-black uppercase tracking-widest">Firebase Legacy Mode</p>
                                    <p className="text-[7px] font-medium opacity-50 uppercase">Use old database structure layout</p>
                                </div>
                            </div>
                            <ToggleRight size={18} className={businessForm.firebaseLegacy ? 'text-primary' : 'opacity-10'} />
                        </button>
                    </div>

                    <div className="pt-4 flex items-center justify-end border-t border-border-subtle mt-6">
                        <button
                            type="submit"
                            disabled={businessLoading || !searchBusinessId}
                            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-primary text-black font-black uppercase text-[10px] tracking-widest hover:scale-105 active:scale-95 transition-all shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {businessLoading ? <RefreshCw size={12} className="animate-spin" /> : <Save size={12} />}
                            {businessExists ? 'Update Business' : 'Create Business'}
                        </button>
                    </div>
                </form>

                {/* CARD 2: Subscription Plan Manager (clientPlans) */}
                <form onSubmit={handleSavePlan} className="bg-surface border border-border-subtle rounded-3xl p-5 md:p-6 space-y-6 shadow-xl flex flex-col justify-between min-h-[420px]">
                    <div className="space-y-6">
                        <div className="flex items-center justify-between pb-3 border-b border-text-main/5">
                            <div className="flex items-center gap-3">
                                <Settings2 size={18} className="text-primary animate-pulse" />
                                <div>
                                    <h3 className="text-xs font-black text-text-main uppercase tracking-wider">2. Subscription Plan (`clientPlans`)</h3>
                                    <span className="text-[8px] text-text-muted font-bold uppercase tracking-widest">{planDocId ? `Document Found: ${planDocId}` : 'Document Not Initialized'}</span>
                                </div>
                            </div>
                        </div>

                        {planSuccess && (
                            <div className="p-3 rounded-xl bg-green-500/10 border border-green-500/20 text-green-500 text-xs font-bold flex items-center gap-2">
                                <CheckCircle2 size={14} /> {planSuccess}
                            </div>
                        )}
                        {planError && (
                            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-bold flex items-center gap-2">
                                <AlertCircle size={14} /> {planError}
                            </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Plan Unique ID</label>
                                <input
                                    type="text"
                                    required
                                    value={planForm.planId}
                                    onChange={e => setPlanForm({ ...planForm, planId: e.target.value })}
                                    className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all placeholder:text-text-muted/10"
                                    placeholder="e.g. enterprise-gold"
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Display Alias</label>
                                <input
                                    type="text"
                                    required
                                    value={planForm.name}
                                    onChange={e => setPlanForm({ ...planForm, name: e.target.value })}
                                    className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all placeholder:text-text-muted/10"
                                    placeholder="e.g. Premium Plan"
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Max Allowed Branches</label>
                                <input
                                    type="number"
                                    min={1}
                                    required
                                    value={planForm.maxBranches}
                                    onChange={e => setPlanForm({ ...planForm, maxBranches: parseInt(e.target.value) || 1 })}
                                    className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all"
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-primary/70 tracking-widest">Developer WA Support</label>
                                <input
                                    type="text"
                                    required
                                    value={planForm.devNumber}
                                    onChange={e => setPlanForm({ ...planForm, devNumber: e.target.value })}
                                    className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all"
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Business Type</label>
                                <select
                                    value={planForm.businessType}
                                    onChange={e => setPlanForm({ ...planForm, businessType: e.target.value })}
                                    className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all cursor-pointer"
                                >
                                    <option value="restaurant">Restaurant</option>
                                    <option value="mart">Mart</option>
                                    <option value="pharmacy">Pharmacy</option>
                                    <option value="retail">Retail</option>
                                    <option value="other">Other</option>
                                </select>
                            </div>

                            <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-green-500/70 tracking-widest">Activation Start Date</label>
                                <input
                                    type="datetime-local"
                                    required
                                    value={planForm.startDate}
                                    onChange={e => setPlanForm({ ...planForm, startDate: e.target.value })}
                                    className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all"
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-red-500/70 tracking-widest">Termination Expiry Date</label>
                                <input
                                    type="datetime-local"
                                    required={!planForm.isLifetime}
                                    disabled={planForm.isLifetime}
                                    value={planForm.expiryDate}
                                    onChange={e => setPlanForm({ ...planForm, expiryDate: e.target.value })}
                                    className={`w-full h-11 px-4 border rounded-xl text-xs font-semibold transition-all ${planForm.isLifetime ? 'bg-text-main/5 border-text-main/5 text-text-muted/30 cursor-not-allowed' : 'bg-surface-light border-border-subtle text-text-main focus:border-red-500/50'}`}
                                />
                            </div>
                        </div>

                        {/* Plan Toggle controls */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <button
                                type="button"
                                onClick={() => setPlanForm({ ...planForm, isLifetime: !planForm.isLifetime })}
                                className={`flex items-center justify-between px-4 py-3 rounded-xl border transition-all cursor-pointer active:scale-98 ${planForm.isLifetime ? 'bg-primary/10 border-primary/30 text-primary shadow-sm' : 'bg-transparent border-border-subtle text-text-muted hover:border-text-main/20'}`}
                            >
                                <div className="flex items-center gap-3">
                                    <Infinity size={16} />
                                    <div className="text-left">
                                        <p className="text-[9px] font-black uppercase tracking-widest">Lifetime Override</p>
                                        <p className="text-[7px] font-medium opacity-50 uppercase">Bypass expiration system</p>
                                    </div>
                                </div>
                                <ToggleRight size={18} className={planForm.isLifetime ? 'text-primary' : 'opacity-10'} />
                            </button>

                            <div className="flex items-center justify-between px-4 py-3 bg-surface-light/30 border border-border-subtle rounded-xl group focus-within:border-primary/40 transition-all">
                                <div className="flex items-center gap-3">
                                    <Activity size={16} className="text-primary/70" />
                                    <div className="text-left">
                                        <p className="text-[9px] font-black uppercase tracking-widest text-text-muted">Subscription Status</p>
                                        <select
                                            value={planForm.status}
                                            onChange={e => setPlanForm({ ...planForm, status: e.target.value as any })}
                                            className="bg-transparent text-[10px] font-black uppercase tracking-tighter text-text-main outline-none cursor-pointer mt-0.5"
                                        >
                                            <option value="active" className="bg-surface text-text-main">Operational</option>
                                            <option value="warning" className="bg-surface text-yellow-500">Grace Period</option>
                                            <option value="expired" className="bg-surface text-red-500">Suspended</option>
                                        </select>
                                    </div>
                                </div>
                                <div className={`size-2.5 rounded-full shadow-sm ${planForm.status === 'active' ? 'bg-green-500 shadow-green-500/20' : planForm.status === 'warning' ? 'bg-yellow-500' : 'bg-red-500'}`} />
                            </div>
                        </div>

                        {/* Plan Feature Locks */}
                        <div className="space-y-2">
                            <div className="flex items-center justify-between pb-2 border-b border-text-main/5">
                                <label className="text-[9px] font-black uppercase text-text-muted tracking-widest flex items-center gap-1.5">
                                    <Settings2 size={12} className="text-primary" /> Plan Feature Locks
                                </label>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4">
                                <button
                                    type="button"
                                    onClick={() => setPlanForm(prev => ({
                                        ...prev,
                                        features: {
                                            ...prev.features,
                                            cloudBackup: !prev.features?.cloudBackup
                                        }
                                    }))}
                                    className={`flex items-center justify-between p-2.5 rounded-lg border text-left transition-all cursor-pointer ${planForm.features?.cloudBackup ? 'bg-primary/10 border-primary/30 text-primary shadow-[inset_0_0_15px_rgba(var(--primary),0.02)]' : 'bg-transparent border-transparent text-text-muted hover:bg-text-main/[0.02]'}`}
                                >
                                    <div className="max-w-[85%]">
                                        <p className="text-[9px] font-black uppercase tracking-tight">Firebase Cloud Backup</p>
                                        <p className="text-[7px] font-medium opacity-50 truncate">Real-time sync and cloud data mirror</p>
                                    </div>
                                    <div className={`size-3.5 rounded border transition-all flex items-center justify-center shrink-0 ${planForm.features?.cloudBackup ? 'bg-primary border-primary text-black' : 'border-text-main/10'}`}>
                                        {planForm.features?.cloudBackup && <Check size={8} strokeWidth={4} />}
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setPlanForm(prev => ({
                                        ...prev,
                                        features: {
                                            ...prev.features,
                                            cloudBackupStorage: !prev.features?.cloudBackupStorage
                                        }
                                    }))}
                                    className={`flex items-center justify-between p-2.5 rounded-lg border text-left transition-all cursor-pointer ${planForm.features?.cloudBackupStorage ? 'bg-primary/10 border-primary/30 text-primary shadow-[inset_0_0_15px_rgba(var(--primary),0.02)]' : 'bg-transparent border-transparent text-text-muted hover:bg-text-main/[0.02]'}`}
                                >
                                    <div className="max-w-[85%]">
                                        <p className="text-[9px] font-black uppercase tracking-tight">Firebase Cloud Storage</p>
                                        <p className="text-[7px] font-medium opacity-50 truncate">Upload product images & supplier documents/PDFs</p>
                                    </div>
                                    <div className={`size-3.5 rounded border transition-all flex items-center justify-center shrink-0 ${planForm.features?.cloudBackupStorage ? 'bg-primary border-primary text-black' : 'border-text-main/10'}`}>
                                        {planForm.features?.cloudBackupStorage && <Check size={8} strokeWidth={4} />}
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setPlanForm(prev => ({
                                        ...prev,
                                        features: {
                                            ...prev.features,
                                            barcodePrinting: !prev.features?.barcodePrinting
                                        }
                                    }))}
                                    className={`flex items-center justify-between p-2.5 rounded-lg border text-left transition-all cursor-pointer ${planForm.features?.barcodePrinting ? 'bg-primary/10 border-primary/30 text-primary shadow-[inset_0_0_15px_rgba(var(--primary),0.02)]' : 'bg-transparent border-transparent text-text-muted hover:bg-text-main/[0.02]'}`}
                                >
                                    <div className="max-w-[85%]">
                                        <p className="text-[9px] font-black uppercase tracking-tight">Allow Barcode Printing</p>
                                        <p className="text-[7px] font-medium opacity-50 truncate">Enable Zebra thermal labels & POS scan utilities</p>
                                    </div>
                                    <div className={`size-3.5 rounded border transition-all flex items-center justify-center shrink-0 ${planForm.features?.barcodePrinting ? 'bg-primary border-primary text-black' : 'border-text-main/10'}`}>
                                        {planForm.features?.barcodePrinting && <Check size={8} strokeWidth={4} />}
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setPlanForm(prev => ({
                                        ...prev,
                                        features: {
                                            ...prev.features,
                                            sqliteProtocolAllowed: prev.features?.sqliteProtocolAllowed === false ? true : false
                                        }
                                    }))}
                                    className={`flex items-center justify-between p-2.5 rounded-lg border text-left transition-all cursor-pointer ${planForm.features?.sqliteProtocolAllowed !== false ? 'bg-primary/10 border-primary/30 text-primary shadow-[inset_0_0_15px_rgba(var(--primary),0.02)]' : 'bg-transparent border-transparent text-text-muted hover:bg-text-main/[0.02]'}`}
                                >
                                    <div className="max-w-[85%]">
                                        <p className="text-[9px] font-black uppercase tracking-tight">Allow Embedded SQLite</p>
                                        <p className="text-[7px] font-medium opacity-50 truncate">Enable local in-browser SQL database</p>
                                    </div>
                                    <div className={`size-3.5 rounded border transition-all flex items-center justify-center shrink-0 ${planForm.features?.sqliteProtocolAllowed !== false ? 'bg-primary border-primary text-black' : 'border-text-main/10'}`}>
                                        {planForm.features?.sqliteProtocolAllowed !== false && <Check size={8} strokeWidth={4} />}
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setPlanForm(prev => ({
                                        ...prev,
                                        features: {
                                            ...prev.features,
                                            sqliteServerProtocolAllowed: prev.features?.sqliteServerProtocolAllowed === false ? true : false
                                        }
                                    }))}
                                    className={`flex items-center justify-between p-2.5 rounded-lg border text-left transition-all cursor-pointer ${planForm.features?.sqliteServerProtocolAllowed !== false ? 'bg-primary/10 border-primary/30 text-primary shadow-[inset_0_0_15px_rgba(var(--primary),0.02)]' : 'bg-transparent border-transparent text-text-muted hover:bg-text-main/[0.02]'}`}
                                >
                                    <div className="max-w-[85%]">
                                        <p className="text-[9px] font-black uppercase tracking-tight">Allow SQLite Local Server</p>
                                        <p className="text-[7px] font-medium opacity-50 truncate">Enable local desktop/LAN SQL server mode</p>
                                    </div>
                                    <div className={`size-3.5 rounded border transition-all flex items-center justify-center shrink-0 ${planForm.features?.sqliteServerProtocolAllowed !== false ? 'bg-primary border-primary text-black' : 'border-text-main/10'}`}>
                                        {planForm.features?.sqliteServerProtocolAllowed !== false && <Check size={8} strokeWidth={4} />}
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setPlanForm(prev => ({
                                        ...prev,
                                        features: {
                                            ...prev.features,
                                            mongoProtocolAllowed: !prev.features?.mongoProtocolAllowed
                                        }
                                    }))}
                                    className={`flex items-center justify-between p-2.5 rounded-lg border text-left transition-all cursor-pointer ${planForm.features?.mongoProtocolAllowed ? 'bg-primary/10 border-primary/30 text-primary shadow-[inset_0_0_15px_rgba(var(--primary),0.02)]' : 'bg-transparent border-transparent text-text-muted hover:bg-text-main/[0.02]'}`}
                                >
                                    <div className="max-w-[85%]">
                                        <p className="text-[9px] font-black uppercase tracking-tight">Allow Mongoose Protocol</p>
                                        <p className="text-[7px] font-medium opacity-50 truncate">Enable local MongoDB mode</p>
                                    </div>
                                    <div className={`size-3.5 rounded border transition-all flex items-center justify-center shrink-0 ${planForm.features?.mongoProtocolAllowed ? 'bg-primary border-primary text-black' : 'border-text-main/10'}`}>
                                        {planForm.features?.mongoProtocolAllowed && <Check size={8} strokeWidth={4} />}
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setPlanForm(prev => ({
                                        ...prev,
                                        features: {
                                            ...prev.features,
                                            electronBridgeAllowed: !prev.features?.electronBridgeAllowed
                                        }
                                    }))}
                                    className={`flex items-center justify-between p-2.5 rounded-lg border text-left transition-all cursor-pointer ${planForm.features?.electronBridgeAllowed ? 'bg-primary/10 border-primary/30 text-primary shadow-[inset_0_0_15px_rgba(var(--primary),0.02)]' : 'bg-transparent border-transparent text-text-muted hover:bg-text-main/[0.02]'}`}
                                >
                                    <div className="max-w-[85%]">
                                        <p className="text-[9px] font-black uppercase tracking-tight">Allow Electron Bridge</p>
                                        <p className="text-[7px] font-medium opacity-50 truncate">Enable Electron local host sync</p>
                                    </div>
                                    <div className={`size-3.5 rounded border transition-all flex items-center justify-center shrink-0 ${planForm.features?.electronBridgeAllowed ? 'bg-primary border-primary text-black' : 'border-text-main/10'}`}>
                                        {planForm.features?.electronBridgeAllowed && <Check size={8} strokeWidth={4} />}
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setPlanForm(prev => ({
                                        ...prev,
                                        features: {
                                            ...prev.features,
                                            printBridgeAllowed: prev.features?.printBridgeAllowed === false ? true : false
                                        }
                                    }))}
                                    className={`flex items-center justify-between p-2.5 rounded-lg border text-left transition-all cursor-pointer ${planForm.features?.printBridgeAllowed !== false ? 'bg-primary/10 border-primary/30 text-primary shadow-[inset_0_0_15px_rgba(var(--primary),0.02)]' : 'bg-transparent border-transparent text-text-muted hover:bg-text-main/[0.02]'}`}
                                >
                                    <div className="max-w-[85%]">
                                        <p className="text-[9px] font-black uppercase tracking-tight">Allow Print Bridge</p>
                                        <p className="text-[7px] font-medium opacity-50 truncate">Enable TechDine print server protocol</p>
                                    </div>
                                    <div className={`size-3.5 rounded border transition-all flex items-center justify-center shrink-0 ${planForm.features?.printBridgeAllowed !== false ? 'bg-primary border-primary text-black' : 'border-text-main/10'}`}>
                                        {planForm.features?.printBridgeAllowed !== false && <Check size={8} strokeWidth={4} />}
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setPlanForm(prev => ({
                                        ...prev,
                                        features: {
                                            ...prev.features,
                                            lockProtocolMode: !prev.features?.lockProtocolMode
                                        }
                                    }))}
                                    className={`flex items-center justify-between p-2.5 rounded-lg border text-left transition-all cursor-pointer ${planForm.features?.lockProtocolMode ? 'bg-red-500/10 border-red-500/30 text-red-500 shadow-[inset_0_0_15px_rgba(239,68,68,0.02)]' : 'bg-transparent border-transparent text-text-muted hover:bg-text-main/[0.02]'}`}
                                >
                                    <div className="max-w-[85%]">
                                        <p className="text-[9px] font-black uppercase tracking-tight">Lock Protocol Mode</p>
                                        <p className="text-[7px] font-medium opacity-50 truncate">User cannot change database protocol</p>
                                    </div>
                                    <div className={`size-3.5 rounded border transition-all flex items-center justify-center shrink-0 ${planForm.features?.lockProtocolMode ? 'bg-red-500 border-red-500 text-white' : 'border-text-main/10'}`}>
                                        {planForm.features?.lockProtocolMode && <Check size={8} strokeWidth={4} />}
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setPlanForm(prev => ({
                                        ...prev,
                                        features: {
                                            ...prev.features,
                                            callerIdDetection: !prev.features?.callerIdDetection
                                        }
                                    }))}
                                    className={`flex items-center justify-between p-2.5 rounded-lg border text-left transition-all cursor-pointer ${planForm.features?.callerIdDetection ? 'bg-primary/10 border-primary/30 text-primary shadow-[inset_0_0_15px_rgba(var(--primary),0.02)]' : 'bg-transparent border-transparent text-text-muted hover:bg-text-main/[0.02]'}`}
                                >
                                    <div className="max-w-[85%]">
                                        <p className="text-[9px] font-black uppercase tracking-tight">Caller ID Detection</p>
                                        <p className="text-[7px] font-medium opacity-50 truncate">Enable real-time phone call overlay & scraper</p>
                                    </div>
                                    <div className={`size-3.5 rounded border transition-all flex items-center justify-center shrink-0 ${planForm.features?.callerIdDetection ? 'bg-primary border-primary text-black' : 'border-text-main/10'}`}>
                                        {planForm.features?.callerIdDetection && <Check size={8} strokeWidth={4} />}
                                    </div>
                                </button>

                                <div className="space-y-1 col-span-1 sm:col-span-2">
                                    <label className="text-[8px] font-black uppercase text-text-muted tracking-widest">Default Server Protocol Mode</label>
                                    <select
                                        value={planForm.features?.defaultProtocol || ''}
                                        onChange={e => setPlanForm(prev => ({
                                            ...prev,
                                            features: {
                                                ...prev.features,
                                                defaultProtocol: e.target.value || ''
                                            }
                                        }))}
                                        className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all cursor-pointer"
                                    >
                                        <option value="">No Default Protocol (Inherit/Manual)</option>
                                        <option value="cloud">Cloud-Direct (Prefer Firebase Connection)</option>
                                        <option value="sqlite">SQLite Protocol (Local Embedded SQL DB)</option>
                                        <option value="sqlite_server">SQLite Local Server (Local Server SQLite Database Integration)</option>
                                        <option value="mongoose">Mongoose Protocol (Direct MongoDB Integration)</option>
                                        <option value="electron">Electron Bridge (Local Server & Cloud Sync)</option>
                                        <option value="print_bridge">Print Bridge (TechDine Print Server Only)</option>
                                    </select>
                                </div>
                            </div>
                        </div>

                        {/* Permission Lock checklist */}
                        <div className="space-y-2">
                            <div className="flex items-center justify-between pb-2 border-b border-text-main/5">
                                <label className="text-[9px] font-black uppercase text-text-muted tracking-widest flex items-center gap-1.5">
                                    <Key size={12} /> Plan Permission Keys ({planForm.allowedPermissions.length}/{AVAILABLE_PERMISSIONS.length})
                                </label>
                                <div className="flex gap-2 text-[8px] font-black uppercase">
                                    <button type="button" onClick={selectAllPermissions} className="text-primary hover:underline cursor-pointer">All</button>
                                    <span className="text-text-muted">|</span>
                                    <button type="button" onClick={deselectAllPermissions} className="text-text-muted hover:underline cursor-pointer">None</button>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[180px] overflow-y-auto no-scrollbar border border-border-subtle rounded-xl p-3 bg-surface-light/10">
                                {AVAILABLE_PERMISSIONS.map(perm => {
                                    const isSelected = planForm.allowedPermissions.includes(perm);
                                    return (
                                        <button
                                            key={perm}
                                            type="button"
                                            onClick={() => togglePermission(perm)}
                                            className={`flex items-center justify-between p-2 rounded-lg border text-left transition-all cursor-pointer ${isSelected ? 'bg-primary/10 border-primary/30 text-primary shadow-[inset_0_0_15px_rgba(var(--primary),0.02)]' : 'bg-transparent border-transparent text-text-muted hover:bg-text-main/[0.02]'}`}
                                        >
                                            <span className="text-[9px] font-bold uppercase tracking-tighter truncate">{perm.replace('-', ' ')}</span>
                                            <div className={`size-3.5 rounded border transition-all flex items-center justify-center shrink-0 ${isSelected ? 'bg-primary border-primary text-black' : 'border-text-main/10'}`}>
                                                {isSelected && <Check size={8} strokeWidth={4} />}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    <div className="pt-4 flex items-center justify-end border-t border-border-subtle mt-6">
                        <button
                            type="submit"
                            disabled={planLoading || !searchBusinessId}
                            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-primary text-black font-black uppercase text-[10px] tracking-widest hover:scale-105 active:scale-95 transition-all shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {planLoading ? <RefreshCw size={12} className="animate-spin" /> : <Save size={12} />}
                            Save Plan Settings
                        </button>
                    </div>
                </form>

                {/* CARD 3: Client Config Manager (clientConfigs) */}
                <form onSubmit={handleSaveConfig} className="bg-surface border border-border-subtle rounded-3xl p-5 md:p-6 space-y-6 shadow-xl flex flex-col justify-between min-h-[420px] lg:col-span-2">
                    <div className="space-y-6">
                        <div className="flex items-center justify-between pb-3 border-b border-text-main/5">
                            <div className="flex items-center gap-3">
                                <Palette size={18} className="text-secondary animate-pulse" />
                                <div>
                                    <h3 className="text-xs font-black text-text-main uppercase tracking-wider">3. Client Configuration (`clientConfigs`)</h3>
                                    <span className="text-[8px] text-text-muted font-bold uppercase tracking-widest">{configDocId ? `Document Found: ${configDocId}` : 'Document Not Initialized'}</span>
                                </div>
                            </div>
                        </div>

                        {configSuccess && (
                            <div className="p-3 rounded-xl bg-green-500/10 border border-green-500/20 text-green-500 text-xs font-bold flex items-center gap-2">
                                <CheckCircle2 size={14} /> {configSuccess}
                            </div>
                        )}
                        {configError && (
                            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-bold flex items-center gap-2">
                                <AlertCircle size={14} /> {configError}
                            </div>
                        )}

                        {/* Branding Options */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-4">
                                <h4 className="text-[9px] font-black uppercase tracking-widest text-text-muted pb-1 border-b border-text-main/5">Brand Parameters</h4>

                                <div className="space-y-1.5">
                                    <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Restaurant Display Name</label>
                                    <input
                                        type="text"
                                        required
                                        value={configForm.restaurantName}
                                        onChange={e => setConfigForm({ ...configForm, restaurantName: e.target.value })}
                                        className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all placeholder:text-text-muted/10"
                                        placeholder="e.g. IP Italian Pizza"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Primary Brand Color (Hex)</label>
                                    <div className="flex gap-2">
                                        <div className="size-11 border border-border-subtle rounded-xl transition-all shadow-inner" style={{ backgroundColor: configForm.primaryColor }} />
                                        <input
                                            type="text"
                                            required
                                            value={configForm.primaryColor}
                                            onChange={e => setConfigForm({ ...configForm, primaryColor: e.target.value })}
                                            className="flex-1 h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all"
                                            placeholder="e.g. #D4AF37"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Default New Order Status</label>
                                    <select
                                        value={configForm.defaultOrderStatus || 'pending'}
                                        onChange={e => setConfigForm({ ...configForm, defaultOrderStatus: e.target.value })}
                                        className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all cursor-pointer"
                                    >
                                        <option value="pending">Pending</option>
                                        <option value="verifying">Verifying</option>
                                        <option value="cooking">Cooking</option>
                                        <option value="ready">Ready</option>
                                        <option value="out_for_delivery">Out for Delivery</option>
                                        <option value="on_hold">On Hold</option>
                                        <option value="waiting_payment">Waiting Payment</option>
                                        <option value="completed">Completed</option>
                                    </select>
                                </div>
                            </div>

                            {/* Feature Toggles */}
                            <div className="space-y-4">
                                <h4 className="text-[9px] font-black uppercase tracking-widest text-text-muted pb-1 border-b border-text-main/5">Core Feature Overrides</h4>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[300px] overflow-y-auto no-scrollbar border border-border-subtle rounded-xl p-3 bg-surface-light/10">
                                    {[
                                        { id: 'onlinePayment', label: 'Online Payment Gateway', desc: 'Accept credit cards/ledger split payments' },
                                        { id: 'loyaltyPoints', label: 'Loyalty Points Module', desc: 'Allow reward system calculations' },
                                        { id: 'tableOrdering', label: 'Table Ordering (Dine In)', desc: 'Allow customer menu QR scans' },
                                        { id: 'advancedAnalytics', label: 'Advanced Analytics Dashboard', desc: 'Realtime vault calculations' },
                                        { id: 'inventoryManagement', label: 'Inventory & Ingredient Control', desc: 'Auto stock deduction pipeline' },
                                        { id: 'expenseTracking', label: 'Expense & Supplier logs', desc: 'Raw ledger updates' },
                                        { id: 'advancedAccounting', label: 'Advanced Financial Accounting', desc: 'Voucher and income accounts logging' },
                                        { id: 'marketplace', label: 'Delivery Partner Marketplace', desc: 'Integration with thirdparty dispatchers' },
                                        { id: 'onlineOrders', label: 'Online Orders Intake', desc: 'Receive orders from web page' },
                                        { id: 'orderTaker', label: 'Order Taker Panel', desc: 'Staff counter app panel access' },
                                        { id: 'kitchenDisplay', label: 'Kitchen Display System (KDS)', desc: 'Interactive order prep lists' },
                                        { id: 'dispatchPanel', label: 'Rider Dispatch Panel', desc: 'Manage rider logs and deliveries' },
                                        { id: 'directPrinting', label: 'Direct printing helper', desc: 'Raw printer ESC/POS socket connection' },
                                        { id: 'kitchenSections', label: 'Multi-kitchen sections', desc: 'Route items based on categories' },
                                        { id: 'speechSearch', label: 'Voice / Speech searching', desc: 'Microphone voice processing' },
                                        { id: 'menuGridMode', label: 'Grid UI View for Menu', desc: 'Denser products layout' },
                                        { id: 'taxIntegration', label: 'FBR/PRA Tax integrations', desc: 'Direct government syncs' },
                                        { id: 'promoSystems', label: 'Promos and coupon engines', desc: 'Process discounts and codes' },
                                        { id: 'vipProtocol', label: 'VIP tier management', desc: 'Unlock special discounts on spend limit' },
                                        { id: 'orderCutoff', label: 'Operating times cutoff limits', desc: 'Restrict orders before close' },
                                        { id: 'localServer', label: 'Local server replication', desc: 'MongoDB offline replication support' },
                                        { id: 'scanCentricMode', label: 'Scan-Centric Mode (Retail/Pharmacy)', desc: 'Replace card grid with scan-centric text-only interface for 10k+ items' },
                                        { id: 'barcodePrinting', label: 'Barcode Generation & Label Printing', desc: 'Auto-generate unique barcodes and print optimized thermal labels' }
                                    ].map(f => {
                                        const isSelected = configForm[f.id as keyof typeof configForm] === true;
                                        return (
                                            <button
                                                key={f.id}
                                                type="button"
                                                onClick={() => setConfigForm({ ...configForm, [f.id]: !isSelected })}
                                                className={`flex items-center justify-between p-2.5 rounded-lg border text-left transition-all cursor-pointer ${isSelected ? 'bg-primary/10 border-primary/30 text-primary shadow-[inset_0_0_15px_rgba(var(--primary),0.02)]' : 'bg-transparent border-transparent text-text-muted hover:bg-text-main/[0.02]'}`}
                                            >
                                                <div className="max-w-[80%]">
                                                    <p className="text-[10px] font-black uppercase tracking-tight">{f.label}</p>
                                                    <p className="text-[8px] font-medium opacity-50 truncate">{f.desc}</p>
                                                </div>
                                                <div className={`size-4 rounded-md border transition-all flex items-center justify-center shrink-0 ${isSelected ? 'bg-primary border-primary text-black' : 'border-text-main/10'}`}>
                                                    {isSelected && <Check size={10} strokeWidth={4} />}
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="pt-4 flex items-center justify-end border-t border-border-subtle mt-6">
                        <button
                            type="submit"
                            disabled={configLoading || !searchBusinessId}
                            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-primary text-black font-black uppercase text-[10px] tracking-widest hover:scale-105 active:scale-95 transition-all shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {configLoading ? <RefreshCw size={12} className="animate-spin" /> : <Save size={12} />}
                            Save Config Settings
                        </button>
                    </div>
                </form>

                {/* CARD 4: Branch Specific Plugins Manager */}
                {searchBusinessId && (
                    <div className="bg-surface border border-border-subtle rounded-3xl p-5 md:p-6 space-y-6 shadow-xl lg:col-span-2">
                        <div className="flex items-center justify-between pb-3 border-b border-text-main/5">
                            <div className="flex items-center gap-3">
                                <Settings2 size={18} className="text-primary animate-pulse" />
                                <div>
                                    <h3 className="text-xs font-black text-text-main uppercase tracking-wider">4. Branch Specific Plugins Manager</h3>
                                    <span className="text-[8px] text-text-muted font-bold uppercase tracking-widest">Enable premium features per branch</span>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowAddBranch(!showAddBranch)}
                                className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-black font-black uppercase text-[9px] tracking-widest rounded-xl hover:scale-105 active:scale-95 transition-all cursor-pointer shadow-sm"
                            >
                                <Plus size={10} />
                                <span>{showAddBranch ? 'Cancel' : 'Create Branch'}</span>
                            </button>
                        </div>

                        {branchesSuccess && (
                            <div className="p-3 rounded-xl bg-green-500/10 border border-green-500/20 text-green-500 text-xs font-bold flex items-center gap-2">
                                <CheckCircle2 size={14} /> {branchesSuccess}
                            </div>
                        )}
                        {branchesError && (
                            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-bold flex items-center gap-2">
                                <AlertCircle size={14} /> {branchesError}
                            </div>
                        )}

                        {showAddBranch && (
                            <form onSubmit={handleCreateBranchDirect} className="p-4 border border-primary/20 rounded-2xl bg-primary/5 space-y-4 animate-in slide-in-from-top-4 duration-300">
                                <div className="flex items-center justify-between pb-2 border-b border-primary/10">
                                    <span className="text-[9px] font-black uppercase text-primary tracking-widest">Create New Branch for Tenant</span>
                                    <span className="text-[8px] font-bold text-text-muted uppercase">Branches: {branchesList.length} / {planForm.maxBranches}</span>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                                    <div className="space-y-1">
                                        <label className="text-[8px] font-black uppercase text-text-muted tracking-widest">Branch ID</label>
                                        <input
                                            type="text"
                                            required
                                            value={newBranchForm.id}
                                            onChange={e => setNewBranchForm({ ...newBranchForm, id: e.target.value.toLowerCase().replace(/\s+/g, '') })}
                                            className="w-full h-10 px-3 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all"
                                            placeholder="e.g. biz_xyz_main"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-[8px] font-black uppercase text-text-muted tracking-widest">Branch Name</label>
                                        <input
                                            type="text"
                                            required
                                            value={newBranchForm.name}
                                            onChange={e => setNewBranchForm({ ...newBranchForm, name: e.target.value })}
                                            className="w-full h-10 px-3 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all"
                                            placeholder="Branch Name"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-[8px] font-black uppercase text-text-muted tracking-widest">Phone Number</label>
                                        <input
                                            type="text"
                                            required
                                            value={newBranchForm.phone}
                                            onChange={e => setNewBranchForm({ ...newBranchForm, phone: e.target.value })}
                                            className="w-full h-10 px-3 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all"
                                            placeholder="Phone Number"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-[8px] font-black uppercase text-text-muted tracking-widest">Address</label>
                                        <input
                                            type="text"
                                            required
                                            value={newBranchForm.address}
                                            onChange={e => setNewBranchForm({ ...newBranchForm, address: e.target.value })}
                                            className="w-full h-10 px-3 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all"
                                            placeholder="Address"
                                        />
                                    </div>
                                </div>
                                <div className="flex justify-end pt-1">
                                    <button
                                        type="submit"
                                        disabled={branchesLoading}
                                        className="px-4 py-2 bg-primary text-black font-black uppercase text-[9px] tracking-widest rounded-xl hover:scale-105 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                    >
                                        <Plus size={10} />
                                        <span>Create Branch Now</span>
                                    </button>
                                </div>
                            </form>
                        )}

                        {branchesLoading ? (
                            <div className="flex items-center justify-center py-6 gap-2 text-xs font-bold text-text-muted uppercase">
                                <RefreshCw size={14} className="animate-spin text-primary" /> Loading branches...
                            </div>
                        ) : branchesList.length === 0 ? (
                            <div className="text-center py-8 text-xs font-black uppercase text-text-muted">
                                No branches found for this business. Create branches first.
                            </div>
                        ) : (
                            <div className="divide-y divide-border-subtle/45">
                                {branchesList.map(b => (
                                    <div key={b.id} className="py-5 first:pt-0 last:pb-0 flex flex-col gap-4 border-b border-border-subtle/20 last:border-b-0">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                            <div>
                                                <p className="text-[9px] font-black text-primary uppercase tracking-widest">Branch Settings</p>
                                                <p className="text-[8px] text-text-muted font-bold tracking-widest mt-0.5">ID: {b.id}</p>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-3">
                                                {/* Receipt QR Payment Toggle */}
                                                <button
                                                    type="button"
                                                    onClick={() => handleToggleBranchFeature(b.id, 'receiptQrPayment')}
                                                    className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer ${b.features?.receiptQrPayment ? 'bg-blue-500/15 border-blue-500/35 text-blue-400' : 'bg-transparent border-border-subtle text-text-muted'}`}
                                                >
                                                    <span>QR Payment Plugin</span>
                                                    <div className={`size-3 rounded flex items-center justify-center ${b.features?.receiptQrPayment ? 'bg-blue-500 text-black' : 'border border-text-main/10'}`}>
                                                        {b.features?.receiptQrPayment && <Check size={8} strokeWidth={5} />}
                                                    </div>
                                                </button>

                                                {/* Save Button for this branch */}
                                                <button
                                                    type="button"
                                                    onClick={() => handleSaveBranchData(b.id, b.name || '', b.phone || '', b.address || '', b.features)}
                                                    className="px-3.5 py-1.5 bg-primary text-black font-black uppercase text-[9px] tracking-widest rounded-xl hover:scale-105 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
                                                >
                                                    <Save size={10} />
                                                    <span>Save Details</span>
                                                </button>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                            <div className="space-y-1">
                                                <label className="text-[8px] font-black uppercase text-text-muted tracking-widest">Branch Name</label>
                                                <input
                                                    type="text"
                                                    required
                                                    value={b.name}
                                                    onChange={e => handleBranchFieldChange(b.id, 'name', e.target.value)}
                                                    className="w-full h-10 px-3 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all"
                                                    placeholder="Branch Name"
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-[8px] font-black uppercase text-text-muted tracking-widest">Phone Number</label>
                                                <input
                                                    type="text"
                                                    required
                                                    value={b.phone}
                                                    onChange={e => handleBranchFieldChange(b.id, 'phone', e.target.value)}
                                                    className="w-full h-10 px-3 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all"
                                                    placeholder="Phone Number"
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-[8px] font-black uppercase text-text-muted tracking-widest">Address</label>
                                                <input
                                                    type="text"
                                                    required
                                                    value={b.address}
                                                    onChange={e => handleBranchFieldChange(b.id, 'address', e.target.value)}
                                                    className="w-full h-10 px-3 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all"
                                                    placeholder="Branch Address"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* ═══════════════ DANGER ZONE: DELETE TENANT ═══════════════ */}
            {searchBusinessId && businessExists && (
                <div className="mt-10 bg-surface border-2 border-dashed border-red-500/30 rounded-3xl p-5 md:p-6 space-y-5 animate-in fade-in duration-300">
                    <div className="flex items-center justify-between pb-3 border-b border-red-500/10">
                        <div className="flex items-center gap-3">
                            <div className="size-9 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-500">
                                <Trash2 size={18} />
                            </div>
                            <div>
                                <h3 className="text-xs font-black text-red-500 uppercase tracking-wider">Danger Zone — Delete Tenant</h3>
                                <span className="text-[8px] text-text-muted font-bold uppercase tracking-widest">
                                    Permanently remove all data for: {searchBusinessId}
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-red-500/5 border border-red-500/15 text-[10px] font-bold uppercase text-red-400 leading-relaxed tracking-wider">
                        ⚠️ This will permanently delete ALL Firestore documents for this tenant across collections: businesses, admins, clientPlans, clientConfigs, branches, restaurantSettings, receiptSettings, securityConfigs. This action CANNOT be undone.
                    </div>

                    {deleteSuccess && (
                        <div className="p-3 rounded-xl bg-green-500/10 border border-green-500/20 text-green-500 text-xs font-bold flex items-center gap-2">
                            <CheckCircle2 size={14} /> {deleteSuccess}
                        </div>
                    )}
                    {deleteError && (
                        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-bold flex items-center gap-2">
                            <AlertCircle size={14} /> {deleteError}
                        </div>
                    )}

                    {/* Delete Console Logs */}
                    {deleteLogs.length > 0 && (
                        <div className="space-y-2">
                            <label className="text-[9px] font-black uppercase text-text-muted tracking-widest flex items-center gap-1.5 font-mono">
                                <Terminal size={12} className="text-red-500 animate-pulse" /> Deletion Console Logs
                            </label>
                            <div className="bg-black/90 rounded-2xl p-4 border border-red-500/20 font-mono text-[10px] text-red-400 space-y-1.5 max-h-48 overflow-y-auto no-scrollbar">
                                {deleteLogs.map((log, index) => (
                                    <div key={index} className="leading-relaxed whitespace-pre-wrap">
                                        {log}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    <button
                        type="button"
                        disabled={deleteLoading}
                        onClick={() => {
                            setDeleteConfirmInput('');
                            setShowDeleteConfirm(true);
                        }}
                        className="flex items-center gap-2 px-6 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 font-black uppercase text-[10px] tracking-widest hover:bg-red-500/20 hover:border-red-500/50 active:scale-95 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {deleteLoading ? <RefreshCw size={12} className="animate-spin" /> : <Trash2 size={12} />}
                        {deleteLoading ? 'Deleting Tenant...' : 'Delete This Tenant'}
                    </button>
                </div>
            )}
        </>
    )}

    {activeTab === 'create' && (
        <div className="bg-surface border border-border-subtle rounded-3xl p-6 md:p-8 shadow-xl max-w-4xl mx-auto space-y-8 animate-in fade-in duration-300">
            <div className="border-b border-text-main/5 pb-4">
                <h2 className="text-sm font-black text-text-main uppercase tracking-wider">Initialize New Tenant Workspace</h2>
                <p className="text-[10px] text-text-muted font-bold mt-1 uppercase tracking-tight">Create Firebase Auth user and auto-generate standard multi-tenant Firestore documents</p>
            </div>

            {createSuccess && (
                <div className="p-4 rounded-2xl bg-green-500/10 border border-green-500/20 text-green-500 text-xs font-bold flex items-center gap-3">
                    <CheckCircle2 size={18} className="shrink-0" />
                    <div>{createSuccess}</div>
                </div>
            )}

            {createError && (
                <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-bold flex items-center gap-3">
                    <AlertCircle size={18} className="shrink-0" />
                    <div>{createError}</div>
                </div>
            )}

            <form onSubmit={handleCreateClient} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    
                    {/* Section 1: Auth details */}
                    <div className="space-y-4">
                        <h3 className="text-[9px] font-black uppercase tracking-widest text-text-muted pb-1 border-b border-text-main/5">1. Owner Administrator Credentials</h3>
                        
                        <div className="space-y-1">
                            <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Business Display Name</label>
                            <input
                                type="text"
                                required
                                value={createForm.name}
                                onChange={e => {
                                    const val = e.target.value;
                                    const autoSlug = val.toLowerCase().replace(/[^a-z0-9]/g, '');
                                    const autoBizId = `biz_${autoSlug}`;
                                    setCreateForm({ 
                                        ...createForm, 
                                        name: val, 
                                        slug: autoSlug,
                                        businessId: autoBizId
                                    });
                                }}
                                className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all"
                                placeholder="e.g. Pizza Point"
                            />
                        </div>

                        <div className="space-y-1">
                            <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Owner Email</label>
                            <input
                                type="email"
                                required
                                value={createForm.ownerEmail}
                                onChange={e => setCreateForm({ ...createForm, ownerEmail: e.target.value })}
                                className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all"
                                placeholder="owner@domain.com"
                            />
                        </div>

                        <div className="space-y-1">
                            <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Owner Password</label>
                            <div className="relative">
                                <input
                                    type={showCreatePassword ? "text" : "password"}
                                    required
                                    minLength={6}
                                    value={createForm.ownerPassword}
                                    onChange={e => setCreateForm({ ...createForm, ownerPassword: e.target.value })}
                                    className="w-full h-11 pl-4 pr-12 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all"
                                    placeholder="Minimum 6 characters"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowCreatePassword(!showCreatePassword)}
                                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-primary transition-colors cursor-pointer"
                                >
                                    {showCreatePassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Section 2: Tenant Metadata */}
                    <div className="space-y-4">
                        <h3 className="text-[9px] font-black uppercase tracking-widest text-text-muted pb-1 border-b border-text-main/5">2. Tenant & Plan Parameters</h3>

                        <div className="space-y-1">
                            <label className="text-[9px] font-black uppercase text-primary/70 tracking-widest">Business ID (Must start with biz_)</label>
                            <input
                                type="text"
                                required
                                value={createForm.businessId}
                                onChange={e => setCreateForm({ ...createForm, businessId: e.target.value.toLowerCase().replace(/\s+/g, '') })}
                                className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-black text-primary focus:border-primary/50 outline-none transition-all"
                                placeholder="e.g. biz_pizzapoint"
                            />
                        </div>

                        <div className="space-y-1">
                            <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Url Slug</label>
                            <input
                                type="text"
                                required
                                value={createForm.slug}
                                onChange={e => setCreateForm({ ...createForm, slug: e.target.value.toLowerCase().replace(/\s+/g, '') })}
                                className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all"
                                placeholder="e.g. pizzapoint"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Plan Preset</label>
                                <select
                                    value={createForm.planType}
                                    onChange={e => setCreateForm({ ...createForm, planType: e.target.value as any })}
                                    className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all cursor-pointer"
                                >
                                    <option value="basic">Basic (1 Branch)</option>
                                    <option value="standard">Standard (3 Branches)</option>
                                    <option value="premium">Premium (10 Branches)</option>
                                </select>
                            </div>

                            <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Brand Color</label>
                                <div className="flex gap-2">
                                    <input
                                        type="color"
                                        value={createForm.primaryColor}
                                        onChange={e => setCreateForm({ ...createForm, primaryColor: e.target.value })}
                                        className="size-11 border border-border-subtle rounded-xl bg-transparent p-1 cursor-pointer"
                                    />
                                    <input
                                        type="text"
                                        required
                                        value={createForm.primaryColor}
                                        onChange={e => setCreateForm({ ...createForm, primaryColor: e.target.value })}
                                        className="flex-1 h-11 px-3 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all"
                                        placeholder="#D4AF37"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Business Type</label>
                                <select
                                    value={createForm.businessType}
                                    onChange={e => {
                                        const val = e.target.value;
                                        let defStatus = 'pending';
                                        if (val === 'mart' || val === 'retail' || val === 'pharmacy') {
                                            defStatus = 'completed';
                                        }
                                        setCreateForm({ 
                                            ...createForm, 
                                            businessType: val,
                                            defaultOrderStatus: defStatus
                                        });
                                    }}
                                    className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all cursor-pointer"
                                >
                                    <option value="restaurant">Restaurant</option>
                                    <option value="mart">Mart</option>
                                    <option value="pharmacy">Pharmacy</option>
                                    <option value="retail">Retail</option>
                                    <option value="other">Other</option>
                                </select>
                            </div>

                            <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Default New Order Status</label>
                                <select
                                    value={createForm.defaultOrderStatus}
                                    onChange={e => setCreateForm({ ...createForm, defaultOrderStatus: e.target.value })}
                                    className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all cursor-pointer"
                                >
                                    <option value="pending">Pending</option>
                                    <option value="verifying">Verifying</option>
                                    <option value="cooking">Cooking</option>
                                    <option value="ready">Ready</option>
                                    <option value="out_for_delivery">Out for Delivery</option>
                                    <option value="on_hold">On Hold</option>
                                    <option value="waiting_payment">Waiting Payment</option>
                                    <option value="completed">Completed</option>
                                </select>
                            </div>
                        </div>

                        <div className="space-y-1">
                            <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Default Server Protocol Mode</label>
                            <select
                                value={createForm.defaultProtocol}
                                onChange={e => setCreateForm({ ...createForm, defaultProtocol: e.target.value })}
                                className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all cursor-pointer"
                            >
                                <option value="">No Default Protocol (Inherit/Manual)</option>
                                <option value="cloud">Cloud-Direct (Prefer Firebase Connection)</option>
                                <option value="sqlite">SQLite Protocol (Local Embedded SQL DB)</option>
                                <option value="sqlite_server">SQLite Local Server (Local Server SQLite Database Integration)</option>
                                <option value="mongoose">Mongoose Protocol (Direct MongoDB Integration)</option>
                                <option value="electron">Electron Bridge (Local Server & Cloud Sync)</option>
                                <option value="print_bridge">Print Bridge (TechDine Print Server Only)</option>
                            </select>
                        </div>
                    </div>

                    {/* Section 3: Main Branch Details */}
                    <div className="space-y-4 col-span-1 md:col-span-2 pt-6 border-t border-border-subtle/30">
                        <h3 className="text-[9px] font-black uppercase tracking-widest text-text-muted pb-1 border-b border-text-main/5">3. Main Branch Details</h3>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Main Branch Name</label>
                                <input
                                    type="text"
                                    required
                                    value={createForm.branchName}
                                    onChange={e => setCreateForm({ ...createForm, branchName: e.target.value })}
                                    className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all"
                                    placeholder="e.g. Main Branch"
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Branch Phone Number</label>
                                <input
                                    type="text"
                                    required
                                    value={createForm.branchPhone}
                                    onChange={e => setCreateForm({ ...createForm, branchPhone: e.target.value })}
                                    className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all"
                                    placeholder="e.g. +92 300 0000000"
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Branch Address</label>
                                <input
                                    type="text"
                                    required
                                    value={createForm.branchAddress}
                                    onChange={e => setCreateForm({ ...createForm, branchAddress: e.target.value })}
                                    className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all"
                                    placeholder="e.g. Phase 6 DHA, Lahore"
                                />
                            </div>
                        </div>
                    </div>

                </div>

                {/* Step log viewer if loading or finished */}
                {creationLogs.length > 0 && (
                    <div className="space-y-2 mt-6">
                        <label className="text-[9px] font-black uppercase text-text-muted tracking-widest flex items-center gap-1.5 font-mono">
                            <Terminal size={12} className="text-primary animate-pulse" /> Initialization Console logs
                        </label>
                        <div className="bg-black/90 rounded-2xl p-4 border border-border-subtle font-mono text-[10px] text-green-400 space-y-1.5 max-h-48 overflow-y-auto no-scrollbar">
                            {creationLogs.map((log, index) => (
                                <div key={index} className="leading-relaxed whitespace-pre-wrap">
                                    {log}
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                <div className="pt-4 flex items-center justify-end border-t border-border-subtle mt-8">
                    <button
                        type="submit"
                        disabled={createLoading}
                        className="flex items-center gap-2 px-8 py-3.5 rounded-xl bg-primary text-black font-black uppercase text-[10px] tracking-widest hover:scale-105 active:scale-95 transition-all shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {createLoading ? <RefreshCw size={12} className="animate-spin" /> : <Save size={12} />}
                        Initialize Client & Create Admin
                    </button>
                </div>
            </form>
        </div>
    )}
    {/* Delete Tenant Confirmation Modal */}
    <ConfirmationModal
        isOpen={showDeleteConfirm}
        onClose={() => {
            setShowDeleteConfirm(false);
            setDeleteConfirmInput('');
        }}
        onConfirm={handleDeleteTenant}
        title="Delete Tenant Permanently?"
        message={`This will permanently delete ALL data for tenant "${searchBusinessId}" across all Firestore collections. This action cannot be undone.`}
        confirmText={deleteConfirmInput === searchBusinessId ? 'Delete Forever' : 'Type ID to confirm'}
        cancelText="Cancel"
        variant="danger"
        isLoading={deleteLoading}
    >
        <div className="space-y-2 text-left">
            <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">
                Type <span className="text-red-500 font-mono">{searchBusinessId}</span> to confirm
            </label>
            <input
                type="text"
                value={deleteConfirmInput}
                onChange={e => setDeleteConfirmInput(e.target.value.toLowerCase())}
                className="w-full h-10 px-3 bg-surface-light border border-red-500/30 rounded-xl text-xs font-mono font-bold text-red-500 focus:border-red-500/60 outline-none transition-all placeholder:text-text-muted/30"
                placeholder={searchBusinessId}
                autoComplete="off"
            />
        </div>
    </ConfirmationModal>
</div>
    );
}
