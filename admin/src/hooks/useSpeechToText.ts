import { useState, useEffect, useRef, useCallback } from 'react';

export const useSpeechToText = (
    onResult: (transcript: string, isFinal: boolean) => void,
    options: { continuous?: boolean; isAutomationMode?: boolean; interimResults?: boolean } = {}
) => {
    const [isListening, setIsListening] = useState(false);
    const [isSupported, setIsSupported] = useState(false);
    const recognitionRef = useRef<any>(null);
    const automationRef = useRef(options.isAutomationMode || false);
    const listeningRef = useRef(false);
    const onResultRef = useRef(onResult);

    // Keep onResultRef in sync
    useEffect(() => {
        onResultRef.current = onResult;
    }, [onResult]);

    useEffect(() => {
        if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
            setIsSupported(true);
        }
    }, []);

    // Keep automationRef in sync
    useEffect(() => {
        automationRef.current = options.isAutomationMode || false;
    }, [options.isAutomationMode]);

    // Keep listeningRef in sync
    useEffect(() => {
        listeningRef.current = isListening;
    }, [isListening]);

    const startListening = useCallback(() => {
        if (!isSupported) return;

        if (listeningRef.current && recognitionRef.current) {
            recognitionRef.current.stop();
            return;
        }

        const SpeechRecognition = (window as any).webkitSpeechRecognition || (window as any).SpeechRecognition;
        const recognition = new SpeechRecognition();

        recognitionRef.current = recognition;
        recognition.lang = 'en-US';
        recognition.interimResults = options.interimResults || false;
        recognition.continuous = options.continuous || automationRef.current || false;
        recognition.maxAlternatives = 1;

        recognition.onstart = () => {
            setIsListening(true);
        };

        recognition.onresult = (event: any) => {
            let interimTranscript = '';
            let finalTranscript = '';

            for (let i = event.resultIndex; i < event.results.length; ++i) {
                if (event.results[i].isFinal) {
                    finalTranscript += event.results[i][0].transcript;
                } else {
                    interimTranscript += event.results[i][0].transcript;
                }
            }

            if (finalTranscript) {
                onResultRef.current(finalTranscript, true);
            } else if (interimTranscript && options.interimResults) {
                onResultRef.current(interimTranscript, false);
            }

            // If NOT in automation mode and we have a final result, we stop
            if (!automationRef.current && finalTranscript) {
                recognition.stop();
                setIsListening(false);
            }
        };

        recognition.onerror = (event: any) => {
            if (event.error === 'no-speech') return;
            console.error('Speech recognition error:', event.error);
            setIsListening(false);
        };

        recognition.onend = () => {
            // Auto-restart if in automation mode and still "supposed" to be listening
            if (automationRef.current && listeningRef.current) {
                try {
                    recognition.start();
                } catch (e) {
                    setTimeout(() => {
                        if (automationRef.current && listeningRef.current) {
                            try { recognition.start(); } catch (err) { setIsListening(false); }
                        }
                    }, 500);
                }
            } else {
                setIsListening(false);
                recognitionRef.current = null;
            }
        };

        try {
            recognition.start();
        } catch (e) {
            console.error("Failed to start recognition:", e);
            setIsListening(false);
        }
    }, [isSupported, options.continuous, options.interimResults]); // Removed onResult from dependency array

    const stopListening = useCallback(() => {
        setIsListening(false);
        listeningRef.current = false;
        recognitionRef.current?.stop();
    }, []);

    return {
        isListening,
        isSupported,
        startListening,
        stopListening
    };
};
