import React from 'react';

type ButtonVariant = 'primary' | 'outline' | 'ghost' | 'icon';
type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: ButtonVariant;
    size?: ButtonSize;
    className?: string;
}

export default function Button({
    children,
    variant = 'primary',
    size = 'md',
    className = '',
    ...props
}: ButtonProps) {
    const baseStyles = "inline-flex items-center justify-center rounded-full font-bold transition-all duration-300 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed active:scale-95";

    const variants = {
        primary: "bg-primary text-white shadow-sm hover:bg-primary-light",
        outline: "bg-dark/5 backdrop-blur-md border border-dark/10 text-main hover:bg-dark/10 hover:border-primary/50 hover:text-primary",
        ghost: "bg-transparent text-main hover:text-primary",
        icon: "bg-dark/5 border border-dark/10 text-main hover:bg-primary hover:text-white"
    };

    const sizes = {
        sm: "h-8 px-4 text-xs",
        md: "h-10 px-6 text-sm",
        lg: "h-14 px-10 text-base",
        icon: "size-10 p-0"
    };

    const combinedClassName = `${baseStyles} ${variants[variant]} ${sizes[size]} ${className}`;

    return (
        <button className={combinedClassName} {...props}>
            {children}
        </button>
    );
}
