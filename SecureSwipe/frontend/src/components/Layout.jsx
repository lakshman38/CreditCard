import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar';

export default function Layout({ children }) {
    const navigate = useNavigate();
    const [user, setUser] = useState(null);
    const [authChecking, setAuthChecking] = useState(true);
    const [authError, setAuthError] = useState(null);
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const dropdownRef = useRef(null);
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);

    // Profile Modal States
    const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
    const [profileForm, setProfileForm] = useState({
        firstName: '',
        lastName: '',
        email: '',
        password: '',
        confirmPassword: ''
    });
    const [profileLoading, setProfileLoading] = useState(false);
    const [profileMsg, setProfileMsg] = useState({ type: '', text: '' });

    useEffect(() => {
        const fetchStatus = async () => {
            try {
                const resp = await fetch("/api/auth/status");
                if (!resp.ok) {
                    throw new Error(`Server returned HTTP ${resp.status}`);
                }
                const data = await resp.json();
                if (data.logged_in) {
                    setUser(data.user);
                    setAuthChecking(false);
                } else {
                    setAuthChecking(false);
                    navigate("/login");
                }
            } catch (err) {
                console.error("Auth status fetch error:", err);
                setAuthError("Failed to verify login status. Please check your network connection.");
                setAuthChecking(false);
            }
        };
        fetchStatus();
    }, [navigate]);

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setDropdownOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const handleLogout = async () => {
        try {
            await fetch("/api/logout");
            sessionStorage.clear();
            navigate("/login");
        } catch (err) {
            console.error("Logout error:", err);
            sessionStorage.clear();
            navigate("/login");
        }
    };

    const openProfileModal = async () => {
        setDropdownOpen(false);
        setIsProfileModalOpen(true);
        setProfileLoading(true);
        setProfileMsg({ type: '', text: '' });
        try {
            const resp = await fetch("/api/profile");
            const data = await resp.json();
            if (resp.ok) {
                setProfileForm({
                    firstName: data.profile.firstName || '',
                    lastName: data.profile.lastName || '',
                    email: data.profile.email || '',
                    password: '',
                    confirmPassword: ''
                });
            } else {
                setProfileMsg({ type: 'error', text: data.error || 'Failed to load profile.' });
            }
        } catch (err) {
            setProfileMsg({ type: 'error', text: 'Network error: ' + err.message });
        } finally {
            setProfileLoading(false);
        }
    };

    const handleProfileSave = async (e) => {
        e.preventDefault();
        setProfileMsg({ type: '', text: '' });

        if (profileForm.password && profileForm.password !== profileForm.confirmPassword) {
            setProfileMsg({ type: 'error', text: 'Passwords do not match.' });
            return;
        }

        setProfileLoading(true);
        try {
            const resp = await fetch("/api/profile/update", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    firstName: profileForm.firstName,
                    lastName: profileForm.lastName,
                    password: profileForm.password
                })
            });
            const data = await resp.json();
            if (resp.ok) {
                setProfileMsg({ type: 'success', text: 'Profile updated successfully!' });
                setProfileForm(prev => ({ ...prev, password: '', confirmPassword: '' }));
                setTimeout(() => {
                    setIsProfileModalOpen(false);
                }, 1500);
            } else {
                setProfileMsg({ type: 'error', text: data.error || 'Failed to update profile.' });
            }
        } catch (err) {
            setProfileMsg({ type: 'error', text: 'Network error: ' + err.message });
        } finally {
            setProfileLoading(false);
        }
    };

    const userInitial = user ? user.charAt(0).toUpperCase() : '?';

    if (authChecking) {
        return (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
                <div style={{ textAlign: 'center' }}>
                    <div style={{ border: '3px solid rgba(0,240,255,0.1)', borderTop: '3px solid #00f0ff', borderRadius: '50%', width: '40px', height: '40px', animation: 'spin 1s linear infinite', margin: '0 auto 16px' }} />
                    <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.9rem', color: 'var(--muted)' }}>Securing connection...</p>
                    <style>{`
                        @keyframes spin {
                            0% { transform: rotate(0deg); }
                            100% { transform: rotate(360deg); }
                        }
                    `}</style>
                </div>
            </div>
        );
    }

    if (authError) {
        return (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)', padding: '20px' }}>
                <div style={{ background: 'rgba(10, 19, 32, 0.95)', border: '1px solid rgba(255, 107, 47, 0.3)', padding: '24px', borderRadius: '14px', maxWidth: '400px', width: '100%', textAlign: 'center' }}>
                    <h3 style={{ marginBottom: '8px', color: '#ff8a5c' }}>Connection Failure</h3>
                    <p style={{ fontSize: '0.88rem', color: 'var(--muted)', marginBottom: '20px' }}>{authError}</p>
                    <button className="btn btn-outline" onClick={() => window.location.reload()} style={{ width: '100%', cursor: 'pointer' }}>Retry Connection</button>
                </div>
            </div>
        );
    }

    return (
        <div className="container">
            {isSidebarOpen && (
                <div 
                    className="sidebar-overlay" 
                    onClick={() => setIsSidebarOpen(false)}
                />
            )}
            <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />
            <main className="main-content">
                {/* Top User Profile Header */}
                <div className="layout-header" style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '24px',
                    position: 'relative',
                    zIndex: 90
                }}>
                    <div className="mobile-header-left" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <button
                            type="button"
                            onClick={() => setIsSidebarOpen(true)}
                            className="mobile-header-toggle"
                            aria-label="Toggle Navigation Menu"
                        >
                            <i className="fa-solid fa-bars"></i>
                        </button>
                        <span className="mobile-header-logo">SecureSwipe</span>
                    </div>

                    {user && (
                        <div ref={dropdownRef} style={{ position: 'relative' }}>
                            <button
                                onClick={() => setDropdownOpen(!dropdownOpen)}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '10px',
                                    background: 'rgba(14, 24, 39, 0.65)',
                                    border: '1px solid rgba(170, 230, 255, 0.18)',
                                    padding: '8px 16px',
                                    borderRadius: '30px',
                                    cursor: 'pointer',
                                    color: 'var(--text-primary)',
                                    fontFamily: 'inherit',
                                    transition: 'all 0.3s ease',
                                    backdropFilter: 'blur(8px)'
                                }}
                                onMouseEnter={(e) => {
                                    e.currentTarget.style.borderColor = 'rgba(0, 240, 255, 0.4)';
                                    e.currentTarget.style.boxShadow = '0 0 10px rgba(0, 240, 255, 0.15)';
                                }}
                                onMouseLeave={(e) => {
                                    e.currentTarget.style.borderColor = 'rgba(170, 230, 255, 0.18)';
                                    e.currentTarget.style.boxShadow = 'none';
                                }}
                            >
                                <div style={{
                                    width: '28px',
                                    height: '28px',
                                    borderRadius: '50%',
                                    background: 'linear-gradient(135deg, var(--cyan-2), var(--orange-1))',
                                    color: '#ffffff',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontWeight: 'bold',
                                    fontSize: '0.85rem',
                                    border: '1px solid rgba(255, 255, 255, 0.2)'
                                }}>
                                    {userInitial}
                                </div>
                                <span style={{
                                    fontSize: '0.88rem',
                                    fontWeight: '500',
                                    maxWidth: '180px',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap'
                                }}>
                                    {user}
                                </span>
                                <i className={`fa-solid fa-chevron-${dropdownOpen ? 'up' : 'down'}`} style={{ fontSize: '0.75rem', opacity: 0.7 }}></i>
                            </button>

                            {dropdownOpen && (
                                <div style={{
                                    position: 'absolute',
                                    top: 'calc(100% + 8px)',
                                    right: 0,
                                    width: '240px',
                                    background: 'rgba(10, 19, 32, 0.96)',
                                    border: '1px solid rgba(170, 230, 255, 0.22)',
                                    borderRadius: '14px',
                                    padding: '14px',
                                    boxShadow: 'var(--shadow-deep)',
                                    backdropFilter: 'blur(16px)',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '10px'
                                }}>
                                    <div style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.08)', paddingBottom: '10px' }}>
                                        <div style={{ fontSize: '0.7rem', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Logged in as</div>
                                        <div style={{ fontSize: '0.85rem', fontWeight: '500', color: 'var(--text-primary)', wordBreak: 'break-all', marginTop: '4px' }}>
                                            {user}
                                        </div>
                                    </div>
                                    
                                    <button
                                        onClick={openProfileModal}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '8px',
                                            width: '100%',
                                            padding: '8px 12px',
                                            background: 'rgba(0, 240, 255, 0.08)',
                                            border: '1px solid rgba(0, 240, 255, 0.18)',
                                            borderRadius: '8px',
                                            color: '#00f0ff',
                                            fontSize: '0.85rem',
                                            fontWeight: '600',
                                            cursor: 'pointer',
                                            transition: 'all 0.2s ease',
                                            textAlign: 'left',
                                            fontFamily: 'inherit',
                                            marginBottom: '2px'
                                        }}
                                        onMouseEnter={(e) => {
                                            e.currentTarget.style.background = 'rgba(0, 240, 255, 0.15)';
                                            e.currentTarget.style.borderColor = 'rgba(0, 240, 255, 0.35)';
                                        }}
                                        onMouseLeave={(e) => {
                                            e.currentTarget.style.background = 'rgba(0, 240, 255, 0.08)';
                                            e.currentTarget.style.borderColor = 'rgba(0, 240, 255, 0.18)';
                                        }}
                                    >
                                        <i className="fa-solid fa-user-pen"></i>
                                        Edit Profile
                                    </button>

                                    <button
                                        onClick={handleLogout}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '8px',
                                            width: '100%',
                                            padding: '8px 12px',
                                            background: 'rgba(255, 107, 47, 0.1)',
                                            border: '1px solid rgba(255, 107, 47, 0.2)',
                                            borderRadius: '8px',
                                            color: '#ff8a5c',
                                            fontSize: '0.85rem',
                                            fontWeight: '600',
                                            cursor: 'pointer',
                                            transition: 'all 0.2s ease',
                                            textAlign: 'left',
                                            fontFamily: 'inherit'
                                        }}
                                        onMouseEnter={(e) => {
                                            e.currentTarget.style.background = 'rgba(255, 107, 47, 0.18)';
                                            e.currentTarget.style.borderColor = 'rgba(255, 107, 47, 0.35)';
                                        }}
                                        onMouseLeave={(e) => {
                                            e.currentTarget.style.background = 'rgba(255, 107, 47, 0.1)';
                                            e.currentTarget.style.borderColor = 'rgba(255, 107, 47, 0.2)';
                                        }}
                                    >
                                        <i className="fa-solid fa-right-from-bracket"></i>
                                        Logout
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Profile Edit Modal */}
                {isProfileModalOpen && (
                    <div style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(5, 11, 18, 0.85)',
                        backdropFilter: 'blur(12px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 1000
                    }}>
                        <div style={{
                            background: 'rgba(10, 19, 32, 0.95)',
                            border: '1px solid rgba(170, 230, 255, 0.22)',
                            borderRadius: '20px',
                            width: '100%',
                            maxWidth: '480px',
                            padding: '28px',
                            boxShadow: 'var(--shadow-deep)',
                            position: 'relative'
                        }}>
                            <button
                                onClick={() => setIsProfileModalOpen(false)}
                                style={{
                                    position: 'absolute',
                                    top: '20px',
                                    right: '20px',
                                    background: 'transparent',
                                    border: 'none',
                                    color: 'var(--muted)',
                                    cursor: 'pointer',
                                    fontSize: '1.2rem',
                                    transition: 'color 0.2s'
                                }}
                                onMouseEnter={(e) => e.currentTarget.style.color = 'var(--text-primary)'}
                                onMouseLeave={(e) => e.currentTarget.style.color = 'var(--muted)'}
                            >
                                <i className="fa-solid fa-xmark"></i>
                            </button>

                            <h2 className="cyan-gradient" style={{
                                fontFamily: 'Outfit, sans-serif',
                                fontSize: '1.6rem',
                                marginBottom: '8px',
                                fontWeight: 700
                            }}>Edit Profile</h2>
                            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: '20px' }}>
                                Update your account details and password secure settings.
                            </p>

                            {profileMsg.text && (
                                <div style={{
                                    padding: '12px',
                                    borderRadius: '8px',
                                    marginBottom: '16px',
                                    fontSize: '0.85rem',
                                    border: '1px solid',
                                    backgroundColor: profileMsg.type === 'success' ? 'rgba(0, 255, 170, 0.08)' : 'rgba(255, 107, 47, 0.08)',
                                    borderColor: profileMsg.type === 'success' ? 'rgba(0, 255, 170, 0.3)' : 'rgba(255, 107, 47, 0.3)',
                                    color: profileMsg.type === 'success' ? '#00ffaa' : '#ff8a5c'
                                }}>
                                    {profileMsg.text}
                                </div>
                            )}

                            <form onSubmit={handleProfileSave} style={{ display: 'grid', gap: '16px' }}>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                    <div style={{ display: 'grid', gap: '6px' }}>
                                        <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>First Name</label>
                                        <input
                                            type="text"
                                            value={profileForm.firstName}
                                            onChange={(e) => setProfileForm(prev => ({ ...prev, firstName: e.target.value }))}
                                            required
                                            style={{
                                                background: 'rgba(255, 255, 255, 0.04)',
                                                border: '1px solid rgba(170, 230, 255, 0.18)',
                                                borderRadius: '10px',
                                                padding: '10px 12px',
                                                color: 'var(--text-primary)',
                                                outline: 'none',
                                                fontSize: '0.9rem',
                                                fontFamily: 'inherit'
                                            }}
                                        />
                                    </div>
                                    <div style={{ display: 'grid', gap: '6px' }}>
                                        <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Last Name</label>
                                        <input
                                            type="text"
                                            value={profileForm.lastName}
                                            onChange={(e) => setProfileForm(prev => ({ ...prev, lastName: e.target.value }))}
                                            style={{
                                                background: 'rgba(255, 255, 255, 0.04)',
                                                border: '1px solid rgba(170, 230, 255, 0.18)',
                                                borderRadius: '10px',
                                                padding: '10px 12px',
                                                color: 'var(--text-primary)',
                                                outline: 'none',
                                                fontSize: '0.9rem',
                                                fontFamily: 'inherit'
                                            }}
                                        />
                                    </div>
                                </div>

                                <div style={{ display: 'grid', gap: '6px' }}>
                                    <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Email Address (read-only)</label>
                                    <input
                                        type="email"
                                        value={profileForm.email}
                                        disabled
                                        style={{
                                            background: 'rgba(255, 255, 255, 0.02)',
                                            border: '1px solid rgba(170, 230, 255, 0.08)',
                                            borderRadius: '10px',
                                            padding: '10px 12px',
                                            color: 'var(--muted)',
                                            cursor: 'not-allowed',
                                            fontSize: '0.9rem',
                                            fontFamily: 'inherit'
                                        }}
                                    />
                                </div>

                                <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.08)', margin: '8px 0' }}></div>

                                <div style={{ display: 'grid', gap: '6px' }}>
                                    <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>New Password (leave blank to keep current)</label>
                                    <input
                                        type="password"
                                        placeholder="••••••••"
                                        value={profileForm.password}
                                        onChange={(e) => setProfileForm(prev => ({ ...prev, password: e.target.value }))}
                                        style={{
                                            background: 'rgba(255, 255, 255, 0.04)',
                                            border: '1px solid rgba(170, 230, 255, 0.18)',
                                            borderRadius: '10px',
                                            padding: '10px 12px',
                                            color: 'var(--text-primary)',
                                            outline: 'none',
                                            fontSize: '0.9rem',
                                            fontFamily: 'inherit'
                                        }}
                                    />
                                </div>

                                <div style={{ display: 'grid', gap: '6px' }}>
                                    <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Confirm New Password</label>
                                    <input
                                        type="password"
                                        placeholder="••••••••"
                                        value={profileForm.confirmPassword}
                                        onChange={(e) => setProfileForm(prev => ({ ...prev, confirmPassword: e.target.value }))}
                                        style={{
                                            background: 'rgba(255, 255, 255, 0.04)',
                                            border: '1px solid rgba(170, 230, 255, 0.18)',
                                            borderRadius: '10px',
                                            padding: '10px 12px',
                                            color: 'var(--text-primary)',
                                            outline: 'none',
                                            fontSize: '0.9rem',
                                            fontFamily: 'inherit'
                                        }}
                                    />
                                </div>

                                <div style={{ display: 'flex', gap: '12px', marginTop: '12px' }}>
                                    <button
                                        type="button"
                                        onClick={() => setIsProfileModalOpen(false)}
                                        className="btn btn-outline"
                                        style={{ flex: 1, height: '44px', minWidth: 'auto', borderRadius: '10px', fontSize: '0.88rem' }}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={profileLoading}
                                        className="btn btn-teal"
                                        style={{ flex: 1, height: '44px', minWidth: 'auto', borderRadius: '10px', fontSize: '0.88rem', background: 'linear-gradient(135deg, var(--cyan-2), var(--cyan-3))' }}
                                    >
                                        {profileLoading ? 'Saving...' : 'Save Changes'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}
                {children}
            </main>
        </div>
    );
}


