import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Clients from './pages/Clients'
import Billing from './pages/Billing'
import Settings from './pages/Settings'
import { useAuth } from './hooks/useAuth'
import { Loader2 } from 'lucide-react'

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

    return (
        <BrowserRouter>
            <Routes>
                <Route path="/login" element={<Login />} />
                <Route
                    path="/dashboard"
                    element={isAuthenticated ? <Dashboard /> : <Navigate to="/login" />}
                />
                <Route
                    path="/clients"
                    element={isAuthenticated ? <Clients /> : <Navigate to="/login" />}
                />
                <Route
                    path="/billing"
                    element={isAuthenticated ? <Billing /> : <Navigate to="/login" />}
                />
                <Route
                    path="/settings"
                    element={isAuthenticated ? <Settings /> : <Navigate to="/login" />}
                />
                <Route path="/" element={<Navigate to="/dashboard" />} />
                <Route path="*" element={<Navigate to="/dashboard" />} />
            </Routes>
        </BrowserRouter>
    )
}

export default App
