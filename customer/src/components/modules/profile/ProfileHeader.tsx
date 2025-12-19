import { useNavigate } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { auth } from '../../../lib/firebase';
import { useAuthStore } from '../../../store/useAuthStore';

export default function ProfileHeader() {
    const { user } = useAuthStore();
    const navigate = useNavigate();

    const handleLogout = async () => {
        try {
            await signOut(auth);
            // Disable auto-selection for One Tap to ensure the user stays logged out
            if (window.google?.accounts?.id) {
                window.google.accounts.id.disableAutoSelect();
            }
            navigate('/');
        } catch (error) {
            console.error("Error signing out: ", error);
        }
    };

    if (!user) return null;

    return (
        <section className="bg-surface p-6 md:p-8 rounded-2xl border border-white/5 mb-8 relative overflow-hidden group">
            <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                <span className="material-symbols-outlined text-9xl text-primary">verified_user</span>
            </div>
            <div className="flex flex-col md:flex-row gap-6 items-center md:items-start relative z-10">
                <div
                    className="bg-center bg-no-repeat bg-cover rounded-full w-24 h-24 md:w-32 md:h-32 border-4 border-white/10 shrink-0 shadow-xl"
                    role="img"
                    aria-label="Detailed user profile picture"
                    style={{ backgroundImage: `url("${user.photoURL || 'https://lh3.googleusercontent.com/aida-public/AB6AXuAv1pf_ymkxpvBvgYQxJ99t_1cKhVRPzdLy2Fgoi3OE34TjFfWUqi6EfCdNRIPq0Bz3qo7KJ_fMAAkLpgjYNe9cd3YdrR4pqF8aTBZqjxkoArO0fgVGBimx4tzk5u6J-8TyS3onNQ8c-WlWUYalbYDw-KxCOciMlgYsvF3XECoCTr38zdS57kRtBrC7Dn6E1sGnMrUWfI0bSo02QHENXJu4pla9XzDgzMbZsWq7zOmLDd-Kd0g8I4t1YSgSu9mxaTLvvQVzW7fi0nA'}")` }}
                ></div>
                <div className="flex flex-col gap-2 text-center md:text-left flex-1 justify-center">
                    <div className="flex flex-col md:flex-row md:items-center gap-2 md:gap-4">
                        <h2 className="text-white text-2xl font-bold">{user.displayName || "Valued Customer"}</h2>
                        <span className="inline-flex items-center justify-center bg-primary/20 text-primary border border-primary/30 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider w-fit mx-auto md:mx-0">
                            <span className="material-symbols-outlined text-[14px] mr-1">star</span> Premium
                        </span>
                    </div>
                    <p className="text-gray-400">Member since {new Date(user.metadata.creationTime || Date.now()).toLocaleDateString()}</p>
                </div>
                <div className="flex flex-wrap items-center gap-3 shrink-0 h-fit self-center md:self-start justify-center md:justify-end">
                    <button
                        onClick={handleLogout}
                        className="bg-transparent hover:bg-red-900/20 text-red-500 border border-red-900/50 hover:border-red-500/50 px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 cursor-pointer"
                    >
                        <span className="material-symbols-outlined text-[18px]">logout</span> Logout
                    </button>
                </div>
            </div>
        </section>
    );
}
