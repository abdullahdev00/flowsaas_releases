import React from 'react';
import { Sidebar } from './Sidebar';
import { motion } from 'framer-motion';

interface LayoutProps {
    children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ children }) => {
    return (
        <div className="min-h-screen bg-dark flex selection:bg-primary selection:text-black">
            <Sidebar />
            <main className="flex-1 overflow-auto">
                <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="p-12 max-w-[1600px] mx-auto"
                >
                    {children}
                </motion.div>
            </main>
        </div>
    );
};
