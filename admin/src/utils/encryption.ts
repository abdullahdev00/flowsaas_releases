/**
 * 🔒 Simple Encryption for IP Discovery
 * This protects the IP address and sensitive local settings in Firestore.
 */
import { useNotificationStore } from '../store/useNotificationStore';

// Not a secret key, but enough to obfuscate the IP from casual viewing.
const IP_KEY = 'hafizsons_pos_legacy_2026';

/**
 * Encrypts a string using a simple Shift + Base64
 */
export const encryptString = (text: string): string => {
    try {
        const textBytes = new TextEncoder().encode(text);
        const keyBytes = new TextEncoder().encode(IP_KEY);
        
        const encrypted = new Uint8Array(textBytes.length);
        for (let i = 0; i < textBytes.length; i++) {
            encrypted[i] = textBytes[i] ^ keyBytes[i % keyBytes.length];
        }
        
        return btoa(String.fromCharCode(...encrypted));
    } catch (e) {
        useNotificationStore.getState().addNotification({
            title: 'Security Error',
            message: 'Encryption failed. Data may be compromised or format is invalid.',
            type: 'error',
            persistent: false
        });
        return text;
    }
};

/**
 * Decrypts a string
 */
export const decryptString = (encoded: string): string => {
    try {
        const decoded = atob(encoded);
        const textBytes = new Uint8Array(decoded.length);
        for (let i = 0; i < decoded.length; i++) {
            textBytes[i] = decoded.charCodeAt(i);
        }
        
        const keyBytes = new TextEncoder().encode(IP_KEY);
        const decrypted = new Uint8Array(textBytes.length);
        for (let i = 0; i < textBytes.length; i++) {
            decrypted[i] = textBytes[i] ^ keyBytes[i % keyBytes.length];
        }
        
        return new TextDecoder().decode(decrypted);
    } catch (e) {
        useNotificationStore.getState().addNotification({
            title: 'Security Error',
            message: 'Decryption failed. Data may be corrupted.',
            type: 'error',
            persistent: false
        });
        return encoded;
    }
};

/**
 * 📦 LocalVault (JSON-Safe LocalStorage Wrapper)
 * Used for caching credentials and small local settings.
 */
export const localVault = {
    get: (key: string) => {
        try {
            const data = localStorage.getItem(key);
            return data ? JSON.parse(data) : null;
        } catch (e) {
            useNotificationStore.getState().addNotification({
                title: 'Storage Error',
                message: `Failed to read ${key} from local storage.`,
                type: 'error',
                persistent: false
            });
            return null;
        }
    },
    save: (key: string, value: any) => {
        try {
            localStorage.setItem(key, JSON.stringify(value));
            return true;
        } catch (e) {
            useNotificationStore.getState().addNotification({
                title: 'Storage Error',
                message: `Failed to save ${key} to local storage.`,
                type: 'error',
                persistent: false
            });
            return false;
        }
    },
    remove: (key: string) => {
        localStorage.removeItem(key);
    }
};
