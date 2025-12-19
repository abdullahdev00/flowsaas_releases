import { collection, getDocs, query, where, orderBy } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import type { MenuItem, Category } from '../../types/menu';

export const fetchProducts = async (): Promise<MenuItem[]> => {
    const productsRef = collection(db, 'products');
    const q = query(productsRef, orderBy('title')); // Basic ordering

    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
    } as MenuItem));
};

export const fetchProductsByCategory = async (category: Category): Promise<MenuItem[]> => {
    const productsRef = collection(db, 'products');
    const q = query(
        productsRef,
        where('category', '==', category),
        where('isAvailable', '==', true)
    );

    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
    } as MenuItem));
};
