import React from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement | HTMLTextAreaElement> {
    label?: string;
    error?: string;
    icon?: React.ElementType;
    isTextArea?: boolean;
}

export const Input: React.FC<InputProps> = ({
    label,
    error,
    icon: Icon,
    isTextArea,
    className = '',
    ...props
}) => {
    const Component = isTextArea ? 'textarea' : 'input';

    return (
        <div className="space-y-1.5 w-full">
            {label && (
                <label className="text-[11px] font-bold uppercase tracking-widest text-gray-500 ml-1">
                    {label}
                </label>
            )}
            <div className="relative group">
                {Icon && (
                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 group-focus-within:text-primary transition-colors">
                        <Icon size={18} />
                    </div>
                )}
                <Component
                    className={`
                        w-full bg-dark border border-white/5 rounded-xl outline-none
                        focus:border-primary/50 focus:ring-1 focus:ring-primary/20
                        transition-all placeholder:text-gray-600 text-sm
                        ${Icon ? 'pl-11' : 'px-4'}
                        ${isTextArea ? 'py-3 min-h-[100px] resize-none' : 'h-12'}
                        ${error ? 'border-red-500/50 focus:border-red-500/50 focus:ring-red-500/10' : ''}
                        ${className}
                    `}
                    {...props}
                />
            </div>
            {error && <p className="text-[10px] text-red-500 ml-1 font-medium">{error}</p>}
        </div>
    );
};
