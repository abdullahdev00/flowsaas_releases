import { db } from '../firebase/config';
import { initializeApp, getApp } from 'firebase/app';
import {
    collection,
    doc,
    setDoc,
    getDocs,
    query,
    orderBy,
    Timestamp,
    where
} from 'firebase/firestore';
import {
    getAuth,
    createUserWithEmailAndPassword,
    updateProfile,
    signOut
} from 'firebase/auth';

export interface UserProfile {
    uid: string;
    email: string;
    name: string;
    role: 'client' | 'admin';
    createdAt: Timestamp;
}

const COLLECTION_NAME = 'users';

// Initialize a secondary app for background user creation to avoid logging out the current admin
const secondaryAppConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID
};

let secondaryAuth: any = null;
try {
    const secondaryApp = initializeApp(secondaryAppConfig, 'Secondary');
    secondaryAuth = getAuth(secondaryApp);
} catch (e) {
    // If already initialized
    secondaryAuth = getAuth(getApp('Secondary'));
}

export const userService = {
    async getAllUsers() {
        const q = query(collection(db, COLLECTION_NAME), orderBy('createdAt', 'desc'));
        const querySnapshot = await getDocs(q);
        return querySnapshot.docs.map(doc => ({ ...doc.data() } as UserProfile));
    },

    async createUser(email: string, password: string, name: string): Promise<UserProfile> {
        // 1. Create in Auth (using secondary auth to avoid side effects on current session)
        const userCredential = await createUserWithEmailAndPassword(secondaryAuth, email, password);
        const user = userCredential.user;

        // 2. Set display name
        await updateProfile(user, { displayName: name });

        // 3. Save to Firestore
        const userProfile: UserProfile = {
            uid: user.uid,
            email: email,
            name: name,
            role: 'client',
            createdAt: Timestamp.now()
        };

        await setDoc(doc(db, COLLECTION_NAME, user.uid), userProfile);

        // 4. Sign out from secondary app immediately
        await signOut(secondaryAuth);

        return userProfile;
    },

    async checkEmailExists(email: string) {
        const q = query(collection(db, COLLECTION_NAME), where('email', '==', email));
        const querySnapshot = await getDocs(q);
        return !querySnapshot.empty;
    }
};
