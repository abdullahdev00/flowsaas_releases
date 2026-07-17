"use client";

import React, { useState, useEffect } from "react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/Button";
import { storage, db } from "@/lib/firebase";
import { ref, getDownloadURL, getMetadata } from "firebase/storage";
import { doc, getDoc } from "firebase/firestore";
import { motion } from "framer-motion";
import { 
    Download, 
    Smartphone, 
    Server, 
    Loader2, 
    AlertCircle, 
    Info,
    Database
} from "lucide-react";

interface AppMetadata {
    size: string;
    updatedAt: string;
    exists: boolean;
}

export default function DownloadsPage() {
    // File Metadata State
    const [apkMetadata, setApkMetadata] = useState<AppMetadata>({ size: "Loading...", updatedAt: "Loading...", exists: false });
    const [exeMetadata, setExeMetadata] = useState<AppMetadata>({ size: "Loading...", updatedAt: "Loading...", exists: false });
    const [mongoMetadata, setMongoMetadata] = useState<AppMetadata>({ size: "Loading...", updatedAt: "Loading...", exists: false });
    const [metadataLoading, setMetadataLoading] = useState(true);

    // Download States
    const [downloadingFile, setDownloadingFile] = useState<string | null>(null);

    // Custom Cloud Links Config State
    const [downloadsConfig, setDownloadsConfig] = useState<{
        apkUrl?: string;
        apkSize?: string;
        exeUrl?: string;
        exeSize?: string;
        updatedAt?: any;
    } | null>(null);

    const fetchFileMetadata = async () => {
        setMetadataLoading(true);
        let hasApkFromFirestore = false;
        let hasExeFromFirestore = false;

        try {
            // Fetch Firestore config first
            try {
                const docRef = doc(db, "system_config", "downloads");
                const docSnap = await getDoc(docRef);
                if (docSnap.exists()) {
                    const data = docSnap.data();
                    setDownloadsConfig({
                        apkUrl: data.apkUrl || "",
                        apkSize: data.apkSize || "",
                        exeUrl: data.exeUrl || "",
                        exeSize: data.exeSize || "",
                        updatedAt: data.updatedAt
                    });

                    if (data.apkUrl) {
                        setApkMetadata({
                            size: data.apkSize ? (data.apkSize.toLowerCase().includes("mb") ? data.apkSize : `${data.apkSize} MB`) : "Custom Size",
                            updatedAt: data.updatedAt ? new Date(data.updatedAt.seconds * 1000).toLocaleDateString() : "Latest",
                            exists: true
                        });
                        hasApkFromFirestore = true;
                    }
                    if (data.exeUrl) {
                        setExeMetadata({
                            size: data.exeSize ? (data.exeSize.toLowerCase().includes("mb") ? data.exeSize : `${data.exeSize} MB`) : "Custom Size",
                            updatedAt: data.updatedAt ? new Date(data.updatedAt.seconds * 1000).toLocaleDateString() : "Latest",
                            exists: true
                        });
                        hasExeFromFirestore = true;
                    }
                }
            } catch (fsErr) {
                console.error("Error reading downloads config from Firestore:", fsErr);
            }

            const apkRef = ref(storage, "downloads/flowSaas.apk");
            const exeRef = ref(storage, "downloads/tecdineserver.exe");
            const mongoRef = ref(storage, "downloads/mongodb.msi");

            // Fetch APK Meta from Storage if not found in Firestore
            if (!hasApkFromFirestore) {
                try {
                    const meta = await getMetadata(apkRef);
                    setApkMetadata({
                        size: (meta.size / (1024 * 1024)).toFixed(2) + " MB",
                        updatedAt: new Date(meta.updated).toLocaleDateString() + " " + new Date(meta.updated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                        exists: true
                    });
                } catch (err) {
                    setApkMetadata({ size: "Not available", updatedAt: "Never uploaded", exists: false });
                }
            }

            // Fetch EXE Meta from Storage if not found in Firestore
            if (!hasExeFromFirestore) {
                try {
                    const meta = await getMetadata(exeRef);
                    setExeMetadata({
                        size: (meta.size / (1024 * 1024)).toFixed(2) + " MB",
                        updatedAt: new Date(meta.updated).toLocaleDateString() + " " + new Date(meta.updated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                        exists: true
                    });
                } catch (err) {
                    setExeMetadata({ size: "Not available", updatedAt: "Never uploaded", exists: false });
                }
            }

            // Fetch MongoDB Meta
            try {
                const meta = await getMetadata(mongoRef);
                setMongoMetadata({
                    size: (meta.size / (1024 * 1024)).toFixed(2) + " MB",
                    updatedAt: new Date(meta.updated).toLocaleDateString() + " " + new Date(meta.updated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    exists: true
                });
            } catch (err) {
                setMongoMetadata({
                    size: "72.4 MB",
                    updatedAt: "Official Mirror (v4.4.29)",
                    exists: false
                });
            }
        } catch (e) {
            console.error("Error fetching storage metadata:", e);
        } finally {
            setMetadataLoading(false);
        }
    };

    useEffect(() => {
        fetchFileMetadata();
    }, []);

    const handleDownload = async (type: "apk" | "exe" | "mongo", path: string) => {
        setDownloadingFile(type);
        try {
            if (type === "mongo" && !mongoMetadata.exists) {
                window.open("https://fastdl.mongodb.org/windows/mongodb-windows-x86_64-4.4.29-signed.msi", "_blank");
                return;
            }

            // Check if we have a Firestore download URL override
            if (type === "apk" && downloadsConfig?.apkUrl) {
                window.open(downloadsConfig.apkUrl, "_blank");
                return;
            }
            if (type === "exe" && downloadsConfig?.exeUrl) {
                window.open(downloadsConfig.exeUrl, "_blank");
                return;
            }

            const fileRef = ref(storage, path);
            const url = await getDownloadURL(fileRef);
            window.open(url, "_blank");
        } catch (err: any) {
            console.error("Download URL fetch failed:", err);
            alert("Error downloading file: The file may not exist on the server or storage permissions might be incorrect.");
        } finally {
            setDownloadingFile(null);
        }
    };

    return (
        <main className="min-h-screen bg-[var(--background)] flex flex-col justify-between">
            <Navbar />

            {/* Background Glows */}
            <div className="absolute top-[10%] left-1/2 -translate-x-1/2 w-full max-w-[1200px] h-[500px] bg-brand-accent/[0.04] blur-[130px] rounded-full -z-10" />
            <div className="absolute top-[40%] right-0 w-[300px] h-[300px] bg-brand-purple/[0.04] blur-[100px] rounded-full -z-10" />

            {/* Header / Intro */}
            <section className="pt-32 pb-16 px-6 max-w-7xl mx-auto w-full flex flex-col items-center">
                <div className="inline-flex items-center gap-2 bg-brand-accent/[0.03] border border-brand-accent/10 px-4 py-2 rounded-full mb-8 shadow-sm">
                    <span className="w-2 h-2 bg-brand-accent rounded-full" />
                    <span className="text-brand-accent text-[10px] font-black tracking-[0.2em] uppercase">
                        Application Distribution
                    </span>
                </div>

                <h1 className="text-4xl md:text-6xl font-black text-center tracking-tighter uppercase mb-6">
                    Download <span className="text-gradient">Ecosystem Apps</span>
                </h1>
                <p className="text-[var(--color-brand-text-muted)] text-center text-lg max-w-2xl font-medium mb-12">
                    Access client applications designed to orchestrate local setups, connect printers, and provide dedicated tablet/mobile ordering experiences.
                </p>

                {/* Main Downloads Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 w-full max-w-6xl mb-16">
                    
                    {/* flowSaas Mobile App */}
                    <div className="relative rounded-[2rem] bg-[var(--surface)] border border-[var(--border)] p-8 md:p-10 flex flex-col justify-between transition-all duration-300 hover:border-brand-accent/20 group shadow-sm hover:shadow-lg">
                        <div className="absolute -top-4 -right-4 w-24 h-24 bg-brand-accent/[0.03] blur-xl rounded-full group-hover:bg-brand-accent/[0.07] transition-all" />
                        
                        <div>
                            <div className="w-14 h-14 bg-brand-accent/[0.06] rounded-2xl flex items-center justify-center mb-8 border border-brand-accent/10 transition-transform group-hover:scale-110 duration-300">
                                <Smartphone className="text-brand-accent w-7 h-7" />
                            </div>
                            
                            <h2 className="text-2xl font-black uppercase tracking-tight mb-4 flex items-center gap-3">
                                flowSaas Mobile Client
                                <span className="text-[10px] bg-brand-accent/10 text-brand-accent px-2 py-0.5 rounded font-black uppercase">Android</span>
                            </h2>
                            
                            <p className="text-[var(--color-brand-text-muted)] font-medium text-sm leading-relaxed mb-8">
                                Designed for handheld tablets and ordering smartphones. Provides instant table sync, KDS kitchen updates, offline caching, and real-time offline POS capabilities.
                            </p>

                            {/* Details List */}
                            <div className="space-y-3 border-t border-[var(--border)] pt-6 mb-8 text-xs font-semibold">
                                <div className="flex justify-between">
                                    <span className="text-black/40">FILE TYPE:</span>
                                    <span className="text-[var(--foreground)] font-bold">APK (Android Package)</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-black/40">FILE SIZE:</span>
                                    <span className="text-[var(--foreground)] font-bold">
                                        {metadataLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin inline" /> : apkMetadata.size}
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-black/40">LAST UPDATED:</span>
                                    <span className="text-[var(--foreground)] font-bold">
                                        {metadataLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin inline" /> : apkMetadata.updatedAt}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <Button 
                            variant="secondary"
                            onClick={() => handleDownload("apk", "downloads/flowSaas.apk")}
                            disabled={downloadingFile !== null || !apkMetadata.exists}
                            className="w-full h-14 rounded-2xl font-black uppercase tracking-wider text-[11px] flex items-center justify-center gap-2 group/btn"
                        >
                            {downloadingFile === "apk" ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    Fetching URL...
                                </>
                            ) : downloadsConfig?.apkUrl ? (
                                <>
                                    <Download className="w-4 h-4 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 transition-transform" />
                                    {downloadsConfig.apkUrl.includes("drive.google.com") ? "Download from Google Drive" : "Download APK"}
                                </>
                            ) : apkMetadata.exists ? (
                                <>
                                    <Download className="w-4 h-4 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 transition-transform" />
                                    Download APK
                                </>
                            ) : (
                                <>
                                    <AlertCircle className="w-4 h-4 text-red-500" />
                                    Unavailable (No File)
                                </>
                            )}
                        </Button>
                    </div>

                    {/* TecDine Server App */}
                    <div className="relative rounded-[2rem] bg-[var(--surface)] border border-[var(--border)] p-8 md:p-10 flex flex-col justify-between transition-all duration-300 hover:border-brand-accent/20 group shadow-sm hover:shadow-lg">
                        <div className="absolute -top-4 -right-4 w-24 h-24 bg-brand-purple/[0.03] blur-xl rounded-full group-hover:bg-brand-purple/[0.07] transition-all" />

                        <div>
                            <div className="w-14 h-14 bg-brand-purple/[0.06] rounded-2xl flex items-center justify-center mb-8 border border-brand-purple/10 transition-transform group-hover:scale-110 duration-300">
                                <Server className="text-brand-purple w-7 h-7" />
                            </div>

                            <h2 className="text-2xl font-black uppercase tracking-tight mb-4 flex items-center gap-3">
                                TecDine Server Controller
                                <span className="text-[10px] bg-brand-purple/10 text-brand-purple px-2 py-0.5 rounded font-black uppercase">Windows</span>
                            </h2>

                            <p className="text-[var(--color-brand-text-muted)] font-medium text-sm leading-relaxed mb-8">
                                Local background service utility for Windows PC. Manages local thermal printers (ESC/POS), manages local database sync mirrors, and processes direct port calls.
                            </p>

                            {/* Details List */}
                            <div className="space-y-3 border-t border-[var(--border)] pt-6 mb-8 text-xs font-semibold">
                                <div className="flex justify-between">
                                    <span className="text-black/40">FILE TYPE:</span>
                                    <span className="text-[var(--foreground)] font-bold">EXE (Executable)</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-black/40">FILE SIZE:</span>
                                    <span className="text-[var(--foreground)] font-bold">
                                        {metadataLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin inline" /> : exeMetadata.size}
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-black/40">LAST UPDATED:</span>
                                    <span className="text-[var(--foreground)] font-bold">
                                        {metadataLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin inline" /> : exeMetadata.updatedAt}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <Button
                            variant="secondary"
                            onClick={() => handleDownload("exe", "downloads/tecdineserver.exe")}
                            disabled={downloadingFile !== null || !exeMetadata.exists}
                            className="w-full h-14 rounded-2xl font-black uppercase tracking-wider text-[11px] flex items-center justify-center gap-2 group/btn"
                        >
                            {downloadingFile === "exe" ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    Fetching URL...
                                </>
                            ) : downloadsConfig?.exeUrl ? (
                                <>
                                    <Download className="w-4 h-4 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 transition-transform" />
                                    {downloadsConfig.exeUrl.includes("drive.google.com") ? "Download from Google Drive" : "Download EXE"}
                                </>
                            ) : exeMetadata.exists ? (
                                <>
                                    <Download className="w-4 h-4 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 transition-transform" />
                                    Download EXE
                                </>
                            ) : (
                                <>
                                    <AlertCircle className="w-4 h-4 text-red-500" />
                                    Unavailable (No File)
                                </>
                            )}
                        </Button>
                    </div>

                    {/* MongoDB Community Server */}
                    <div className="relative rounded-[2rem] bg-[var(--surface)] border border-[var(--border)] p-8 md:p-10 flex flex-col justify-between transition-all duration-300 hover:border-emerald-500/20 group shadow-sm hover:shadow-lg">
                        <div className="absolute -top-4 -right-4 w-24 h-24 bg-emerald-500/[0.03] blur-xl rounded-full group-hover:bg-emerald-500/[0.07] transition-all" />

                        <div>
                            <div className="w-14 h-14 bg-emerald-500/[0.06] rounded-2xl flex items-center justify-center mb-8 border border-emerald-500/10 transition-transform group-hover:scale-110 duration-300">
                                <Database className="text-emerald-600 w-7 h-7" />
                            </div>

                            <h2 className="text-2xl font-black uppercase tracking-tight mb-4 flex items-center gap-3">
                                MongoDB Community Server
                                <span className="text-[10px] bg-emerald-500/10 text-emerald-600 px-2 py-0.5 rounded font-black uppercase">Win 10 v4.4</span>
                            </h2>

                            <p className="text-[var(--color-brand-text-muted)] font-medium text-sm leading-relaxed mb-8">
                                Production-grade document database required for local-first sync systems. Runs as a background service on the main Server/Boss computer to manage branch transactions.
                            </p>

                            {/* Details List */}
                            <div className="space-y-3 border-t border-[var(--border)] pt-6 mb-8 text-xs font-semibold">
                                <div className="flex justify-between">
                                    <span className="text-black/40">FILE TYPE:</span>
                                    <span className="text-[var(--foreground)] font-bold">MSI (Windows Installer)</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-black/40">FILE SIZE:</span>
                                    <span className="text-[var(--foreground)] font-bold">
                                        {metadataLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin inline" /> : mongoMetadata.size}
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-black/40">LAST UPDATED:</span>
                                    <span className="text-[var(--foreground)] font-bold">
                                        {mongoMetadata.updatedAt}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <Button
                            variant="secondary"
                            onClick={() => handleDownload("mongo", "downloads/mongodb.msi")}
                            disabled={downloadingFile !== null}
                            className="w-full h-14 rounded-2xl font-black uppercase tracking-wider text-[11px] flex items-center justify-center gap-2 group/btn border-emerald-500/20 hover:bg-emerald-500/5 hover:text-emerald-700"
                        >
                            {downloadingFile === "mongo" ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                                    Fetching URL...
                                </>
                            ) : (
                                <>
                                    <Download className="w-4 h-4 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 transition-transform text-emerald-600" />
                                    Download MongoDB 4.4
                                </>
                            )}
                        </Button>
                    </div>

                </div>

                {/* Installation Guidelines */}
                <div className="w-full max-w-6xl rounded-3xl bg-[var(--surface)] border border-[var(--border)] p-6 md:p-8 flex flex-col md:flex-row gap-6 items-start md:items-center justify-between">
                    <div className="flex items-start gap-4">
                        <div className="p-3 bg-brand-accent/5 rounded-2xl mt-1 md:mt-0">
                            <Info className="text-brand-accent w-5 h-5" />
                        </div>
                        <div>
                            <h3 className="font-black uppercase text-xs tracking-wider mb-1">Deployment Prerequisites</h3>
                            <p className="text-[var(--color-brand-text-muted)] text-sm font-medium max-w-2xl">
                                To successfully connect the apps to your local server, verify that the local server computer is online, has a static local IP, and has Mongoose database listener active on your network.
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            <Footer />
        </main>
    );
}
