import CryptoJS from 'crypto-js';

const MASTER_VAULT_KEY = 'techdine_pos_custom_db_vault_key_2026';
const STORAGE_KEY = 'techdine_custom_firebase_config_encrypted';

export interface FirebaseCustomConfig {
    apiKey: string;
    authDomain?: string;
    projectId: string;
    storageBucket?: string;
    messagingSenderId?: string;
    appId?: string;
    measurementId?: string;
    appTitle?: string;
}

/**
 * Decrypts an AES encrypted text string using the master vault key.
 */
export function decryptConfigPayload(encryptedText: string): FirebaseCustomConfig | null {
    try {
        const bytes = CryptoJS.AES.decrypt(encryptedText.trim(), MASTER_VAULT_KEY);
        const decryptedStr = bytes.toString(CryptoJS.enc.Utf8);
        if (!decryptedStr) return null;
        
        const parsed = JSON.parse(decryptedStr);
        if (parsed && typeof parsed === 'object' && parsed.apiKey && parsed.projectId) {
            return parsed as FirebaseCustomConfig;
        }
        return null;
    } catch (e) {
        console.error('[customDbVault] Failed to decrypt payload:', e);
        return null;
    }
}

/**
 * Encrypts a Firebase config object using the master vault key.
 */
export function encryptConfigPayload(configObj: FirebaseCustomConfig): string | null {
    try {
        const jsonStr = JSON.stringify(configObj);
        return CryptoJS.AES.encrypt(jsonStr, MASTER_VAULT_KEY).toString();
    } catch (e) {
        console.error('[customDbVault] Failed to encrypt payload:', e);
        return null;
    }
}

/**
 * Loads and decrypts custom Firebase config from device storage.
 */
export function getStoredCustomConfig(): FirebaseCustomConfig | null {
    try {
        if (typeof window === 'undefined') return null;
        const stored = localStorage.getItem(STORAGE_KEY);
        if (!stored) return null;
        return decryptConfigPayload(stored);
    } catch (e) {
        console.error('[customDbVault] Error reading stored custom config:', e);
        return null;
    }
}

/**
 * Saves raw encrypted text or unencrypted JSON string into localStorage after validating.
 * If payload is unencrypted JSON, it encrypts it first.
 */
export function saveCustomConfigPayload(rawInputText: string): { success: boolean; message: string; config?: FirebaseCustomConfig } {
    try {
        const cleanInput = rawInputText.trim();
        if (!cleanInput) {
            return { success: false, message: 'File is empty.' };
        }

        // 1. Try decrypting assuming input is already AES encrypted
        let config = decryptConfigPayload(cleanInput);
        let encryptedPayloadToSave = cleanInput;

        // 2. If decryption failed, check if input is unencrypted JSON, then encrypt it
        if (!config) {
            try {
                const parsed = JSON.parse(cleanInput);
                if (parsed && typeof parsed === 'object' && parsed.apiKey && parsed.projectId) {
                    config = parsed as FirebaseCustomConfig;
                    const enc = encryptConfigPayload(config);
                    if (enc) {
                        encryptedPayloadToSave = enc;
                    }
                }
            } catch (_) {
                // Not valid JSON either
            }
        }

        if (!config || !config.apiKey || !config.projectId) {
            return {
                success: false,
                message: 'Invalid project config file. Could not decrypt or missing mandatory fields (apiKey, projectId).'
            };
        }

        // Store encrypted string in localStorage
        localStorage.setItem(STORAGE_KEY, encryptedPayloadToSave);

        return {
            success: true,
            message: `Successfully loaded custom Database (${config.projectId})`,
            config
        };
    } catch (err: any) {
        console.error('[customDbVault] Save error:', err);
        return { success: false, message: err?.message || 'Failed to process config file.' };
    }
}

/**
 * Clears custom Firebase config from device storage, returning to default Multi-Tenant Cloud DB.
 */
export function clearStoredCustomConfig(): void {
    try {
        if (typeof window !== 'undefined') {
            localStorage.removeItem(STORAGE_KEY);
        }
    } catch (e) {
        console.error('[customDbVault] Error clearing custom config:', e);
    }
}

/**
 * Helper to check if custom DB is currently active on this device.
 */
export function isCustomConfigActive(): boolean {
    return getStoredCustomConfig() !== null;
}
