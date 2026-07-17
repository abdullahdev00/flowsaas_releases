import { initializeApp, getApps } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// Validate config
Object.entries(firebaseConfig).forEach(([key, value]) => {
    if (!value) {
        console.warn(`Firebase config missing: ${key}. Check your .env.local file.`);
    }
});

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export const storage = getStorage(app);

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

// Enable Persistence (Caching)
export const db = getSafeFirestore();

export default app;

