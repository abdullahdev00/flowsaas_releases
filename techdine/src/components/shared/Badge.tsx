import React from 'react';

interface BadgeProps {
    children: React.ReactNode;
    variant?: 'primary' | 'success' | 'warning' | 'danger' | 'neutral';
    className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
    children,
    variant = 'neutral',
    className = '',
}) => {
    const variants = {
        primary: 'bg-primary/10 text-primary border-primary/20',
        success: 'bg-green-500/10 text-green-500 border-green-500/20',
        warning: 'bg-orange-500/10 text-orange-500 border-orange-500/20',
        danger: 'bg-red-500/10 text-red-500 border-red-500/20',
        neutral: 'bg-white/5 text-gray-400 border-white/10',
    };

    return (
        <span className={`
            px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border
            ${variants[variant]}
            ${className}
        `}>
            {children}
        </span>
    );
};
