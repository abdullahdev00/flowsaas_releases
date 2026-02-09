import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface ProfileSectionProps {
    title: string;
    icon: React.ReactNode;
    subtitle?: string;
    children: React.ReactNode | ((isOpen: boolean) => React.ReactNode);
    id: string;
}

export default function ProfileSection({ title, icon, subtitle, children, id }: ProfileSectionProps) {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <div className={`bg-surface border rounded-[1.5rem] transition-all duration-500 overflow-hidden mb-4 ${isOpen ? 'border-primary/30 shadow-2xl shadow-primary/5' : 'border-dark/10 hover:border-primary/20 shadow-sm'}`}>
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="w-full flex items-center justify-between p-4 md:p-6 text-left cursor-pointer group"
                id={`section-trigger-${id}`}
            >
                <div className="flex items-center gap-4">
                    <div className={`size-10 md:size-11 rounded-xl flex items-center justify-center transition-all duration-500 ${isOpen ? 'bg-primary text-white shadow-lg shadow-primary/20 rotate-3' : 'bg-darker text-primary border border-dark/10 group-hover:border-primary/30'}`}>
                        {icon}
                    </div>
                    <div>
                        <h3 className={`text-sm md:text-base font-bold uppercase tracking-tight transition-colors ${isOpen ? 'text-primary' : 'text-main/90 group-hover:text-main'}`}>
                            {title}
                        </h3>
                        {subtitle && <p className="text-[9px] text-muted font-black uppercase tracking-widest mt-0.5 opacity-60 italic">{subtitle}</p>}
                    </div>
                </div>
                <div className={`size-8 rounded-full bg-dark/5 flex items-center justify-center text-muted group-hover:text-primary transition-all ${isOpen ? 'rotate-180 bg-primary/10 text-primary' : ''}`}>
                    <ChevronDown size={16} />
                </div>
            </button>

            <div className={`grid transition-all duration-500 ease-in-out ${isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                <div className="overflow-hidden">
                    <div className="p-4 md:p-6 pt-0 border-t border-dark/5 mx-4 md:mx-6">
                        {/* Only render children if open OR it's a small non-data component. 
                            But for simplicity, we pass an isVisible prop to children if needed.
                            However, the children themselves can check their parent's state nearby or we can use a trick.
                        */}
                        {typeof children === 'function' ? (children as any)(isOpen) : children}
                    </div>
                </div>
            </div>
        </div>
    );
}
