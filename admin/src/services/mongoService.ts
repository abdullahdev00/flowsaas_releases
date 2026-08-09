import { isTauriEnvironment } from '../utils/tauriUtils';
import { useLocalServerStore } from '../store/useLocalServerStore';

class MongoService {
    private isInitialized = false;

    public async connect(uri?: string, database?: string): Promise<any> {
        if (!isTauriEnvironment()) return { success: true, mode: 'web-fallback' };
        
        try {
            const { invoke } = await import('@tauri-apps/api/core');
            const res = await invoke('mongo_connect', {
                uri: uri || null,
                database: database || null,
            });
            this.isInitialized = true;
            console.log('[MongoService] Native Tauri MongoDB connected:', res);
            return res;
        } catch (err) {
            console.error('[MongoService] Failed to connect native Tauri MongoDB:', err);
            throw err;
        }
    }

    public isConnected(): boolean {
        return this.isInitialized;
    }

    public async find(collectionName: string, filter: any = {}, limit?: number): Promise<any[]> {
        if (isTauriEnvironment()) {
            try {
                const { invoke } = await import('@tauri-apps/api/core');
                const results = await invoke<any[]>('mongo_find', {
                    collectionName,
                    filterJson: JSON.stringify(filter),
                    limit: limit || null,
                });
                return results || [];
            } catch (err) {
                console.warn(`[MongoService] Native mongo_find failed for ${collectionName}, falling back:`, err);
            }
        }

        // Web / HTTP fallback
        try {
            const { mongoIp } = useLocalServerStore.getState();
            const targetIp = mongoIp || '127.0.0.1';
            const url = `http://${targetIp}:3001/api/${collectionName}`;
            const res = await fetch(url);
            const data = await res.json();
            return data.success ? data.data : [];
        } catch (e) {
            console.error(`[MongoService] HTTP fetch failed for ${collectionName}:`, e);
            return [];
        }
    }

    public async insertOne(collectionName: string, doc: any): Promise<any> {
        if (isTauriEnvironment()) {
            const { invoke } = await import('@tauri-apps/api/core');
            return await invoke('mongo_insert_one', {
                collectionName,
                docJson: JSON.stringify(doc),
            });
        }

        const { mongoIp } = useLocalServerStore.getState();
        const targetIp = mongoIp || '127.0.0.1';
        const res = await fetch(`http://${targetIp}:3001/api/${collectionName}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(doc),
        });
        return await res.json();
    }

    public async updateOne(collectionName: string, filter: any, update: any, upsert: boolean = false): Promise<any> {
        if (isTauriEnvironment()) {
            const { invoke } = await import('@tauri-apps/api/core');
            return await invoke('mongo_update_one', {
                collectionName,
                filterJson: JSON.stringify(filter),
                updateJson: JSON.stringify(update),
                upsert,
            });
        }

        const { mongoIp } = useLocalServerStore.getState();
        const targetIp = mongoIp || '127.0.0.1';
        const res = await fetch(`http://${targetIp}:3001/api/${collectionName}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ filter, update, upsert }),
        });
        return await res.json();
    }

    public async deleteOne(collectionName: string, filter: any): Promise<any> {
        if (isTauriEnvironment()) {
            const { invoke } = await import('@tauri-apps/api/core');
            return await invoke('mongo_delete_one', {
                collectionName,
                filterJson: JSON.stringify(filter),
            });
        }

        const { mongoIp } = useLocalServerStore.getState();
        const targetIp = mongoIp || '127.0.0.1';
        const res = await fetch(`http://${targetIp}:3001/api/${collectionName}`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(filter),
        });
        return await res.json();
    }
}

export const mongoService = new MongoService();
