import { useState, useEffect, useMemo } from 'react';
import { doc, collection, query, where, orderBy, getDocs, onSnapshot, deleteDoc, limit, startAfter } from 'firebase/firestore';
import ConfirmationModal from '../components/ui/ConfirmationModal';
import { db } from '../firebase';
import { useSearch } from '../context/SearchContext';
import { useConfig } from '../context/ConfigContext';
import { useAuth } from '../context/AuthContext';
import { useLocalServerStore } from '../store/useLocalServerStore';
import CustomerDetailsModal from '../components/customers/CustomerDetailsModal';
import CustomerEditModal from '../components/customers/CustomerEditModal';
import CustomerAddModal from '../components/customers/CustomerAddModal';
import { Users, Crown, UserPlus, Wallet, UserX, Star, Eye, AtSign, Phone, Edit2, Trash2, Loader2, BookOpen, DollarSign, ChevronUp, ChevronDown, FileDown, FileText, Server, Upload} from 'lucide-react';
import LedgerSettlementModal from '../components/customers/LedgerSettlementModal';
import DataImportModal from '../components/common/DataImportModal';
import { generateCustomerListPDF } from '../services/pdf/customerListReport';
import { isTauriEnvironment } from '../utils/tauriUtils';
import { useNotificationStore } from '../store/useNotificationStore';

const CUSTOMERS_CACHE_KEY = 'admin_customers_cache';
const ORDERS_CACHE_KEY = 'admin_orders_cache';

export default function Customers() {
    const [users, setUsers] = useState<any[]>(() => {
        const cache = localStorage.getItem(CUSTOMERS_CACHE_KEY);
        return cache ? JSON.parse(cache) : [];
    });
    const [orders, setOrders] = useState<any[]>(() => {
        const cache = localStorage.getItem(ORDERS_CACHE_KEY);
        return cache ? JSON.parse(cache) : [];
    });
    const [loading, setLoading] = useState(users.length === 0);
    const [lastDoc, setLastDoc] = useState<any>(null);
    const [hasMore, setHasMore] = useState(true);
    const [activeTab, setActiveTab] = useState('All');
    const [selectedCustomer, setSelectedCustomer] = useState<any>(null);
    const [editingCustomer, setEditingCustomer] = useState<any>(null);
    const [confirmDelete, setConfirmDelete] = useState<{ isOpen: boolean; id: string; name: string }>({ isOpen: false, id: '', name: '' });
    const [confirmLoadAll, setConfirmLoadAll] = useState(false);
    const [settlingCustomer, setSettlingCustomer] = useState<any>(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [isSearching, setIsSearching] = useState(false);
    const [isFetchingAll, setIsFetchingAll] = useState(false);
    const [showStats, setShowStats] = useState(true);
    const [searchCache, setSearchCache] = useState<Record<string, any[]>>({});
    const [isAddingCustomer, setIsAddingCustomer] = useState(false);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [isMoreDropdownOpen, setIsMoreDropdownOpen] = useState(false);

    const [pageSize, setPageSize] = useState(() => {
        return Number(localStorage.getItem('admin_customers_page_size')) || 20;
    });

    const { searchQuery } = useSearch();
    const { branding, settings: configSettings, features } = useConfig();
    const { activeBranchId } = useAuth();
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

    const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore();
    const restaurantName = configSettings?.restaurantName || branding.restaurantName || "Our Restaurant";

    // Smart IP resolution for Mongo mode
    const getTargetIp = () => {
        if (!mongoIp) return '127.0.0.1';
        const host = window.location.hostname;
        const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
        return isLocal ? '127.0.0.1' : mongoIp;
    };

    const fetchSqliteUsers = async (size = pageSize) => {
        if (searchQuery.trim()) return; // Don't overwrite search results
        try {
            const { sqliteService } = await import('../services/sqliteService');
            await sqliteService.initialize();
            const rows = await sqliteService.query('SELECT id, data FROM customers');
            const allData = rows.map((r: any) => {
                const parsed = JSON.parse(r.data);
                return {
                    ...parsed,
                    id: parsed.id || r.id,
                    createdAt: parsed.createdAt ? { seconds: Math.floor(new Date(parsed.createdAt).getTime() / 1000) } : null
                };
            });
            // Sort by createdAt date descending
            const sortedData = allData.sort((a: any, b: any) => {
                const dateA = a.createdAt?.seconds || 0;
                const dateB = b.createdAt?.seconds || 0;
                return dateB - dateA;
            });
            
            // Limit to size for active presentation
            const sliced = sortedData.slice(0, size);
            setUsers(sliced);
            setHasMore(allData.length > size);
            setLastDoc(null);
            localStorage.setItem(CUSTOMERS_CACHE_KEY, JSON.stringify(sliced));
            setLoading(false);
        } catch (err) {
            console.error('SQLite customer fetch error:', err);
            setLoading(false);
        }
    };

    const fetchSqliteOrders = async () => {
        try {
            const { sqliteService } = await import('../services/sqliteService');
            await sqliteService.initialize();
            const rows = await sqliteService.query('SELECT id, data FROM orders');
            const allOrders = rows.map((r: any) => ({ id: r.id, ...JSON.parse(r.data) }));
            setOrders(allOrders);
            localStorage.setItem(ORDERS_CACHE_KEY, JSON.stringify(allOrders));
        } catch (err) {
            console.error('SQLite orders fetch error:', err);
        }
    };

    const fetchInitialUsers = async (size = pageSize) => {
        setLoading(true);
        try {
            // --- TAURI DESKTOP MODE ---
            if (isTauriEnvironment()) {
                const { mongoService } = await import('../services/mongoService');
                const data = await mongoService.find('customers', {}, size);
                const normalized = data.map((c: any) => ({
                    ...c,
                    createdAt: c.createdAt ? { seconds: Math.floor(new Date(c.createdAt).getTime() / 1000) } : null
                }));
                setUsers(normalized);
                setHasMore(data.length === size);
                setLastDoc(null);
                localStorage.setItem(CUSTOMERS_CACHE_KEY, JSON.stringify(normalized));
                setLoading(false);
                return;
            }

            // --- SQLITE MODE ---
            if (isSqliteLocalEnabled) {
                await fetchSqliteUsers(size);
                return;
            }

            // --- MONGO MODE ---
            if (isMongoLocalEnabled) {
                const ip = getTargetIp();
                const res = await fetch(`http://${ip}:3001/api/customers?limit=${size}`);
                if (!res.ok) throw new Error('Failed to fetch customers from local server');
                const { data } = await res.json();
                
                // Normalize createdAt for consistency with Firebase format
                const normalized = data.map((c: any) => ({
                    ...c,
                    createdAt: c.createdAt ? { seconds: Math.floor(new Date(c.createdAt).getTime() / 1000) } : null
                }));
                
                setUsers(normalized);
                setHasMore(data.length === size);
                setLastDoc(null);
                localStorage.setItem(CUSTOMERS_CACHE_KEY, JSON.stringify(normalized));
                return;
            }

            // --- FIREBASE MODE ---
            const usersRef = collection(db, 'users');
            const usersQuery = query(usersRef, limit(size));

            const snapshot = await getDocs(usersQuery);
            const userData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as any));

            const sortedData = userData.sort((a: any, b: any) => {
                const dateA = a.createdAt?.seconds || 0;
                const dateB = b.createdAt?.seconds || 0;
                return dateB - dateA;
            });

            setUsers(sortedData);
            setLastDoc(snapshot.docs[snapshot.docs.length - 1]);
            setHasMore(snapshot.docs.length === size);
            localStorage.setItem(CUSTOMERS_CACHE_KEY, JSON.stringify(sortedData));
        } catch (err) {
            console.error("Error fetching users:", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        let unsubscribeOrders = () => {};
        const { isMongoLocalEnabled, isSqliteLocalEnabled, isLocalFirst, mongoIp, localServerIp } = useLocalServerStore.getState();
        const isLocal = isLocalFirst || isMongoLocalEnabled || isSqliteLocalEnabled;

        if (isLocal) {
            const fetchLocalOrders = async () => {
                try {
                    if (isTauriEnvironment()) {
                        const { mongoService } = await import('../services/mongoService');
                        const orderData = await mongoService.find('orders', {}, 500);
                        setOrders(orderData);
                        localStorage.setItem(ORDERS_CACHE_KEY, JSON.stringify(orderData));
                        return;
                    }
                    if (isSqliteLocalEnabled) {
                        fetchSqliteOrders();
                    } else {
                        const targetIp = isMongoLocalEnabled ? (mongoIp || localServerIp || '127.0.0.1') : (localServerIp || '127.0.0.1');
                        const res = await fetch(`http://${targetIp}:3001/api/orders?limit=500`);
                        if (res.ok) {
                            const result = await res.json();
                            const orderData = result.data || [];
                            setOrders(orderData);
                            localStorage.setItem(ORDERS_CACHE_KEY, JSON.stringify(orderData));
                        }
                    }
                } catch (err) {
                    console.error("Local orders fetch error:", err);
                }
            };

            const fetchLocalUsers = async () => {
                try {
                    if (isTauriEnvironment()) {
                        const { mongoService } = await import('../services/mongoService');
                        const data = await mongoService.find('customers', {}, pageSize);
                        const normalized = (data || []).map((c: any) => ({
                            ...c,
                            createdAt: c.createdAt ? { seconds: Math.floor(new Date(c.createdAt).getTime() / 1000) } : null
                        }));
                        setUsers(normalized);
                        localStorage.setItem(CUSTOMERS_CACHE_KEY, JSON.stringify(normalized));
                        setLoading(false);
                        return;
                    }
                    if (isSqliteLocalEnabled) {
                        fetchSqliteUsers();
                    } else {
                        const targetIp = isMongoLocalEnabled ? (mongoIp || localServerIp || '127.0.0.1') : (localServerIp || '127.0.0.1');
                        const res = await fetch(`http://${targetIp}:3001/api/customers?limit=${pageSize}`);
                        if (res.ok) {
                            const { data } = await res.json();
                            const normalized = (data || []).map((c: any) => ({
                                ...c,
                                createdAt: c.createdAt ? { seconds: Math.floor(new Date(c.createdAt).getTime() / 1000) } : null
                            }));
                            setUsers(normalized);
                            localStorage.setItem(CUSTOMERS_CACHE_KEY, JSON.stringify(normalized));
                            setLoading(false);
                        }
                    }
                } catch (err) {
                    console.error("Local users fetch error:", err);
                    setLoading(false);
                }
            };

            fetchLocalOrders();
            fetchLocalUsers();
            const interval = setInterval(() => {
                fetchLocalOrders();
                fetchLocalUsers();
            }, 5000);

            return () => clearInterval(interval);
        } else {
            const qConstraints: any[] = [
                orderBy('createdAt', 'desc'),
                limit(500)
            ];
            if (activeBranchId && activeBranchId !== 'all') {
                qConstraints.push(where('branchId', '==', activeBranchId));
            }

            const ordersQuery = query(
                collection(db, 'orders'),
                ...qConstraints
            );
            unsubscribeOrders = onSnapshot(ordersQuery, (snapshot) => {
                const orderData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                setOrders(orderData);
                localStorage.setItem(ORDERS_CACHE_KEY, JSON.stringify(orderData));
            });

            fetchInitialUsers();

            return () => {
                unsubscribeOrders();
            };
        }
    }, [activeBranchId, isSqliteLocalEnabled, isMongoLocalEnabled, pageSize]);

    useEffect(() => {
        const queryStr = searchQuery.trim();
        if (!queryStr) {
            const cache = localStorage.getItem(CUSTOMERS_CACHE_KEY);
            if (cache) setUsers(JSON.parse(cache));
            return;
        }

        const executeSearch = async () => {
            if (searchCache[queryStr]) {
                setUsers(searchCache[queryStr]);
                return;
            }

            setIsSearching(true);
            try {
                // --- TAURI DESKTOP MODE SEARCH ---
                if (isTauriEnvironment()) {
                    const { mongoService } = await import('../services/mongoService');
                    const results = await mongoService.find('customers', {
                        $or: [
                            { displayName: { $regex: queryStr, $options: 'i' } },
                            { phoneNumber: { $regex: queryStr, $options: 'i' } },
                            { whatsappNumber: { $regex: queryStr, $options: 'i' } },
                            { email: { $regex: queryStr, $options: 'i' } },
                            { searchKeywords: queryStr.toLowerCase() }
                        ]
                    }, 50);
                    const normalized = results.map((c: any) => ({
                        ...c,
                        createdAt: c.createdAt ? { seconds: Math.floor(new Date(c.createdAt).getTime() / 1000) } : null
                    }));
                    setUsers(normalized);
                    setSearchCache(prev => ({ ...prev, [queryStr]: normalized }));
                    return;
                }

                // --- SQLITE MODE SEARCH ---
                if (isSqliteLocalEnabled) {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();
                    const wild = `%${queryStr}%`;
                    const rows = await sqliteService.query(
                        "SELECT id, data FROM customers WHERE id LIKE ? OR data LIKE ? LIMIT 50",
                        [wild, wild]
                    );
                    const results = rows.map((row: any) => {
                        const parsed = JSON.parse(row.data);
                        return {
                            ...parsed,
                            id: parsed.id || row.id,
                            createdAt: parsed.createdAt ? { seconds: Math.floor(new Date(parsed.createdAt).getTime() / 1000) } : null
                        };
                    });
                    setUsers(results);
                    setSearchCache(prev => ({ ...prev, [queryStr]: results }));
                    return;
                }

                // --- MONGO MODE SEARCH ---
                if (isMongoLocalEnabled) {
                    const ip = getTargetIp();
                    const res = await fetch(`http://${ip}:3001/api/customers?search=${encodeURIComponent(queryStr)}&limit=50`);
                    if (!res.ok) throw new Error('Local search failed');
                    const { data } = await res.json();
                    const normalized = data.map((c: any) => ({
                        ...c,
                        createdAt: c.createdAt ? { seconds: Math.floor(new Date(c.createdAt).getTime() / 1000) } : null
                    }));
                    if (normalized.length > 0) {
                        setUsers(normalized);
                        setSearchCache(prev => ({ ...prev, [queryStr]: normalized }));
                    }
                    return;
                }

                // --- FIREBASE SEARCH ---
                const isNumeric = /^\+?[\d\s-]+$/.test(queryStr);
                let results: any[] = [];

                if (isNumeric) {
                    let clean = queryStr.replace(/[\s-+]/g, '');
                    if (clean.startsWith('92')) clean = clean.slice(2);
                    if (clean.startsWith('0')) clean = clean.slice(1);

                    const variations = ['0' + clean, '+92' + clean, '92' + clean, clean];
                    const qExact = query(collection(db, 'users'), where('phoneNumber', 'in', variations), limit(20));
                    const snapExact = await getDocs(qExact);
                    results = snapExact.docs.map(doc => ({ id: doc.id, ...doc.data() }));

                    if (results.length === 0 && clean.length >= 3) {
                        const p0 = '0' + clean;
                        const q0 = query(collection(db, 'users'), where('phoneNumber', '>=', p0), where('phoneNumber', '<=', p0 + '\uf8ff'), limit(20));
                        const s0 = await getDocs(q0);
                        results = s0.docs.map(doc => ({ id: doc.id, ...doc.data() }));

                        if (results.length === 0) {
                            const p92 = '+92' + clean;
                            const q92 = query(collection(db, 'users'), where('phoneNumber', '>=', p92), where('phoneNumber', '<=', p92 + '\uf8ff'), limit(20));
                            const s92 = await getDocs(q92);
                            results = s92.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                        }
                    }
                } else if (queryStr.length >= 2) {
                    const queryLower = queryStr.toLowerCase();

                    const qSmart = query(
                        collection(db, 'users'),
                        where('searchKeywords', 'array-contains', queryLower),
                        limit(20)
                    );
                    const snapSmart = await getDocs(qSmart);
                    results = snapSmart.docs.map(doc => ({ id: doc.id, ...doc.data() }));

                    if (results.length === 0) {
                        const capitalized = queryStr.charAt(0).toUpperCase() + queryStr.slice(1).toLowerCase();
                        const qName = query(collection(db, 'users'), where('displayName', '>=', capitalized), where('displayName', '<=', capitalized + '\uf8ff'), limit(20));
                        const snapName = await getDocs(qName);
                        results = snapName.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                    }
                }


                if (results.length > 0) {
                    setUsers(results);
                    setSearchCache(prev => ({ ...prev, [queryStr]: results }));
                }
            } catch (err) {
                console.error("Search error:", err);
            } finally {
                setIsSearching(false);
            }
        };

        const timer = setTimeout(executeSearch, 400);
        return () => clearTimeout(timer);
    }, [searchQuery, isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled]);

    const loadMore = async () => {
        // --- TAURI DESKTOP MODE ---
        if (isTauriEnvironment()) {
            const { mongoService } = await import('../services/mongoService');
            const currentCount = users.length;
            const data = await mongoService.find('customers', {}, currentCount + pageSize);
            const normalized = data.map((c: any) => ({
                ...c,
                createdAt: c.createdAt ? { seconds: Math.floor(new Date(c.createdAt).getTime() / 1000) } : null
            }));
            setUsers(normalized);
            setHasMore(data.length === currentCount + pageSize);
            return;
        }

        // --- SQLITE MODE ---
        if (isSqliteLocalEnabled) {
            const currentCount = users.length;
            const newSize = currentCount + pageSize;
            await fetchSqliteUsers(newSize);
            return;
        }

        // In Mongo mode, "load more" just loads a bigger batch
        if (isMongoLocalEnabled) {
            const ip = getTargetIp();
            const currentCount = users.length;
            const res = await fetch(`http://${ip}:3001/api/customers?limit=${currentCount + pageSize}`);
            if (!res.ok) return;
            const { data } = await res.json();
            const normalized = data.map((c: any) => ({
                ...c,
                createdAt: c.createdAt ? { seconds: Math.floor(new Date(c.createdAt).getTime() / 1000) } : null
            }));
            setUsers(normalized);
            setHasMore(data.length === currentCount + pageSize);
            return;
        }

        if (!lastDoc || !hasMore) return;

        const nextQuery = query(
            collection(db, 'users'),
            orderBy('createdAt', 'desc'),
            startAfter(lastDoc),
            limit(pageSize)
        );

        const snapshot = await getDocs(nextQuery);
        const newUsers = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        setUsers(prev => {
            const combined = [...prev, ...newUsers];
            localStorage.setItem(CUSTOMERS_CACHE_KEY, JSON.stringify(combined.slice(0, 100)));
            return combined;
        });
        setLastDoc(snapshot.docs[snapshot.docs.length - 1]);
        setHasMore(snapshot.docs.length === pageSize);
    };

    const loadAll = async () => {
        setConfirmLoadAll(false);
        setIsFetchingAll(true);
        try {
            // --- TAURI DESKTOP MODE ---
            if (isTauriEnvironment()) {
                const { mongoService } = await import('../services/mongoService');
                const data = await mongoService.find('customers', {}, 10000);
                const normalized = data.map((c: any) => ({
                    ...c,
                    createdAt: c.createdAt ? { seconds: Math.floor(new Date(c.createdAt).getTime() / 1000) } : null
                }));
                setUsers(normalized);
                setHasMore(false);
                setLastDoc(null);
                localStorage.setItem(CUSTOMERS_CACHE_KEY, JSON.stringify(normalized.slice(0, 100)));
                return;
            }

            // --- SQLITE MODE ---
            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();
                const rows = await sqliteService.query('SELECT id, data FROM customers');
                const allData = rows.map((r: any) => {
                    const parsed = JSON.parse(r.data);
                    return {
                        ...parsed,
                        id: parsed.id || r.id,
                        createdAt: parsed.createdAt ? { seconds: Math.floor(new Date(parsed.createdAt).getTime() / 1000) } : null
                    };
                });
                const sortedData = allData.sort((a: any, b: any) => {
                    const dateA = a.createdAt?.seconds || 0;
                    const dateB = b.createdAt?.seconds || 0;
                    return dateB - dateA;
                });
                setUsers(sortedData);
                setHasMore(false);
                setLastDoc(null);
                localStorage.setItem(CUSTOMERS_CACHE_KEY, JSON.stringify(sortedData.slice(0, 100)));
                return;
            }

            // --- MONGO MODE ---
            if (isMongoLocalEnabled) {
                const ip = getTargetIp();
                const res = await fetch(`http://${ip}:3001/api/customers?limit=10000`);
                if (!res.ok) throw new Error('Failed to load all customers from local server');
                const { data } = await res.json();
                const normalized = data.map((c: any) => ({
                    ...c,
                    createdAt: c.createdAt ? { seconds: Math.floor(new Date(c.createdAt).getTime() / 1000) } : null
                }));
                setUsers(normalized);
                setHasMore(false);
                setLastDoc(null);
                localStorage.setItem(CUSTOMERS_CACHE_KEY, JSON.stringify(normalized.slice(0, 100)));
                return;
            }

            // --- FIREBASE MODE ---
            const usersRef = collection(db, 'users');
            let q;

            if (activeTab === 'Ledger') {
                q = query(usersRef, orderBy('createdAt', 'desc'));
            } else if (activeTab === 'Active Orders') {
                q = query(usersRef, where('totalOrders', '>', 0), orderBy('totalOrders', 'desc'));
            } else if (activeTab === 'VIP Members') {
                q = query(usersRef, orderBy('createdAt', 'desc'));
            } else {
                q = query(usersRef, orderBy('createdAt', 'desc'));
            }

            const snapshot = await getDocs(q);
            const allUsers = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

            setUsers(allUsers);
            setHasMore(snapshot.docs.length >= 10000);
            setLastDoc(null);

            localStorage.setItem(CUSTOMERS_CACHE_KEY, JSON.stringify(allUsers.slice(0, 100)));
        } catch (err) {
            console.error("Error loading all users:", err);
            alert("Protocol Failure: Could not sync full database.");
        } finally {
            setIsFetchingAll(false);
        }
    };

    const customerData = useMemo(() => {
        return users.map(user => {
            const userOrders = orders.filter(order => order.uid === user.id);
            const totalSpent = user.totalSpent || userOrders.reduce((sum: number, order: any) => sum + (order.total || 0), 0);
            const totalOrders = user.totalOrders || userOrders.length;

            const lastOrder = userOrders.length > 0
                ? userOrders.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0))[0]
                : null;

            let status = 'Active';
            let statusType = 'active';

            if (user.isBlocked) {
                status = 'Blocked';
                statusType = 'blocked';
            } else if (
                user.isVipManual === true ||
                (configSettings && (
                    totalSpent >= (configSettings.vipThresholdSpend || 5000) ||
                    totalOrders >= (configSettings.vipThresholdOrders || 10)
                ))
            ) {
                status = 'VIP Member';
                statusType = 'vip';
            } else if (totalOrders === 0) {
                const now = new Date().getTime();
                const joined = user.createdAt?.seconds ? user.createdAt.seconds * 1000 : now;
                if (now - joined < 7 * 24 * 60 * 60 * 1000) {
                    status = 'New Customer';
                    statusType = 'new';
                } else {
                    status = 'Inactive';
                    statusType = 'inactive';
                }
            }

            return {
                ...user,
                totalOrders,
                totalSpent,
                lastOrderDate: lastOrder?.createdAt,
                status,
                statusType
            };
        });
    }, [users, orders, configSettings]);

    const filteredCustomers = useMemo(() => {
        return customerData.filter(customer => {
            const search = (searchQuery || '').toLowerCase();
            const matchesSearch =
                customer.displayName?.toLowerCase().includes(search) ||
                customer.email?.toLowerCase().includes(search) ||
                customer.phoneNumber?.includes(search) ||
                customer.whatsappNumber?.includes(search);

            const matchesTab =
                activeTab === 'All' ||
                (activeTab === 'VIP Members' && customer.statusType === 'vip') ||
                (activeTab === 'Active Orders' && customer.totalOrders > 0) ||
                (activeTab === 'Ledger' && (customer.isLedgerEnabled || (customer.ledgerBalance || 0) > 0));

            return matchesSearch && matchesTab;
        });
    }, [customerData, searchQuery, activeTab]);

    const stats = useMemo(() => {
        const total = customerData.length;
        const vips = customerData.filter(c => c.statusType === 'vip').length;
        const recentSignups = customerData.filter(c => {
            const now = new Date().getTime();
            const joined = c.createdAt?.seconds ? c.createdAt.seconds * 1000 : now;
            return (now - joined) < 7 * 24 * 60 * 60 * 1000;
        }).length;
        const avgLTV = total > 0
            ? Math.round(customerData.reduce((sum, c) => sum + c.totalSpent, 0) / total)
            : 0;
        const totalLedgerBalance = customerData.reduce((sum, c) => sum + (c.ledgerBalance || 0), 0);

        return { total, vips, recentSignups, avgLTV, totalLedgerBalance };
    }, [customerData]);

    const handleExportCSV = async () => {
        try {
            const headers = ['Name', 'Email', 'Phone', 'Total Orders', 'Total Spent', 'Status', 'Joined Date'];
            const csvData = filteredCustomers.map(c => [
                c.displayName || 'Anonymous',
                c.email || '',
                c.phoneNumber || c.whatsappNumber || '',
                c.totalOrders,
                c.totalSpent.toFixed(2),
                c.status,
                c.createdAt?.seconds ? new Date(c.createdAt.seconds * 1000).toLocaleDateString() : ''
            ]);

            const csvContent = [headers, ...csvData].map(row => row.join(',')).join('\n');
            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement('a');
            const url = URL.createObjectURL(blob);
            const fileName = `customers_${new Date().toLocaleDateString().replace(/\//g, '-')}.csv`;
            link.setAttribute('href', url);
            link.setAttribute('download', fileName);
            link.style.visibility = 'hidden';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

            useNotificationStore.getState().addNotification({
                title: '📊 CSV Exported Successfully!',
                message: `Downloaded ${filteredCustomers.length} customer records to ${fileName}`,
                type: 'success'
            });
        } catch (err) {
            console.error("CSV Export error:", err);
            useNotificationStore.getState().addNotification({
                title: 'Export Failed',
                message: 'Failed to generate CSV file.',
                type: 'error'
            });
        }
    };

    const handleExportPDF = async () => {
        try {
            const reportData = filteredCustomers.map(c => ({
                displayName: c.displayName || 'Anonymous',
                email: c.email || 'N/A',
                phoneNumber: c.phoneNumber || c.whatsappNumber || 'N/A',
                totalOrders: c.totalOrders,
                totalSpent: c.totalSpent,
                ledgerBalance: c.ledgerBalance || 0,
                status: c.status,
                joinedDate: c.createdAt?.seconds ? new Date(c.createdAt.seconds * 1000).toLocaleDateString() : 'N/A'
            }));

            const doc = generateCustomerListPDF(reportData, restaurantName);
            const fileName = `Customer_Directory_${new Date().toLocaleDateString().replace(/\//g, '-')}.pdf`;
            doc.save(fileName);

            useNotificationStore.getState().addNotification({
                title: '📄 PDF Exported Successfully!',
                message: `Generated customer directory report with ${filteredCustomers.length} records.`,
                type: 'success'
            });
        } catch (err) {
            console.error("PDF Export error:", err);
            useNotificationStore.getState().addNotification({
                title: 'Export Failed',
                message: 'Failed to generate PDF document.',
                type: 'error'
            });
        }
    };


    if (loading) {
        return (
            <div className="flex flex-col gap-8 w-full max-w-[1600px] mx-auto animate-pulse">
                <div className="h-20 bg-surface rounded-2xl border border-border-subtle"></div>
                <div className="grid grid-cols-4 gap-6">
                    {[1, 2, 3, 4].map(i => <div key={i} className="h-32 bg-surface rounded-2xl border border-border-subtle"></div>)}
                </div>
                <div className="h-96 bg-surface rounded-2xl border border-border-subtle"></div>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-6 md:gap-8 pb-10 no-print animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* Page Header - Responsive */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-1">
                    <h1 className="text-2xl md:text-3xl font-black text-text-main tracking-tighter uppercase">Customer List</h1>
                    <p className="text-text-muted text-xs md:text-sm italic font-medium">Manage and view your restaurant's customer data</p>
                </div>
                <div className="flex items-center gap-2 w-full lg:w-auto">
                    <button
                        onClick={() => setShowStats(!showStats)}
                        className="flex-1 lg:flex-none flex items-center justify-center gap-2.5 px-5 py-2.5 rounded-xl bg-surface-light border border-border-subtle text-text-muted text-[10px] font-black uppercase tracking-widest hover:bg-surface-lighter hover:text-text-main transition-all cursor-pointer shadow-lg"
                        title={showStats ? "Hide Stats" : "Show Stats"}
                    >
                        {showStats ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        {showStats ? "Hide" : "Stats"}
                    </button>
                    {/* More Actions Dropdown */}
                    <div className="relative flex-1 lg:flex-none">
                        <button
                            onClick={() => setIsMoreDropdownOpen(!isMoreDropdownOpen)}
                            className="w-full flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-surface-light border border-border-subtle text-text-main text-[10px] font-black uppercase tracking-widest hover:bg-surface-lighter hover:border-primary/40 transition-all cursor-pointer shadow-lg"
                        >
                            <span>More</span>
                            <ChevronDown className={`w-3.5 h-3.5 text-text-muted transition-transform duration-200 ${isMoreDropdownOpen ? 'rotate-180' : ''}`} />
                        </button>

                        {isMoreDropdownOpen && (
                            <>
                                <div
                                    className="fixed inset-0 z-[90]"
                                    onClick={() => setIsMoreDropdownOpen(false)}
                                />
                                <div className="absolute top-full right-0 mt-2 w-48 bg-surface border border-border-subtle rounded-2xl shadow-2xl p-1.5 z-[100] animate-in fade-in slide-in-from-top-2 duration-200">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setIsMoreDropdownOpen(false);
                                            handleExportPDF();
                                        }}
                                        className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all cursor-pointer text-text-main hover:bg-surface-lighter hover:text-primary group/item"
                                    >
                                        <FileText className="w-4 h-4 text-primary group-hover/item:scale-110 transition-transform" />
                                        <span className="text-[10px] font-black uppercase tracking-wider">Export PDF</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setIsMoreDropdownOpen(false);
                                            handleExportCSV();
                                        }}
                                        className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all cursor-pointer text-text-main hover:bg-surface-lighter hover:text-green-500 group/item border-t border-border-subtle mt-1 pt-2.5"
                                    >
                                        <FileDown className="w-4 h-4 text-green-500 group-hover/item:scale-110 transition-transform" />
                                        <span className="text-[10px] font-black uppercase tracking-wider">Export CSV</span>
                                    </button>
                                    {features?.dataImport !== false && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setIsMoreDropdownOpen(false);
                                                setIsImportModalOpen(true);
                                            }}
                                            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all cursor-pointer text-text-main hover:bg-surface-lighter hover:text-primary group/item border-t border-border-subtle mt-1 pt-2.5"
                                        >
                                            <Upload className="w-4 h-4 text-primary group-hover/item:scale-110 transition-transform" />
                                            <span className="text-[10px] font-black uppercase tracking-wider">Import Data</span>
                                        </button>
                                    )}
                                </div>
                            </>
                        )}
                    </div>

                    <button
                        onClick={() => setIsAddingCustomer(true)}
                        className="flex-1 lg:flex-none flex items-center justify-center gap-2.5 px-5 py-2.5 rounded-xl bg-primary text-black text-[10px] font-black uppercase tracking-widest hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer shadow-xl shadow-primary/20"
                    >
                        <UserPlus className="w-4 h-4" />
                        Add Customer
                    </button>
                </div>
            </div>

            <DataImportModal
                isOpen={isImportModalOpen}
                onClose={() => setIsImportModalOpen(false)}
                targetEntity="customers"
                onImportSuccess={() => fetchInitialUsers()}
            />

            {/* Hyper-Responsive Stats Grid */}
            {showStats && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 md:gap-6 animate-in fade-in slide-in-from-top-4 duration-500">
                    <CustomerStatCard
                        icon={<Users className="w-8 h-8 md:w-10 md:h-10 text-primary" />}
                        iconSmall={<Users className="w-5 h-5 font-black" />}
                        label="Total Customers"
                        value={stats.total.toLocaleString()}
                        trend="Total registered users"
                        noTrend
                    />
                    <CustomerStatCard
                        icon={<Crown className="w-8 h-8 md:w-10 md:h-10 text-primary" />}
                        iconSmall={<Crown className="w-5 h-5 font-black" />}
                        label="VIP Members"
                        value={stats.vips.toString()}
                        trend="High spending customers"
                        noTrend
                    />
                    <CustomerStatCard
                        icon={<UserPlus className="w-8 h-8 md:w-10 md:h-10 text-primary" />}
                        iconSmall={<UserPlus className="w-5 h-5 font-black" />}
                        label="New This Week"
                        value={stats.recentSignups.toString()}
                        trend="Recently joined"
                        noTrend
                    />
                    <CustomerStatCard
                        icon={<Wallet className="w-8 h-8 md:w-10 md:h-10 text-primary" />}
                        iconSmall={<Wallet className="w-5 h-5 font-black" />}
                        label="Average Spending"
                        value={`${stats.avgLTV}`}
                        trend="Average per customer"
                        isPrimaryValue
                        noTrend
                    />
                    <CustomerStatCard
                        icon={<BookOpen className="w-8 h-8 md:w-10 md:h-10 text-blue-500" />}
                        iconSmall={<BookOpen className="w-5 h-5 font-black text-blue-500" />}
                        label="Khata Balance"
                        value={`${stats.totalLedgerBalance}`}
                        trend="Total outstanding credit"
                        noTrend
                    />
                </div>
            )}

            {/* Adaptive Context Bar */}
            <div className="bg-surface border border-border-subtle rounded-2xl p-2 md:p-2.5 flex flex-col md:flex-row gap-4 md:gap-6 items-center justify-between shadow-2xl relative overflow-hidden">
                <div className="grid grid-cols-[minmax(0,1fr)] w-full md:w-auto overflow-hidden">
                    <div className="flex items-center gap-2 overflow-x-auto pb-2 md:pb-0 custom-scrollbar pt-1">
                        {['All', 'VIP Members', 'Ledger', 'Active Orders'].map(tab => (
                            <button
                                key={tab}
                                onClick={() => setActiveTab(tab)}
                                className={`px-4 py-2 rounded-lg border text-[10px] uppercase tracking-widest transition-all whitespace-nowrap cursor-pointer font-black ${activeTab === tab ? 'bg-primary text-black border-primary shadow-lg shadow-primary/10' : 'border-border-subtle bg-surface-light text-text-muted hover:text-text-main hover:border-border-subtle/60'}`}
                            >
                                {tab === 'All' ? 'All Customers' : tab}
                            </button>
                        ))}
                    </div>
                </div>
                <div className="flex items-center gap-4 px-2">
                    {!isSearching && hasMore && (
                        <button
                            onClick={() => setConfirmLoadAll(true)}
                            disabled={isFetchingAll}
                            className="text-[9px] font-black text-primary uppercase tracking-widest hover:underline disabled:opacity-30 cursor-pointer"
                        >
                            {isFetchingAll ? 'Syncing...' : 'Load All'}
                        </button>
                    )}
                    <div className="text-[10px] font-black uppercase tracking-[0.2em] text-text-body flex items-center gap-2">
                        {isSearching ? (
                            <span className="flex items-center gap-2 text-primary animate-pulse">
                                <Loader2 className="w-3 h-3 animate-spin" />
                                Searching...
                            </span>
                        ) : (
                            <>{filteredCustomers.length} Customers found</>
                        )}
                    </div>
                </div>
            </div>

            {/* Multi-view Customer List */}
            <div className="bg-surface border border-border-subtle rounded-[2rem] md:rounded-[2.5rem] shadow-[0_0_100px_rgba(0,0,0,0.4)] overflow-hidden relative min-w-0">
                <div className="absolute top-0 left-0 w-1 h-full bg-primary opacity-10"></div>

                {/* Desktop High-Density View (md and above) */}
                <div className="hidden md:block overflow-x-auto no-scrollbar">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-surface-light border-b border-border-subtle text-[9px] font-black uppercase tracking-[0.2em] text-text-body">
                                <th className="px-8 py-6">Customer Details</th>
                                <th className="px-8 py-6">Contact Info</th>
                                <th className="px-8 py-6">Orders</th>
                                <th className="px-8 py-6">Total Spent</th>
                                <th className="px-8 py-6">Status</th>
                                <th className="px-8 py-6 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y border-border-subtle">
                            {filteredCustomers.map(customer => (
                                <CustomerRow
                                    key={customer.id}
                                    image={customer.photoURL}
                                    initials={customer.displayName?.split(' ').map((n: string) => n[0]).join('').toUpperCase() || '??'}
                                    name={customer.displayName || 'Anonymous'}
                                    joinDate={`${customer.createdAt?.seconds ? new Date(customer.createdAt.seconds * 1000).toLocaleDateString() : 'Joined Date: N/A'}`}
                                    email={customer.email || 'No Email'}
                                    phone={customer.phoneNumber || customer.whatsappNumber || 'No Phone'}
                                    orders={`${customer.totalOrders} Orders`}
                                    lastOrder={customer.lastOrderDate?.seconds ? `Last Order: ${new Date(customer.lastOrderDate.seconds * 1000).toLocaleDateString()}` : 'No orders yet'}
                                    spent={`${customer.totalSpent.toFixed(0)}`}
                                    ledgerBalance={customer.ledgerBalance || 0}
                                    isLedgerEnabled={customer.isLedgerEnabled}
                                    status={customer.status}
                                    statusType={customer.statusType}
                                    isSynced={customer.isSynced !== false && customer.sync !== false && customer.synced !== false}
                                    onView={() => setSelectedCustomer(customer)}
                                    onEdit={() => setEditingCustomer(customer)}
                                    onDelete={() => setConfirmDelete({ isOpen: true, id: customer.id, name: customer.displayName || 'Anonymous Customer' })}
                                    onSettle={() => setSettlingCustomer(customer)}
                                />
                            ))}
                            {filteredCustomers.length === 0 && (
                                <tr>
                                    <td colSpan={6} className="px-8 py-32 text-center opacity-30 grayscale">
                                        <div className="flex flex-col items-center gap-4">
                                            <UserX className="w-12 h-12 text-text-muted" />
                                            <p className="text-[10px] font-black uppercase tracking-[0.2em]">No Customers Found</p>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Mobile Identity Cards View (md below) */}
                <div className="md:hidden divide-y border-border-subtle p-4 space-y-4">
                    {filteredCustomers.length === 0 ? (
                        <div className="px-8 py-20 text-center opacity-30 grayscale">
                            <div className="flex flex-col items-center gap-4">
                                <UserX className="w-10 h-10 text-gray-500" />
                                <p className="text-[10px] font-black uppercase tracking-[0.2em]">No Customers Found</p>
                            </div>
                        </div>
                    ) : (
                        filteredCustomers.map(customer => (
                            <div
                                key={customer.id}
                                className="bg-dark/20 border border-border-subtle rounded-3xl p-5 space-y-5 active:bg-surface-light transition-colors"
                            >
                                <div className="flex justify-between items-start">
                                    <div className="flex items-center gap-4">
                                        <div className="size-14 rounded-2xl bg-surface-lighter border border-border-subtle shrink-0 overflow-hidden relative">
                                            {customer.photoURL ? (
                                                <img src={customer.photoURL} alt={customer.displayName} className="size-full object-cover" />
                                            ) : (
                                                <div className="size-full flex items-center justify-center font-black text-xs text-primary bg-primary/10">
                                                    {(customer.displayName?.[0] || '?').toUpperCase()}
                                                </div>
                                            )}
                                            {customer.statusType === 'vip' && (
                                                <div className="absolute -top-1 -right-1 size-5 bg-primary rounded-full border-2 border-surface flex items-center justify-center">
                                                    <Star className="w-3 h-3 text-black fill-current" />
                                                </div>
                                            )}
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <p className="text-text-main font-black text-sm uppercase truncate tracking-tight">{customer.displayName || 'Anonymous Customer'}</p>
                                                {isMongoLocalEnabled && (
                                                    <span
                                                        title={customer.isSynced !== false && customer.sync !== false && customer.synced !== false ? 'Synced to Cloud' : 'Sync Pending'}
                                                        className={`shrink-0 ${customer.isSynced !== false && customer.sync !== false && customer.synced !== false ? 'text-green-500' : 'text-red-500 animate-pulse'}`}
                                                    >
                                                        <Server size={10} />
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-text-muted text-[8px] font-black uppercase tracking-widest mt-1">Joined: {customer.createdAt?.seconds ? new Date(customer.createdAt.seconds * 1000).toLocaleDateString() : 'N/A'}</p>
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => setSelectedCustomer(customer)}
                                        className="size-10 flex items-center justify-center rounded-2xl bg-surface-light border border-border-subtle text-text-muted active:text-primary transition-colors"
                                    >
                                        <Eye className="w-5 h-5" />
                                    </button>
                                </div>

                                <div className="grid grid-cols-1 gap-3">
                                    <div className="flex items-center gap-3 px-3 py-2 bg-surface-lighter rounded-xl border border-border-subtle">
                                        <AtSign className="w-3 h-3 text-text-muted" />
                                        <p className="text-[10px] text-text-muted/80 font-bold truncate tracking-tight">{customer.email || 'N/A'}</p>
                                    </div>
                                    <div className="flex items-center gap-3 px-3 py-2 bg-surface-lighter rounded-xl border border-border-subtle">
                                        <Phone className="w-3 h-3 text-text-muted" />
                                        <p className="text-[10px] text-text-muted/80 font-bold tracking-widest">{customer.phoneNumber || customer.whatsappNumber || 'N/A'}</p>
                                    </div>
                                </div>

                                <div className="flex gap-2">
                                    <button
                                        onClick={() => setSelectedCustomer(customer)}
                                        className="flex-1 py-3.5 bg-primary/10 border border-primary/20 rounded-2xl text-[9px] font-black text-primary uppercase tracking-widest"
                                    >
                                        View Details
                                    </button>
                                    {customer.isLedgerEnabled && (
                                        <button
                                            onClick={(e) => { e.stopPropagation(); setSettlingCustomer(customer); }}
                                            className="size-12 flex items-center justify-center bg-blue-500/10 border border-blue-500/20 rounded-2xl text-blue-500 active:bg-blue-500 active:text-white transition-all shadow-lg shadow-blue-500/5 cursor-pointer"
                                            title="Settle Ledger"
                                        >
                                            <DollarSign className="w-5 h-5" />
                                        </button>
                                    )}
                                    <button
                                        onClick={() => setEditingCustomer(customer)}
                                        className="size-12 flex items-center justify-center bg-surface-light border border-border-subtle rounded-2xl text-text-muted active:text-primary transition-colors cursor-pointer"
                                    >
                                        <Edit2 className="w-5 h-5" />
                                    </button>
                                </div>
                            </div>
                        ))
                    )}
                </div>

                {/* Professional Pagination Footer */}
                <div className="px-6 md:px-8 py-6 border-t border-border-subtle flex flex-col md:flex-row justify-between items-center gap-6 bg-surface-lighter">
                    {/* Left: Info & Batch Selection */}
                    <div className="flex flex-col md:flex-row items-center gap-4 w-full md:w-auto">
                        <p className="text-[10px] font-black uppercase tracking-widest text-text-muted italic flex items-center gap-2">
                            <Users className="w-3 h-3 text-primary" />
                            Showing <span className="text-primary">{filteredCustomers.length}</span> verified records
                        </p>

                        <div className="flex items-center gap-2 bg-surface p-1 rounded-xl border border-border-subtle group hover:border-primary/30 transition-all shadow-inner">
                            <span className="text-[9px] font-black uppercase tracking-widest text-text-muted px-2 py-1">Batch:</span>
                            {([20, 50, 100] as const).map((size) => (
                                <button
                                    key={size}
                                    onClick={() => {
                                        setPageSize(size);
                                        localStorage.setItem('admin_customers_page_size', size.toString());
                                        fetchInitialUsers(size);
                                    }}
                                    className={`px-4 py-1.5 rounded-lg text-[9px] font-black transition-all active:scale-95 ${pageSize === size
                                        ? 'bg-primary text-black shadow-lg shadow-primary/20'
                                        : 'text-text-muted hover:bg-surface-light hover:text-text-main'
                                        }`}
                                >
                                    {size}
                                </button>
                            ))}
                            <button
                                onClick={() => setConfirmLoadAll(true)}
                                disabled={isFetchingAll}
                                className={`px-4 py-1.5 rounded-lg text-[9px] font-black transition-all text-text-muted hover:bg-surface-light hover:text-text-main disabled:opacity-50`}
                            >
                                {isFetchingAll ? <Loader2 className="animate-spin" size={10} /> : 'ALL'}
                            </button>
                        </div>
                    </div>

                    {/* Right: Load More Button */}
                    {hasMore && !isFetchingAll && (
                        <button
                            onClick={loadMore}
                            className="group flex items-center gap-3 px-10 py-3.5 bg-primary text-black rounded-2xl text-[10px] font-black uppercase tracking-widest hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer shadow-xl shadow-primary/20 w-full md:w-auto justify-center"
                        >
                            Load Next Batch
                            <ChevronDown className="w-3 h-3 group-hover:translate-y-0.5 transition-transform" />
                        </button>
                    )}
                </div>
            </div>

            {/* Modals */}
            {selectedCustomer && (
                <CustomerDetailsModal
                    customer={selectedCustomer}
                    onClose={() => setSelectedCustomer(null)}
                />
            )}

            {editingCustomer && (
                <CustomerEditModal
                    key={editingCustomer.id}
                    customer={editingCustomer}
                    onClose={() => setEditingCustomer(null)}
                    onSuccess={(updatedData) => {
                        setUsers(prev => {
                            const updated = prev.map(u => u.id === editingCustomer.id ? { ...u, ...updatedData } : u);
                            localStorage.setItem(CUSTOMERS_CACHE_KEY, JSON.stringify(updated));
                            return updated;
                        });
                        setSearchCache({});
                    }}
                />
            )}

            {isAddingCustomer && (
                <CustomerAddModal
                    onClose={() => setIsAddingCustomer(false)}
                    onSuccess={(newData) => {
                        setUsers(prev => [newData, ...prev]);
                        localStorage.setItem(CUSTOMERS_CACHE_KEY, JSON.stringify([newData, ...users]));
                        setSearchCache({});
                    }}
                />
            )}

            {settlingCustomer && (
                <LedgerSettlementModal
                    key={settlingCustomer.id}
                    customer={settlingCustomer}
                    onClose={() => setSettlingCustomer(null)}
                    onSuccess={(amount) => {
                        setUsers(prev => {
                            const updated = prev.map(u =>
                                u.id === settlingCustomer.id
                                    ? { ...u, ledgerBalance: (u.ledgerBalance || 0) - amount }
                                    : u
                            );
                            localStorage.setItem(CUSTOMERS_CACHE_KEY, JSON.stringify(updated));
                            return updated;
                        });
                        setSearchCache({});
                    }}
                />
            )}

            <ConfirmationModal
                isOpen={confirmDelete.isOpen}
                title="Delete Customer"
                message={`Are you sure you want to permanently delete ${confirmDelete.name}? This action cannot be undone.`}
                confirmText="Delete Now"
                variant="danger"
                isLoading={isDeleting}
                onConfirm={async () => {
                    setIsDeleting(true);
                    try {
                        // --- TAURI DESKTOP MODE ---
                        if (isTauriEnvironment()) {
                            const { mongoService } = await import('../services/mongoService');
                            await mongoService.deleteOne('customers', { id: confirmDelete.id });
                            setUsers(prev => prev.filter(u => u.id !== confirmDelete.id));
                            setConfirmDelete({ isOpen: false, id: '', name: '' });
                            return;
                        }

                        // --- SQLITE MODE ---
                        if (isSqliteLocalEnabled) {
                            const { sqliteService } = await import('../services/sqliteService');
                            await sqliteService.initialize();

                            if (isSqliteCloudSyncEnabled && isOnline) {
                                try {
                                    await deleteDoc(doc(db, 'users', confirmDelete.id));
                                } catch (fbErr) {
                                    console.error('[Customer Delete Cloud Sync failed]', fbErr);
                                }
                            }

                            await sqliteService.run('DELETE FROM customers WHERE id = ?', [confirmDelete.id]);
                            setUsers(prev => prev.filter(u => u.id !== confirmDelete.id));
                            setConfirmDelete({ isOpen: false, id: '', name: '' });
                            return;
                        }

                        // --- MONGO MODE ---
                        if (isMongoLocalEnabled) {
                            const ip = getTargetIp();
                            const res = await fetch(`http://${ip}:3001/api/customers/${confirmDelete.id}`, { method: 'DELETE' });
                            if (!res.ok) throw new Error('Failed to delete customer from local server');
                            setUsers(prev => prev.filter(u => u.id !== confirmDelete.id));
                        } else {
                            // --- FIREBASE MODE ---
                            await deleteDoc(doc(db, 'users', confirmDelete.id));
                        }
                        setConfirmDelete({ isOpen: false, id: '', name: '' });
                    } catch (err) {
                        console.error("Error deleting customer:", err);
                    } finally {
                        setIsDeleting(false);
                    }
                }}
                onClose={() => setConfirmDelete({ isOpen: false, id: '', name: '' })}
            />

            <ConfirmationModal
                isOpen={confirmLoadAll}
                title="Load All Customers?"
                message={`Are you sure you want to load the complete customer list for '${activeTab}'? This may take a moment and consume more data.`}
                confirmText="Yes, Load All"
                variant="primary"
                isLoading={isFetchingAll}
                onConfirm={loadAll}
                onClose={() => setConfirmLoadAll(false)}
            />
        </div>
    );
}

function CustomerStatCard({ icon, iconSmall, label, value, trend, isPrimaryValue }: any) {
    return (
        <div className="bg-surface border border-border-subtle p-6 md:p-8 rounded-[1.8rem] md:rounded-[2rem] relative overflow-hidden group hover:border-primary/20 transition-all duration-500 shadow-xl min-h-[160px] flex flex-col justify-between">
            <div className="absolute -right-4 -top-4 opacity-[0.03] group-hover:opacity-[0.1] transition-all duration-700 transform group-hover:scale-110 group-hover:-rotate-12 translate-x-4 -translate-y-4">
                {icon}
            </div>

            <div className="relative z-10 flex flex-col h-full justify-between gap-4">
                <div className="space-y-4 flex-1">
                    <div className="size-10 rounded-xl bg-surface-light border border-border-subtle flex items-center justify-center text-primary group-hover:scale-110 group-hover:bg-primary/10 transition-all duration-500">
                        {iconSmall}
                    </div>
                    <div>
                        <p className="text-text-body text-[9px] font-black uppercase tracking-[0.25em] mb-1.5">{label}</p>
                        <h3 className={`text-2xl font-black tracking-tight group-hover:text-primary transition-colors ${isPrimaryValue ? 'text-primary' : 'text-text-main'}`}>{value}</h3>
                    </div>
                </div>

                <p className="text-text-muted text-[8px] font-black p-2 rounded-lg bg-surface-light/30 border border-border-subtle uppercase tracking-widest inline-block w-fit">
                    {trend}
                </p>
            </div>
        </div>
    );
}

function CustomerRow({
    initials, image, name, joinDate, email, phone, orders, lastOrder, spent, ledgerBalance, isLedgerEnabled, status, statusType, onView, onEdit, onDelete, onSettle, isSynced
}: any) {
    const { isMongoLocalEnabled } = useLocalServerStore();
    const statusClasses: any = {
        vip: 'bg-primary/10 text-primary border-primary/20',
        active: 'bg-green-500/10 text-green-500 border-green-500/20',
        new: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
        inactive: 'bg-surface-light text-text-muted border-border-subtle',
        blocked: 'bg-red-500/10 text-red-500 border-red-500/20'
    };

    return (
        <tr
            onClick={onView}
            className="hover:bg-surface-light transition-colors group cursor-pointer"
        >
            <td className="px-8 py-6">
                <div className="flex items-center gap-4">
                    <div className="size-11 rounded-xl bg-surface-lighter border border-border-subtle shrink-0 overflow-hidden relative group-hover:border-primary/30 transition-all duration-300">
                        {image ? (
                            <img src={image} alt={name} className="size-full object-cover grayscale-[0.5] group-hover:grayscale-0 transition-all" />
                        ) : (
                            <div className={`size-full flex items-center justify-center font-black text-xs ${statusType === 'vip' ? 'text-primary' : 'text-text-muted'}`}>
                                {initials}
                            </div>
                        )}
                        <div className="absolute inset-0 bg-primary/5 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-text-main font-black text-sm uppercase tracking-tight group-hover:text-primary transition-colors truncate">{name}</p>
                            {isMongoLocalEnabled && (
                                <span
                                    title={isSynced ? 'Synced to Cloud' : 'Sync Pending'}
                                    className={`shrink-0 ${isSynced ? 'text-green-500' : 'text-red-500 animate-pulse'}`}
                                >
                                    <Server size={10} />
                                </span>
                            )}
                        </div>
                        <p className="text-text-body text-[9px] font-black uppercase tracking-widest mt-1">{joinDate}</p>
                    </div>
                </div>
            </td>
            <td className="px-8 py-6">
                <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-[10px] font-black text-text-body uppercase tracking-tight group-hover:text-text-main transition-colors">
                        <AtSign className="w-3 h-3 text-text-body/60" />
                        {email}
                    </div>
                    <div className="flex items-center gap-2 text-[9px] font-bold text-text-muted uppercase tracking-widest">
                        <Phone className="w-3 h-3 text-text-muted/60" />
                        {phone}
                    </div>
                </div>
            </td>
            <td className="px-8 py-6">
                <div className="space-y-1">
                    <p className="text-text-body font-black text-xs uppercase tracking-tight">{orders}</p>
                    <p className="text-[9px] font-black text-text-muted uppercase tracking-widest">{lastOrder}</p>
                </div>
            </td>
            <td className={`px-8 py-6 text-sm font-black whitespace-nowrap ${statusType === 'vip' ? 'text-primary' : 'text-text-main'}`}>
                <div className="flex flex-col">
                    <span>{spent}</span>
                    {ledgerBalance > 0 && (
                        <span className="text-[9px] text-blue-500 mt-1 uppercase tracking-tighter">
                            Khata: {ledgerBalance.toFixed(0)}
                        </span>
                    )}
                </div>
            </td>
            <td className="px-8 py-6">
                <span className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-[9px] font-black uppercase border tracking-widest shadow-sm ${statusClasses[statusType]}`}>
                    <span className={`size-1.5 rounded-full ${statusType === 'vip' ? 'bg-primary shadow-[0_0_8px_rgba(212,175,55,0.5)]' : statusType === 'active' ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]' : 'bg-text-muted'}`}></span>
                    {status}
                </span>
            </td>
            <td className="px-8 py-6 text-right">
                <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-all duration-300 transform translate-x-2 group-hover:translate-x-0">
                    <button
                        onClick={(e) => { e.stopPropagation(); onView(); }}
                        className="size-9 flex items-center justify-center bg-surface-light border border-border-subtle rounded-xl text-text-muted hover:text-text-main transition-all cursor-pointer"
                    >
                        <Eye className="w-5 h-5" />
                    </button>
                    <button
                        onClick={(e) => { e.stopPropagation(); onEdit(); }}
                        className="size-9 flex items-center justify-center bg-surface-light border border-border-subtle rounded-xl text-text-muted hover:text-primary transition-all cursor-pointer"
                    >
                        <Edit2 className="w-5 h-5" />
                    </button>
                    {isLedgerEnabled && (
                        <button
                            onClick={(e) => { e.stopPropagation(); onSettle(); }}
                            className="size-9 flex items-center justify-center bg-blue-500/10 border border-blue-500/20 rounded-xl text-blue-500 hover:bg-blue-500 hover:text-white transition-all cursor-pointer shadow-lg shadow-blue-500/5"
                            title="Settle Ledger"
                        >
                            <DollarSign className="w-5 h-5" />
                        </button>
                    )}
                    <button
                        onClick={(e) => { e.stopPropagation(); onDelete(); }}
                        className="size-9 flex items-center justify-center bg-surface-light border border-border-subtle rounded-xl text-text-muted hover:text-red-500 transition-all cursor-pointer"
                    >
                        <Trash2 className="w-5 h-5" />
                    </button>
                </div>
            </td>
        </tr>
    );
}
