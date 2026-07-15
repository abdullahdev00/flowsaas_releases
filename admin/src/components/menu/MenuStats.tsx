
import { Utensils, Layers, CircleOff } from 'lucide-react';
import { usePlan } from '../../context/PlanContext';
import { useConfig } from '../../context/ConfigContext';
import { getPageOverrides } from '../../config/sidebarConfig';

interface MenuStatsProps {
    total: number;
    categories: number;
    soldOut: number;
    isAnalyticsMode?: boolean;
    onAnalyticsToggle?: (val: boolean) => void;
    layout?: 'grid' | 'table';
    onLayoutChange?: (layout: 'grid' | 'table') => void;
}

export default function MenuStats({ total, categories, soldOut, isAnalyticsMode, onAnalyticsToggle, layout, onLayoutChange }: MenuStatsProps) {
    const { plan } = usePlan();
    const { features } = useConfig();
    const pageOverrides = getPageOverrides(plan?.businessType, features?.scanCentricMode);

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                    <h1 className="text-xl md:text-2xl lg:text-4xl font-black text-text-main uppercase tracking-tight leading-none">{pageOverrides.menu.title}</h1>
                    <p className="text-text-muted text-[10px] md:text-sm">{pageOverrides.menu.description}</p>
                </div>

                <div className="flex items-center gap-2">
                    {onLayoutChange && (
                        <div className="flex items-center bg-surface-light/50 p-1 rounded-2xl border border-border-subtle">
                            <button
                                onClick={() => onLayoutChange('grid')}
                                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl transition-all duration-300 cursor-pointer ${layout === 'grid' ? 'bg-primary text-black shadow-lg shadow-primary/20 scale-105' : 'text-text-muted hover:text-text-main hover:bg-white/5'}`}
                                title="Grid View"
                            >
                                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>
                                <span className="text-[10px] font-black uppercase tracking-widest hidden lg:block">Grid</span>
                            </button>
                            <button
                                onClick={() => onLayoutChange('table')}
                                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl transition-all duration-300 cursor-pointer ${layout === 'table' ? 'bg-primary text-black shadow-lg shadow-primary/20 scale-105' : 'text-text-muted hover:text-text-main hover:bg-white/5'}`}
                                title="Table View"
                            >
                                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>
                                <span className="text-[10px] font-black uppercase tracking-widest hidden lg:block">Table</span>
                            </button>
                        </div>
                    )}

                    {onAnalyticsToggle && (
                        <div className="flex items-center gap-3 bg-surface-light/50 p-2 sm:p-3 rounded-2xl border border-border-subtle hover:border-primary/30 transition-all">
                            <div className="flex flex-col items-end">
                                <span className="text-[10px] sm:text-[11px] font-black text-text-main uppercase tracking-wider">Analytics Mode</span>
                                <span className="text-[8px] font-bold text-text-muted uppercase tracking-widest">{isAnalyticsMode ? 'Enabled' : 'Disabled'}</span>
                            </div>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    className="sr-only peer"
                                    checked={isAnalyticsMode}
                                    onChange={(e) => onAnalyticsToggle(e.target.checked)}
                                />
                                <div className="w-11 h-6 bg-border-subtle peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary shadow-sm"></div>
                            </label>
                        </div>
                    )}
                </div>
            </div>
            <div className="grid grid-cols-3 gap-2 md:gap-4 w-full">
                <SummaryCard count={total.toString()} label="Total" icon={<Utensils className="w-4 h-4 md:w-5 md:h-5" />} />
                <SummaryCard count={categories.toString()} label="Cats" color="primary" icon={<Layers className="w-4 h-4 md:w-5 md:h-5" />} />
                <SummaryCard count={soldOut.toString()} label="Off" color="danger" icon={<CircleOff className="w-4 h-4 md:w-5 md:h-5" />} />
            </div>
        </div>
    );
}

function SummaryCard({ count, label, color, icon }: any) {
    const textClass = color === 'primary' ? 'text-primary' : color === 'danger' ? 'text-red-500' : 'text-blue-500';
    const bgClass = color === 'primary' ? 'bg-primary/10' : color === 'danger' ? 'bg-red-500/10' : 'bg-blue-500/10';

    return (
        <div className="bg-surface px-1.5 sm:px-4 md:px-6 py-2.5 md:py-4 rounded-xl md:rounded-2xl border border-border-subtle flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1 sm:gap-3 md:gap-4 min-w-0 group hover:border-primary/20 transition-all shadow-sm">
            <div className={`size-7 sm:size-9 md:size-10 rounded-lg md:rounded-xl ${bgClass} flex items-center justify-center shrink-0 ${textClass}`}>
                {icon}
            </div>
            <div className="text-center sm:text-left min-w-0">
                <div className={`text-xs sm:text-2xl font-black tracking-tight ${textClass} truncate`}>{count}</div>
                <div className="text-[6px] md:text-[10px] text-text-muted uppercase tracking-widest font-black leading-none truncate">{label}</div>
            </div>
        </div>
    );
}
