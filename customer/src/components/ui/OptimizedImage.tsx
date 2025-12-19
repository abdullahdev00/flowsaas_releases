import { useState } from 'react';

interface OptimizedImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
    src: string;
    alt: string;
    className?: string;
}

export default function OptimizedImage({ src, alt, className, ...props }: OptimizedImageProps) {
    const [isLoaded, setIsLoaded] = useState(false);
    const [hasError, setHasError] = useState(false);

    return (
        <div className={`relative overflow-hidden bg-white/5 ${className}`}>
            {!isLoaded && !hasError && (
                <div className="absolute inset-0 flex items-center justify-center animate-pulse">
                    <span className="material-symbols-outlined text-gray-700 text-4xl">restaurant_menu</span>
                </div>
            )}

            <img
                src={hasError ? '/placeholder-food.png' : src}
                alt={alt}
                className={`w-full h-full object-cover transition-opacity duration-700 ease-in-out ${isLoaded ? 'opacity-100' : 'opacity-0'
                    }`}
                onLoad={() => setIsLoaded(true)}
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
