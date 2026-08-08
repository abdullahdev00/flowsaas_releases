import {
    collection,
    query,
    where,
    orderBy,
    getDocs,
    addDoc,
    deleteDoc,
    doc,
    serverTimestamp,
    Timestamp
} from 'firebase/firestore';
import {
    ref,
    uploadBytes,
    deleteObject,
    getDownloadURL
} from 'firebase/storage';
import { db, storage } from '../firebase';
import sqliteService from './sqliteService';

export interface BackupRecord {
    id: string;
    businessId: string;
    storagePath: string;
    fileName: string;
    fileSize: number;
    createdBy: string;
    createdAt: Timestamp | null;
}

export interface RestoreOptions {
    isLocalServer?: boolean;
    localServerIp?: string;
}

/**
 * Creates a backup of the current SQLite database, uploads it to Firebase Storage,
 * saves metadata in Firestore collection 'cloudbackups', and rotates old backups (FIFO, max 5).
 */
export async function backupDatabaseToCloud(businessId: string, email: string, options?: RestoreOptions): Promise<void> {
    console.log(`Starting cloud backup for business: ${businessId} by ${email}`);
    
    // 1. Fetch the database as a Blob
    let blob: Blob;
    if (options?.isLocalServer) {
        const targetIp = options.localServerIp || 'localhost';
        const res = await fetch(`http://${targetIp}:3001/api/system/db/download`);
        if (!res.ok) {
            throw new Error(`Failed to download database from local server (${res.statusText})`);
        }
        blob = await res.blob();
    } else {
        blob = await sqliteService.getDatabaseBlob();
    }

    if (!blob || blob.size === 0) {
        throw new Error("Database is empty or could not be retrieved.");
    }
    
    // 2. Fetch existing backups to check rotation limit
    const backupCol = collection(db, 'cloudbackups');
    const q = query(backupCol, where('businessId', '==', businessId), orderBy('createdAt', 'asc'));
    const querySnapshot = await getDocs(q);
    const backupDocs = querySnapshot.docs.map(d => ({
        id: d.id,
        ...d.data()
    })) as BackupRecord[];

    console.log(`Found ${backupDocs.length} existing cloud backups.`);

    // 3. FIFO Rotation: if we already have 5 or more backups, delete the oldest
    if (backupDocs.length >= 5) {
        const numToDelete = backupDocs.length - 5 + 1;
        console.log(`Rotating backups: deleting ${numToDelete} oldest backup(s).`);
        
        for (let i = 0; i < numToDelete; i++) {
            const oldestRecord = backupDocs[i];
            
            // Delete from Storage
            if (oldestRecord.storagePath) {
                try {
                    const storageRef = ref(storage, oldestRecord.storagePath);
                    await deleteObject(storageRef);
                    console.log(`Deleted storage file: ${oldestRecord.storagePath}`);
                } catch (err) {
                    console.error(`Failed to delete storage file ${oldestRecord.storagePath}:`, err);
                }
            }
            
            // Delete from Firestore
            try {
                await deleteDoc(doc(db, 'cloudbackups', oldestRecord.id));
                console.log(`Deleted Firestore metadata record: ${oldestRecord.id}`);
            } catch (err) {
                console.error(`Failed to delete Firestore record ${oldestRecord.id}:`, err);
            }
        }
    }

    // 4. Upload new backup file
    const timestamp = Date.now();
    const storagePath = `backups/${businessId}/${timestamp}_flowsaas.db`;
    const storageRef = ref(storage, storagePath);

    await uploadBytes(storageRef, blob, { contentType: 'application/x-sqlite3' });
    console.log(`Uploaded database backup to: ${storagePath}`);

    // Generate descriptive filename: Backup_DD_MMM_YYYY_HH_MM.db
    const date = new Date(timestamp);
    const pad = (num: number) => String(num).padStart(2, '0');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const formattedDate = `${pad(date.getDate())}_${months[date.getMonth()]}_${date.getFullYear()}_${pad(date.getHours())}_${pad(date.getMinutes())}`;
    const fileName = `Backup_${formattedDate}.db`;

    // 5. Store metadata in Firestore
    const newRecord = {
        businessId,
        storagePath,
        fileName,
        fileSize: blob.size,
        createdBy: email,
        createdAt: serverTimestamp()
    };

    await addDoc(backupCol, newRecord);
    console.log("Cloud backup metadata saved to Firestore successfully!");
}

/**
 * Returns a list of cloud backups for a specific businessId, sorted newest to oldest.
 */
export async function listCloudBackups(businessId: string): Promise<BackupRecord[]> {
    const backupCol = collection(db, 'cloudbackups');
    const q = query(backupCol, where('businessId', '==', businessId), orderBy('createdAt', 'desc'));
    const querySnapshot = await getDocs(q);
    
    return querySnapshot.docs.map(d => {
        const data = d.data();
        return {
            id: d.id,
            businessId: data.businessId,
            storagePath: data.storagePath,
            fileName: data.fileName,
            fileSize: data.fileSize,
            createdBy: data.createdBy,
            createdAt: data.createdAt
        } as BackupRecord;
    });
}

/**
 * Restores the SQLite database from a selected cloud backup record.
 */
export async function restoreFromCloudBackup(backupRecord: BackupRecord, options?: RestoreOptions): Promise<void> {
    console.log(`Restoring database from cloud backup: ${backupRecord.fileName}`);
    
    if (!backupRecord.storagePath) {
        throw new Error("Invalid backup record: storage path is missing.");
    }

    const storageRef = ref(storage, backupRecord.storagePath);
    
    // Download the DB file via getDownloadURL + fetch (avoids CORS issues with getBlob on localhost)
    const downloadUrl = await getDownloadURL(storageRef);
    const response = await fetch(downloadUrl);
    if (!response.ok) {
        throw new Error(`Failed to download backup file: ${response.statusText}`);
    }
    const blob = await response.blob();
    if (!blob || blob.size === 0) {
        throw new Error("Downloaded backup file is empty or could not be retrieved.");
    }

    if (options?.isLocalServer) {
        const targetIp = options.localServerIp || 'localhost';
        const restoreRes = await fetch(`http://${targetIp}:3001/api/system/db/restore`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: blob
        });
        if (!restoreRes.ok) {
            const errData = await restoreRes.json().catch(() => ({}));
            throw new Error(errData.error || `Local server restore failed with status ${restoreRes.status}`);
        }
        console.log("Database restore to local server from cloud backup completed successfully.");
    } else {
        // Convert Blob to a File object as expected by the SQLite restore routine
        const file = new File([blob], backupRecord.fileName, { type: 'application/x-sqlite3' });
        
        // Call SQLite restore implementation
        await sqliteService.restoreDatabase(file);
        console.log("Database restore from cloud backup completed successfully.");
    }
}
