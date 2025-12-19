import { useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../../lib/firebase';
import { useAuthStore } from '../../store/useAuthStore';
import { useUserProfileStore } from '../../store/useUserProfileStore';

export default function AuthProvider({ children }: { children: React.ReactNode }) {
    const { setUser, setLoading } = useAuthStore();
    const { setProfile, clearProfile } = useUserProfileStore();

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, async (user) => {
            setUser(user);
            setLoading(false); // Unblock the UI immediately

            if (user) {
                // Fetch user profile from Firestore in background
                try {
                    const userRef = doc(db, 'users', user.uid);
                    const userSnap = await getDoc(userRef);

                    if (userSnap.exists()) {
                        const data = userSnap.data();
                        setProfile({
                            uid: user.uid,
                            displayName: data.displayName || user.displayName || '',
                            email: user.email || '',
                            phoneNumber: data.phoneNumber || '',
                            whatsappNumber: data.whatsappNumber || '',
                            addresses: data.addresses || [],
                            favorites: data.favorites || [],
                            photoURL: data.photoURL || user.photoURL || undefined,
                        });
                    } else {
                        // User doc doesn't exist, set basic profile from auth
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
                } catch (error) {
                    console.error("Error fetching user profile:", error);
                }
            } else {
                clearProfile();
            }
        });

        return () => unsubscribe();
    }, [setUser, setLoading, setProfile, clearProfile]);

    return <>{children}</>;
}
