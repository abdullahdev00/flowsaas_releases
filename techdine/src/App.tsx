import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Clients from './pages/Clients'
import Requests from './pages/Requests'
import Billing from './pages/Billing'
import Leads from './pages/Leads'
import Plans from './pages/Plans'
import Softwares from './pages/Softwares'
import { useAuth } from './hooks/useAuth'
import { Loader2 } from 'lucide-react'

import { Layout } from './components/layout/Layout'

import { TechDineProvider } from './context/TechDineContext'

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
        <TechDineProvider>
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
                        path="/requests"
                        element={<ProtectedRoute><Requests /></ProtectedRoute>}
                    />
                    <Route
                        path="/billing"
                        element={<ProtectedRoute><Billing /></ProtectedRoute>}
                    />
                    <Route
                        path="/leads"
                        element={<ProtectedRoute><Leads /></ProtectedRoute>}
                    />
                    <Route
                        path="/plans"
                        element={<ProtectedRoute><Plans /></ProtectedRoute>}
                    />
                    <Route
                        path="/softwares"
                        element={<ProtectedRoute><Softwares /></ProtectedRoute>}
                    />
                    <Route path="/" element={<Navigate to="/dashboard" />} />
                    <Route path="*" element={<Navigate to="/dashboard" />} />
                </Routes>
            </BrowserRouter>
        </TechDineProvider>
    )
}

export default App
