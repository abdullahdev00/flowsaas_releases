import { useState, useEffect } from 'react';
import { cacheImage } from '../utils/imageCache';

/**
 * Hook to get a cached version of an image URL.
 */
export function useCachedImage(url: string) {
    const [cachedUrl, setCachedUrl] = useState<string>(url);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        let isMounted = true;

        async function load() {
            if (!url) {
                setIsLoading(false);
                return;
            }

            const result = await cacheImage(url);
            if (isMounted) {
                setCachedUrl(result);
                setIsLoading(false);
            }
        }

        load();

        return () => {
            isMounted = false;
            // Note: We don't revoke the ObjectURL here because it might be needed
            // by other components using the same image. Browser cleans up on page close.
        };
    }, [url]);

    return { cachedUrl, isLoading };
}
