
import { Bike } from 'lucide-react';

interface PartnerBadgeProps {
    partnerName: string;
    className?: string;
}

export const PartnerBadge = ({ partnerName, className = '' }: PartnerBadgeProps) => {
    if (!partnerName) return null;

    return (
        <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-primary/10 border border-primary/20 text-primary text-[10px] font-black uppercase tracking-tighter ${className}`}>
            <Bike size={10} />
            {partnerName}
        </div>
    );
};
