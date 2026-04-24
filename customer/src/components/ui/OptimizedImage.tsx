import { useState } from 'react';
import { useCachedImage } from '../../hooks/useCachedImage';
import { UtensilsCrossed } from 'lucide-react';

interface OptimizedImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
    src: string;
    alt: string;
    className?: string;
}

// Global registry to track which images have ALREADY been loaded in this session.
// This prevents the skeleton from showing again when navigating between pages.
const loadedImages = new Set<string>();

export default function OptimizedImage({ src, alt, className, ...props }: OptimizedImageProps) {
    // Check if image was previously loaded to avoid showing skeleton again
    const [isLoaded, setIsLoaded] = useState(loadedImages.has(src));
    const [hasError, setHasError] = useState(false);
    const { cachedUrl } = useCachedImage(src);

    return (
        <div className={`relative overflow-hidden bg-skeleton ${className}`}>
            {!isLoaded && !hasError && (
                <div className="absolute inset-0 flex items-center justify-center animate-skeleton-pulse">
                    <UtensilsCrossed className="text-white/10" size={36} />
                </div>
            )}

            <img
                src={!src || hasError ? '/placeholder-food.png' : (cachedUrl || src)}
                alt={alt}
                className={`w-full h-full object-cover transition-opacity duration-700 ease-in-out ${isLoaded ? 'opacity-100' : 'opacity-0'
                    }`}
                onLoad={() => {
                    setIsLoaded(true);
                    if (src) loadedImages.add(src);
                }}
                onError={() => {
                    setIsLoaded(true); // Stop loading state
                    setHasError(true);
                }}
                loading="lazy"
                {...props}
            />
        </div>
    );
}
