import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { supabase } from '../utils/supabaseClient';
import { Eye, EyeOff } from 'lucide-react';

export default function Login() {
    const navigate = useNavigate();
    const [credentials, setCredentials] = useState({ email: '', password: '' });
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [showPassword, setShowPassword] = useState(false);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setCredentials(prev => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        setError('');

        try {
            // 1. Authenticate with Supabase Auth
            const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
                email: credentials.email,
                password: credentials.password
            });

            if (authError) {
                setError(authError.message || "Supabase authentication failed.");
                setIsLoading(false);
                return;
            }

            // 2. Synchronize session with Flask backend (CORS cookies)
            const resp = await fetch("/api/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    email: credentials.email,
                    password: credentials.password
                }),
            });
            const flaskData = await resp.json();

            if (!resp.ok) {
                setError(flaskData.error || "Failed to synchronize login session with backend.");
                setIsLoading(false);
                return;
            }

            // 3. Verify that Flask backend session cookie is successfully stored and recognized
            const verifyResp = await fetch("/api/auth/status");
            const verifyData = await verifyResp.json();

            if (verifyResp.ok && verifyData.logged_in) {
                navigate("/dashboard");
            } else {
                setError("Backend session verification failed. Cookies may be blocked by your browser.");
            }
        } catch (err) {
            setError("Network error: " + (err.message || err));
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <section className="auth-page">
            <div className="auth-card">
                <div className="auth-header">
                    <h1 className="cyan-gradient">Welcome Back</h1>
                    <p className="auth-subtitle">Secure gateway to fraud intelligence.</p>
                </div>

                {error && <div className="form-message error" style={{ display: 'block' }}>{error}</div>}

                <form className="auth-form" onSubmit={handleSubmit}>
                    <div className="field-group" style={{ display: 'grid', gap: '8px', marginBottom: '12px' }}>
                        <label htmlFor="email">Email Address</label>
                        <input id="email" name="email" type="email" placeholder="you@example.com" value={credentials.email} onChange={handleChange} required />
                    </div>
                    <div className="field-group" style={{ display: 'grid', gap: '8px', marginBottom: '16px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <label htmlFor="password" style={{ margin: 0 }}>Password</label>
                            <Link to="/forgot-password" style={{ color: 'var(--cyan-1)', fontSize: '0.82rem', textDecoration: 'none' }}>
                                Forgot Password?
                            </Link>
                        </div>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                            <input 
                                id="password" 
                                name="password" 
                                type={showPassword ? "text" : "password"} 
                                placeholder="••••••••" 
                                value={credentials.password} 
                                onChange={handleChange} 
                                required 
                                style={{ width: '100%', paddingRight: '40px' }} 
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                style={{
                                    position: 'absolute',
                                    right: '12px',
                                    background: 'none',
                                    border: 'none',
                                    color: 'rgba(255,255,255,0.4)',
                                    cursor: 'pointer',
                                    padding: '4px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                }}
                            >
                                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                    </div>
                    <button type="submit" className="btn btn-teal auth-submit" disabled={isLoading} style={{ width: '100%' }}>
                        {isLoading ? 'Signing In...' : 'Sign In'}
                    </button>
                </form>

                <div style={{ marginTop: '24px', textAlign: 'center', borderTop: '1px solid rgba(255, 255, 255, 0.08)', paddingTop: '20px' }}>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: '12px' }}>
                        Don't have an account?
                    </p>
                    <button 
                        onClick={() => navigate("/create-account")}
                        className="btn btn-outline"
                        style={{ width: '100%' }}
                    >
                        Create Account
                    </button>
                </div>
            </div>
        </section>
    );
}
