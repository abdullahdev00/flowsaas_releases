import React, { useEffect, useImperativeHandle, forwardRef } from 'react';
import { doc, getDoc, setDoc, serverTimestamp, collection, query, where, getDocs, limit, deleteDoc, writeBatch } from 'firebase/firestore';
import { GoogleAuthProvider, signInWithCredential, signInWithRedirect, getRedirectResult } from 'firebase/auth';
import { auth, db } from '../../lib/firebase';
import { useAuthStore } from '../../store/useAuthStore';

// NOTE: You must replace this with your actual Google OAuth Web Client ID
// You can find this in the Google Cloud Console -> APIs & Services -> Credentials
const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

declare global {
    interface Window {
        google: any;
    }
}

// Define the handle type
export interface GoogleOneTapRef {
    manualPrompt: () => void;
}

const GoogleOneTap = forwardRef<GoogleOneTapRef, {}>((_, ref) => {
    const { user, loading } = useAuthStore();
    const isInitialized = React.useRef(false);

    const syncUserToFirestore = async (user: any) => {
        try {
            const userRef = doc(db, 'users', user.uid);
            const userSnap = await getDoc(userRef);

            if (!userSnap.exists() && user.email) {
                // PREVENT DUPLICATE ACCOUNTS: Search for existing profile by email (case-insensitive)
                const emailNormalized = user.email.toLowerCase();
                const usersRef = collection(db, 'users');
                const emailQuery = query(usersRef, where('email', '==', emailNormalized), limit(1));
                const emailSnap = await getDocs(emailQuery);

                if (!emailSnap.empty) {
                    const existingDoc = emailSnap.docs[0];
                    const existingData = existingDoc.data();
                    const oldUid = existingDoc.id;

                    console.log(`Migrating data from old account (${oldUid}) to new account (${user.uid})`);

                    // 1. Create new profile with combined data
                    await setDoc(userRef, {
                        ...existingData,
                        uid: user.uid,
                        email: emailNormalized,
                        // Always prefer newest info from Google if available
                        displayName: user.displayName || existingData.displayName,
                        photoURL: user.photoURL || existingData.photoURL,
                        updatedAt: serverTimestamp(),
                    });

                    // 2. Migrate Orders to new UID
                    try {
                        const ordersRef = collection(db, 'orders');
                        const ordersQuery = query(ordersRef, where('uid', '==', oldUid));
                        const ordersSnap = await getDocs(ordersQuery);

                        if (!ordersSnap.empty) {
                            const batch = writeBatch(db);
                            ordersSnap.docs.forEach((orderDoc) => {
                                batch.update(orderDoc.ref, { uid: user.uid });
                            });
                            await batch.commit();
                            console.log(`Migrated ${ordersSnap.size} orders to new account.`);
                        }
                    } catch (err) {
                        console.error("Critical: Failed to migrate orders during account sync:", err);
                    }

                    // 3. Delete old profile document
                    await deleteDoc(existingDoc.ref);
                } else {
                    // Truly a new user
                    await setDoc(userRef, {
                        uid: user.uid,
                        email: emailNormalized,
                        displayName: user.displayName,
                        photoURL: user.photoURL,
                        phoneNumber: user.phoneNumber,
                        createdAt: serverTimestamp(),
                        favorites: [],
                        addresses: []
                    });
                }
            }
        } catch (error) {
            console.error("Error syncing user to Firestore:", error);
        }
    };

    const handleGoogleRedirect = async () => {
        try {
            const provider = new GoogleAuthProvider();
            // Force the account selection screen
            provider.setCustomParameters({ prompt: 'select_account' });
            await signInWithRedirect(auth, provider);
        } catch (error) {
            console.error("Redirect login failed:", error);
        }
    };

    useImperativeHandle(ref, () => ({
        manualPrompt: () => {
            if (window.google?.accounts?.id) {
                // Clear cookies to reset exponential cooldown
                const expireDate = "Thu, 01 Jan 1970 00:00:01 GMT";
                document.cookie = `g_state=;path=/;expires=${expireDate}`;
                document.cookie = `g_state=;path=/auth;expires=${expireDate}`;

                // Increase timeout to ensure the click event is fully processed by the browser
                // this prevents Chrome from thinking the click was an "outside tap"
                setTimeout(() => {
                    try {
                        window.google.accounts.id.prompt((notification: any) => {
                            console.log("Manual prompt notification:", notification);

                            // If One Tap is skipped, dismissed, or blocked, trigger the standard redirect
                            if (notification.isNotDisplayed() || notification.isSkippedMoment() || notification.isDismissedMoment()) {
                                const reason = notification.getNotDisplayedReason?.() || notification.getSkippedReason?.() || "unknown";
                                console.warn(`One Tap auto-skipped (${reason}), falling back to redirect...`);
                                handleGoogleRedirect();
                            }
                        });
                    } catch (err) {
                        console.error("Manual prompt error:", err);
                        handleGoogleRedirect();
                    }
                }, 150);
            } else {
                handleGoogleRedirect();
            }
        }
    }));

    useEffect(() => {
        // Handle the result after returning from Google Redirect
        const checkRedirectResult = async () => {
            try {
                const result = await getRedirectResult(auth);
                if (result?.user) {
                    await syncUserToFirestore(result.user);
                }
            } catch (error) {
                console.error("Error getting redirect result:", error);
            }
        };
        checkRedirectResult();

        if (user || loading || isInitialized.current) return;

        const handleCredentialResponse = async (response: any) => {
            try {
                const credential = GoogleAuthProvider.credential(response.credential);
                const result = await signInWithCredential(auth, credential);
                if (result.user) {
                    await syncUserToFirestore(result.user);
                }
            } catch (error) {
                console.error("Error signing in with Google One Tap", error);
            }
        };

        const initializeGoogleOneTap = () => {
            if (!window.google || isInitialized.current) return;

            try {
                window.google.accounts.id.initialize({
                    client_id: GOOGLE_CLIENT_ID,
                    callback: handleCredentialResponse,
                    auto_select: false,
                    cancel_on_tap_outside: true,
                    context: 'use',
                    itp_support: true,
                    use_fedcm_for_prompt: false
                });

                isInitialized.current = true;

                // Try to show it automatically first
                window.google.accounts.id.prompt((notification: any) => {
                    if (notification.isNotDisplayed()) {
                        console.log("One Tap not displayed", notification.getNotDisplayedReason());
                    }
                });
            } catch (err) {
                console.error("One Tap init failed:", err);
            }
        };

        const scriptId = 'google-one-tap-script';
        const existingScript = document.getElementById(scriptId);

        if (!existingScript) {
            const script = document.createElement('script');
            script.src = 'https://accounts.google.com/gsi/client';
            script.id = scriptId;
            script.async = true;
            script.defer = true;
            script.onload = initializeGoogleOneTap;
            document.body.appendChild(script);
        } else {
            // Script already exists, check if google object is ready
            if (window.google) {
                initializeGoogleOneTap();
            } else {
                existingScript.addEventListener('load', initializeGoogleOneTap);
            }
        }
    }, [user, loading]);

    return null;
});

export default GoogleOneTap;
