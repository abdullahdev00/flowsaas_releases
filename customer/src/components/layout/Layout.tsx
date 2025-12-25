import React from 'react';
import Navbar from './Navbar';
import Footer from './Footer';

export default function Layout({ children }: { children: React.ReactNode }) {
    return (
        <div className="relative flex min-h-screen w-full flex-col overflow-x-hidden bg-dark font-display text-body antialiased selection:bg-primary selection:text-white">
            <Navbar />
            <main className="flex-1 flex flex-col items-center w-full pt-20 md:pt-28">
                {children}
            </main>
            <Footer />
        </div>
    );
}
