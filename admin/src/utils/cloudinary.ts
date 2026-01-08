export const uploadToCloudinary = async (file: File): Promise<string> => {
    // Basic validation
    if (file.size > 5 * 1024 * 1024) {
        throw new Error("File size too large. Max 5MB allowed.");
    }

    const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
    const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || 'ml_default';

    if (!cloudName) {
        throw new Error("Cloudinary Cloud Name is missing in .env");
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', uploadPreset);

    try {
        const response = await fetch(
            `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
            {
                method: 'POST',
                body: formData,
            }
        );

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error?.message || 'Upload failed');
        }

        const data = await response.json();

        // AUTOMATIC OPTIMIZATION: Inject f_auto,q_auto into the Cloudinary URL
        // We replace '/upload/' with '/upload/f_auto,q_auto/'
        return data.secure_url.replace('/upload/', '/upload/f_auto,q_auto/');
    } catch (error: any) {
        console.error("Cloudinary upload error:", error);
        throw error;
    }
};
