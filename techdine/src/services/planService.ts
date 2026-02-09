import { db } from '../firebase/config';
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

export interface Plan {
    id: string;
    name: string;
    price: number;
    billingCycle: 'monthly' | 'yearly';
    features: string[];
    description: string;
    isActive: boolean;
    createdAt: Timestamp;
    updatedAt: Timestamp;
}

const COLLECTION_NAME = 'plans';

export const planService = {
    async getAllPlans() {
        const q = query(collection(db, COLLECTION_NAME), orderBy('createdAt', 'desc'));
        const querySnapshot = await getDocs(q);
        return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Plan));
    },

    async createPlan(plan: Omit<Plan, 'id' | 'createdAt' | 'updatedAt'>) {
        const id = plan.name.toLowerCase().replace(/\s+/g, '-');
        const docRef = doc(db, COLLECTION_NAME, id);
        const now = Timestamp.now();
        const planData = {
            ...plan,
            id,
            createdAt: now,
            updatedAt: now,
        };
        await setDoc(docRef, planData);
        return planData;
    },

    async updatePlan(id: string, updates: Partial<Plan>) {
        const docRef = doc(db, COLLECTION_NAME, id);
        await updateDoc(docRef, {
            ...updates,
            updatedAt: Timestamp.now()
        });
    },

    async deletePlan(id: string) {
        const docRef = doc(db, COLLECTION_NAME, id);
        await deleteDoc(docRef);
    }
};
