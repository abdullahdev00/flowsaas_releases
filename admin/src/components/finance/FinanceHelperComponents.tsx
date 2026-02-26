// Shared atomic components for the Finance Hub

export function MetricCard({ title, value, subtitle, icon }: { title: string, value: number, subtitle: string, icon: any }) {
    return (
        <div className="bg-surface border border-border-subtle p-5 rounded-3xl shadow-xl relative overflow-hidden group hover:border-primary/50 transition-all duration-700">
            <div className="absolute -right-8 -top-8 opacity-[0.03] group-hover:opacity-[0.1] transition-all transform group-hover:scale-125 group-hover:-rotate-[15deg] translate-x-3 -translate-y-3">
                {icon}
            </div>
            <div className="space-y-4 relative z-10">
                <div className="flex items-center gap-4">
                    <div className="size-10 rounded-xl bg-surface-light border border-border-subtle flex items-center justify-center group-hover:bg-primary/10 transition-all shadow-lg">
                        {icon && typeof icon === 'object' ? { ...icon, props: { ...icon.props, size: 18 } } : icon}
                    </div>
                    <div>
                        <p className="text-text-muted text-[8px] font-black uppercase tracking-widest opacity-60 leading-none">{title}</p>
                        <p className="text-text-body text-[7px] font-bold uppercase tracking-widest mt-1 opacity-40">{subtitle}</p>
                    </div>
                </div>
                <h3 className={`text-xl md:text-2xl font-black tracking-tighter italic ${value < 0 ? 'text-red-500' : 'text-text-main'}`}>
                    {value.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                </h3>
            </div>
        </div>
    );
}

export function AssetRow({ label, value, total, color }: { label: string, value: number, total: number, color: string }) {
    const percentage = Math.max(0, Math.min(100, (value / (total || 1)) * 100));
    return (
        <div className="space-y-2">
            <div className="flex justify-between items-end">
                <span className="text-[10px] font-black text-text-muted uppercase tracking-widest opacity-60">{label}</span>
                <span className="text-[11px] font-black text-text-main italic">{value.toLocaleString()}</span>
            </div>
            <div className="h-1.5 w-full bg-surface-light rounded-full overflow-hidden border border-border-subtle/50">
                <div className={`h-full ${color} transition-all duration-1000 shadow-[0_0_10px_rgba(var(--primary),0.3)]`} style={{ width: `${percentage}%` }}></div>
            </div>
        </div>
    );
}

export function ReportLine({ label, value, highlighted = false, color = 'text-text-main' }: { label: string, value: number, highlighted?: boolean, color?: string }) {
    return (
        <div className={`flex justify-between items-center ${highlighted ? 'py-2' : ''}`}>
            <span className={`text-[10px] font-black uppercase tracking-widest ${highlighted ? 'text-text-main' : 'text-text-muted opacity-60'}`}>{label}</span>
            <span className={`text-[11px] font-black italic ${color} ${highlighted ? 'text-sm scale-110' : ''}`}>
                {value < 0 ? `(${Math.abs(value).toLocaleString()})` : value.toLocaleString()}
            </span>
        </div>
    );
}

export function FormGroup({ label, icon, children }: { label: string, icon: any, children: any }) {
    return (
        <div className="space-y-3">
            <label className="flex items-center gap-2 text-[10px] font-black text-text-muted uppercase tracking-widest pl-2 opacity-60">
                {icon} {label}
            </label>
            {children}
        </div>
    );
}
