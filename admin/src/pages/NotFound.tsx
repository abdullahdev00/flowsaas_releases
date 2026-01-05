import { useNavigate } from 'react-router-dom';

export default function NotFound() {
    const navigate = useNavigate();

    return (
        <div className="flex flex-col items-center justify-center min-h-[70vh] text-center px-4">
            <div className="relative mb-8">
                <h1 className="text-[12rem] font-black text-white/5 leading-none select-none">404</h1>
                <div className="absolute inset-0 flex items-center justify-center">
                    <span className="material-symbols-outlined text-8xl text-primary animate-pulse">
                        error
                    </span>
                </div>
            </div>

            <h2 className="text-3xl font-black text-white uppercase tracking-tighter mb-4">
                Page Not Found
            </h2>
            <p className="text-gray-500 max-w-md mx-auto mb-8 font-medium">
                The coordinates you entered don't exist in our system. The page might have been moved, deleted, or never existed.
            </p>

            <button
                onClick={() => navigate('/')}
                className="px-10 py-4 bg-primary text-black font-black uppercase text-xs tracking-[0.2em] rounded-2xl shadow-xl shadow-primary/20 hover:scale-[1.05] active:scale-95 transition-all cursor-pointer flex items-center gap-3"
            >
                <span className="material-symbols-outlined text-lg">home</span>
                Back to Command Center
            </button>
        </div>
    );
}
