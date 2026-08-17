import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';

export default function ForgotPassword() {
    const navigate = useNavigate();
    const [formData, setFormData] = useState({ email: '', newPassword: '', confirmPassword: '' });
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    const passwordVal = formData.newPassword || '';
    const checks = {
        length: passwordVal.length >= 8,
        uppercase: /[A-Z]/.test(passwordVal),
        lowercase: /[a-z]/.test(passwordVal),
        special: /[^A-Za-z0-9]/.test(passwordVal)
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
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

        if (formData.newPassword !== formData.confirmPassword) {
            setError("Passwords do not match");
            setIsLoading(false);
            return;
        }

        try {
            const resp = await fetch("/api/auth/reset-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    email: formData.email,
                    newPassword: formData.newPassword
                })
            });
            const data = await resp.json();

            if (resp.ok) {
                setSuccess("Password updated successfully! Redirecting to login...");
                setFormData({ email: '', newPassword: '', confirmPassword: '' });
                setTimeout(() => {
                    navigate('/login');
                }, 2000);
            } else {
                setError(data.error || "Failed to reset password.");
            }
        } catch (err) {
            setError("Network error: " + err.message);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <section className="auth-page" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
            <div className="auth-card">
                <div className="auth-header" style={{ marginBottom: '24px', textAlign: 'center' }}>
                    <h1 className="cyan-gradient" style={{ fontSize: '2.2rem', marginBottom: '8px' }}>Reset Password</h1>
                </div>

                {error && <div className="form-message error" style={{ display: 'block', backgroundColor: 'rgba(255, 141, 141, 0.1)', borderColor: '#ff8d8d', color: '#ff8d8d', padding: '12px', borderRadius: '6px', marginBottom: '16px', fontSize: '0.85rem', border: '1px solid' }}>{error}</div>}
                {success && <div className="form-message success" style={{ display: 'block', backgroundColor: 'rgba(0, 255, 170, 0.1)', borderColor: '#00ffaa', color: '#00ffaa', padding: '12px', borderRadius: '6px', marginBottom: '16px', fontSize: '0.85rem', border: '1px solid' }}>{success}</div>}

                <form className="auth-form" onSubmit={handleSubmit}>
                    <div className="field-group" style={{ display: 'grid', gap: '8px', marginBottom: '12px' }}>
                        <label htmlFor="email" style={{ color: '#c8e4fb', fontSize: '0.88rem', fontWeight: 600 }}>Email Address</label>
                        <input 
                            id="email" 
                            name="email" 
                            type="email" 
                            placeholder="you@example.com" 
                            value={formData.email} 
                            onChange={handleChange} 
                            required 
                            style={{
                                height: '46px',
                                borderRadius: 'var(--radius-sm)',
                                border: '1px solid rgba(255, 255, 255, 0.18)',
                                backgroundColor: 'rgba(255, 255, 255, 0.07)',
                                color: 'var(--text-primary)',
                                padding: '0 14px',
                                fontSize: '0.95rem'
                            }}
                        />
                    </div>
                    <div className="field-group" style={{ display: 'grid', gap: '8px', marginBottom: '12px' }}>
                        <label htmlFor="newPassword" style={{ color: '#c8e4fb', fontSize: '0.88rem', fontWeight: 600 }}>New Password</label>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                            <input 
                                id="newPassword" 
                                name="newPassword" 
                                type={showPassword ? "text" : "password"} 
                                placeholder="••••••••" 
                                value={formData.newPassword} 
                                onChange={handleChange} 
                                required 
                                style={{
                                    height: '46px',
                                    borderRadius: 'var(--radius-sm)',
                                    border: '1px solid rgba(255, 255, 255, 0.18)',
                                    backgroundColor: 'rgba(255, 255, 255, 0.07)',
                                    color: 'var(--text-primary)',
                                    padding: '0 14px',
                                    paddingRight: '40px',
                                    fontSize: '0.95rem',
                                    width: '100%'
                                }}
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
                    
                    {/* Real-time Password Strength Requirements */}
                    <div className="password-requirements" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 16px', marginTop: '4px', marginBottom: '16px', fontSize: '0.78rem' }}>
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

                    <div className="field-group" style={{ display: 'grid', gap: '8px', marginBottom: '20px' }}>
                        <label htmlFor="confirmPassword" style={{ color: '#c8e4fb', fontSize: '0.88rem', fontWeight: 600 }}>Confirm New Password</label>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                            <input 
                                id="confirmPassword" 
                                name="confirmPassword" 
                                type={showConfirmPassword ? "text" : "password"} 
                                placeholder="••••••••" 
                                value={formData.confirmPassword} 
                                onChange={handleChange} 
                                required 
                                style={{
                                    height: '46px',
                                    borderRadius: 'var(--radius-sm)',
                                    border: '1px solid rgba(255, 255, 255, 0.18)',
                                    backgroundColor: 'rgba(255, 255, 255, 0.07)',
                                    color: 'var(--text-primary)',
                                    padding: '0 14px',
                                    paddingRight: '40px',
                                    fontSize: '0.95rem',
                                    width: '100%'
                                }}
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
                    <button type="submit" className="btn btn-teal auth-submit" disabled={isLoading} style={{ width: '100%' }}>
                        {isLoading ? 'Resetting Password...' : 'Reset Password'}
                    </button>
                </form>

                <div style={{ marginTop: '24px', textAlign: 'center', borderTop: '1px solid rgba(255, 255, 255, 0.08)', paddingTop: '20px' }}>
                    <button 
                        onClick={() => navigate('/login')} 
                        className="btn btn-outline" 
                        style={{ width: '100%' }}
                    >
                        Back to Login
                    </button>
                </div>
            </div>
        </section>
    );
}
