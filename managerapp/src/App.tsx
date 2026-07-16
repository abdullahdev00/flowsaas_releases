import { AuthProvider, useAuth } from './context/AuthContext';
import Login from './pages/Login';
import PlanActivation from './pages/PlanActivation';
import { RefreshCw } from 'lucide-react';

function DashboardRouter() {
    const { user, loading } = useAuth();

    if (loading) {
        return (
            <div className="min-h-screen w-full flex flex-col items-center justify-center bg-dark gap-3 text-text-muted">
                <RefreshCw size={24} className="animate-spin text-primary" />
                <span className="text-[10px] font-black uppercase tracking-widest animate-pulse">Loading Console State...</span>
            </div>
        );
    }

    if (!user) {
        return <Login />;
    }

    return <PlanActivation />;
}

export default function App() {
    return (
        <AuthProvider>
            <DashboardRouter />
        </AuthProvider>
    );
}
