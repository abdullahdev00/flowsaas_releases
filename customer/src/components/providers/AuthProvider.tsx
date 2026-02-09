import { useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../../lib/firebase';
import { useAuthStore } from '../../store/useAuthStore';
import { useUserProfileStore } from '../../store/useUserProfileStore';

export default function AuthProvider({ children }: { children: React.ReactNode }) {
    const { setUser, setLoading, setBlocked } = useAuthStore();
    const { setProfile, clearProfile } = useUserProfileStore();

    useEffect(() => {
        let unsubscribeSnapshot: (() => void) | null = null;
        let isReloading = false;

        const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
            setUser(user);
            setLoading(false);

            // Clean up old listener if it exists before creating a new one
            if (unsubscribeSnapshot) {
                unsubscribeSnapshot();
                unsubscribeSnapshot = null;
            }

            if (user) {
                // Real-time listener for user profile
                const userRef = doc(db, 'users', user.uid);
                unsubscribeSnapshot = onSnapshot(userRef, async (snapshot) => {
                    if (snapshot.exists()) {
                        const data = snapshot.data();

                        // Kick out if blocked
                        if (data.isBlocked) {
                            setBlocked(true);

                            if (!isReloading) {
                                isReloading = true;
                                setTimeout(async () => {
                                    await auth.signOut();
                                    window.location.href = '/';
                                }, 5000);
                            }
                            return;
                        }

                        // Ensure we reset blocked state if they aren't blocked anymore
                        setBlocked(false);

                        setProfile({
                            uid: user.uid,
                            displayName: data.displayName || user.displayName || '',
                            email: user.email || '',
                            phoneNumber: data.phoneNumber || '',
                            whatsappNumber: data.whatsappNumber || '',
                            addresses: data.addresses || [],
                            favorites: data.favorites || [],
                            photoURL: data.photoURL || user.photoURL || undefined,
                            isLedgerEnabled: data.isLedgerEnabled || false,
                            ledgerBalance: data.ledgerBalance || 0,
                            createdAt: data.createdAt,
                            updatedAt: data.updatedAt,
                        });
                    } else {
                        // Default profile if doc doesn't exist
                        setProfile({
                            uid: user.uid,
                            displayName: user.displayName || '',
                            email: user.email || '',
                            phoneNumber: user.phoneNumber || '',
                            whatsappNumber: '',
                            addresses: [],
                            favorites: [],
                            photoURL: user.photoURL || undefined,
                        });
                    }
                }, (error) => {
                    console.error("Profile snapshot error:", error);
                });
            } else {
                clearProfile();
            }
        });

        return () => {
            unsubscribeAuth();
            if (unsubscribeSnapshot) unsubscribeSnapshot();
        };
    }, [setUser, setLoading, setProfile, clearProfile, setBlocked]);

    return <>{children}</>;
}
