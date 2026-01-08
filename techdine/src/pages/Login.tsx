import { useState, FormEvent } from 'react'
import { LogIn, Shield, ArrowRight, Loader2 } from 'lucide-react'
import { motion } from 'framer-motion'
import { auth } from '../firebase/config'
import { signInWithEmailAndPassword } from 'firebase/auth'
import { useNavigate } from 'react-router-dom'

const Login = () => {
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const navigate = useNavigate()

    const handleLogin = async (e: FormEvent) => {
        e.preventDefault()
        setLoading(true)
        setError('')

        try {
            await signInWithEmailAndPassword(auth, email, password)
            navigate('/dashboard')
        } catch (err: any) {
            console.error('Login error:', err)
            setError(err.message || 'Failed to sign in. Check your credentials.')
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="min-h-screen grid lg:grid-cols-2">
            {/* Left Side: Branding */}
            <div className="hidden lg:flex flex-col justify-between p-12 bg-gradient-to-br from-primary-dark/20 via-dark to-dark border-r border-white/5">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center shadow-lg shadow-primary/20">
                        <Shield className="text-black w-6 h-6" />
                    </div>
                    <span className="text-2xl font-bold tracking-tight">TechDine <span className="text-primary">Handler</span></span>
                </div>

                <div className="space-y-6">
                    <motion.h1
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="text-6xl font-black leading-tight"
                    >
                        The Brain Behind <br />
                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-primary-light">The Empire.</span>
                    </motion.h1>
                    <p className="text-xl text-gray-400 max-w-md">
                        Centralized management for your entire restaurant network. Control configurations, plans, and deployments from one interface.
                    </p>
                </div>

                <div className="text-sm text-gray-500">
                    © 2026 TechDine. All rights reserved.
                </div>
            </div>

            {/* Right Side: Login Form */}
            <div className="flex items-center justify-center p-8 bg-dark">
                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="w-full max-w-md space-y-8"
                >
                    <div className="text-center lg:text-left space-y-2">
                        <h2 className="text-3xl font-bold">Welcome Back</h2>
                        <p className="text-gray-400">Sign in to manage your clients.</p>
                    </div>

                    {error && (
                        <motion.div
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            className="p-4 rounded-xl bg-danger/10 border border-danger/20 text-danger text-sm"
                        >
                            {error}
                        </motion.div>
                    )}

                    <form onSubmit={handleLogin} className="space-y-6">
                        <div className="space-y-4">
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-gray-300 ml-1">Email Address</label>
                                <input
                                    type="email"
                                    required
                                    disabled={loading}
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="admin@techdine.com"
                                    className="w-full h-12 px-4 rounded-xl bg-surface border border-white/10 focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all placeholder:text-gray-600 disabled:opacity-50"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-gray-300 ml-1">Password</label>
                                <input
                                    type="password"
                                    required
                                    disabled={loading}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="••••••••"
                                    className="w-full h-12 px-4 rounded-xl bg-surface border border-white/10 focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all placeholder:text-gray-600 disabled:opacity-50"
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full h-12 rounded-xl bg-primary text-black font-bold flex items-center justify-center gap-2 hover:bg-primary-light transition-colors group shadow-lg shadow-primary/10 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {loading ? (
                                <Loader2 className="w-5 h-5 animate-spin" />
                            ) : (
                                <>
                                    <LogIn className="w-5 h-5" />
                                    Sign In
                                    <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                                </>
                            )}
                        </button>
                    </form>

                    <div className="pt-8 border-t border-white/5 text-center">
                        <p className="text-sm text-gray-500 italic">
                            "Managing a restaurant is an art. <br /> Managing an empire is a strategy."
                        </p>
                    </div>
                </motion.div>
            </div>
        </div>
    )
}

export default Login
