"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: "primary" | "secondary" | "outline" | "ghost";
    size?: "sm" | "md" | "lg";
    children: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className, variant = "primary", size = "md", children, ...props }, ref) => {
        const variants = {
            primary: "bg-brand-accent text-white hover:bg-brand-accent/90 shadow-xl shadow-brand-accent/20 border-0",
            secondary: "bg-black text-white hover:bg-black/90 shadow-lg shadow-black/10 border-0",
            outline: "bg-transparent text-brand-accent border border-brand-accent hover:bg-brand-accent hover:text-white",
            ghost: "bg-transparent text-black/60 hover:text-brand-accent hover:bg-brand-accent/5",
        };

        const sizes = {
            sm: "px-4 py-1.5 text-[11px] font-semibold rounded-lg",
            md: "px-6 py-2.5 text-[13px] font-bold rounded-xl",
            lg: "px-10 py-4 text-base font-bold rounded-2xl",
        };

        return (
            <button
                ref={ref}
                className={cn(
                    "inline-flex items-center justify-center transition-all duration-300 active:scale-95 disabled:opacity-50 disabled:pointer-events-none cursor-pointer",
                    variants[variant],
                    sizes[size],
                    className
                )}
                {...props}
            >
                {children}
            </button>
        );
    }
);

Button.displayName = "Button";
