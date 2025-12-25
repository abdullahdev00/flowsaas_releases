import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "firebase/firestore";
import { getStorage } from "firebase/storage";

export const firebaseConfig = {
    apiKey: "AIzaSyDPqN0tIX1TzuvjM3Cs4vqkNux571piZvI",
    authDomain: "resturant-project-de4ec.firebaseapp.com",
    projectId: "resturant-project-de4ec",
    storageBucket: "resturant-project-de4ec.firebasestorage.app",
    messagingSenderId: "1002266195214",
    appId: "1:1002266195214:web:02f7a5452b0d7836fbd35f",
    measurementId: "G-3YHDRPES09"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});
export const storage = getStorage(app);
export default app;
