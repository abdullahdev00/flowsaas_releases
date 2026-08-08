/**
 * Utility to detect whether the application is running inside a Tauri desktop app environment.
 */
export function isTauriEnvironment(): boolean {
    if (typeof window === 'undefined') return false;
    return '__TAURI_INTERNALS__' in window || '__TAURI__' in window;
}
