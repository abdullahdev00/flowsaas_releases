import CryptoJS from 'crypto-js';

const ENCRYPTION_KEY = 'bistro-admin-secret-key'; // In a real app, this should be an env variable

export const encryption = {
    encrypt: (text: string) => {
        return CryptoJS.AES.encrypt(text, ENCRYPTION_KEY).toString();
    },
    decrypt: (cipherText: string) => {
        try {
            const bytes = CryptoJS.AES.decrypt(cipherText, ENCRYPTION_KEY);
            return bytes.toString(CryptoJS.enc.Utf8);
        } catch (e) {
            return null;
        }
    }
};

export const localVault = {
    save: (key: string, value: any) => {
        const encrypted = encryption.encrypt(JSON.stringify(value));
        localStorage.setItem(key, encrypted);
    },
    get: (key: string) => {
        const encrypted = localStorage.getItem(key);
        if (!encrypted) return null;
        const decrypted = encryption.decrypt(encrypted);
        try {
            return decrypted ? JSON.parse(decrypted) : null;
        } catch (e) {
            return null;
        }
    },
    remove: (key: string) => {
        localStorage.removeItem(key);
    }
};
