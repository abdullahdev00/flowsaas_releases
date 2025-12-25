

export default function MenuSkeleton() {
    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3 md:gap-6">
            {[1, 2, 3, 4, 5, 6, 7, 8].map(i => (
                <div key={i} className="bg-surface rounded-2xl border border-white/5 h-96 animate-pulse p-4 md:p-5">
                    <div className="bg-white/5 h-32 sm:h-48 rounded-xl mb-4"></div>
                    <div className="h-6 w-3/4 bg-white/5 rounded mb-2"></div>
                    <div className="h-4 w-full bg-white/5 rounded mb-1"></div>
                    <div className="h-4 w-5/6 bg-white/5 rounded"></div>
                </div>
            ))}
        </div>
    );
}
