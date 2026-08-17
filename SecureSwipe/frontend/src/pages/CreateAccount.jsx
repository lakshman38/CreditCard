import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../utils/supabaseClient';
import { Eye, EyeOff } from 'lucide-react';

export default function CreateAccount() {
    const navigate = useNavigate();
    const [authMethod, setAuthMethod] = useState('password'); // 'password' or 'otp'
    const [formData, setFormData] = useState({ fullName: '', email: '', password: '', confirmPassword: '' });
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const passwordVal = formData.password || '';
    const checks = {
        length: passwordVal.length >= 8,
        uppercase: /[A-Z]/.test(passwordVal),
        lowercase: /[a-z]/.test(passwordVal),
        special: /[^A-Za-z0-9]/.test(passwordVal)
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        setError('');
        setSuccess('');

        if (!checks.length || !checks.uppercase || !checks.lowercase || !checks.special) {
            setError("Password does not meet all strength requirements.");
            setIsLoading(false);
            return;
        }

        if (formData.password !== formData.confirmPassword) {
            setError("Passwords do not match");
            setIsLoading(false);
            return;
        }

        try {
            // 1. Sign up with Supabase first
            const { data: authData, error: authError } = await supabase.auth.signUp({
                email: formData.email,
                password: formData.password,
                options: {
                    data: {
                        full_name: formData.fullName
                    }
                }
            });

            if (authError) {
                setError(authError.message || "Supabase registration failed.");
                setIsLoading(false);
                return;
            }

            // 2. Register with Flask backend directly
            const registerResp = await fetch("/api/register", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    fullName: formData.fullName,
                    email: formData.email,
                    password: formData.password
                }),
            });
            const registerData = await registerResp.json();

            if (!registerResp.ok) {
                setError(registerData.error || "Registration failed on backend.");
                setIsLoading(false);
                return;
            }

            // 3. Establish local session using /api/login directly
            const loginResp = await fetch("/api/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    email: formData.email,
                    password: formData.password
                }),
            });
            const loginData = await loginResp.json();

            if (!loginResp.ok) {
                setError(loginData.error || "Failed to establish login session.");
                setIsLoading(false);
                return;
            }

            // 4. Verify local Flask session cookie is successfully stored
            const verifyResp = await fetch("/api/auth/status");
            const verifyData = await verifyResp.json();

            if (verifyResp.ok && verifyData.logged_in) {
                setSuccess("Account created successfully! Redirecting...");
                setTimeout(() => {
                    navigate("/dashboard");
                }, 1500);
            } else {
                setSuccess("Account created! Please check your email for verification.");
            }
        } catch (err) {
            setError(err.message || "An unexpected error occurred");
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <section className="auth-page" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
            <div className="auth-card">
                <div className="auth-header">
                    <h1 className="cyan-gradient">Join SecureSwipe</h1>
                    <p className="auth-subtitle">Unified fraud detection for modern fintech.</p>
                </div>

                {error && <div className="form-message error" style={{ display: 'block', backgroundColor: 'rgba(255, 141, 141, 0.1)', borderColor: '#ff8d8d', color: '#ff8d8d', padding: '12px', borderRadius: '6px', marginBottom: '16px', fontSize: '0.85rem', border: '1px solid' }}>{error}</div>}
                {success && <div className="form-message success" style={{ display: 'block', backgroundColor: 'rgba(0, 255, 170, 0.1)', borderColor: '#00ffaa', color: '#00ffaa', padding: '12px', borderRadius: '6px', marginBottom: '16px', fontSize: '0.85rem', border: '1px solid' }}>{success}</div>}

                <form className="auth-form" onSubmit={handleSubmit}>
                    <div className="field-group" style={{ display: 'grid', gap: '8px', marginBottom: '12px' }}>
                        <label htmlFor="fullName">Full Name</label>
                        <input id="fullName" name="fullName" type="text" placeholder="John Doe" value={formData.fullName} onChange={handleChange} required />
                    </div>
                    <div className="field-group" style={{ display: 'grid', gap: '8px', marginBottom: '12px' }}>
                        <label htmlFor="email">Email Address</label>
                        <input id="email" name="email" type="email" placeholder="you@company.com" value={formData.email} onChange={handleChange} required />
                    </div>
                    <div className="field-group" style={{ display: 'grid', gap: '8px', marginBottom: '12px' }}>
                        <label htmlFor="password">Password</label>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                            <input 
                                id="password" 
                                name="password" 
                                type={showPassword ? "text" : "password"} 
                                placeholder="••••••••" 
                                value={formData.password} 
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
                        
                        {/* Real-time Password Strength Requirements */}
                        <div className="password-requirements" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 16px', marginTop: '10px', fontSize: '0.78rem' }}>
                            <div className={`requirement-item ${checks.length ? 'met' : ''}`} style={{ display: 'flex', alignItems: 'center', gap: '6px', color: checks.length ? '#00ffaa' : 'rgba(255,255,255,0.45)', transition: 'color 0.2s ease' }}>
                                <i className={`fa-solid ${checks.length ? 'fa-circle-check' : 'fa-circle'}`} style={{ fontSize: '0.7rem' }}></i>
                                8+ characters
                            </div>
                            <div className={`requirement-item ${checks.uppercase ? 'met' : ''}`} style={{ display: 'flex', alignItems: 'center', gap: '6px', color: checks.uppercase ? '#00ffaa' : 'rgba(255,255,255,0.45)', transition: 'color 0.2s ease' }}>
                                <i className={`fa-solid ${checks.uppercase ? 'fa-circle-check' : 'fa-circle'}`} style={{ fontSize: '0.7rem' }}></i>
                                1 uppercase
                            </div>
                            <div className={`requirement-item ${checks.lowercase ? 'met' : ''}`} style={{ display: 'flex', alignItems: 'center', gap: '6px', color: checks.lowercase ? '#00ffaa' : 'rgba(255,255,255,0.45)', transition: 'color 0.2s ease' }}>
                                <i className={`fa-solid ${checks.lowercase ? 'fa-circle-check' : 'fa-circle'}`} style={{ fontSize: '0.7rem' }}></i>
                                1 lowercase
                            </div>
                            <div className={`requirement-item ${checks.special ? 'met' : ''}`} style={{ display: 'flex', alignItems: 'center', gap: '6px', color: checks.special ? '#00ffaa' : 'rgba(255,255,255,0.45)', transition: 'color 0.2s ease' }}>
                                <i className={`fa-solid ${checks.special ? 'fa-circle-check' : 'fa-circle'}`} style={{ fontSize: '0.7rem' }}></i>
                                1 special char
                            </div>
                        </div>
                    </div>
                    <div className="field-group" style={{ display: 'grid', gap: '8px', marginBottom: '16px' }}>
                        <label htmlFor="confirmPassword">Confirm Password</label>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                            <input 
                                id="confirmPassword" 
                                name="confirmPassword" 
                                type={showConfirmPassword ? "text" : "password"} 
                                placeholder="••••••••" 
                                value={formData.confirmPassword} 
                                onChange={handleChange} 
                                required 
                                style={{ width: '100%', paddingRight: '40px' }} 
                            />
                            <button
                                type="button"
                                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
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
                                {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                    </div>

                    <button type="submit" className="btn btn-teal auth-submit" disabled={isLoading} style={{ width: '100%', marginTop: '8px' }}>
                        {isLoading ? 'Creating Account...' : 'Create Account'}
                    </button>
                </form>

                <div style={{ marginTop: '24px', textAlign: 'center', borderTop: '1px solid rgba(255, 255, 255, 0.08)', paddingTop: '20px' }}>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: '12px' }}>
                        Already have an account?
                    </p>
                    <button 
                        onClick={() => navigate("/login")}
                        className="btn btn-outline"
                        style={{ width: '100%' }}
                    >
                        Sign In
                    </button>
                </div>
            </div>
        </section>
    );
}

