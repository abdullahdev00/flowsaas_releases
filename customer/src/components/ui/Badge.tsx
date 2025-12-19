import React from 'react';

type BadgeVariant = 'primary' | 'glass' | 'outline' | 'default';

interface BadgeProps {
    children: React.ReactNode;
    variant?: BadgeVariant;
    className?: string;
}

export default function Badge({
    children,
    variant = 'default',
    className = ''
}: BadgeProps) {
    const baseStyles = "inline-flex items-center px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider";

    const variants = {
        primary: "bg-primary text-black shadow-lg",
        glass: "bg-black/60 text-primary border border-primary/30 backdrop-blur-md shadow-lg",
        outline: "bg-transparent border border-white/20 text-gray-300",
        default: "bg-surface border border-white/10 text-gray-300"
    };

    return (
        <span className={`${baseStyles} ${variants[variant]} ${className}`}>
            {children}
        </span>
    );
}
