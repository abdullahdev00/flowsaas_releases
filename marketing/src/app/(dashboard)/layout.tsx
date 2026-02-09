"use client";

import React, { useEffect, useState } from "react";
import { auth } from "@/lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import { useRouter } from "next/navigation";
import { DashboardSidebar } from "@/components/dashboard/Sidebar";
import { Search, Bell, Menu } from "lucide-react";
import { DashboardProvider, useDashboard } from "@/context/DashboardContext";

function ProfileGuard({ children }: { children: React.ReactNode }) {
    const { profile, loading, user } = useDashboard();
    const router = useRouter();

    useEffect(() => {
        if (!loading && profile && !profile.onboardingComplete) {
            router.push("/onboarding");
        }
    }, [profile, loading, router]);

    if (loading || (profile && !profile.onboardingComplete)) {
        return (
            <div className="flex-1 flex items-center justify-center">
                <div className="w-10 h-10 border-2 border-black border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    return <>{children}</>;
}

export default function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [isSidebarOpen, setSidebarOpen] = useState(false);
    const router = useRouter();

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, (u) => {
            if (u) {
                setUser(u);
                setLoading(false);
            } else {
                router.push("/login");
            }
        });
        return () => unsubscribe();
    }, [router]);

    if (loading || !user) {
        return (
            <div className="min-h-screen bg-[var(--background)] flex items-center justify-center">
                <div className="w-10 h-10 border-2 border-[var(--foreground)] border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-white text-black flex h-screen overflow-hidden">
            <DashboardSidebar isOpen={isSidebarOpen} setOpen={setSidebarOpen} />

            <main className="flex-1 flex flex-col min-w-0 bg-white">
                {/* Fixed Header */}
                <header className="h-20 border-b border-[var(--border)] bg-white/80 backdrop-blur-md flex items-center justify-between px-6 md:px-10 shrink-0 z-20">
                    <div className="flex items-center gap-4">
                        <button
                            onClick={() => setSidebarOpen(!isSidebarOpen)}
                            className="p-2 -ml-2 hover:bg-gray-50 rounded-xl transition-colors md:hidden"
                        >
                            <Menu size={20} />
                        </button>
                        <h1 className="font-black text-xl tracking-tighter uppercase hidden sm:block">User Hub</h1>
                    </div>

                    <div className="flex items-center gap-3 md:gap-6">
                        <div className="hidden lg:flex items-center bg-gray-50 border border-[var(--border)] rounded-2xl px-4 h-11 w-80 group focus-within:border-black/10 transition-all">
                            <Search size={16} className="text-gray-400" />
                            <input placeholder="Search projects..." className="bg-transparent border-none outline-none text-[10px] px-3 w-full font-black uppercase tracking-widest" />
                        </div>

                        <div className="flex items-center gap-2">
                            <button className="p-2.5 rounded-xl hover:bg-gray-50 transition-colors relative">
                                <Bell size={20} />
                                <span className="absolute top-2 right-2 w-2 h-2 bg-black rounded-full border-2 border-white" />
                            </button>
                        </div>

                        <div className="h-8 w-[1px] bg-[var(--border)]" />

                        <div className="flex items-center gap-3 pl-2">
                            <div className="text-right hidden sm:block">
                                <div className="text-sm font-black uppercase tracking-tighter leading-none">{user.displayName || 'Client'}</div>
                                <div className="text-[10px] font-black text-gray-400 uppercase tracking-widest mt-1">Standard Tier</div>
                            </div>
                            <div className="w-10 h-10 rounded-2xl bg-black flex items-center justify-center font-black text-sm text-white overflow-hidden shadow-lg border border-white/10 group hover:scale-105 transition-transform cursor-pointer">
                                {user.photoURL ? (
                                    <img src={user.photoURL} alt="p" className="w-full h-full object-cover" />
                                ) : (
                                    user.email?.charAt(0).toUpperCase()
                                )}
                            </div>
                        </div>
                    </div>
                </header>

                {/* Scrollable Content */}
                <div className="flex-1 overflow-y-auto bg-gray-50/30">
                    <ProfileGuard>
                        {children}
                    </ProfileGuard>
                </div>
            </main>
        </div>
    );
}
