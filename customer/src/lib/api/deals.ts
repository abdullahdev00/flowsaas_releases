import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import type { DealItem } from '../../types/deals';

export const fetchActiveDeals = async (): Promise<DealItem[]> => {
    const dealsRef = collection(db, 'deals');
    // Fetch all and filter in JS to avoid index issues and field type mismatches
    const snapshot = await getDocs(dealsRef);
    const deals = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
    } as DealItem)).filter(deal => deal.isActive === true);

    // Sort in memory by createdAt (newest first)
    return deals.sort((a: any, b: any) => {
        const dateA = a.createdAt?.seconds || 0;
        const dateB = b.createdAt?.seconds || 0;
        return dateB - dateA;
    });
};
