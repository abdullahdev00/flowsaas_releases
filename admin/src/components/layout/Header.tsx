import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { sqliteService } from '../../services/sqliteService';
import { db, auth } from '../../firebase';
import { useSpeechToText } from '../../hooks/useSpeechToText';
import { createPortal } from 'react-dom';
import { useSearch } from '../../context/SearchContext';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts';
import ConfirmationModal from '../ui/ConfirmationModal';
import { doc, setDoc, serverTimestamp, onSnapshot, getDoc, runTransaction } from 'firebase/firestore';
import { format } from 'date-fns';
import { useConfig } from '../../context/ConfigContext';
import { useTheme } from '../../context/ThemeContext';
import { usePlan } from '../../context/PlanContext';
import PlanModal from './PlanModal';
import QRScannerModal from '../common/QRScannerModal';
import BranchSelectorModal from './BranchSelectorModal';
import BackgroundScanner from '../common/BackgroundScanner';
import DataModeSyncModal from './DataModeSyncModal';
import LocalServerConfigModal from './LocalServerConfigModal';
import { PrinterConfigModal } from './PrinterConfigModal';
import { QRCodeCanvas } from 'qrcode.react';
import {
    ChevronDown,
    Camera,
    Eye,
    EyeOff,
    Menu,
    Search,
    LogOut,
    Sun,
    Moon,
    ShieldCheck,
    Clock,
    Timer,
    CheckCircle2,
    Bell,
    Trash2,
    Info,
    AlertTriangle,
    X,
    Volume2,
    VolumeX,
    Keyboard,
    Mic,
    MicOff,
    MoreVertical,
    Settings2,
    ToggleLeft,
    ToggleRight,
    Zap,
    Building2,
    Database,
    Cloud,
    Printer,
    PhoneCall,
    Lock,
    Wifi
} from 'lucide-react';
import { useNotificationStore } from '../../store/useNotificationStore';
import { useMenuStore } from '../../store/useMenuStore';
import { useLocalServerStore } from '../../store/useLocalServerStore';



const isElectron = !!(window as any).isElectron;

interface HeaderProps {
    onMenuClick: () => void;
    onOpenShortcuts: () => void;
}

export default function Header({ onMenuClick, onOpenShortcuts }: HeaderProps) {
    const { searchQuery, setSearchQuery } = useSearch();
    const { name: authName, role: authRole, user, permissions: authPermissions, walletBalance, shiftStart: authShiftStart, shiftEnd: authShiftEnd, activeBranchId, setActiveBranchId, branchAccess, businessId, isFirebaseLegacy } = useAuth();
    const { branches, sync: syncMenu } = useMenuStore();
    const {
        isLocalFirst, setLocalFirst,
        isLocalServerEnabled, setLocalServerEnabled,
        isMongoLocalEnabled, setMongoLocalEnabled,
        isServerOnline,
        isMongoOnline, setMongoOnline,
        localServerIp, setLocalServerIp, setServerOnline,
        mongoIp, setMongoIp,
        autoSync, setAutoSync,
        setAutoDiscover,
        setBroadcastedIp,
        setLastBroadcastTime,
        detectedIps: storeDetectedIps,
        isSqliteLocalEnabled,
        databaseType
    } = useLocalServerStore();

    const [sqliteWalletBalance, setSqliteWalletBalance] = useState<number | null>(null);
    const [sqliteStaffProfile, setSqliteStaffProfile] = useState<any>(null);

    const role = (isSqliteLocalEnabled && sqliteStaffProfile?.role) ? sqliteStaffProfile.role : authRole;
    const isSuperAdmin = role?.toLowerCase() === 'superadmin';
    const permissions = (isSqliteLocalEnabled && sqliteStaffProfile?.permissions) ? sqliteStaffProfile.permissions : authPermissions;
    const shiftStart = (isSqliteLocalEnabled && sqliteStaffProfile?.shiftStart) ? sqliteStaffProfile.shiftStart : authShiftStart;
    const shiftEnd = (isSqliteLocalEnabled && sqliteStaffProfile?.shiftEnd) ? sqliteStaffProfile.shiftEnd : authShiftEnd;
    const name = (isSqliteLocalEnabled && sqliteStaffProfile?.name) ? sqliteStaffProfile.name : authName;
    
    const [isPairingModalOpen, setIsPairingModalOpen] = useState(false);
    const [pairingMode, setPairingMode] = useState<'local' | 'tunnel'>('local');
    const [localServerInfo, setLocalServerInfo] = useState<{ ips: Array<{ name: string, address: string }> }>({ ips: [] });
    const [selectedLocalIp, setSelectedLocalIp] = useState<string>('');
    const [activeTunnelUrl, setActiveTunnelUrl] = useState<string | null>(null);

    // Fetch local server info (IPs) & cloud tunnel URL when pairing modal is open
    useEffect(() => {
        if (isPairingModalOpen) {
            const targetIp = mongoIp || localServerIp || 'localhost';
            
            // 1. Fetch IPs from local-server
            fetch(`http://${targetIp}:3001/api/system/info`)
                .then(res => res.json())
                .then(data => {
                    if (data.success && data.ips) {
                        setLocalServerInfo({ ips: data.ips });
                        // Default to the first detected IP if none selected
                        const defaultIp = data.ips[0]?.address || '';
                        setSelectedLocalIp(prev => prev || defaultIp);
                    }
                })
                .catch(err => console.warn("Failed to fetch host IP in Header:", err));

            // 2. Fetch active tunnel URL (from local server /status, or Firestore branch doc)
            const fetchActiveTunnel = async () => {
                try {
                    const res = await fetch(`http://${targetIp}:3001/status?branchId=${activeBranchId}&databaseType=${databaseType}`, { signal: AbortSignal.timeout(1500) });
                    if (res.ok) {
                        const data = await res.json();
                        if (data.tunnelUrl) {
                            setActiveTunnelUrl(data.tunnelUrl);
                            return;
                        }
                    }
                } catch (_) {
                    // Ignore and fallback to Firestore
                }

                if (activeBranchId && activeBranchId !== 'all') {
                    try {
                        const docSnap = await getDoc(doc(db, 'branches', activeBranchId));
                        if (docSnap.exists()) {
                            const data = docSnap.data();
                            if (data.tunnelUrl) {
                                setActiveTunnelUrl(data.tunnelUrl);
                            }
                        }
                    } catch (e) {
                        console.error('Failed to fetch active tunnel url in Header:', e);
                    }
                }
            };
            fetchActiveTunnel();
        }
    }, [isPairingModalOpen, activeBranchId, mongoIp, localServerIp]);

    const hasCallerIdAccess = isSuperAdmin || permissions?.includes('caller-id');
    const terminalToken = useMemo(() => {
        let tok = localStorage.getItem('caller_id_terminal_token');
        if (!tok) {
            tok = 'term_' + Math.random().toString(36).substring(2, 11) + '_' + Date.now().toString(36);
            localStorage.setItem('caller_id_terminal_token', tok);
        }
        return tok;
    }, []);

    const [isIpConfigOpen, setIsIpConfigOpen] = useState(false);
    const [tempIp, setTempIp] = useState(localServerIp);

    // Update tempIp when localServerIp changes (auto-discovery)
    useEffect(() => {
        setTempIp(localServerIp);

        const isDev = import.meta.env.MODE === 'development';
        // Safety: If we are on web and somehow set to localhost, force Remote Node (unless in Dev mode)
        if (!isElectron && !isDev && localServerIp === 'localhost') {
            setAutoDiscover(true);
            setTempIp('');
            setLocalServerIp('');
        }
    }, [localServerIp, isElectron]);

    const [isBranchSwitcherOpen, setIsBranchSwitcherOpen] = useState(false);
    const { theme, toggleTheme } = useTheme();
    const [isCheckingOut, setIsCheckingOut] = useState(false);
    const { plan, isExpired } = usePlan();
    const location = useLocation();
    const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
    const [isProfileOpen, setIsProfileOpen] = useState(false);
    const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
    const { settings } = useConfig();
    const isShopOpen = settings?.isOpen ?? false;
    const [todayAttendance, setTodayAttendance] = useState<any>(null);
    const [isNotificationOpen, setIsNotificationOpen] = useState(false);
    const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
    const [showNotificationSettings, setShowNotificationSettings] = useState(false);
    const [isModeSyncModalOpen, setIsModeSyncModalOpen] = useState(false);
    const [pendingLocalFirst, setPendingLocalFirst] = useState(false);
    const [isSyncInProgress, setIsSyncInProgress] = useState(false);
    const [shouldSyncOnSwitch, setShouldSyncOnSwitch] = useState(true);
    const [cloudCounter, setCloudCounter] = useState<number | null>(null);
    const [localCounter, setLocalCounter] = useState<number | null>(null);
    const [isLoadingCounters, setIsLoadingCounters] = useState(false);
    const [isPrinterConfigOpen, setIsPrinterConfigOpen] = useState(false);
    const {
        notifications,
        markAsRead,
        markAllAsRead,
        clearRead,
        clearAll,
        removeNotification,
        unreadCount,
        isMuted,
        toggleMute,
        settings: notificationSettings,
        updateSettings,
        addNotification
    } = useNotificationStore();
    const count = unreadCount();

    const isExpiringSoon = useMemo(() => {
        if (!plan?.expiryDate || plan.isLifetime || isExpired) return false;
        const now = new Date();
        const expiry = plan.expiryDate.toDate();
        const diff = expiry.getTime() - now.getTime();
        return diff > 0 && diff <= 1000 * 60 * 60 * 24; // 24 hours
    }, [plan, isExpired]);



    const [localWalletBalance, setLocalWalletBalance] = useState<number | null>(null);

    // Sync Wallet Balance with Local MongoDB if enabled
    useEffect(() => {
        if (!isMongoLocalEnabled || !mongoIp || !user?.email) {
            setLocalWalletBalance(null);
            return;
        }

        const fetchLocalWallet = async () => {
            try {
                // Ensure we use a valid IP format
                const targetIp = (mongoIp === 'localhost' || mongoIp === '127.0.0.1') ? '127.0.0.1' : mongoIp;
                const res = await fetch(`http://${targetIp}:3001/api/admins/${user!.email!.toLowerCase()}`);
                if (res.ok) {
                    const result = await res.json();
                    if (result.success && result.data && result.data.walletBalance !== undefined) {
                        setLocalWalletBalance(result.data.walletBalance);
                    }
                }
            } catch (err) {
                // Silently handle errors to avoid console noise during intermittent connectivity
            }
        };

        fetchLocalWallet();
        const interval = setInterval(fetchLocalWallet, 3000); // Poll every 3 seconds
        return () => clearInterval(interval);
    }, [isMongoLocalEnabled, mongoIp, user?.email]);

    // Sync Wallet Balance & Staff Profile from SQLite if enabled
    useEffect(() => {
        if (!isSqliteLocalEnabled || !user?.email) {
            setSqliteWalletBalance(null);
            setSqliteStaffProfile(null);
            return;
        }

        const fetchSqliteProfile = async () => {
            try {
                const rows = await sqliteService.query(
                    `SELECT data FROM admins WHERE id = ?`,
                    [user!.email!.toLowerCase()]
                );
                if (rows.length > 0 && rows[0].data) {
                    const parsed = typeof rows[0].data === 'string' ? JSON.parse(rows[0].data) : rows[0].data;
                    setSqliteWalletBalance(parsed.walletBalance ?? 0);
                    setSqliteStaffProfile(parsed);
                }
            } catch (err) {
                // Silently handle - SQLite may not be initialized yet
            }
        };

        fetchSqliteProfile();
        const interval = setInterval(fetchSqliteProfile, 3000); // Poll every 3 seconds
        return () => clearInterval(interval);
    }, [isSqliteLocalEnabled, user?.email]);

    const displayWalletBalance = (isSqliteLocalEnabled && sqliteWalletBalance !== null)
        ? sqliteWalletBalance
        : (isMongoLocalEnabled && localWalletBalance !== null) 
            ? localWalletBalance 
            : walletBalance;

    // Plan Expiry Monitoring & Critical Popups
    useEffect(() => {
        if (!plan?.expiryDate || plan.isLifetime || isExpired || !isSuperAdmin) return;

        const checkPlanStatus = () => {
            const now = new Date();
            const expiry = plan.expiryDate.toDate();
            const diff = expiry.getTime() - now.getTime();

            // Monitor within 3 days (approx 72 hours)
            if (diff > 0 && diff <= 1000 * 60 * 60 * 24 * 3.1) {
                const hoursLeft = Math.floor(diff / (1000 * 60 * 60));
                const daysLeft = Math.floor(diff / (1000 * 60 * 60 * 24));

                const lastReminderStr = localStorage.getItem('lastPlanExpiryReminder');
                const lastReminder = lastReminderStr ? parseInt(lastReminderStr) : 0;
                const nowTime = Date.now();
                const oneHour = 60 * 60 * 1000;
                const oneDay = 24 * oneHour;

                let shouldShow = false;

                // Threshold logic: 2 days, 1 day, then every hour for the final 12 hours
                if (daysLeft === 2 && (nowTime - lastReminder) > oneDay) {
                    shouldShow = true;
                } else if (daysLeft === 1 && (nowTime - lastReminder) > oneDay) {
                    shouldShow = true;
                } else if (hoursLeft <= 12 && (nowTime - lastReminder) > oneHour) {
                    shouldShow = true;
                }

                if (shouldShow) {
                    setIsPlanModalOpen(true);
                    localStorage.setItem('lastPlanExpiryReminder', nowTime.toString());
                }
            }
        };

        checkPlanStatus();
        const interval = setInterval(checkPlanStatus, 10 * 60 * 1000); // Check every 10 mins
        return () => clearInterval(interval);
    }, [plan, isExpired, role]);

    const [isAutomationMode, setIsAutomationMode] = useState(false);

    const handleGlobalSpeechResult = useCallback((transcript: string, isFinal: boolean) => {
        // Strip punctuation/periods to handle "clear." or "সাফ।"
        const clean = transcript.toLowerCase().replace(/[.|?|!]/g, "").trim();

        if (isAutomationMode) {
            // High-priority clear commands (Check even interim for speed)
            if (['clear', 'safa', 'khatam', 'saaf', 'cleared'].some(cmd => clean.includes(cmd))) {
                if (isFinal || clean === 'clear' || clean === 'saaf') {
                    setSearchQuery('');
                }
                return;
            }

            // Word-to-number map for better accuracy in noise
            const wordToNum: { [key: string]: string } = {
                'zero': '0', 'one': '1', 'two': '2', 'three': '3', 'four': '4',
                'five': '5', 'six': '6', 'seven': '7', 'eight': '8', 'nine': '9'
            };

            // 1. Try direct digits
            let result = clean.replace(/\D/g, '');

            // 2. If no digits, check for words like "two nine five"
            if (!result) {
                const words = clean.split(/\s+/);
                result = words
                    .map(w => wordToNum[w] || '')
                    .join('');
            }

            if (result.length > 0) {
                setSearchQuery(result);
            }
        } else if (isFinal) {
            // Normal mode behavior (only on final to prevent flickering)
            setSearchQuery(clean);
        }
    }, [isAutomationMode, setSearchQuery]);

    const { isListening, isSupported: speechSupported, startListening, stopListening } = useSpeechToText(handleGlobalSpeechResult, {
        isAutomationMode,
        continuous: true,
        interimResults: true
    });
    // Toggle Automation Mode
    const toggleAutomation = () => {
        const nextState = !isAutomationMode;
        setIsAutomationMode(nextState);

        // If turning ON, start immediately
        if (nextState) {
            setSearchMode('voice');
            if (!isListening) {
                startListening();
            }
        } else {
            // If turning OFF
            stopListening();
        }
    };

    // --- New Universal Search Modes & FAB Logic ---
    const [isScannerOpen, setIsScannerOpen] = useState(false);
    const [isUltraFast, setIsUltraFast] = useState(() => {
        return localStorage.getItem('qr_ultra_fast') === 'true';
    });
    const [searchMode, setSearchMode] = useState<'voice' | 'camera'>(() => {
        return (localStorage.getItem('active_search_mode') as 'voice' | 'camera') || 'voice';
    });
    const [showFAB, setShowFAB] = useState(() => {
        return localStorage.getItem('show_search_fab') !== 'false';
    });
    const [isModeDropdownOpen, setIsModeDropdownOpen] = useState(false);

    useEffect(() => {
        localStorage.setItem('active_search_mode', searchMode);
    }, [searchMode]);

    useEffect(() => {
        localStorage.setItem('show_search_fab', String(showFAB));
    }, [showFAB]);

    useEffect(() => {
        localStorage.setItem('qr_ultra_fast', String(isUltraFast));
    }, [isUltraFast]);

    // Safety cleanup: Stop mic if switching to camera
    useEffect(() => {
        if (searchMode === 'camera' && isListening) {
            stopListening();
        }
    }, [searchMode, isListening, stopListening]);

    const handleFABClick = () => {
        if (searchMode === 'camera') {
            if (isUltraFast) {
                setIsUltraFast(false);
                return;
            }
            setIsScannerOpen(true);
        } else {
            if (isListening) stopListening();
            else startListening();
        }
    };

    const searchInputRef = useRef<HTMLInputElement>(null);

    // Add Keyboard Shortcut (Alt+Q) to trigger active search mode
    // Add Alt+K to focus search bar
    useKeyboardShortcuts({
        'alt+q': handleFABClick,
        'alt+k': () => searchInputRef.current?.focus()
    });

    // Listen to today's attendance for the logged-in user
    useEffect(() => {
        if (!user?.email) return;
        const dateStr = new Date().toISOString().slice(0, 10); // format(new Date(), 'yyyy-MM-dd');
        const docId = `${user.email.toLowerCase()}_${dateStr}`;

        // SQLite mode: poll attendance from local DB
        if (isSqliteLocalEnabled) {
            const fetchSqliteAttendance = async () => {
                try {
                    const rows = await sqliteService.query(
                        `SELECT data FROM staffattendances WHERE id = ?`,
                        [docId]
                    );
                    if (rows.length > 0 && rows[0].data) {
                        const parsed = typeof rows[0].data === 'string' ? JSON.parse(rows[0].data) : rows[0].data;
                        setTodayAttendance(parsed);
                    } else {
                        setTodayAttendance(null);
                    }
                } catch (err) {
                    // Silently handle
                }
            };

            fetchSqliteAttendance();
            const interval = setInterval(fetchSqliteAttendance, 5000);
            return () => clearInterval(interval);
        }

        // Default: Firestore real-time listener
        const unsub = onSnapshot(doc(db, 'staff_attendance', docId), (snap) => {
            setTodayAttendance(snap.exists() ? snap.data() : null);
        });
        return () => unsub();
    }, [user?.email, isSqliteLocalEnabled]);


    // Filter branches by businessId if not in legacy mode
    const tenantBranches = useMemo(() => {
        if (!isFirebaseLegacy && businessId) {
            return branches.filter(b => !b.businessId || b.businessId === businessId);
        }
        return branches;
    }, [branches, businessId, isFirebaseLegacy]);

    const activeBranch = tenantBranches.find(b => b.id === activeBranchId);
    const accessibleBranches = useMemo(() => {
        return role === 'superadmin'
            ? tenantBranches
            : tenantBranches.filter(b => branchAccess.includes(b.id));
    }, [tenantBranches, role, branchAccess]);

    // Auto-select branch on startup/refresh:
    // - If only 1 branch exists, auto-select it.
    // - If 2 or more branches exist:
    //   - If the last selected branch in localStorage is valid, select it.
    //   - Otherwise, default to 'all' (if superadmin) or first accessible branch.
    useEffect(() => {
        if (branches.length === 0) return; // Wait until branches are loaded

        const savedBranchId = localStorage.getItem('pos_active_branch_id');
        
        if (accessibleBranches.length === 1) {
            const singleBranchId = accessibleBranches[0].id;
            if (activeBranchId !== singleBranchId) {
                setActiveBranchId(singleBranchId);
            }
        } else if (accessibleBranches.length >= 2) {
            // Check if saved branch is in the accessible list
            const isSavedValid = savedBranchId && (
                savedBranchId === 'all' 
                    ? (role === 'superadmin') 
                    : accessibleBranches.some(b => b.id === savedBranchId)
            );
            
            if (isSavedValid) {
                if (activeBranchId !== savedBranchId) {
                    setActiveBranchId(savedBranchId!);
                }
            } else {
                // Default to 'all' (for superadmin) or first accessible branch (for staff)
                const defaultId = (role === 'superadmin') ? 'all' : (accessibleBranches[0]?.id || null);
                if (defaultId && activeBranchId !== defaultId) {
                    setActiveBranchId(defaultId);
                }
            }
        }
    }, [accessibleBranches, activeBranchId, role, setActiveBranchId, branches.length]);

    // Update local server IP when branch changes
    const lastBranchId = useRef<string | null>(null);
    useEffect(() => {
        if (activeBranchId !== lastBranchId.current && branches.length > 0) {
            lastBranchId.current = activeBranchId;
            if (activeBranchId && activeBranchId !== 'all') {
                const branch = branches.find(b => b.id === activeBranchId);
                // @ts-ignore - new properties might not be in store yet
                if (branch?.ipAddress) {
                    setLocalServerIp(branch.ipAddress);
                }
                // @ts-ignore
                if (branch?.isLocalFirst !== undefined) {
                    setLocalFirst(branch.isLocalFirst);
                }
                // @ts-ignore
                if (branch?.autoDiscover !== undefined) {
                    setAutoDiscover(branch.autoDiscover);
                }
            }
        }
    }, [activeBranchId, branches]);

    // Mark notifications as read when menu is closed, then auto-clear after delay
    const wasNotifOpen = useRef(false);
    const clearTimerRef = useRef<any>(null);

    useEffect(() => {
        syncMenu('header-global', activeBranchId, businessId, isFirebaseLegacy);
        // We don't unsync header to keep branches/settings alive
    }, [activeBranchId, syncMenu, businessId, isFirebaseLegacy, isLocalFirst, isServerOnline, isMongoLocalEnabled, isMongoOnline, isSqliteLocalEnabled]);

    // Clear search query on page change
    useEffect(() => {
        setSearchQuery('');
    }, [location.pathname, setSearchQuery]);

    // Plan Expiry Reminders (2 days, 1 day, then hourly for last 12h)
    useEffect(() => {
        if (role !== 'superadmin' || !plan || plan.isLifetime || !plan.expiryDate) return;

        const checkReminder = () => {
            try {
                const expiryDate = plan.expiryDate.toDate();
                const now = new Date();
                const msRemaining = expiryDate.getTime() - now.getTime();

                if (msRemaining <= 0) return;

                const daysRemaining = msRemaining / (1000 * 60 * 60 * 24);
                const hoursRemaining = msRemaining / (1000 * 60 * 60);

                const expiryKey = expiryDate.getTime().toString();
                const storageKey = `plan_reminder_meta`;
                const storedData = JSON.parse(localStorage.getItem(storageKey) || '{}');

                // Reset flags if plan has been renewed or changed
                if (storedData.expirySum !== expiryKey) {
                    storedData.expirySum = expiryKey;
                    storedData.shown2d = false;
                    storedData.shown1d = false;
                    storedData.lastHourlyShow = 0;
                }

                let shouldTrigger = false;

                // Stage 1: 2 Days Left
                if (daysRemaining <= 2 && daysRemaining > 1 && !storedData.shown2d) {
                    shouldTrigger = true;
                    storedData.shown2d = true;
                }
                // Stage 2: 1 Day Left
                else if (daysRemaining <= 1 && hoursRemaining > 12 && !storedData.shown1d) {
                    shouldTrigger = true;
                    storedData.shown1d = true;
                }
                // Stage 3: < 12 Hours Left (Hourly Reminders)
                else if (hoursRemaining <= 12) {
                    const lastHourlyShow = storedData.lastHourlyShow || 0;
                    const oneHourMs = 1000 * 60 * 60;
                    if (now.getTime() - lastHourlyShow >= oneHourMs) {
                        shouldTrigger = true;
                        storedData.lastHourlyShow = now.getTime();
                    }
                }

                if (shouldTrigger) {
                    setIsPlanModalOpen(true);
                    localStorage.setItem(storageKey, JSON.stringify(storedData));
                }
            } catch (err) {
                console.warn("Plan reminder check failed:", err);
            }
        };

        checkReminder();
        const interval = setInterval(checkReminder, 60000); // Pulse every minute
        return () => clearInterval(interval);
    }, [plan, role]);

    useEffect(() => {
        if (isNotificationOpen) {
            wasNotifOpen.current = true;
            // Cancel any pending clear if menu is re-opened
            if (clearTimerRef.current) {
                clearTimeout(clearTimerRef.current);
                clearTimerRef.current = null;
            }
        } else if (wasNotifOpen.current) {
            // 1. Mark as read immediately on close
            if (notifications.some(n => !n.isRead)) {
                markAllAsRead();
            }

            // 2. Schedule automatic clear of read notifications after 2 minutes
            if (clearTimerRef.current) clearTimeout(clearTimerRef.current);
            clearTimerRef.current = setTimeout(() => {
                clearRead();
                clearTimerRef.current = null;
            }, 120000); // 2 minutes (Adjusted "kuch time" for better UX)

            wasNotifOpen.current = false;
        }

        return () => {
            if (clearTimerRef.current) {
                // We don't necessarily want to clear on unmount, but good practice to consider
            }
        };
    }, [isNotificationOpen, notifications, markAllAsRead, clearRead]);

    const staffName = name && name !== 'Admin' && name !== 'Superadmin'
        ? name
        : user?.displayName && user.displayName !== 'Admin'
            ? user.displayName
            : user?.email?.split('@')[0] || 'Staff Member';

    const handleLogout = () => {
        auth.signOut();
        setIsLogoutModalOpen(false);
        setIsProfileOpen(false);
    };

    // Mode Sync Logic Handlers
    const handleModeToggle = async (val: boolean) => {
        // Reset states
        setCloudCounter(null);
        setLocalCounter(null);
        setIsLoadingCounters(false);

        setPendingLocalFirst(val);
        setShouldSyncOnSwitch(true); // Default to sync
        setIsModeSyncModalOpen(true);

        // Fetch counters for display
        if (activeBranchId && localServerIp) {
            setIsLoadingCounters(true);
            try {
                // Fetch Cloud Counter
                const counterRef = doc(db, 'branch_counters', activeBranchId);
                const snap = await getDoc(counterRef);
                const cloudVal = snap.exists() ? (snap.data().lastOrderNumber || 0) : 0;
                setCloudCounter(cloudVal);

                // Fetch Local Counter
                const res = await fetch(`http://${localServerIp}:3001/api/orders/counter/current?branchId=${activeBranchId}`);
                if (res.ok) {
                    const data = await res.json();
                    if (data.success) {
                        setLocalCounter(data.orderNumber);
                    }
                }
            } catch (err) {
                console.error("Failed to fetch counter preview:", err);
            } finally {
                setIsLoadingCounters(false);
            }
        }
    };

    const executeModeSwitch = async () => {
        if (shouldSyncOnSwitch && activeBranchId && localServerIp) {
            setIsSyncInProgress(true);
            try {
                if (pendingLocalFirst) {
                    // Pull from Firebase to Local: "ka local mode sync krna ha?"
                    const counterRef = doc(db, 'branch_counters', activeBranchId);
                    const snap = await getDoc(counterRef);
                    if (snap.exists()) {
                        const cloudVal = snap.data().lastOrderNumber || 0;
                        await fetch(`http://${localServerIp}:3001/api/orders/counter/sync`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ branchId: activeBranchId, lastOrderNumber: cloudVal })
                        });
                    }
                } else {
                    // Push from Local to Firebase: "local counter ko firebase sy sync"
                    const res = await fetch(`http://${localServerIp}:3001/api/orders/counter/current?branchId=${activeBranchId}`);
                    if (res.ok) {
                        const data = await res.json();
                        if (data.success) {
                            const localVal = data.orderNumber;
                            const counterRef = doc(db, 'branch_counters', activeBranchId);
                            await runTransaction(db, async (transaction) => {
                                const snap = await transaction.get(counterRef);
                                const currentCloud = snap.exists() ? (snap.data().lastOrderNumber || 0) : 0;
                                if (localVal > currentCloud) {
                                    transaction.set(counterRef, {
                                        lastOrderNumber: localVal,
                                        updatedAt: serverTimestamp()
                                    }, { merge: true });
                                }
                            });
                        }
                    }
                }

                addNotification({
                    title: "Sync Completed",
                    message: `Mode switched and counters aligned successfully.`,
                    type: 'success'
                });
            } catch (err) {
                console.error("Mode switch sync fail:", err);
                addNotification({
                    title: "Sync Failed",
                    message: "Switched mode, but could not align counters.",
                    type: 'warning'
                });
            } finally {
                setIsSyncInProgress(false);
            }
        }

        setLocalFirst(pendingLocalFirst);
        setIsModeSyncModalOpen(false);
    };

    // Determine placeholder based on current page
    const getPlaceholder = () => {
        const path = location.pathname;
        if (path.includes('menu') || path.includes('order-taker')) return "Search menu...";
        if (path.includes('orders')) return "Search orders...";
        if (path.includes('customers')) return "Search users...";
        return "Search...";
    };

    const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowDown' && location.pathname.includes('order-taker')) {
            e.preventDefault();
            const firstCard = document.querySelector('.pos-item-card') as HTMLElement;
            if (firstCard) {
                firstCard.focus();
            }
        }
    };

    return (
        <header className="sticky top-0 z-40 bg-dark/80 backdrop-blur-xl border-b border-border-subtle">
            <div className="h-16 md:h-20 px-4 md:px-6 flex items-center justify-between gap-4 md:gap-8">
            <div className="flex items-center gap-4 flex-1 min-w-0">
                <button
                    onClick={onMenuClick}
                    className="lg:hidden p-2 -ml-2 text-text-muted hover:text-text-main transition-colors cursor-pointer"
                >
                    <Menu className="text-2xl font-bold" size={24} />
                </button>
 
                {/* Search Bar - Optimized for all screens */}
                <div className="flex flex-1 min-w-0 sm:min-w-[150px] md:min-w-[260px] max-w-md relative group">
                    <Search className="absolute left-3 md:left-4 top-1/2 -translate-y-1/2 text-text-muted group-focus-within:text-primary transition-colors text-lg md:text-xl" size={20} />
                    <input
                        ref={searchInputRef}
                        id="product-search-input"
                        className={`w-full bg-surface-light border border-border-subtle rounded-xl md:rounded-2xl py-2 md:py-2.5 pl-10 md:pl-12 text-[10px] md:text-sm text-text-main placeholder-text-muted/50 focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none transition-all group-hover:bg-surface-lighter ${searchQuery ? 'pr-32 md:pr-36' : 'pr-24 md:pr-28'}`}
                        placeholder={`${getPlaceholder()} (Alt + K)`}
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onKeyDown={handleSearchKeyDown}
                    />
                    <div className="absolute right-2 md:right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
                        {searchQuery && (
                            <button
                                onClick={() => setSearchQuery('')}
                                className="p-1.5 md:p-2 text-text-muted hover:text-red-500 hover:bg-red-500/10 rounded-lg md:rounded-xl transition-all cursor-pointer group/clear"
                                title="Clear Search"
                            >
                                <X size={16} className="group-hover/clear:scale-110 transition-transform" />
                            </button>
                        )}

                        {/* Universal Search Modes Dropdown */}
                        <div className="relative">
                            <button
                                onClick={() => setIsModeDropdownOpen(!isModeDropdownOpen)}
                                className="flex items-center gap-1.5 px-2 py-1.5 bg-surface border border-border-subtle rounded-xl hover:border-primary/50 transition-all cursor-pointer group/modedrop"
                            >
                                {searchMode === 'camera' ? (
                                    <div className="flex items-center gap-1">
                                        <Camera size={14} className="text-primary" />
                                        {isUltraFast && <Zap size={10} className="text-yellow-500 fill-yellow-500 animate-pulse" />}
                                    </div>
                                ) : isAutomationMode ? (
                                    <Timer size={14} className="text-primary animate-spin" />
                                ) : (
                                    <Mic size={14} className={isListening ? 'text-primary animate-pulse' : 'text-text-muted'} />
                                )}
                                <ChevronDown size={12} className={`text-text-muted transition-transform duration-300 ${isModeDropdownOpen ? 'rotate-180' : ''}`} />
                            </button>

                            {isModeDropdownOpen && (
                                <>
                                    <div className="fixed inset-0 z-[60]" onClick={() => setIsModeDropdownOpen(false)}></div>
                                    <div className="fixed sm:absolute left-1/2 -translate-x-1/2 sm:left-auto sm:right-0 sm:translate-x-0 top-20 sm:top-full sm:mt-2 w-[calc(100vw-2rem)] max-w-xs sm:w-64 bg-surface/95 backdrop-blur-2xl border border-border-subtle rounded-3xl shadow-2xl z-[70] overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
                                        <div className="p-2 space-y-1">
                                            {/* Mode Selection */}
                                            <button
                                                onClick={() => { setSearchMode('voice'); setIsAutomationMode(false); setIsModeDropdownOpen(false); }}
                                                className={`w-full flex items-center gap-3 p-2.5 rounded-xl transition-all text-[10px] font-black uppercase tracking-widest ${searchMode === 'voice' && !isAutomationMode ? 'bg-primary/10 text-primary' : 'text-text-muted hover:bg-surface-lighter'}`}
                                            >
                                                <Mic size={16} />
                                                <span>Voice Search</span>
                                            </button>

                                            {speechSupported && (
                                                <button
                                                    onClick={() => { toggleAutomation(); setIsModeDropdownOpen(false); }}
                                                    className={`w-full flex items-center gap-3 p-2.5 rounded-xl transition-all text-[10px] font-black uppercase tracking-widest ${isAutomationMode ? 'bg-primary/10 text-primary' : 'text-text-muted hover:bg-surface-lighter'}`}
                                                >
                                                    <Timer size={16} className={isAutomationMode ? 'animate-spin' : ''} />
                                                    <span>Hands-Free (Voice)</span>
                                                </button>
                                            )}

                                            <button
                                                onClick={() => { setSearchMode('camera'); setIsAutomationMode(false); setIsModeDropdownOpen(false); }}
                                                className={`w-full flex items-center gap-3 p-2.5 rounded-xl transition-all text-[10px] font-black uppercase tracking-widest ${searchMode === 'camera' ? 'bg-primary/10 text-primary' : 'text-text-muted hover:bg-surface-lighter'}`}
                                            >
                                                <Camera size={16} />
                                                <span>Camera (QR Scan)</span>
                                            </button>

                                            {searchMode === 'camera' && (
                                                <button
                                                    onClick={() => { setIsUltraFast(!isUltraFast); }}
                                                    className={`w-full flex items-center justify-between p-2.5 rounded-xl transition-all text-[10px] font-black uppercase tracking-widest ${isUltraFast ? 'bg-yellow-500/10 text-yellow-500' : 'text-text-muted hover:bg-surface-lighter'}`}
                                                >
                                                    <div className="flex items-center gap-3">
                                                        <Zap size={16} className={isUltraFast ? 'fill-yellow-500' : ''} />
                                                        <span>Ultra-Fast Mode</span>
                                                    </div>
                                                    <div className={`w-8 h-4 rounded-full relative transition-colors ${isUltraFast ? 'bg-yellow-500' : 'bg-dark/40'}`}>
                                                        <div className={`absolute top-0.5 size-3 bg-white rounded-full transition-all ${isUltraFast ? 'left-[1.25rem]' : 'left-0.5'}`}></div>
                                                    </div>
                                                </button>
                                            )}

                                            <div className="h-px bg-border-subtle my-1"></div>

                                            {/* FAB Toggle */}
                                            <button
                                                onClick={() => { setShowFAB(!showFAB); }}
                                                className="w-full flex items-center justify-between p-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest text-text-muted hover:bg-surface-lighter transition-all"
                                            >
                                                <div className="flex items-center gap-3">
                                                    {showFAB ? <Eye size={16} className="text-primary" /> : <EyeOff size={16} />}
                                                    <span>Floating Button</span>
                                                </div>
                                                <div className={`w-8 h-4 rounded-full relative transition-colors ${showFAB ? 'bg-primary' : 'bg-dark/40'}`}>
                                                    <div className={`absolute top-0.5 size-3 bg-white rounded-full transition-all ${showFAB ? 'left-[1.25rem]' : 'left-0.5'}`}></div>
                                                </div>
                                            </button>
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>

                        {/* Quick Trigger Button - Right inside the search bar */}
                        <button
                            onClick={handleFABClick}
                            className={`flex items-center justify-center p-1.5 md:p-2 rounded-xl border border-border-subtle transition-all cursor-pointer ${isListening || isScannerOpen || (searchMode === 'camera' && isUltraFast)
                                ? 'bg-red-500 text-white shadow-lg shadow-red-500/20'
                                : 'bg-surface text-text-muted hover:text-primary hover:border-primary/50'
                                }`}
                            title={`Execute ${searchMode === 'camera' ? 'QR Scan' : 'Voice Search'} (Alt + Q)`}
                        >
                            {searchMode === 'camera' ? (
                                <div className="relative">
                                    <Camera size={16} />
                                    {isUltraFast && <Zap size={8} className="absolute -top-1 -right-1 text-yellow-500 fill-yellow-500 animate-pulse" />}
                                </div>
                            ) : (isListening ? <MicOff size={16} /> : <Mic size={16} />)}
                        </button>
                    </div>
                </div>
            </div>
            {/* Branch Switcher & Right Side Actions */}
            <div className="flex items-center gap-2 lg:gap-4 relative">

                {/* Branch Switcher */}
                {accessibleBranches.length >= 1 && (
                    <div className="relative">
                        <button
                            onClick={() => setIsBranchSwitcherOpen(true)}
                            className="flex items-center gap-1 lg:gap-1.5 p-1.5 lg:px-2.5 lg:py-1 bg-primary/10 border border-primary/20 rounded-xl hover:bg-primary/20 transition-all cursor-pointer group"
                            title="Switch Branch"
                        >
                            <Building2 size={16} className="text-primary pointer-events-none" />
                            <div className="hidden lg:flex flex-col items-start pointer-events-none">
                                <span className="hidden lg:block text-[8px] font-black text-primary uppercase tracking-widest opacity-70 leading-none mb-0.5 pointer-events-none">Branch</span>
                                <span className="text-[10px] font-bold text-text-main truncate max-w-[80px] lg:max-w-[100px] pointer-events-none">
                                    {activeBranchId === 'all' ? 'All Branches' : (activeBranch?.name || 'Select Branch')}
                                </span>
                            </div>
                            <ChevronDown size={12} className={`hidden lg:block text-text-muted transition-transform duration-300 ${isBranchSwitcherOpen ? 'rotate-180' : ''} pointer-events-none`} />
                        </button>

                        <BranchSelectorModal
                            isOpen={isBranchSwitcherOpen}
                            onClose={() => setIsBranchSwitcherOpen(false)}
                            branches={accessibleBranches}
                            activeBranchId={activeBranchId}
                            onSelect={(id) => {
                                setActiveBranchId(id);
                                setIsBranchSwitcherOpen(false);
                            }}
                            isSuperAdmin={isSuperAdmin}
                        />
                    </div>
                )}

                {/* Desktop Actions - Hidden on Mobile */}
                <div className="hidden md:flex items-center gap-2 md:gap-4">
                    {isSuperAdmin && (
                        <button
                            onClick={() => setIsPlanModalOpen(true)}
                            className={`hidden xl:flex p-2.5 rounded-xl border ${isExpired || isExpiringSoon ? 'text-red-500 bg-red-500/10 border-red-500/20 shadow-red-500/5' : 'text-primary bg-primary/10 border-primary/20'} hover:bg-surface-lighter transition-all cursor-pointer shadow-sm items-center gap-2 group`}
                            title="View System Plan"
                        >
                            <ShieldCheck size={20} className={`${isExpired || isExpiringSoon ? 'text-red-500 animate-pulse' : 'text-primary'} group-hover:scale-110 transition-transform`} />
                            <span className="hidden md:inline text-[9px] font-black uppercase tracking-widest">
                                {isExpired ? 'Expired' : (isExpiringSoon ? 'Renew Soon' : 'Plan')}
                            </span>
                        </button>
                    )}

                    {/* Printer Configuration Button */}
                    <button
                        onClick={() => setIsPrinterConfigOpen(true)}
                        className="hidden xl:inline-flex p-2.5 rounded-xl bg-surface-light border border-border-subtle text-text-muted hover:text-primary hover:bg-surface-lighter transition-all cursor-pointer shadow-sm group"
                        title="Printer Settings"
                    >
                        <Printer size={20} className="group-hover:scale-110 transition-transform" />
                    </button>

                    <button
                        onClick={onOpenShortcuts}
                        className="hidden xl:inline-flex p-2.5 rounded-xl bg-surface-light border border-border-subtle text-text-muted hover:text-primary hover:bg-surface-lighter transition-all cursor-pointer shadow-sm group"
                        title="Keyboard Shortcuts (?)"
                    >
                        <Keyboard size={20} className="group-hover:scale-110 transition-transform" />
                    </button>

                    <button
                        onClick={toggleTheme}
                        className="hidden xl:inline-flex p-2.5 rounded-xl bg-surface-light border border-border-subtle text-text-muted hover:text-primary hover:bg-surface-lighter transition-all cursor-pointer shadow-sm"
                        title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
                    >
                        {theme === 'light' ? <Moon size={20} /> : <Sun size={20} />}
                    </button>


                    <button
                        onClick={() => setIsIpConfigOpen(true)}
                        className={`hidden xl:flex p-1.5 md:p-2.5 rounded-xl border transition-all cursor-pointer shadow-sm items-center gap-2 group ${
                            isMongoLocalEnabled 
                                ? isMongoOnline ? 'bg-green-500/10 border-green-500 text-green-500' : 'bg-orange-500/10 border-orange-500 text-orange-500'
                                : isLocalFirst ? 'bg-primary/20 border-primary text-primary' : 'bg-surface-light border-border-subtle text-text-muted hover:text-primary hover:bg-surface-lighter'
                        }`}
                        title={isMongoLocalEnabled ? `Hybrid DB: ${isMongoOnline ? 'Connected' : 'Searching...'}` : "Configure Data Mode"}
                    >
                        <div className="relative">
                            {isLocalFirst ? <Database size={20} className={(!isMongoLocalEnabled && isServerOnline) ? 'animate-pulse' : ''} /> : <Cloud size={20} />}
                            {isMongoLocalEnabled && (
                                <div className={`absolute -top-1 -right-1 size-2.5 rounded-full border-2 border-dark ${isMongoOnline ? 'bg-green-500' : 'bg-orange-500 animate-ping'}`}></div>
                            )}
                        </div>
                        <div className="hidden lg:flex flex-col items-start leading-none text-left">
                            <span className="text-[8px] font-black uppercase tracking-tight">
                                {isLocalFirst ? 'Local Mode' : 'Cloud Mode'}
                            </span>
                            <span className="text-[10px] font-bold uppercase">
                                {isMongoLocalEnabled ? (isMongoOnline ? 'Connected' : 'Searching...') : 'Active'}
                            </span>
                        </div>
                    </button>


                    {/* Caller ID Pairing (Desktop) */}
                    {hasCallerIdAccess && (
                        <button
                            onClick={() => setIsPairingModalOpen(true)}
                            className="hidden xl:inline-flex p-2.5 rounded-xl bg-surface-light border border-border-subtle text-text-muted hover:text-primary hover:bg-surface-lighter transition-all cursor-pointer shadow-sm group"
                            title="Pair Caller ID App"
                        >
                            <PhoneCall size={20} className="group-hover:scale-110 transition-transform" />
                        </button>
                    )}

                    {/* Notifications Bell (Desktop) */}
                    <button
                        onClick={() => setIsNotificationOpen(!isNotificationOpen)}
                        className={`hidden xl:inline-flex p-2.5 rounded-xl bg-surface-light border border-border-subtle text-text-muted hover:text-primary hover:bg-surface-lighter transition-all cursor-pointer shadow-sm relative group`}
                        title="Notifications"
                    >
                        < Bell size={20} className={`${count > 0 ? 'animate-bounce' : ''} group-hover:scale-110 transition-transform`} />
                        {count > 0 && (
                            <span className="absolute -top-1 -right-1 size-5 bg-red-500 text-white text-[10px] font-black rounded-full flex items-center justify-center border-2 border-dark animate-in zoom-in">
                                {count > 9 ? '9+' : count}
                            </span>
                        )}
                    </button>
                </div>


                {/* Mobile & Medium Screen "More" Menu - 3 Dot Action */}
                <div className="xl:hidden relative">
                    <button
                        onClick={() => setIsMoreMenuOpen(!isMoreMenuOpen)}
                        className={`p-2.5 rounded-xl bg-surface-light border border-border-subtle text-text-muted hover:text-primary hover:bg-surface-lighter transition-all cursor-pointer shadow-sm relative`}
                    >
                        <MoreVertical size={20} />
                        {count > 0 && (
                            <span className="absolute -top-1 -right-1 size-3 bg-red-500 rounded-full border-2 border-dark animate-pulse"></span>
                        )}
                    </button>

                    {isMoreMenuOpen && (
                        <>
                            <div className="fixed inset-0 z-10" onClick={() => setIsMoreMenuOpen(false)}></div>
                            <div className="absolute right-0 mt-4 w-48 bg-surface/95 backdrop-blur-2xl border border-border-subtle rounded-3xl shadow-2xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-4 duration-300">
                                <div className="p-2 space-y-1">
                                    {role === 'superadmin' && (
                                        <button
                                            onClick={() => { setIsPlanModalOpen(true); setIsMoreMenuOpen(false); }}
                                            className={`w-full flex items-center gap-3 p-3 rounded-2xl hover:bg-primary/10 transition-all text-xs font-black uppercase tracking-widest ${isExpired || isExpiringSoon ? 'text-red-500' : 'text-text-muted hover:text-primary'}`}
                                        >
                                            <ShieldCheck size={18} className={isExpired || isExpiringSoon ? 'text-red-500' : ''} />
                                            <span>{isExpired ? 'Expired' : (isExpiringSoon ? 'Renew Soon' : 'Plan')}</span>
                                        </button>
                                    )}

                                    <button
                                        onClick={() => { toggleTheme(); setIsMoreMenuOpen(false); }}
                                        className="w-full flex items-center gap-3 p-3 rounded-2xl hover:bg-primary/10 text-text-muted hover:text-primary transition-all text-xs font-black uppercase tracking-widest"
                                    >
                                        {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
                                        <span>{theme === 'light' ? 'Dark Mode' : 'Light Mode'}</span>
                                    </button>

                                    <button
                                        onClick={() => { setIsIpConfigOpen(true); setIsMoreMenuOpen(false); }}
                                        className={`w-full flex items-center justify-between p-3 rounded-2xl transition-all text-xs font-black uppercase tracking-widest ${
                                            isMongoLocalEnabled
                                                ? isMongoOnline ? 'bg-green-500/10 text-green-500' : 'bg-orange-500/10 text-orange-500'
                                                : isLocalFirst ? 'bg-primary/10 text-primary' : 'text-text-muted hover:bg-primary/10 hover:text-primary'
                                        }`}
                                    >
                                        <div className="flex items-center gap-3">
                                            {isLocalFirst ? <Database size={18} /> : <Cloud size={18} />}
                                            <div className="flex flex-col items-start leading-none">
                                                <span>{isLocalFirst ? 'Local Mode' : 'Cloud Mode'}</span>
                                                {isMongoLocalEnabled && (
                                                    <span className="text-[9px] font-bold mt-1 opacity-80">{isMongoOnline ? 'Hybrid Online' : 'Hybrid Offline'}</span>
                                                )}
                                            </div>
                                        </div>
                                        {isMongoLocalEnabled && (
                                            <div className={`size-2 rounded-full ${isMongoOnline ? 'bg-green-500' : 'bg-orange-500 animate-pulse'}`}></div>
                                        )}
                                    </button>

                                    <button
                                        onClick={() => { setIsNotificationOpen(true); setIsMoreMenuOpen(false); }}
                                        className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-primary/10 text-text-muted hover:text-primary transition-all text-xs font-black uppercase tracking-widest"
                                    >
                                        <div className="flex items-center gap-3">
                                            <Bell size={18} />
                                            <span>Alerts</span>
                                        </div>
                                        {count > 0 && (
                                            <span className="bg-red-500 text-white text-[9px] px-1.5 py-0.5 rounded-full font-black">{count}</span>
                                        )}
                                    </button>

                                    <button
                                        onClick={() => { onOpenShortcuts(); setIsMoreMenuOpen(false); }}
                                        className="w-full flex items-center gap-3 p-3 rounded-2xl hover:bg-primary/10 text-text-muted hover:text-primary transition-all text-xs font-black uppercase tracking-widest"
                                    >
                                        <Keyboard size={18} />
                                        <span>Shortcuts</span>
                                    </button>

                                    {hasCallerIdAccess && (
                                        <button
                                            onClick={() => { setIsPairingModalOpen(true); setIsMoreMenuOpen(false); }}
                                            className="w-full flex items-center gap-3 p-3 rounded-2xl hover:bg-primary/10 text-text-muted hover:text-primary transition-all text-xs font-black uppercase tracking-widest"
                                        >
                                            <PhoneCall size={18} />
                                            <span>Pair Phone</span>
                                        </button>
                                    )}

                                    <button
                                        onClick={() => { setIsPrinterConfigOpen(true); setIsMoreMenuOpen(false); }}
                                        className="w-full flex items-center gap-3 p-3 rounded-2xl hover:bg-primary/10 text-text-muted hover:text-primary transition-all text-xs font-black uppercase tracking-widest"
                                    >
                                        <Printer size={18} />
                                        <span>Printers</span>
                                    </button>
                                </div>
                            </div>
                        </>
                    )}
                </div>


                {/* Shared Notification Dropdown Logic */}
                {isNotificationOpen && (
                    <>
                        <div className="fixed inset-0 z-50" onClick={() => setIsNotificationOpen(false)}></div>
                        <div className="absolute right-0 top-full mt-4 w-80 md:w-96 bg-surface/95 backdrop-blur-2xl border border-border-subtle rounded-3xl shadow-2xl z-[60] overflow-hidden animate-in fade-in slide-in-from-top-4 duration-300">
                            <div className="p-5 border-b border-border-subtle flex items-center justify-between bg-primary/5">
                                <div className="flex items-center gap-2">
                                    <Bell size={18} className="text-primary" />
                                    <h4 className="text-xs font-black text-text-main uppercase tracking-widest">Alerts</h4>
                                </div>
                                <div className="flex items-center gap-3">
                                    <button
                                        onClick={(e) => { e.stopPropagation(); setShowNotificationSettings(!showNotificationSettings); }}
                                        className={`p-2 rounded-xl transition-all cursor-pointer ${showNotificationSettings ? 'bg-primary text-white' : 'bg-primary/10 text-primary'} hover:scale-110`}
                                        title="Notification Settings"
                                    >
                                        <Settings2 size={18} />
                                    </button>
                                    <button
                                        onClick={(e) => { e.stopPropagation(); toggleMute(); }}
                                        className={`p-2 rounded-xl transition-all cursor-pointer ${isMuted ? 'bg-red-500/10 text-red-500' : 'bg-primary/10 text-primary'} hover:scale-110`}
                                        title={isMuted ? "Unmute Alerts" : "Mute Alerts"}
                                    >
                                        {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                                    </button>
                                    {notifications.length > 0 && !showNotificationSettings && (
                                        <button
                                            onClick={(e) => { e.stopPropagation(); clearAll(); }}
                                            className="p-2 text-text-muted hover:text-red-500 hover:bg-red-500/10 rounded-xl transition-all cursor-pointer hover:scale-110"
                                            title="Clear All Notifications"
                                        >
                                            <Trash2 size={20} />
                                        </button>
                                    )}
                                </div>
                            </div>

                            {showNotificationSettings ? (
                                <div className="p-6 space-y-6 animate-in slide-in-from-right-4 duration-300">
                                    <div className="space-y-4">
                                        <h5 className="text-[10px] font-black text-text-muted uppercase tracking-widest border-b border-border-subtle pb-2">Toast Preferences</h5>

                                        {[
                                            { key: 'showErrorToasts', label: 'Critical / Error Alerts', color: 'text-red-500' },
                                            { key: 'showWarningToasts', label: 'Warning / Stock Alerts', color: 'text-yellow-500' },
                                            { key: 'showSuccessToasts', label: 'Success Messages', color: 'text-green-500' },
                                            { key: 'showInfoToasts', label: 'Information Popups', color: 'text-primary' },
                                        ].map((item) => (
                                            <div key={item.key} className="flex items-center justify-between group">
                                                <span className={`text-[11px] font-bold uppercase tracking-tight ${item.color}`}>{item.label}</span>
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        updateSettings({ [item.key]: !notificationSettings[item.key as keyof typeof notificationSettings] });
                                                    }}
                                                    className="cursor-pointer transition-transform active:scale-90"
                                                >
                                                    {notificationSettings[item.key as keyof typeof notificationSettings] ? (
                                                        <ToggleRight className="text-primary" size={20} />
                                                    ) : (
                                                        <ToggleLeft className="text-text-muted opacity-40" size={20} />
                                                    )}
                                                </button>
                                            </div>
                                        ))}
                                    </div>

                                    <div className="pt-4 border-t border-border-subtle/50">
                                        <p className="text-[9px] text-text-muted font-bold leading-relaxed italic">
                                            * Note: Critical inventory alerts are always saved in the feed even if popups are disabled.
                                        </p>
                                    </div>

                                    <button
                                        onClick={() => setShowNotificationSettings(false)}
                                        className="w-full py-3 bg-primary/10 text-primary border border-primary/20 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-primary hover:text-white transition-all"
                                    >
                                        Back to Alerts
                                    </button>
                                </div>
                            ) : (
                                <div className="max-h-[400px] overflow-y-auto no-scrollbar">
                                    {notifications.length === 0 ? (
                                        <div className="p-12 text-center flex flex-col items-center gap-4">
                                            <div className="size-16 rounded-full bg-surface-light flex items-center justify-center text-text-muted/20">
                                                <Bell size={32} />
                                            </div>
                                            <div>
                                                <p className="text-[10px] font-black text-text-main uppercase tracking-widest">Everything is synced</p>
                                                <p className="text-[9px] text-text-muted mt-1 font-bold uppercase tracking-wider">No new alerts at the moment</p>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="divide-y divide-border-subtle/50">
                                            {notifications.map((n) => (
                                                <div
                                                    key={n.id}
                                                    className={`p-4 hover:bg-surface-lighter transition-colors relative group/item cursor-default ${!n.isRead ? 'bg-primary/[0.02]' : ''}`}
                                                    onClick={() => !n.isRead && markAsRead(n.id)}
                                                >
                                                    <div className="flex gap-4">
                                                        <div className={`size-10 rounded-xl shrink-0 flex items-center justify-center border ${n.type === 'error' ? 'bg-red-500/10 text-red-500 border-red-500/20' :
                                                            n.type === 'success' ? 'bg-green-500/10 text-green-500 border-green-500/20' :
                                                                n.type === 'warning' ? 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20' :
                                                                    'bg-primary/10 text-primary border-primary/20'
                                                            }`}>
                                                            {n.type === 'error' ? <AlertTriangle size={18} /> :
                                                                n.type === 'success' ? <CheckCircle2 size={18} /> :
                                                                    n.type === 'warning' ? <AlertTriangle size={18} /> :
                                                                        <Info size={18} />}
                                                        </div>
                                                        <div className="flex-1 min-w-0 pr-6">
                                                            <div className="flex items-center justify-between gap-2">
                                                                <h5 className={`text-[11px] font-black uppercase tracking-tight truncate ${!n.isRead ? 'text-text-main' : 'text-text-muted'}`}>
                                                                    {n.title}
                                                                </h5>
                                                                <span className="text-[8px] font-bold text-text-muted uppercase whitespace-nowrap">
                                                                    {format(n.timestamp, 'HH:mm')}
                                                                </span>
                                                            </div>
                                                            <p className="text-[10px] text-text-muted font-medium mt-1 leading-relaxed line-clamp-2 italic">
                                                                {n.message}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); removeNotification(n.id); }}
                                                        className="absolute top-4 right-4 p-1 rounded-lg text-text-muted hover:text-red-500 hover:bg-red-500/10 opacity-0 group-hover/item:opacity-100 transition-all cursor-pointer"
                                                    >
                                                        <X size={12} />
                                                    </button>
                                                    {!n.isRead && (
                                                        <div className="absolute left-1 top-1/2 -translate-y-1/2 w-1 h-8 bg-primary rounded-full"></div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}

                            {notifications.length > 0 && (
                                <div className="p-3 bg-dark/20 border-t border-border-subtle text-center">
                                    <p className="text-[8px] font-black text-text-muted uppercase tracking-[0.2em]">End of feed</p>
                                </div>
                            )}
                        </div>
                    </>
                )}

                <div className="relative group">
                    <button
                        onClick={() => setIsProfileOpen(!isProfileOpen)}
                        className="flex items-center gap-2 lg:gap-3 pl-0 lg:pl-2 group/avatar cursor-pointer outline-none"
                    >
                        <div className="hidden lg:flex flex-col items-end mr-1">
                            <p className="text-[10px] font-black text-text-main tracking-widest uppercase truncate max-w-[150px]">
                                {staffName}
                            </p>
                            <span className="text-[8px] text-primary font-bold uppercase tracking-wider opacity-70">
                                {role || 'Staff'}
                            </span>
                        </div>
                        <div className={`size-9 md:size-10 rounded-xl md:rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center ring-2 transition-all ring-offset-2 ring-offset-dark overflow-hidden ${isShopOpen ? 'ring-green-500 border-green-500/40' : 'ring-red-500 border-red-500/40'}`}>
                            {user?.photoURL ? (
                                <img src={user.photoURL} alt={staffName} className="size-full object-cover" />
                            ) : (
                                <span className={`font-black md:text-lg uppercase ${isShopOpen ? 'text-green-500' : 'text-red-500'}`}>
                                    {staffName.charAt(0)}
                                </span>
                            )}
                        </div>
                    </button>

                    {/* Professional Dropdown Card */}
                    {isProfileOpen && (
                        <>
                            <div
                                className="fixed inset-0 z-10"
                                onClick={() => setIsProfileOpen(false)}
                            ></div>
                            <div className="absolute right-0 mt-4 w-72 bg-surface/95 backdrop-blur-2xl border border-border-subtle rounded-3xl shadow-2xl z-20 overflow-hidden animate-in fade-in slide-in-from-top-4 duration-300">
                                {/* Profile Header */}
                                <div className="p-6 bg-primary/5 border-b border-border-subtle">
                                    <div className="flex items-center gap-4">
                                        <div className={`size-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-xl font-black uppercase shadow-inner ${isShopOpen ? 'text-green-500 border-green-500/20' : 'text-red-500 border-red-500/20'}`}>
                                            {staffName.charAt(0)}
                                        </div>
                                        <div className="flex flex-col min-w-0">
                                            <div className="flex items-center gap-2">
                                                <h4 className="text-sm font-black text-text-main uppercase truncate leading-tight">{staffName}</h4>
                                                <span className={`size-1.5 rounded-full shrink-0 ${isShopOpen ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></span>
                                            </div>
                                            <p className="text-[10px] text-text-muted truncate mt-0.5">{user?.email}</p>
                                            <div className={`mt-1.5 inline-flex items-center px-1.5 py-0.5 rounded-md text-[8px] font-black uppercase tracking-widest border ${isShopOpen ? 'bg-green-500/10 text-green-500 border-green-500/20' : 'bg-red-500/10 text-red-500 border-red-500/20'}`}>
                                                Shop {isShopOpen ? 'OPEN' : 'CLOSED'}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Details Section */}
                                <div className="p-5 space-y-4">
                                    <div className="space-y-3">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[9px] font-black text-text-muted uppercase tracking-widest">Access Level</span>
                                            <span className="px-2 py-0.5 bg-primary/10 text-primary border border-primary/20 rounded-md text-[9px] font-black uppercase">
                                                {role || 'Standard'}
                                            </span>
                                        </div>
                                        <div className="flex items-center justify-between">
                                            <span className="text-[9px] font-black text-text-muted uppercase tracking-widest">Cash in Hand</span>
                                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-black tracking-tighter ${displayWalletBalance > 0 ? 'bg-green-500/10 text-green-500 border border-green-500/20' : 'bg-surface-light text-text-muted'}`}>
                                                {displayWalletBalance?.toLocaleString()}
                                            </span>
                                        </div>

                                        {/* Shift Timing & Self Check-out */}
                                        {role !== 'superadmin' && shiftStart && shiftEnd && (
                                            <div className="pt-3 border-t border-border-subtle/50 space-y-3">
                                                <div className="flex items-center justify-between">
                                                    <div className="flex items-center gap-1.5">
                                                        <Timer size={12} className="text-primary opacity-60" />
                                                        <span className="text-[9px] font-black text-text-muted uppercase tracking-widest">Shift Hours</span>
                                                    </div>
                                                    <span className="text-[10px] font-black text-text-main tracking-tighter uppercase whitespace-nowrap">
                                                        {shiftStart} — {shiftEnd}
                                                    </span>
                                                </div>

                                                {(() => {
                                                    // 1. Check if checked in
                                                    if (!todayAttendance) {
                                                        return (
                                                            <div className="flex items-center gap-2 px-3 py-2 bg-yellow-500/5 border border-yellow-500/20 rounded-xl">
                                                                <Clock size={12} className="text-yellow-500" />
                                                                <span className="text-[8px] font-black text-yellow-600 uppercase tracking-widest leading-tight">
                                                                    Check-in Required <br /> (From Staff Page)
                                                                </span>
                                                            </div>
                                                        );
                                                    }

                                                    // 2. Check if already checked out
                                                    if (todayAttendance.checkOutTime) {
                                                        return (
                                                            <div className="flex items-center gap-2 px-3 py-2 bg-green-500/5 border border-green-500/20 rounded-xl">
                                                                <CheckCircle2 size={12} className="text-green-500" />
                                                                <span className="text-[8px] font-black text-green-500 uppercase tracking-widest">
                                                                    Shift Completed ✓
                                                                </span>
                                                            </div>
                                                        );
                                                    }

                                                    if (!shiftEnd) return null;
                                                    const now = new Date();
                                                    const [endH, endM] = shiftEnd.split(':').map(Number);
                                                    const endTime = new Date();
                                                    endTime.setHours(endH, endM, 0, 0);

                                                    // 3. Past shift time? Allow checkout
                                                    if (now > endTime) {
                                                        return (
                                                            <button
                                                                onClick={async (e) => {
                                                                    e.stopPropagation();
                                                                    if (isCheckingOut) return;
                                                                    setIsCheckingOut(true);
                                                                    try {
                                                                        const dateStr = format(new Date(), 'yyyy-MM-dd');
                                                                        const docId = `${user?.email?.toLowerCase()}_${dateStr}`;
                                                                        
                                                                        if (isSqliteLocalEnabled) {
                                                                            const rows = await sqliteService.query('SELECT data FROM staffattendances WHERE id = ?', [docId]);
                                                                            if (rows.length > 0) {
                                                                                const record = typeof rows[0].data === 'string' ? JSON.parse(rows[0].data) : rows[0].data;
                                                                                const updatedRecord = {
                                                                                    ...record,
                                                                                    checkOutTime: new Date().toISOString(),
                                                                                    updatedAt: new Date().toISOString()
                                                                                };
                                                                                await sqliteService.run(
                                                                                    'INSERT INTO staffattendances (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                                                                    [docId, JSON.stringify(updatedRecord), new Date().toISOString(), 'pending']
                                                                                );
                                                                            } else {
                                                                                throw new Error("Attendance record not found in local SQLite");
                                                                            }
                                                                        } else {
                                                                            await setDoc(doc(db, 'staff_attendance', docId), {
                                                                                checkOutTime: serverTimestamp()
                                                                            }, { merge: true });
                                                                        }
                                                                        
                                                                        alert("Check-out successful! Alhumdullilah.");
                                                                        setIsProfileOpen(false);
                                                                    } catch (err) {
                                                                        console.error(err);
                                                                        alert("Check-out failed. Please try again.");
                                                                    } finally {
                                                                        setIsCheckingOut(false);
                                                                    }
                                                                }}
                                                                disabled={isCheckingOut}
                                                                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-green-500/10 hover:bg-green-500 text-green-500 hover:text-white border border-green-500/20 transition-all duration-300 cursor-pointer shadow-lg shadow-green-500/5 group/checkout"
                                                            >
                                                                {isCheckingOut ? (
                                                                    <div className="size-3 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
                                                                ) : (
                                                                    <>
                                                                        <CheckCircle2 size={12} className="group-hover/checkout:scale-110 transition-transform" />
                                                                        <span className="text-[9px] font-black uppercase tracking-widest">Self Check-out</span>
                                                                    </>
                                                                )}
                                                            </button>
                                                        );
                                                    }

                                                    // 4. Before shift end
                                                    return (
                                                        <div className="flex items-center gap-2 px-3 py-2 bg-surface-light border border-border-subtle rounded-xl opacity-60">
                                                            <Clock size={12} className="text-text-muted" />
                                                            <span className="text-[8px] font-black text-text-muted uppercase tracking-widest">Duty in progress</span>
                                                        </div>
                                                    );
                                                })()}
                                            </div>
                                        )}
                                        <div className="pt-3 border-t border-border-subtle/50">
                                            <span className="text-[9px] font-black text-text-muted uppercase tracking-widest block mb-2">Active Permissions</span>
                                            <div className="flex flex-wrap gap-1.5">
                                                {(!permissions || permissions.length === 0) ? (
                                                    <span className="px-2 py-0.5 bg-green-500/10 text-green-500 border border-green-500/20 rounded text-[8px] font-black uppercase tracking-widest">
                                                        ALL / FULL ACCESS
                                                    </span>
                                                ) : (
                                                    <>
                                                        {permissions.slice(0, 6).map((p: string) => (
                                                            <span key={p} className="px-2 py-0.5 bg-surface-light border border-border-subtle rounded text-[8px] text-text-main font-bold capitalize">
                                                                {p.replace('-', ' ')}
                                                            </span>
                                                        ))}
                                                        {permissions.length > 6 && (
                                                            <span className="text-[8px] text-text-muted font-bold pl-1">
                                                                +{permissions.length - 6} more
                                                            </span>
                                                        )}
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Actions */}
                                <div className="p-2 bg-surface-lighter/30 border-t border-border-subtle">
                                    <button
                                        onClick={() => {
                                            setIsProfileOpen(false);
                                            setIsLogoutModalOpen(true);
                                        }}
                                        className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-2xl bg-primary/5 hover:bg-primary text-primary hover:text-white transition-all duration-300 cursor-pointer group/logout"
                                    >
                                        <LogOut size={16} className="group-hover/logout:-translate-x-1 transition-transform" />
                                        <span className="text-[10px] font-black uppercase tracking-widest">Terminate Session</span>
                                    </button>
                                </div>
                            </div>
                        </>
                    )}
                </div>
            </div>
            </div>

            <ConfirmationModal
                isOpen={isLogoutModalOpen}
                onClose={() => setIsLogoutModalOpen(false)}
                onConfirm={handleLogout}
                title="End Session"
                message="Are you sure you want to log out of the admin panel?"
                confirmText="Logout Now"
                variant="danger"
            />

            <PlanModal
                isOpen={isPlanModalOpen}
                onClose={() => setIsPlanModalOpen(false)}
            />

            {/* Global Portals for Modal & FAB */}
            {
                typeof document !== 'undefined' && createPortal(
                    <>
                        <LocalServerConfigModal
                            isOpen={isIpConfigOpen}
                            onClose={() => setIsIpConfigOpen(false)}
                            isLocalServerOnline={isServerOnline}
                            isMongoOnline={isMongoOnline}
                            isLocalServerEnabled={isLocalServerEnabled}
                            setLocalServerEnabled={setLocalServerEnabled}
                            isLocalFirst={isLocalFirst}
                            handleModeToggle={handleModeToggle}
                            isElectron={isElectron}
                            tempIp={tempIp}
                            setTempIp={setTempIp}
                            setLocalServerIp={setLocalServerIp}
                            autoSync={autoSync}
                            setAutoSync={setAutoSync}
                            isMongoLocalEnabled={isMongoLocalEnabled}
                            setMongoLocalEnabled={setMongoLocalEnabled}
                            mongoIp={mongoIp}
                            setMongoIp={setMongoIp}
                            setMongoOnline={setMongoOnline}
                            setServerOnline={setServerOnline}
                            localServerIp={localServerIp}
                            storeDetectedIps={storeDetectedIps}
                            setBroadcastedIp={setBroadcastedIp}
                            setLastBroadcastTime={setLastBroadcastTime}
                            activeBranchId={activeBranchId || 'all'}
                        />


                        {/* QR Scanner Global Modal */}
                        <QRScannerModal
                            isOpen={isScannerOpen}
                            onClose={() => setIsScannerOpen(false)}
                            onScan={(data) => {
                                setSearchQuery(data);
                                setIsScannerOpen(false);
                            }}
                        />

                        {/* Background Scanner for Ultra-Fast Mode */}
                        <BackgroundScanner
                            enabled={searchMode === 'camera' && isUltraFast}
                            onScan={(data) => {
                                setSearchQuery(data);
                            }}
                        />

                        {/* Mode Sync Confirmation Modal */}
                        <DataModeSyncModal
                            isOpen={isModeSyncModalOpen}
                            onClose={() => !isSyncInProgress && setIsModeSyncModalOpen(false)}
                            onConfirm={executeModeSwitch}
                            pendingLocalFirst={pendingLocalFirst}
                            isSyncInProgress={isSyncInProgress}
                            cloudCounter={cloudCounter}
                            localCounter={localCounter}
                            isLoadingCounters={isLoadingCounters}
                            shouldSyncOnSwitch={shouldSyncOnSwitch}
                            setShouldSyncOnSwitch={setShouldSyncOnSwitch}
                        />

                        {/* Caller ID Pairing Modal */}
                        {isPairingModalOpen && (
                            <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                                <div className="absolute inset-0 bg-dark/95 backdrop-blur-md" onClick={() => setIsPairingModalOpen(false)}></div>
                                <div className="relative bg-surface border border-border-subtle w-full max-w-md rounded-[2rem] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300 flex flex-col p-6 space-y-6">
                                    <div className="flex justify-between items-center">
                                        <div className="flex items-center gap-2">
                                            <PhoneCall size={18} className="text-primary" />
                                            <h2 className="text-sm font-black text-text-main uppercase tracking-widest">Caller ID Mobile Pairing</h2>
                                        </div>
                                        <button type="button" onClick={() => setIsPairingModalOpen(false)} className="text-text-muted hover:text-text-main cursor-pointer">
                                            <X className="size-5" />
                                        </button>
                                    </div>

                                    {!plan?.features?.callerIdDetection ? (
                                        // Locked State - Show upgrade prompt
                                        <div className="flex flex-col items-center text-center space-y-6 py-4">
                                            <div className="size-16 rounded-full bg-red-500/10 flex items-center justify-center border border-red-500/20 text-red-500 animate-pulse">
                                                <Lock size={32} />
                                            </div>
                                            <div className="space-y-2">
                                                <h3 className="text-sm font-black text-text-main uppercase tracking-widest">Plan Upgrade Required</h3>
                                                <p className="text-xs text-text-muted leading-relaxed">
                                                    Caller ID pairing is only available on premium plans. Upgrade your subscription plan in Plan Activation to connect and pair mobile devices.
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setIsPairingModalOpen(false);
                                                    setIsPlanModalOpen(true);
                                                }}
                                                className="w-full bg-primary text-black rounded-xl p-3.5 text-xs font-black uppercase tracking-widest hover:scale-105 active:scale-95 transition-all cursor-pointer shadow-lg shadow-primary/20"
                                            >
                                                Activate / Upgrade Plan
                                            </button>
                                        </div>
                                    ) : (() => {
                                        const activeLocalIp = selectedLocalIp || localServerInfo.ips[0]?.address || (isMongoLocalEnabled ? (mongoIp || 'localhost') : (localServerIp || 'localhost'));
                                        const localPairingUrl = `http://${activeLocalIp}:3001?token=${terminalToken}`;
                                        const tunnelPairingUrl = activeTunnelUrl ? (activeTunnelUrl.includes('?') ? `${activeTunnelUrl}&token=${terminalToken}` : `${activeTunnelUrl}?token=${terminalToken}`) : '';
                                        const activePairingUrl = pairingMode === 'local' ? localPairingUrl : tunnelPairingUrl;

                                        return (
                                            // Active State - Show QR code
                                            <div className="flex flex-col items-center space-y-4 w-full">
                                                {/* Mode Toggle Tabs */}
                                                <div className="flex bg-surface-light p-1 rounded-2xl border border-border-subtle w-full">
                                                    <button
                                                        type="button"
                                                        onClick={() => setPairingMode('local')}
                                                        className={`flex-1 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer flex items-center justify-center gap-1.5 ${pairingMode === 'local' ? 'bg-primary text-black' : 'text-text-muted hover:text-text-main'}`}
                                                    >
                                                        <Wifi size={12} />
                                                        Local Wi-Fi IP
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setPairingMode('tunnel')}
                                                        className={`flex-1 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer flex items-center justify-center gap-1.5 ${pairingMode === 'tunnel' ? 'bg-primary text-black' : 'text-text-muted hover:text-text-main'}`}
                                                    >
                                                        <Cloud size={12} />
                                                        Online Tunnel
                                                    </button>
                                                </div>

                                                {/* Network Interface Dropdown (only for local mode when multiple IPs exist) */}
                                                {pairingMode === 'local' && localServerInfo.ips.length > 1 && (
                                                    <div className="w-full space-y-1 text-left">
                                                        <label className="text-[8px] font-black text-text-muted uppercase tracking-widest">Select Network Wi-Fi/LAN IP</label>
                                                        <select
                                                            value={selectedLocalIp}
                                                            onChange={(e) => setSelectedLocalIp(e.target.value)}
                                                            className="w-full bg-surface-light border border-border-subtle rounded-xl px-4 py-2 text-[10px] font-bold text-text-main focus:outline-none focus:border-primary cursor-pointer"
                                                        >
                                                            {localServerInfo.ips.map(ip => (
                                                                <option key={ip.address} value={ip.address}>{ip.name}: {ip.address}</option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                )}

                                                {/* QR Canvas / Warning Display */}
                                                {pairingMode === 'tunnel' && !activeTunnelUrl ? (
                                                    <div className="w-full flex flex-col items-center justify-center p-8 bg-amber-500/5 border border-amber-500/20 rounded-3xl text-center space-y-3 min-h-[200px]">
                                                        <Cloud size={32} className="text-amber-500 animate-pulse" />
                                                        <div className="space-y-1">
                                                            <p className="text-[10px] font-black text-text-main uppercase tracking-wider">No Active Tunnel Found</p>
                                                            <p className="text-[9px] text-text-muted leading-relaxed">
                                                                Make sure Tunnelmole or Ngrok is running on your local server. Once active, the cloud tunnel URL will sync automatically.
                                                            </p>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <div className="p-4 bg-white rounded-3xl border-4 border-primary/20 shadow-inner flex items-center justify-center">
                                                        <QRCodeCanvas
                                                            value={activePairingUrl}
                                                            size={180}
                                                            level="H"
                                                            fgColor="#000000"
                                                            includeMargin={true}
                                                        />
                                                    </div>
                                                )}

                                                <div className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 flex flex-col space-y-2 text-left">
                                                    <div className="flex justify-between items-center text-[10px] font-black uppercase tracking-widest text-text-muted">
                                                        <span>Terminal Token</span>
                                                        <span className="text-primary font-mono text-[9px] lowercase bg-primary/10 px-2 py-0.5 rounded-md">{terminalToken.substring(0, 12)}...</span>
                                                    </div>
                                                    <div className="flex justify-between items-center text-[10px] font-black uppercase tracking-widest text-text-muted">
                                                        <span>Detected Server URL</span>
                                                        <span className="text-text-main font-mono text-[9px] lowercase max-w-[75%] truncate text-right">
                                                            {pairingMode === 'local' ? `http://${activeLocalIp}:3001` : (activeTunnelUrl || 'no active tunnel')}
                                                        </span>
                                                    </div>
                                                </div>

                                                <div className="w-full flex items-center justify-center text-[10px] font-black text-green-500 uppercase tracking-widest bg-green-500/10 p-3.5 rounded-xl border border-green-500/20 text-center">
                                                    Only calls sent with this token will ring on this terminal!
                                                </div>
                                            </div>
                                        );
                                    })()}
                                </div>
                            </div>
                        )}

                        {/* Floating Action Button (FAB) */}
                        {showFAB && (
                            <button
                                onClick={handleFABClick}
                                className={`fixed bottom-8 right-8 z-[9999] size-14 md:size-20 rounded-full flex items-center justify-center text-black shadow-2xl transition-all duration-500 hover:scale-110 active:scale-90 animate-in slide-in-from-bottom-20 cursor-pointer ${isListening || isScannerOpen || (searchMode === 'camera' && isUltraFast)
                                    ? 'bg-red-500 text-white animate-pulse ring-4 ring-red-500/20'
                                    : 'bg-primary shadow-primary/40'
                                    }`}
                            >
                                {searchMode === 'camera' ? <Camera size={32} /> : (isListening ? <MicOff size={32} /> : <Mic size={32} />)}

                                {/* Ring Pulse Effect */}
                                <div className="absolute inset-0 rounded-full border-4 border-primary/20 animate-ping pointer-events-none"></div>
                            </button>
                        )}
                    </>,
                    document.body
                )
            }
            {isPrinterConfigOpen && (
                <PrinterConfigModal
                    isOpen={isPrinterConfigOpen}
                    onClose={() => setIsPrinterConfigOpen(false)}
                />
            )}
        </header>
    );
}

