"use client";

import React, { useEffect, useState } from "react";
import { auth, db } from "@/lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import { collection, query, orderBy, onSnapshot } from "firebase/firestore";
import { useRouter } from "next/navigation";
import { Button } from "@/components/Button";
import { LogOut, Users, Building2, Phone, Mail, Calendar } from "lucide-react";

export default function AdminPage() {
    const [user, setUser] = useState<any>(null);
    const [leads, setLeads] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const router = useRouter();

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, (u) => {
            if (u) {
                setUser(u);
            } else {
                router.push("/login");
            }
        });
        return () => unsubscribe();
    }, [router]);

    useEffect(() => {
        if (!user) return;
        const q = query(collection(db, "leads"), orderBy("timestamp", "desc"));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const data = snapshot.docs.map((doc) => ({
                id: doc.id,
                ...doc.data(),
            }));
            setLeads(data);
            setLoading(false);
        });
        return () => unsubscribe();
    }, [user]);

    if (!user || loading) return (
        <div className="min-h-screen bg-brand-dark flex items-center justify-center">
            <div className="w-12 h-12 border-4 border-brand-accent border-t-transparent rounded-full animate-spin" />
        </div>
    );

    return (
        <main className="min-h-screen bg-brand-dark text-white p-6 md:p-12">
            <div className="max-w-7xl mx-auto">
                <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-12">
                    <div>
                        <h1 className="text-4xl font-bold mb-2">Lead Dashboard</h1>
                        <p className="text-brand-text-muted">Manage potential customers for Hafizsons Software.</p>
                    </div>
                    <Button variant="outline" onClick={() => auth.signOut()} className="flex gap-2">
                        <LogOut size={18} /> Sign Out
                    </Button>
                </header>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {leads.map((lead) => (
                        <div key={lead.id} className="p-8 bg-brand-surface border border-brand-border rounded-[2rem] hover:border-brand-accent/30 transition-all">
                            <div className="flex items-center gap-4 mb-6">
                                <div className="p-3 bg-brand-dark rounded-xl">
                                    <Building2 className="text-brand-accent" size={24} />
                                </div>
                                <h3 className="text-xl font-bold truncate">{lead.restaurant}</h3>
                            </div>

                            <div className="space-y-4 mb-8">
                                <div className="flex items-center gap-3 text-brand-text-muted">
                                    <Users size={18} /> <span>{lead.name}</span>
                                </div>
                                <div className="flex items-center gap-3 text-brand-text-muted">
                                    <Mail size={18} /> <span className="truncate">{lead.email}</span>
                                </div>
                                <div className="flex items-center gap-3 text-brand-text-muted">
                                    <Phone size={18} /> <span>{lead.phone}</span>
                                </div>
                                <div className="flex items-center gap-3 text-brand-text-muted">
                                    <Calendar size={18} />
                                    <span>{lead.timestamp?.toDate().toLocaleDateString() || "Just now"}</span>
                                </div>
                            </div>

                            <Button variant="primary" className="w-full">Contact Lead</Button>
                        </div>
                    ))}

                    {leads.length === 0 && (
                        <div className="col-span-full py-20 text-center bg-brand-surface/30 rounded-[3rem] border border-dashed border-brand-border">
                            <p className="text-brand-text-muted ">No leads found yet. Your marketing engine is warming up!</p>
                        </div>
                    )}
                </div>
            </div>
        </main>
    );
}
