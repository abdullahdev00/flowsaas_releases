import { db } from "./firebase";
import { doc, setDoc, getDoc, Timestamp } from "firebase/firestore";

export interface UserProfile {
    uid: string;
    email: string;
    name: string;
    role: 'client' | 'admin';
    phone?: string;
    whatsapp?: string;
    country?: string;
    address?: string;
    businessName?: string;
    businessPhone?: string;
    locationUrl?: string;
    onboardingComplete?: boolean;
    createdAt: any;
}

export const syncUserProfile = async (user: any, customName?: string) => {
    if (!user) return;

    try {
        console.log(`[Sync] Checking profile for: ${user.email} (${user.uid})`);
        const userRef = doc(db, "users", user.uid);
        const userDoc = await getDoc(userRef);

        if (!userDoc.exists()) {
            console.log(`[Sync] No profile found. Creating new record in 'users' collection...`);
            const profile: UserProfile = {
                uid: user.uid,
                email: user.email || '',
                name: customName || user.displayName || 'Unnamed User',
                role: 'client',
                onboardingComplete: false,
                createdAt: Timestamp.now()
            };

            await setDoc(userRef, profile);
            console.log(`[Sync] Profile created successfully.`);
            return profile;
        } else {
            console.log(`[Sync] Profile already exists.`);
            return userDoc.data() as UserProfile;
        }
    } catch (error: any) {
        console.error(`[Sync] Failed to sync user profile:`, error);
        throw error;
    }
};
