export default function MenuSkeleton() {
    return (
        <div className="w-full bg-dark min-h-screen">
            {/* Hero Skeleton */}
            <div className="relative h-[40vh] md:h-[50vh] bg-darker overflow-hidden border-b border-dark/10">
                <div className="absolute inset-0 bg-gradient-to-t from-dark via-darker/50 to-surface/20"></div>
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 z-10">
                    <div className="h-4 w-32 rounded shimmer"></div>
                    <div className="h-10 md:h-16 w-64 md:w-96 rounded shimmer"></div>
                    <div className="h-4 w-80 max-w-[90%] rounded shimmer"></div>
                </div>
            </div>

            <div className="w-full max-w-[1400px] mx-auto px-4 md:px-10 lg:px-40 py-12 md:py-20 relative z-20 -mt-10">

                {/* Filters Skeleton - Matching the actual MenuFilters design */}
                <div className="sticky top-24 z-40 mb-16 -mx-4 md:mx-0">
                    <div className="bg-surface/90 backdrop-blur-lg border-y md:border border-dark/10 shadow-2xl py-4 px-6 md:rounded-full">
                        <div className="flex flex-nowrap overflow-hidden gap-3 md:gap-4 justify-start items-center">
                            {[1, 2, 3, 4, 5, 6].map((i) => (
                                <div key={i} className="h-10 w-28 rounded-full shimmer opacity-60 shrink-0"></div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Categories Skeleton */}
                {[1, 2].map((section) => (
                    <div key={section} className="mb-24">
                        {/* Section Header - Matching actual SectionHeader design */}
                        <div className="flex items-center gap-6 mb-12 border-b border-dark/10 pb-8 overflow-hidden">
                            <div className="h-10 md:h-16 w-64 md:w-96 rounded shimmer opacity-60 italic"></div>
                            <div className="flex-1 h-px bg-gradient-to-r from-primary/20 via-dark/10 to-transparent"></div>
                            <div className="size-2 rounded-full bg-primary/20 hidden md:block"></div>
                        </div>

                        {/* Grid */}
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                            {[1, 2, 3].map((item) => (
                                <div key={item} className="bg-surface rounded-3xl overflow-hidden border border-dark/10 h-[480px] flex flex-col shadow-sm">
                                    {/* Image Placeholder */}
                                    <div className="aspect-[4/3] relative shimmer opacity-50">
                                        <div className="absolute top-4 right-4 size-10 rounded-full bg-dark/10"></div>
                                        <div className="absolute bottom-4 left-4 h-6 w-24 rounded-full bg-dark/10"></div>
                                    </div>

                                    {/* Content Placeholder */}
                                    <div className="p-6 flex flex-col flex-1">
                                        <div className="flex justify-between items-start gap-4 mb-4">
                                            <div className="h-7 w-3/4 rounded shimmer opacity-60"></div>
                                            <div className="h-7 w-12 rounded shimmer opacity-60"></div>
                                        </div>
                                        <div className="space-y-3 mb-8 flex-1">
                                            <div className="h-4 w-full rounded shimmer opacity-40"></div>
                                            <div className="h-4 w-[90%] rounded shimmer opacity-40"></div>
                                            <div className="h-4 w-[40%] rounded shimmer opacity-40"></div>
                                        </div>
                                        <div className="h-14 w-full rounded-full shimmer opacity-60"></div>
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
