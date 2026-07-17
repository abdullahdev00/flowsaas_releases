import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache, setLogLevel, disableNetwork, enableNetwork } from "firebase/firestore";
import { getStorage } from "firebase/storage";

// 🤫 Silence Firestore console noise (prevents red errors when offline)
setLogLevel('silent');

let finalConfig = null;
let dynamicEnv: any = {};
export let isTechdineApp = false;

const getWebEnv = () => ({
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
    measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
    googleClientId: import.meta.env.VITE_GOOGLE_CLIENT_ID,
    appTitle: import.meta.env.VITE_APP_TITLE,
    appName: import.meta.env.VITE_APP_NAME,
    appDescription: import.meta.env.VITE_APP_DESCRIPTION,
    themeColor: import.meta.env.VITE_APP_THEME_COLOR,
    adminSiteId: import.meta.env.VITE_FIREBASE_ADMIN_SITE_ID,
});

if (typeof window !== "undefined" && (window as any).isElectron && (window as any).electronAPI) {
    const savedConfig = (window as any).electronAPI.getClientConfigSync();
    if (savedConfig) {
        // savedConfig is the whole object saved during activation
        finalConfig = savedConfig.firebaseConfig || savedConfig;
        dynamicEnv = {
            ...getWebEnv(), // Defaults
            ...savedConfig // Overwrite with saved values (which includes title, ids etc)
        };
    } else {
        // Activation Mode: Use Techdine Master Keys
        finalConfig = {
            apiKey: import.meta.env.VITE_MASTER_SERVER_API_KEY || import.meta.env.VITE_FIREBASE_API_KEY,
            authDomain: import.meta.env.VITE_MASTER_SERVER_AUTH_DOMAIN || import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
            projectId: import.meta.env.VITE_MASTER_SERVER_PROJECT_ID || import.meta.env.VITE_FIREBASE_PROJECT_ID,
            storageBucket: import.meta.env.VITE_MASTER_SERVER_STORAGE_BUCKET || import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
            messagingSenderId: import.meta.env.VITE_MASTER_SERVER_MESSAGING_SENDER_ID || import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
            appId: import.meta.env.VITE_MASTER_SERVER_APP_ID || import.meta.env.VITE_FIREBASE_APP_ID,
            measurementId: import.meta.env.VITE_MASTER_SERVER_MEASUREMENT_ID || import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
        };
        dynamicEnv = getWebEnv();
        isTechdineApp = true;
    }
} else {
    // Standard Web Build
    dynamicEnv = getWebEnv();
    finalConfig = {
        apiKey: dynamicEnv.apiKey,
        authDomain: dynamicEnv.authDomain,
        projectId: dynamicEnv.projectId,
        storageBucket: dynamicEnv.storageBucket,
        messagingSenderId: dynamicEnv.messagingSenderId,
        appId: dynamicEnv.appId,
        measurementId: dynamicEnv.measurementId
    };
}

export const firebaseConfig = finalConfig;
export { dynamicEnv };

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Safe check for persistence support (handles private window, blocked cookies/storage, and non-browser envs)
const getSafeFirestore = () => {
    try {
        if (typeof window !== "undefined" && window.indexedDB) {
            // Test if localStorage is blocked (common in private browsing/strict privacy settings)
            const testKey = "__fs_test__";
            window.localStorage.setItem(testKey, testKey);
            window.localStorage.removeItem(testKey);

            // Test if indexedDB can be opened (throws SecurityError if blocked)
            const dbRequest = window.indexedDB.open("__firestore_support_test__");
            dbRequest.onsuccess = () => {
                try {
                    dbRequest.result.close();
                    window.indexedDB.deleteDatabase("__firestore_support_test__");
                } catch {}
            };

            return initializeFirestore(app, {
                localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
            });
        }
    } catch (e) {
        console.warn("Firestore persistent local cache is not supported or is blocked, falling back to memory cache:", e);
    }
    
    // Fallback to memory cache
    return initializeFirestore(app, {
        localCache: memoryLocalCache()
    });
};

export const db = getSafeFirestore();
export const storage = getStorage(app);

// 🌐 Network Awareness toggle for Firestore
if (typeof window !== 'undefined') {
    window.addEventListener('online', () => enableNetwork(db));
    window.addEventListener('offline', () => disableNetwork(db));
    
    // Initial check
    if (!navigator.onLine) {
        disableNetwork(db).catch(() => {});
    }
}

export default app;
