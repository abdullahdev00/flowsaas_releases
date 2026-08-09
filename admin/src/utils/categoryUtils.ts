import { db } from '../firebase';
import { collection, addDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useLocalServerStore } from '../store/useLocalServerStore';
import { useMenuStore } from '../store/useMenuStore';
import axios from 'axios';

export interface CreatedCategory {
    id: string;
    label: string;
}

/**
 * Utility to create a new category in Firestore, SQLite, or local Mongo
 * and trigger a store sync.
 */
export async function createNewCategory(
    categoryLabel: string,
    activeBranchId: string | null,
    businessId: string | null
): Promise<CreatedCategory> {
    const trimmed = categoryLabel.trim();
    if (!trimmed) {
        throw new Error('Category name cannot be empty');
    }

    const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore.getState();
    const categoryId = `category_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    const categoryData = {
        label: trimmed,
        name: trimmed,
        order: 99,
        branchId: activeBranchId || 'all',
        branchIds: [activeBranchId || 'all'],
        businessId: businessId || null,
        updatedAt: new Date().toISOString()
    };

    if (isSqliteLocalEnabled) {
        try {
            const { sqliteService } = await import('../services/sqliteService');
            await sqliteService.initialize();

            const localCategoryData = {
                id: categoryId,
                ...categoryData,
                createdAt: new Date().toISOString()
            };

            let syncStatus = 'pending';
            if (isSqliteCloudSyncEnabled && navigator.onLine) {
                try {
                    await setDoc(doc(db, 'categories', categoryId), {
                        ...categoryData,
                        createdAt: serverTimestamp()
                    });
                    syncStatus = 'synced';
                } catch (fbErr) {
                    console.error('[Categories SQLite Sync] Firestore save failed:', fbErr);
                }
            }

            await sqliteService.run(
                'INSERT INTO categories (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [categoryId, JSON.stringify(localCategoryData), new Date().toISOString(), syncStatus]
            );
        } catch (err: any) {
            console.error('Local SQLite category save failed:', err);
        }
    }

    if (isMongoLocalEnabled) {
        try {
            const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
            if (isTauri) {
                const { mongoService } = await import('../services/mongoService');
                await mongoService.updateOne('categories', { id: categoryId }, {
                    id: categoryId,
                    ...categoryData
                }, true);
            } else {
                const activeIp = mongoIp || '127.0.0.1';
                const targetIp = (activeIp === 'localhost' || activeIp === '127.0.0.1') ? '127.0.0.1' : activeIp;
                await axios.post(`http://${targetIp}:3001/api/categories`, {
                    id: categoryId,
                    ...categoryData
                }, { timeout: 3000 });
            }
        } catch (err: any) {
            console.error('Failed to save category to local MongoDB:', err);
        }
    }

    if (!isMongoLocalEnabled && !isSqliteLocalEnabled) {
        const fbData = {
            ...categoryData,
            createdAt: serverTimestamp()
        };
        const docRef = await addDoc(collection(db, 'categories'), fbData);
        const createdId = docRef.id || categoryId;
        useMenuStore.getState().sync('menu-page', activeBranchId, businessId, false, true);
        return { id: createdId, label: trimmed };
    }

    useMenuStore.getState().sync('menu-page', activeBranchId, businessId, false, true);
    return { id: categoryId, label: trimmed };
}

/**
 * Ensures a category with the given name exists in the database.
 * If found (case-insensitive name match or ID match), returns existing category label/name.
 * If not found, creates the category once, caches it in batchCache, and returns newly created category label.
 */
export async function getOrCreateCategoryByName(
    categoryLabelOrId: string,
    existingCategories: Array<{ id: string; label?: string; name?: string }>,
    batchCache: Map<string, string>,
    activeBranchId: string | null,
    businessId: string | null
): Promise<string> {
    const trimmed = (categoryLabelOrId || '').trim();
    if (!trimmed) return 'General';

    const lower = trimmed.toLowerCase();

    const existing = existingCategories.find(
        c => c.id === trimmed || ((c.label || c.name || '').toLowerCase() === lower)
    );
    if (existing) {
        return existing.id;
    }

    if (batchCache.has(lower)) {
        return batchCache.get(lower)!;
    }

    try {
        const created = await createNewCategory(trimmed, activeBranchId, businessId);
        batchCache.set(lower, created.id);
        return created.id;
    } catch (err) {
        console.error(`Failed to auto-create category '${trimmed}':`, err);
        return trimmed;
    }
}
