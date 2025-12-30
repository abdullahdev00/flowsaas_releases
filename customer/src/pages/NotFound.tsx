import { Link } from 'react-router-dom';

export default function NotFound() {
    return (
        <div className="min-h-[80vh] flex items-center justify-center px-4">
            <div className="text-center">
                <div className="relative inline-block mb-8">
                    <h1 className="text-9xl font-black text-dark/10 tracking-tighter animate-pulse select-none">
                        404
                    </h1>
                    <div className="absolute inset-0 flex items-center justify-center">
                        <span className="material-symbols-outlined text- primary text-7xl drop-shadow-lg">
                            restaurant_menu
                        </span>
                    </div>
                </div>

                <h2 className="text-3xl md:text-4xl font-black text-main mb-4 uppercase tracking-tight">
                    Page Not Found
                </h2>
                <p className="text-muted text-base md:text-lg mb-10 max-w-md mx-auto leading-relaxed">
                    Oops! It looks like the page you're looking for has been taken off the menu or never existed.
                </p>

                <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                    <Link
                        to="/"
                        className="w-full sm:w-auto px-8 py-4 bg-primary text-white font-black rounded-full shadow-lg shadow-primary/20 hover:scale-105 transition-all uppercase tracking-widest text-sm"
                    >
                        Back to Home
                    </Link>
                    <Link
                        to="/menu"
                        className="w-full sm:w-auto px-8 py-4 bg-dark/5 text-main font-black rounded-full border border-dark/10 hover:bg-dark/10 transition-all uppercase tracking-widest text-sm"
                    >
                        View Menu
                    </Link>
                </div>
            </div>
        </div>
    );
}
