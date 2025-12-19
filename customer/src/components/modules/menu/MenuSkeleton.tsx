export default function MenuSkeleton() {
    return (
        <div className="w-full bg-dark min-h-screen">
            {/* Hero Skeleton */}
            <div className="relative h-[40vh] md:h-[50vh] bg-surface-light/5 overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-transparent to-black/50"></div>
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 z-10">
                    <div className="h-4 w-32 bg-white/5 rounded animate-pulse"></div>
                    <div className="h-10 md:h-16 w-64 md:w-96 bg-white/5 rounded animate-pulse"></div>
                    <div className="h-4 w-80 max-w-[90%] bg-white/5 rounded animate-pulse"></div>
                </div>
            </div>

            <div className="w-full max-w-[1400px] mx-auto px-4 md:px-10 lg:px-40 py-12 md:py-20 relative z-20 -mt-10">

                {/* Filters Skeleton */}
                <div className="flex flex-wrap justify-center gap-3 md:gap-4 mb-16 py-4">
                    {[1, 2, 3, 4, 5].map((i) => (
                        <div key={i} className="h-10 w-24 rounded-full bg-white/5 animate-pulse"></div>
                    ))}
                </div>

                {/* Categories Skeleton */}
                {[1, 2].map((section) => (
                    <div key={section} className="mb-24">
                        {/* Section Header */}
                        <div className="flex flex-col md:flex-row items-end justify-between mb-10 pb-6 gap-4 border-b border-white/5">
                            <div className="space-y-2">
                                <div className="h-8 w-48 bg-white/5 rounded animate-pulse"></div>
                                <div className="h-4 w-32 bg-white/5 rounded animate-pulse"></div>
                            </div>
                            <div className="hidden md:block h-px flex-1 bg-white/5 mx-6 mb-2"></div>
                        </div>

                        {/* Grid */}
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                            {[1, 2, 3].map((item) => (
                                <div key={item} className="bg-surface rounded-3xl overflow-hidden border border-white/5 h-[450px]">
                                    {/* Image Placeholder */}
                                    <div className="aspect-[4/3] bg-white/5 animate-pulse relative">
                                        <div className="absolute top-4 right-4 size-10 rounded-full bg-white/5"></div>
                                    </div>

                                    {/* Content Placeholder */}
                                    <div className="p-6 flex flex-col h-full flex-1">
                                        <div className="flex justify-between items-start mb-3">
                                            <div className="h-6 w-32 bg-white/5 rounded animate-pulse"></div>
                                            <div className="h-6 w-12 bg-white/5 rounded animate-pulse"></div>
                                        </div>
                                        <div className="space-y-2 mb-6">
                                            <div className="h-4 w-full bg-white/5 rounded animate-pulse"></div>
                                            <div className="h-4 w-2/3 bg-white/5 rounded animate-pulse"></div>
                                        </div>
                                        <div className="mt-auto h-12 w-full bg-white/5 rounded-xl animate-pulse"></div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
