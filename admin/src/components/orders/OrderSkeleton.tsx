export default function OrderSkeleton() {
    return (
        <div className="divide-y divide-white/5 animate-pulse">
            {[1, 2, 3, 4, 5].map(i => (
                <div key={i} className="md:grid md:grid-cols-12 gap-4 px-8 py-6">
                    <div className="col-span-1 h-4 bg-white/5 rounded w-12"></div>
                    <div className="col-span-3">
                        <div className="h-4 bg-white/5 rounded w-32 mb-2"></div>
                        <div className="h-3 bg-white/5 rounded w-48"></div>
                    </div>
                    <div className="col-span-2 h-8 bg-white/5 rounded-full w-24"></div>
                    <div className="col-span-2 h-4 bg-white/5 rounded w-20"></div>
                    <div className="col-span-2 h-4 bg-white/5 rounded w-16"></div>
                    <div className="col-span-2 h-8 bg-white/5 rounded w-32 ml-auto"></div>
                </div>
            ))}
        </div>
    );
}
