/**
 * Utility to handle image caching using the browser's Cache API.
 * This allows images to be stored locally so they don't need to be 
 * re-downloaded even if the user is offline or has a slow connection.
 */

const CACHE_NAME = 'restaurant-image-cache-v1';
const memoryUrlCache = new Map<string, string>();

export const cacheImage = async (url: string): Promise<string> => {
    if (!url || !url.startsWith('http')) return url;

    // Check in-memory cache first
    if (memoryUrlCache.has(url)) {
        return memoryUrlCache.get(url)!;
    }

    try {
        const cache = await caches.open(CACHE_NAME);
        const cachedResponse = await cache.match(url);

        if (cachedResponse) {
            const blob = await cachedResponse.blob();
            const objectUrl = URL.createObjectURL(blob);
            memoryUrlCache.set(url, objectUrl);
            return objectUrl;
        }

        // If not in cache, fetch and store
        // NOTE: Many external domains (like Pinterest/Blogs) block CORS.
        // We use { mode: 'cors' } implicitly with fetch. If it fails,
        // we just fallback to the original URL and the browser will 
        // handle it normally in the <img> tag without local caching.
        const corsResponse = await fetch(url).catch(() => null);

        if (corsResponse && corsResponse.ok) {
            await cache.put(url, corsResponse.clone());
            const blob = await corsResponse.blob();
            const objectUrl = URL.createObjectURL(blob);
            memoryUrlCache.set(url, objectUrl);
            return objectUrl;
        }

        return url;
    } catch (error) {
        // Only log if it's a critical error, not just a CORS restriction
        return url;
    }
};

export const clearImageCache = async () => {
    await caches.delete(CACHE_NAME);
};
