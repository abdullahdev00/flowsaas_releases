import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage } from '../firebase';
import { useNotificationStore } from '../store/useNotificationStore';

/**
 * Uploads a file to Firebase Storage and returns the download URL.
 * @param file The file to upload
 * @param path The path in the bucket (e.g., 'products/image.jpg')
 */
export const uploadToFirebase = async (file: File, path: string): Promise<string> => {
    // Basic validation
    if (file.size > 5 * 1024 * 1024) {
        throw new Error("File size too large. Max 5MB allowed.");
    }

    // Create a unique filename to prevent overwriting
    const filename = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.]/g, '_')}`;
    const storageRef = ref(storage, `${path}/${filename}`);

    try {
        const snapshot = await uploadBytes(storageRef, file);
        const downloadURL = await getDownloadURL(snapshot.ref);
        return downloadURL;
    } catch (error: any) {
        useNotificationStore.getState().addNotification({
            title: 'Upload Failed',
            message: `Could not upload file: ${error.message}`,
            type: 'error',
            persistent: true
        });

        if (error.code === 'storage/unauthorized') {
            throw new Error("Firebase Storage Rules are blocking the upload. Please check your rules.");
        }
        if (error.code === 'storage/project-not-found') {
            throw new Error("Firebase Storage is not enabled for this project. Please enable it in the Firebase Console.");
        }

        throw new Error(error.message || "Upload to Firebase failed");
    }
};
