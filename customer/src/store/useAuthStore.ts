import { create } from 'zustand';
import type { User } from 'firebase/auth';

interface AuthState {
    user: User | null;
    loading: boolean;
    isBlocked: boolean;
    setUser: (user: User | null) => void;
    setLoading: (loading: boolean) => void;
    setBlocked: (blocked: boolean) => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
    user: null,
    loading: true,
    isBlocked: false,
    setUser: (user) => set({ user, isBlocked: user ? get().isBlocked : false }),
    setLoading: (loading) => set({ loading }),
    setBlocked: (blocked) => set({ isBlocked: blocked }),
}));
