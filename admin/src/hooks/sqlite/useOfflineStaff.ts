import { useState, useCallback } from 'react';
import sqliteService from '../../services/sqliteService';

export const useOfflineStaff = () => {
    const [loading, setLoading] = useState(false);

    const getAdmins = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await sqliteService.query('SELECT data FROM admins');
            return rows.map(r => JSON.parse(r.data));
        } catch (error) {
            console.error('Failed to retrieve staff profiles offline:', error);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const getStaffAttendances = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await sqliteService.query('SELECT data FROM staffattendances');
            return rows.map(r => JSON.parse(r.data));
        } catch (error) {
            console.error('Failed to retrieve staff attendance logs offline:', error);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const upsertAdmin = useCallback(async (id: string, adminData: any, syncStatus: 'synced' | 'pending' = 'synced') => {
        try {
            const dataStr = JSON.stringify(adminData);
            const now = new Date().toISOString();
            await sqliteService.run(
                'INSERT INTO admins (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [id, dataStr, now, syncStatus]
            );
        } catch (error) {
            console.error('Failed to upsert staff profile locally:', error);
            throw error;
        }
    }, []);

    const upsertStaffAttendance = useCallback(async (id: string, attendanceData: any, syncStatus: 'synced' | 'pending' = 'synced') => {
        try {
            const dataStr = JSON.stringify(attendanceData);
            const now = new Date().toISOString();
            await sqliteService.run(
                'INSERT INTO staffattendances (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [id, dataStr, now, syncStatus]
            );
        } catch (error) {
            console.error('Failed to upsert staff attendance record locally:', error);
            throw error;
        }
    }, []);

    return {
        loading,
        getAdmins,
        getStaffAttendances,
        upsertAdmin,
        upsertStaffAttendance
    };
};

export default useOfflineStaff;
