import axios from 'axios';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useLocalServerStore } from '../store/useLocalServerStore';

let cachedTunnelUrl: string | null = null;
let lastFetchedTime = 0;
const CACHE_TTL = 30000; // 30 seconds cache for Firestore tunnel URL query

/**
 * Normalizes tunnel URL:
 * - Fixes double schemes (e.g. http://https://)
 * - Removes local port from remote loca.lt tunnel URLs
 */
export function normalizeTunnelUrl(url: string): string {
    if (!url) return url;
    let cleaned = url.trim();

    // Clean double schemes
    if (cleaned.includes('http://https://')) {
        cleaned = cleaned.replace('http://https://', 'https://');
    } else if (cleaned.includes('https://http://')) {
        cleaned = cleaned.replace('https://http://', 'https://');
    }
    
    // Strip trailing slash
    if (cleaned.endsWith('/')) {
        cleaned = cleaned.slice(0, -1);
    }
    return cleaned;
}

/**
 * Fetch the active tunnel URL from Firestore for the configured branch
 */
async function fetchTunnelUrlFromFirestore(): Promise<string | null> {
    // Priority 1: Check manual user override in localStorage
    const manualOverride = localStorage.getItem('techdine_custom_tunnel_url');
    if (manualOverride && manualOverride.trim() !== '') {
        return normalizeTunnelUrl(manualOverride.trim());
    }

    const now = Date.now();
    if (cachedTunnelUrl && (now - lastFetchedTime < CACHE_TTL)) {
        return cachedTunnelUrl;
    }

    try {
        const activeBranchId = localStorage.getItem('pos_active_branch_id') || localStorage.getItem('branch_id') || 'default-branch';
        if (!activeBranchId || activeBranchId === 'all') {
            console.warn('[urlInterceptor] Active Branch ID not set, cannot fetch remote tunnel.');
            return null;
        }

        const docRef = doc(db, 'branches', activeBranchId);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
            const data = docSnap.data();
            if (data.tunnelUrl) {
                cachedTunnelUrl = normalizeTunnelUrl(data.tunnelUrl);
                lastFetchedTime = now;
                console.log(`[urlInterceptor] Resolved tunnel URL: ${cachedTunnelUrl}`);
                return cachedTunnelUrl;
            }
        }
    } catch (error) {
        console.error('[urlInterceptor] Failed to fetch tunnelUrl from Firestore:', error);
    }
    return cachedTunnelUrl;
}

/**
 * Intercept Axios and Fetch calls
 */
export function setupUrlInterceptor() {
    // 1. Intercept Global Fetch
    const originalFetch = window.fetch;
    window.fetch = async function (input: RequestInfo | URL, init?: RequestInit) {
        let urlStr = typeof input === 'string' ? input : (input instanceof URL ? input.href : input.url);
        
        // Only intercept requests directed to port 3001. Bypass localhost/127.0.0.1 loopback.
        if (urlStr.includes(':3001') && !urlStr.includes('loca.lt') && !urlStr.includes('tunnelmole.net') && !urlStr.includes('localhost') && !urlStr.includes('127.0.0.1')) {
            const { connectionMode } = useLocalServerStore.getState();
            
            if (connectionMode === 'tunnel') {
                const tunnelUrl = await fetchTunnelUrlFromFirestore();
                if (tunnelUrl) {
                    urlStr = urlStr.replace(/http:\/\/[\d.]+:3001|http:\/\/localhost:3001/i, tunnelUrl);
                    
                    // Inject bypass-tunnel-reminder header for localtunnel
                    const headers = new Headers(init?.headers || {});
                    headers.set('bypass-tunnel-reminder', 'true');
                    const newInit: RequestInit = { 
                        ...init, 
                        headers,
                        credentials: 'include' // Include bypass cookies cross-origin
                    };

                    if (typeof input === 'string') {
                        input = urlStr;
                    } else if (input instanceof URL) {
                        input = new URL(urlStr);
                    } else {
                        input = new Request(urlStr, { ...input, headers });
                    }
                    return originalFetch(input, newInit);
                }
            }
        }
        return originalFetch(input, init);
    };

    // 2. Intercept Axios
    axios.interceptors.request.use(async (config) => {
        if (config.url && config.url.includes(':3001') && !config.url.includes('loca.lt') && !config.url.includes('tunnelmole.net') && !config.url.includes('localhost') && !config.url.includes('127.0.0.1')) {
            const { connectionMode } = useLocalServerStore.getState();
            
            if (connectionMode === 'tunnel') {
                const tunnelUrl = await fetchTunnelUrlFromFirestore();
                if (tunnelUrl) {
                    config.url = config.url.replace(/http:\/\/[\d.]+:3001|http:\/\/localhost:3001/i, tunnelUrl);
                    config.headers = config.headers || {};
                    // @ts-ignore
                    config.headers['bypass-tunnel-reminder'] = 'true';
                    config.withCredentials = true; // Include bypass cookies cross-origin
                }
            }
        }
        return config;
    }, (error) => Promise.reject(error));

    // Basic pass-through response interceptor (no auto-switching retries)
    axios.interceptors.response.use(
        (response) => response,
        (error) => Promise.reject(error)
    );

    console.log('🛡️ URL Interceptor Setup Successfully');
}
