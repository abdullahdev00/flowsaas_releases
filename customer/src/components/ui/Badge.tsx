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
        primary: "bg-primary text-white shadow-sm",
        glass: "bg-dark/80 text-primary border border-primary/20 backdrop-blur-md shadow-sm",
        outline: "bg-transparent border border-dark/20 text-muted",
        default: "bg-surface border border-dark/10 text-muted"
    };

    return (
        <span className={`${baseStyles} ${variants[variant]} ${className}`}>
            {children}
        </span>
    );
}
