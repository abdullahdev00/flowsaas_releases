import React from 'react';
import Navbar from './Navbar';
import Footer from './Footer';

export default function Layout({ children }: { children: React.ReactNode }) {
    return (
        <div className="relative flex min-h-screen w-full flex-col overflow-x-hidden bg-dark font-display text-gray-100 antialiased selection:bg-primary selection:text-black">
            <Navbar />
            <main className="flex-1 flex flex-col items-center w-full">
                {children}
            </main>
            <Footer />
        </div>
    );
}
