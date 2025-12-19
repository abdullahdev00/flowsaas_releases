import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import type { Category } from '../../types/menu';

export const fetchCategories = async (): Promise<Category[]> => {
    const categoriesRef = collection(db, 'categories');
    const q = query(categoriesRef, orderBy('order'));

    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
    } as Category));
};
