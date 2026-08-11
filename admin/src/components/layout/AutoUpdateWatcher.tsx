import { useState, useEffect } from 'react';
import { useTauriUpdater } from '../../hooks/useTauriUpdater';
import { UpdateCheckModal } from './UpdateCheckModal';
import { isTauriEnvironment } from '../../utils/tauriUtils';

export default function AutoUpdateWatcher() {
    const [showModal, setShowModal] = useState(false);
    const { checkForUpdates } = useTauriUpdater();

    useEffect(() => {
        if (!isTauriEnvironment()) return;

        // Perform silent background update check 5 seconds after startup
        const timer = setTimeout(() => {
            checkForUpdates(true).then((update) => {
                if (update) {
                    setShowModal(true);
                }
            });
        }, 5000);

        return () => clearTimeout(timer);
    }, [checkForUpdates]);

    return <UpdateCheckModal isOpen={showModal} onClose={() => setShowModal(false)} />;
}
