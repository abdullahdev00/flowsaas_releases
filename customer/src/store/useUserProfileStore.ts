import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { doc, updateDoc, arrayUnion, arrayRemove } from 'firebase/firestore';
import { db } from '../lib/firebase';

interface Address {
    id: string;
    label: string;
    address: string;
}

interface UserProfile {
    uid: string;
    displayName: string;
    email: string;
    phoneNumber: string;
    whatsappNumber: string;
    addresses: Address[];
    favorites: string[]; // Array of Product IDs
    photoURL?: string;
    isBlocked?: boolean;
    isLedgerEnabled?: boolean;
    ledgerBalance?: number;
    createdAt?: any;
    updatedAt?: any;
}

interface UserProfileState {
    profile: UserProfile | null;
    setProfile: (profile: UserProfile | null) => void;
    updateProfile: (updates: Partial<UserProfile>) => void;
    toggleFavorite: (productId: string) => Promise<void>;
    clearProfile: () => void;
}

export const useUserProfileStore = create<UserProfileState>()(
    persist(
        (set, get) => ({
            profile: null,
            setProfile: (profile) => set({ profile }),
            updateProfile: (updates) => set((state) => ({
                profile: state.profile ? { ...state.profile, ...updates } : null
            })),
            toggleFavorite: async (productId: string) => {
                const { profile } = get();
                if (!profile) return;

                const isFavorite = profile.favorites?.includes(productId);

                // Optimistic Update
                set((state) => ({
                    profile: state.profile ? {
                        ...state.profile,
                        favorites: isFavorite
                            ? state.profile.favorites.filter(id => id !== productId)
                            : [...(state.profile.favorites || []), productId]
                    } : null
                }));

                // Firestore Sync
                try {
                    const userRef = doc(db, "users", profile.uid);
                    if (isFavorite) {
                        await updateDoc(userRef, {
                            favorites: arrayRemove(productId)
                        });
                    } else {
                        await updateDoc(userRef, {
                            favorites: arrayUnion(productId)
                        });
                    }
                } catch (error) {
                    console.error("Failed to sync favorite to server:", error);
                    // Revert on error (could implement more robust rollback here)
                    set((state) => ({
                        profile: state.profile ? {
                            ...state.profile,
                            favorites: isFavorite
                                ? [...(state.profile.favorites || []), productId]
                                : state.profile.favorites.filter(id => id !== productId)
                        } : null
                    }));
                }
            },
            clearProfile: () => set({ profile: null }),
        }),
        {
            name: 'user-profile-storage',
        }
    )
);
