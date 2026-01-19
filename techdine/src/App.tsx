import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Clients from './pages/Clients'
import Billing from './pages/Billing'
import Settings from './pages/Settings'
import { useAuth } from './hooks/useAuth'
import { Loader2 } from 'lucide-react'

import { Layout } from './components/layout/Layout'

function App() {
    const { user, loading } = useAuth()

    if (loading) {
        return (
            <div className="min-h-screen bg-dark flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <Loader2 className="w-10 h-10 text-primary animate-spin" />
                    <div className="text-sm font-bold tracking-widest text-primary/60 uppercase">Initializing TechDine Brain...</div>
                </div>
            </div>
        )
    }

    const isAuthenticated = !!user;

    const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
        if (!isAuthenticated) return <Navigate to="/login" />;
        return <Layout>{children}</Layout>;
    };

    return (
        <BrowserRouter>
            <Routes>
                <Route path="/login" element={<Login />} />
                <Route
                    path="/dashboard"
                    element={<ProtectedRoute><Dashboard /></ProtectedRoute>}
                />
                <Route
                    path="/clients"
                    element={<ProtectedRoute><Clients /></ProtectedRoute>}
                />
                <Route
                    path="/billing"
                    element={<ProtectedRoute><Billing /></ProtectedRoute>}
                />
                <Route
                    path="/settings"
                    element={<ProtectedRoute><Settings /></ProtectedRoute>}
                />
                <Route path="/" element={<Navigate to="/dashboard" />} />
                <Route path="*" element={<Navigate to="/dashboard" />} />
            </Routes>
        </BrowserRouter>
    )
}

export default App
