import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
    measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Export services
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
export const googleProvider = new GoogleAuthProvider();

export default app;
