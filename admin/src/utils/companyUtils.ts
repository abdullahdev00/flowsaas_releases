import { db } from '../firebase';
import { collection, addDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useLocalServerStore } from '../store/useLocalServerStore';
import { useMenuStore } from '../store/useMenuStore';
import axios from 'axios';

export interface CreatedCompany {
    id: string;
    name: string;
}

/**
 * Utility to create a new company in Firestore, SQLite, or local Mongo
 * and trigger a store sync.
 */
export async function createNewCompany(
    companyName: string,
    activeBranchId: string | null,
    businessId: string | null
): Promise<CreatedCompany> {
    const trimmedName = companyName.trim();
    if (!trimmedName) {
        throw new Error('Company name cannot be empty');
    }

    const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore.getState();
    const companyId = `company_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    const companyData = {
        name: trimmedName,
        branchId: activeBranchId || 'all',
        branchIds: [activeBranchId || 'all'],
        businessId: businessId || null,
        updatedAt: new Date().toISOString()
    };

    if (isSqliteLocalEnabled) {
        try {
            const { sqliteService } = await import('../services/sqliteService');
            await sqliteService.initialize();

            const localCompanyData = {
                id: companyId,
                ...companyData,
                createdAt: new Date().toISOString()
            };

            let syncStatus = 'pending';
            if (isSqliteCloudSyncEnabled && navigator.onLine) {
                try {
                    const fbData = {
                        name: companyData.name,
                        businessId: companyData.businessId,
                        branchId: companyData.branchId,
                        branchIds: companyData.branchIds
                    };
                    await setDoc(doc(db, 'companies', companyId), {
                        ...fbData,
                        createdAt: serverTimestamp()
                    });
                    syncStatus = 'synced';
                } catch (fbErr) {
                    console.error('[Companies SQLite Sync] Firestore save failed:', fbErr);
                }
            }

            await sqliteService.run(
                'INSERT INTO companies (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [companyId, JSON.stringify(localCompanyData), new Date().toISOString(), syncStatus]
            );
        } catch (err: any) {
            console.error('Local SQLite company save failed:', err);
        }
    }

    if (isMongoLocalEnabled) {
        try {
            const localData = {
                id: companyId,
                name: companyData.name,
                businessId: companyData.businessId,
                branchId: companyData.branchId,
                branchIds: companyData.branchIds,
                updatedAt: new Date().toISOString()
            };

            const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
            if (isTauri) {
                const { mongoService } = await import('../services/mongoService');
                await mongoService.updateOne('companies', { id: companyId }, localData, true);
            } else {
                const activeIp = mongoIp || '127.0.0.1';
                const targetIp = (activeIp === 'localhost' || activeIp === '127.0.0.1') ? '127.0.0.1' : activeIp;
                await axios.post(`http://${targetIp}:3001/api/companies`, localData, {
                    timeout: 3000
                });
            }
        } catch (err: any) {
            console.error('Failed to save to local MongoDB:', err);
        }
    }

    if (!isMongoLocalEnabled && !isSqliteLocalEnabled) {
        const fbData = {
            name: companyData.name,
            businessId: companyData.businessId,
            branchId: companyData.branchId,
            branchIds: companyData.branchIds,
            updatedAt: serverTimestamp(),
            createdAt: serverTimestamp()
        };
        const docRef = await addDoc(collection(db, 'companies'), fbData);
        const createdId = docRef.id || companyId;
        useMenuStore.getState().sync('menu-page', activeBranchId, businessId, false, true);
        return { id: createdId, name: trimmedName };
    }

    useMenuStore.getState().sync('menu-page', activeBranchId, businessId, false, true);
    return { id: companyId, name: trimmedName };
}

/**
 * Ensures a company with the given name exists in the database.
 * If found (case-insensitive name match or ID match), returns existing company ID.
 * If not found, creates the company once, caches it in batchCache, and returns newly created company ID.
 */
export async function getOrCreateCompanyByName(
    companyNameOrId: string,
    existingCompanies: Array<{ id: string; name: string }>,
    batchCache: Map<string, string>,
    activeBranchId: string | null,
    businessId: string | null
): Promise<string> {
    const trimmed = (companyNameOrId || '').trim();
    if (!trimmed) return '';

    const lower = trimmed.toLowerCase();

    // 1. Check existing companies in store
    const existing = existingCompanies.find(
        c => c.id === trimmed || (c.name && c.name.toLowerCase() === lower)
    );
    if (existing) {
        return existing.id;
    }

    // 2. Check if created during current batch run
    if (batchCache.has(lower)) {
        return batchCache.get(lower)!;
    }

    // 3. Create new company in DB
    try {
        const created = await createNewCompany(trimmed, activeBranchId, businessId);
        batchCache.set(lower, created.id);
        return created.id;
    } catch (err) {
        console.error(`Failed to auto-create company '${trimmed}':`, err);
        return trimmed;
    }
}
