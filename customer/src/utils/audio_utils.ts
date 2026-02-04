/**
 * Utility to play a simple beep sound using the Web Audio API.
 * This is useful for providing immediate feedback after a successful action (like QR scanning)
 * without needing to load external audio files.
 */
export const playBeep = () => {
    try {
        const AudioContextClass = (window as any).AudioContext || (window as any).webkitAudioContext;
        if (!AudioContextClass) return;

        const audioCtx = new AudioContextClass();
        const oscillator = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(audioCtx.destination);

        // A pleasant, short beep
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(880, audioCtx.currentTime); // A5 note
        gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.15);

        oscillator.start();
        oscillator.stop(audioCtx.currentTime + 0.15);
    } catch (err) {
        // Silently fail if audio context is blocked or unsupported
        console.warn("Could not play beep sound:", err);
    }
};
