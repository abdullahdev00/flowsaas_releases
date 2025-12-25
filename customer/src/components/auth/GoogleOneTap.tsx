import React, { useEffect, useImperativeHandle, forwardRef } from 'react';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { GoogleAuthProvider, signInWithCredential } from 'firebase/auth';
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

    useImperativeHandle(ref, () => ({
        manualPrompt: () => {
            // To force the prompt to appear again after user cancel/close, 
            // we sometimes need to reset the cooldown status.
            // However, Google's API manages this internally to prevent spam.
            // We can try to re-prompt explicitly.

            if (window.google?.accounts?.id && isInitialized.current) {
                // Clear Google's internal state cookie to bypass exponential cooldown
                // This allows the prompt to reappear after being dismissed if the user manually clicks login.
                document.cookie = `g_state=;path=/;expires=Thu, 01 Jan 1970 00:00:01 GMT`;

                window.google.accounts.id.prompt((notification: any) => {
                    console.log("Manual prompt notification:", notification);
                    if (notification.isNotDisplayed()) {
                        console.warn("Manual prompt failed:", notification.getNotDisplayedReason());
                    }
                });
            }
        }
    }));

    useEffect(() => {
        if (user || loading || isInitialized.current) return;

        const handleCredentialResponse = async (response: any) => {
            try {
                const credential = GoogleAuthProvider.credential(response.credential);
                const result = await signInWithCredential(auth, credential);
                const user = result.user;

                // Sync user to Firestore
                const userRef = doc(db, 'users', user.uid);
                const userSnap = await getDoc(userRef);

                if (!userSnap.exists()) {
                    await setDoc(userRef, {
                        uid: user.uid,
                        email: user.email,
                        displayName: user.displayName,
                        photoURL: user.photoURL,
                        phoneNumber: user.phoneNumber,
                        createdAt: serverTimestamp(),
                    });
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
                    use_fedcm_for_prompt: true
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
