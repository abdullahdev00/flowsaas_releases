import type { FC } from 'react';

interface MenuEmptyStateProps {
    categoryLabel?: string;
    onReset?: () => void;
}

const MenuEmptyState: FC<MenuEmptyStateProps> = ({ categoryLabel, onReset }) => {
    return (
        <div className="w-full flex flex-col items-center justify-center py-24 px-6 animate-in fade-in zoom-in duration-700">
            <div className="relative mb-10">
                <div className="absolute inset-0 bg-primary/20 blur-[60px] rounded-full scale-150 animate-pulse"></div>
                <div className="relative size-32 md:size-40 bg-surface border border-white/5 rounded-[2.5rem] flex items-center justify-center shadow-2xl overflow-hidden group">
                    <div className="absolute inset-0 bg-gradient-to-tr from-primary/10 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                    <span className="material-symbols-outlined text-6xl md:text-7xl text-primary/40 select-none group-hover:scale-110 transition-transform duration-500">
                        restaurant_menu
                    </span>
                    <div className="absolute -bottom-2 -right-2 size-12 bg-dark border border-white/5 rounded-2xl flex items-center justify-center">
                        <span className="material-symbols-outlined text-red-500 text-xl animate-bounce">search_off</span>
                    </div>
                </div>
            </div>

            <div className="text-center max-w-md">
                <h3 className="text-2xl md:text-3xl font-black text-main mb-4 tracking-tight uppercase italic">
                    {categoryLabel ? `${categoryLabel} Coming Soon` : 'Nothing Found'}
                </h3>
                <p className="text-muted text-sm md:text-lg font-medium leading-relaxed mb-10">
                    We're currently perfecting our recipes for this section. Check back shortly or explore our other signature dishes.
                </p>

                {onReset && (
                    <button
                        onClick={onReset}
                        className="inline-flex items-center gap-3 px-8 py-4 bg-primary text-white rounded-full font-black text-xs uppercase tracking-[0.2em] shadow-lg shadow-primary/20 hover:bg-primary-light hover:shadow-primary/40 transition-all active:scale-95 cursor-pointer group"
                    >
                        Explore All Menu
                        <span className="material-symbols-outlined text-lg group-hover:translate-x-1 transition-transform">arrow_right_alt</span>
                    </button>
                )}
            </div>

            {/* Decorative Grid Patterns */}
            <div className="absolute -z-10 opacity-[0.03] pointer-events-none w-full h-full max-w-4xl grid grid-cols-6 gap-8 overflow-hidden">
                {Array.from({ length: 12 }).map((_, i) => (
                    <div key={i} className="size-40 border border-white/10 rounded-3xl"></div>
                ))}
            </div>
        </div>
    );
};

export default MenuEmptyState;

