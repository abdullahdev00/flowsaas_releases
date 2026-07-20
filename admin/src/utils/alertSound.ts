/**
 * Audio Alert Utility - Seamless Continuous Emergency Alarm System
 * Creates a loud, gapless, uninterrupted siren loop until Rider taps "Attend / Accept Order".
 */

let activeAudioElement: HTMLAudioElement | null = null;
let audioCtx: AudioContext | null = null;
let sirenOsc1: OscillatorNode | null = null;
let sirenOsc2: OscillatorNode | null = null;
let isRinging: boolean = false;

/**
 * Start Loud Continuous Order Alarm (Non-stop seamless siren)
 */
export function startContinuousOrderAlarm() {
    if (isRinging) return;
    isRinging = true;

    try {
        // 1. Try playing custom MP3 in continuous loop mode
        const audio = new Audio('/audio/rider_alert.mp3');
        audio.loop = true;
        audio.volume = 1.0; // Full volume
        activeAudioElement = audio;

        const playPromise = audio.play();
        if (playPromise !== undefined) {
            playPromise.then(() => {
                // Also start Web Audio Siren Engine alongside for extra loudness & zero gaps
                startContinuousSirenEngine();
            }).catch(() => {
                // If MP3 fails, fallback to Web Audio Siren Engine
                startContinuousSirenEngine();
            });
        }
    } catch {
        startContinuousSirenEngine();
    }
}

/**
 * Stop Continuous Alarm (Called when Rider clicks Attend / Accept)
 */
export function stopContinuousOrderAlarm() {
    isRinging = false;

    if (activeAudioElement) {
        try {
            activeAudioElement.pause();
            activeAudioElement.currentTime = 0;
        } catch {
            // Ignore stop errors
        }
        activeAudioElement = null;
    }

    // Stop continuous siren oscillators
    if (sirenOsc1) {
        try { sirenOsc1.stop(); sirenOsc1.disconnect(); } catch {}
        sirenOsc1 = null;
    }
    if (sirenOsc2) {
        try { sirenOsc2.stop(); sirenOsc2.disconnect(); } catch {}
        sirenOsc2 = null;
    }
    if (audioCtx) {
        try { audioCtx.close(); } catch {}
        audioCtx = null;
    }
}

export function isAlarmRinging(): boolean {
    return isRinging;
}

/**
 * Single Chime Trigger (Legacy / Affirmative Chime)
 */
export function playOrderAlertBeep() {
    startContinuousOrderAlarm();
}

/**
 * Continuous Web Audio Siren Engine (Zero-gap, uninterrupted frequency sweep)
 */
function startContinuousSirenEngine() {
    try {
        const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioContextClass) return;

        audioCtx = new AudioContextClass();
        if (audioCtx.state === 'suspended') {
            audioCtx.resume();
        }

        const now = audioCtx.currentTime;

        // High-Volume Master Gain
        const masterGain = audioCtx.createGain();
        masterGain.gain.setValueAtTime(1.0, now);
        masterGain.connect(audioCtx.destination);

        // Siren Oscillator 1 (Main Pitch 850Hz to 1350Hz continuous sweep)
        sirenOsc1 = audioCtx.createOscillator();
        sirenOsc1.type = 'sawtooth';
        sirenOsc1.frequency.setValueAtTime(850, now);

        // Seamless continuous frequency sweeps for 10 minutes
        for (let i = 0; i < 1500; i++) {
            const timeOffset = now + (i * 0.35);
            const freq = i % 2 === 0 ? 1400 : 850;
            sirenOsc1.frequency.linearRampToValueAtTime(freq, timeOffset);
        }

        sirenOsc1.connect(masterGain);
        sirenOsc1.start(now);

        // Siren Oscillator 2 (Harmonic Dual Siren 1200Hz to 1850Hz)
        sirenOsc2 = audioCtx.createOscillator();
        sirenOsc2.type = 'square';
        sirenOsc2.frequency.setValueAtTime(1200, now);

        for (let i = 0; i < 1500; i++) {
            const timeOffset = now + (i * 0.35);
            const freq = i % 2 === 0 ? 1850 : 1200;
            sirenOsc2.frequency.linearRampToValueAtTime(freq, timeOffset);
        }

        const gain2 = audioCtx.createGain();
        gain2.gain.setValueAtTime(0.5, now);
        sirenOsc2.connect(gain2);
        gain2.connect(masterGain);
        sirenOsc2.start(now);

    } catch (e) {
        console.warn('[AlertSound] Continuous Siren Engine error:', e);
    }
}
