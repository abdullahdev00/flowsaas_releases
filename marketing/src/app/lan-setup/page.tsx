"use client";

import React, { useState } from "react";
import { ArrowLeft, Terminal, Copy, Check, Database, ShieldAlert, Network, Settings, Info } from "lucide-react";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

export default function LanSetupPage() {
    const [copiedStates, setCopiedStates] = useState<Record<string, boolean>>({});
    const [shellTab, setShellTab] = useState<"powershell" | "cmd">("powershell");

    const handleCopy = (text: string, id: string) => {
        navigator.clipboard.writeText(text);
        setCopiedStates((prev) => ({ ...prev, [id]: true }));
        setTimeout(() => {
            setCopiedStates((prev) => ({ ...prev, [id]: false }));
        }, 2000);
    };

    const mongoConfigCode = `# network interfaces
net:
  port: 27017
  bindIp: 127.0.0.1,192.168.100.13`;

    // PowerShell Commands
    const psPort3001 = `New-NetFirewallRule -DisplayName "TechDine Local Server" -Direction Inbound -LocalPort 3001 -Protocol TCP -Action Allow`;
    const psPort27017 = `New-NetFirewallRule -DisplayName "MongoDB LAN Access" -Direction Inbound -LocalPort 27017 -Protocol TCP -Action Allow`;

    // CMD Commands
    const cmdPort3001 = `netsh advfirewall firewall add rule name="TechDine Local Server" dir=in action=allow protocol=TCP localport=3001`;
    const cmdPort27017 = `netsh advfirewall firewall add rule name="MongoDB LAN Access" dir=in action=allow protocol=TCP localport=27017`;

    return (
        <main className="min-h-screen bg-[var(--background)] flex flex-col justify-between relative overflow-x-hidden">
            <Navbar />

            {/* Background Glows */}
            <div className="absolute top-[10%] left-1/2 -translate-x-1/2 w-full max-w-[1200px] h-[500px] bg-brand-accent/[0.03] blur-[130px] rounded-full -z-10" />
            <div className="absolute top-[40%] right-0 w-[300px] h-[300px] bg-brand-purple/[0.03] blur-[100px] rounded-full -z-10" />

            {/* Main Content Container */}
            <section className="pt-32 pb-16 px-6 max-w-4xl mx-auto w-full flex flex-col gap-10">
                {/* Header */}
                <div className="space-y-4 text-center md:text-left">
                    <div className="inline-flex items-center gap-2 bg-brand-accent/[0.03] border border-brand-accent/10 px-4 py-2 rounded-full mb-2 shadow-sm">
                        <span className="w-2 h-2 bg-brand-accent rounded-full animate-pulse" />
                        <span className="text-brand-accent text-[10px] font-black tracking-[0.2em] uppercase">
                            Configuration Protocol
                        </span>
                    </div>
                    <h1 className="text-4xl md:text-5xl font-black tracking-tighter uppercase leading-tight text-black">
                        LAN & MongoDB <span className="text-gradient">Setup Guide</span>
                    </h1>
                    <p className="text-[var(--color-brand-text-muted)] text-base md:text-lg max-w-2xl font-medium leading-relaxed">
                        Follow these instructions to configure network sharing for multi-device ordering, handheld terminals, and local server integration.
                    </p>
                </div>

                {/* Steps Section */}
                <div className="grid grid-cols-1 gap-8">
                    
                    {/* Phase 1: MongoDB IP Binding */}
                    <div className="relative rounded-[2rem] bg-[var(--surface)] border border-[var(--border)] p-8 md:p-10 transition-all duration-300 hover:border-emerald-500/20 group shadow-sm hover:shadow-lg">
                        <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/[0.01] blur-xl rounded-full pointer-events-none" />
                        
                        <div className="flex flex-col md:flex-row items-start gap-4">
                            <div className="w-12 h-12 bg-emerald-500/[0.06] rounded-2xl flex items-center justify-center shrink-0 border border-emerald-500/10">
                                <Database className="text-emerald-600 w-6 h-6" />
                            </div>
                            <div className="space-y-2">
                                <span className="text-[9px] font-black text-emerald-600 uppercase tracking-widest bg-emerald-500/5 border border-emerald-500/10 px-3 py-1 rounded-full">Phase 01</span>
                                <h2 className="text-xl font-black uppercase tracking-tight text-black">Configure MongoDB Bind IP</h2>
                                <p className="text-[var(--color-brand-text-muted)] font-medium text-sm leading-relaxed">
                                    MongoDB defaults to local-only connections. Edit the configuration to listen on your host PC's local network IP.
                                </p>
                            </div>
                        </div>

                        <div className="space-y-4 pt-6 mt-6 border-t border-[var(--border)]">
                            <div className="space-y-2">
                                <h4 className="text-xs font-black uppercase tracking-wider text-black flex items-center gap-2">
                                    Instructions:
                                </h4>
                                <ol className="list-decimal pl-5 text-xs text-[var(--color-brand-text-muted)] space-y-2 font-bold leading-relaxed">
                                    <li>Open <strong>Notepad</strong> (or your favorite editor) as <strong>Administrator</strong>.</li>
                                    <li>Load the configuration file from: <code className="bg-gray-100 px-1.5 py-0.5 rounded font-mono font-black text-black">C:\Program Files\MongoDB\Server\&lt;version&gt;\bin\mongod.cfg</code></li>
                                    <li>Under <code className="bg-gray-100 px-1.5 py-0.5 rounded font-mono font-black text-black">net:</code>, update the <code className="bg-gray-100 px-1.5 py-0.5 rounded font-mono font-black text-black">bindIp</code> key with your host PC's LAN IP address.</li>
                                </ol>
                            </div>

                            <div className="relative bg-gray-950 rounded-2xl overflow-hidden border border-gray-900 shadow-inner group/code">
                                <div className="flex justify-between items-center px-6 py-3 bg-gray-900/50 border-b border-gray-900">
                                    <span className="text-[9px] font-mono font-bold text-gray-500">mongod.cfg snippet</span>
                                    <button 
                                        onClick={() => handleCopy(mongoConfigCode, "mongo")}
                                        className="p-2 hover:bg-gray-800 rounded-lg text-gray-400 hover:text-white transition-colors cursor-pointer"
                                    >
                                        {copiedStates["mongo"] ? <Check size={14} className="text-green-500" /> : <Copy size={14} />}
                                    </button>
                                </div>
                                <pre className="p-6 overflow-x-auto font-mono text-xs text-gray-300 leading-relaxed">
                                    {mongoConfigCode}
                                </pre>
                            </div>

                            <div className="flex items-center gap-2 bg-emerald-500/[0.02] border border-emerald-500/10 p-4 rounded-xl text-[10px] font-black uppercase tracking-wider text-emerald-700">
                                <Info size={14} className="shrink-0" />
                                <span>Note: Restart the <strong>MongoDB Server</strong> service in Windows Services (`services.msc`) after saving.</span>
                            </div>
                        </div>
                    </div>

                    {/* Phase 2: Windows Firewall */}
                    <div className="relative rounded-[2rem] bg-[var(--surface)] border border-[var(--border)] p-8 md:p-10 transition-all duration-300 hover:border-brand-accent/20 group shadow-sm hover:shadow-lg">
                        <div className="absolute top-0 right-0 w-24 h-24 bg-brand-accent/[0.01] blur-xl rounded-full pointer-events-none" />
                        
                        <div className="flex flex-col md:flex-row items-start gap-4">
                            <div className="w-12 h-12 bg-brand-accent/[0.06] rounded-2xl flex items-center justify-center shrink-0 border border-brand-accent/10">
                                <Terminal className="text-brand-accent w-6 h-6" />
                            </div>
                            <div className="space-y-2">
                                <span className="text-[9px] font-black text-brand-accent uppercase tracking-widest bg-brand-accent/5 border border-brand-accent/10 px-3 py-1 rounded-full">Phase 02</span>
                                <h2 className="text-xl font-black uppercase tracking-tight text-black">Configure Windows Defender Firewall</h2>
                                <p className="text-[var(--color-brand-text-muted)] font-medium text-sm leading-relaxed">
                                    Allow inbound traffic on ports **3001** (Node Server) and **27017** (MongoDB) to enable communication across the local network.
                                </p>
                            </div>
                        </div>

                        <div className="space-y-6 pt-6 mt-6 border-t border-[var(--border)]">
                            {/* Command Line Type Switcher */}
                            <div className="flex bg-gray-100 p-1.5 rounded-2xl w-fit shadow-sm">
                                <button
                                    onClick={() => setShellTab("powershell")}
                                    className={`px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${shellTab === "powershell" ? "bg-black text-white shadow-md" : "text-black/40 hover:text-black"}`}
                                >
                                    PowerShell
                                </button>
                                <button
                                    onClick={() => setShellTab("cmd")}
                                    className={`px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${shellTab === "cmd" ? "bg-black text-white shadow-md" : "text-black/40 hover:text-black"}`}
                                >
                                    Command Prompt (CMD)
                                </button>
                            </div>

                            {/* Port 3001 */}
                            <div className="space-y-3">
                                <div className="flex justify-between items-center">
                                    <h4 className="text-xs font-black uppercase tracking-wider text-black flex items-center gap-2">
                                        <ShieldAlert size={14} className="text-brand-accent" />
                                        Allow Express API Server (Port 3001)
                                    </h4>
                                    <button 
                                        onClick={() => handleCopy(shellTab === "powershell" ? psPort3001 : cmdPort3001, "port3001")}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-[9px] font-black uppercase tracking-widest text-black/60 hover:text-brand-accent hover:border-brand-accent/30 transition-colors cursor-pointer"
                                    >
                                        {copiedStates["port3001"] ? (
                                            <>
                                                <Check size={12} className="text-green-500" />
                                                Copied
                                            </>
                                        ) : (
                                            <>
                                                <Copy size={12} />
                                                Copy
                                            </>
                                        )}
                                    </button>
                                </div>
                                <div className="bg-gray-950 p-4 rounded-xl border border-gray-900 font-mono text-[10px] text-gray-300 overflow-x-auto select-all leading-relaxed">
                                    {shellTab === "powershell" ? psPort3001 : cmdPort3001}
                                </div>
                            </div>

                            {/* Port 27017 */}
                            <div className="space-y-3">
                                <div className="flex justify-between items-center">
                                    <h4 className="text-xs font-black uppercase tracking-wider text-black flex items-center gap-2">
                                        <ShieldAlert size={14} className="text-brand-accent" />
                                        Allow MongoDB Access (Port 27017)
                                    </h4>
                                    <button 
                                        onClick={() => handleCopy(shellTab === "powershell" ? psPort27017 : cmdPort27017, "port27017")}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-[9px] font-black uppercase tracking-widest text-black/60 hover:text-brand-accent hover:border-brand-accent/30 transition-colors cursor-pointer"
                                    >
                                        {copiedStates["port27017"] ? (
                                            <>
                                                <Check size={12} className="text-green-500" />
                                                Copied
                                            </>
                                        ) : (
                                            <>
                                                <Copy size={12} />
                                                Copy
                                            </>
                                        )}
                                    </button>
                                </div>
                                <div className="bg-gray-950 p-4 rounded-xl border border-gray-900 font-mono text-[10px] text-gray-300 overflow-x-auto select-all leading-relaxed">
                                    {shellTab === "powershell" ? psPort27017 : cmdPort27017}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Phase 3: Private Network Profile */}
                    <div className="relative rounded-[2rem] bg-[var(--surface)] border border-[var(--border)] p-8 md:p-10 transition-all duration-300 hover:border-indigo-500/20 group shadow-sm hover:shadow-lg">
                        <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/[0.01] blur-xl rounded-full pointer-events-none" />
                        
                        <div className="flex flex-col md:flex-row items-start gap-4">
                            <div className="w-12 h-12 bg-indigo-500/[0.06] rounded-2xl flex items-center justify-center shrink-0 border border-indigo-500/10">
                                <Network className="text-indigo-600 w-6 h-6" />
                            </div>
                            <div className="space-y-2">
                                <span className="text-[9px] font-black text-indigo-600 uppercase tracking-widest bg-indigo-500/5 border border-indigo-500/10 px-3 py-1 rounded-full">Phase 03</span>
                                <h2 className="text-xl font-black uppercase tracking-tight text-black">Verify Network Profile Type</h2>
                                <p className="text-[var(--color-brand-text-muted)] font-medium text-sm leading-relaxed">
                                    Windows Defender Firewall blocks incoming ports on networks classified under **Public** profile.
                                </p>
                            </div>
                        </div>

                        <div className="space-y-4 pt-6 mt-6 border-t border-[var(--border)]">
                            <div className="space-y-2">
                                <h4 className="text-xs font-black uppercase tracking-wider text-black flex items-center gap-2">
                                    <Settings size={14} className="text-indigo-600" />
                                    Instructions:
                                </h4>
                                <ol className="list-decimal pl-5 text-xs text-[var(--color-brand-text-muted)] space-y-2 font-bold leading-relaxed">
                                    <li>Open Windows **Settings** and head to **Network & Internet**.</li>
                                    <li>Select your connected connection (**Wi-Fi** or **Ethernet**).</li>
                                    <li>Change the Network profile type from **Public** to **Private**.</li>
                                </ol>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            <Footer />
        </main>
    );
}
