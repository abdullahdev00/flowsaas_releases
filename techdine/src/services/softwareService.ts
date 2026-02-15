import { db, storage } from '../firebase/config';
import {
    collection,
    doc,
    setDoc,
    getDocs,
    query,
    orderBy,
    Timestamp,
    deleteDoc,
    updateDoc
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';

export interface Software {
    id: string;
    name: string;
    description: string;
    icon?: string; // Icon identifier (lucide name)
    imageUrl?: string;
    externalLink?: string;
    youtubeUrl?: string;
    // SEO Fields
    metaTitle?: string;
    metaDescription?: string;
    prices: {
        USD: number;
        PKR: number;
    };
    features: string[];
    isActive: boolean;
    order: number;
    createdAt: Timestamp;
    updatedAt: Timestamp;
}

const COLLECTION_NAME = 'marketplace_softwares';

export const softwareService = {
    async getAllSoftwares() {
        const q = query(collection(db, COLLECTION_NAME), orderBy('order', 'asc'));
        const querySnapshot = await getDocs(q);
        return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Software));
    },

    async uploadSoftwareImage(id: string, file: File) {
        const fileRef = ref(storage, `marketplace/${id}/${file.name}`);
        await uploadBytes(fileRef, file);
        return await getDownloadURL(fileRef);
    },

    async createSoftware(software: Omit<Software, 'id' | 'createdAt' | 'updatedAt'>) {
        const id = software.name.toLowerCase().replace(/\s+/g, '-');
        const docRef = doc(db, COLLECTION_NAME, id);
        const now = Timestamp.now();
        const softwareData = {
            ...software,
            id,
            createdAt: now,
            updatedAt: now,
        };
        await setDoc(docRef, softwareData);
        return softwareData;
    },

    async updateSoftware(id: string, updates: Partial<Software>) {
        const docRef = doc(db, COLLECTION_NAME, id);
        await updateDoc(docRef, {
            ...updates,
            updatedAt: Timestamp.now()
        });
    },

    async deleteSoftware(id: string) {
        const docRef = doc(db, COLLECTION_NAME, id);
        await deleteDoc(docRef);
    }
};
