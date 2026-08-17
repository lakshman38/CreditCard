import React from 'react';
import { Link, useLocation } from 'react-router-dom';

export default function Sidebar({ isOpen, onClose }) {
    const location = useLocation();

    const menuItems = [
        { path: '/dashboard', label: 'Main Menu', icon: 'fa-house' },
        
        { isHeader: true, label: 'Credit Card Engine' },
        { path: '/upload', label: 'Upload CC Data', icon: 'fa-cloud-arrow-up' },
        { path: '/manual', label: 'Manual Entry', icon: 'fa-keyboard' },
        { path: '/shap', label: 'CC SHAP Explain', icon: 'fa-chart-line' },
        { path: '/history', label: 'CC History', icon: 'fa-clock-rotate-left' },
        
        { isHeader: true, label: 'Bank Statement Engine' },
        { path: '/bank-dashboard', label: 'Bank Dashboard', icon: 'fa-gauge' },
        { path: '/bank-upload', label: 'Upload Statement', icon: 'fa-file-invoice-dollar' },
        { path: '/bank-manual', label: 'Manual Entry', icon: 'fa-keyboard' },
        { path: '/bank-shap', label: 'Bank SHAP Explain', icon: 'fa-chart-pie' },
        { path: '/bank-history', label: 'Bank History', icon: 'fa-clock-rotate-left' },
        
        { isHeader: true, label: 'System' },
        { path: '/settings', label: 'Settings', icon: 'fa-gear' },
        { path: '/support', label: 'Support', icon: 'fa-circle-question' },
        { path: '/about', label: 'About Project', icon: 'fa-circle-info' },
    ];

    return (
        <aside className={`sidebar ${isOpen ? 'open' : ''}`} style={{ overflowY: 'auto' }}>
            <div className="logo" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="logo-text">SecureSwipe</span>
                <button 
                    type="button" 
                    onClick={onClose} 
                    className="sidebar-close-btn"
                    style={{
                        background: 'none',
                        border: 'none',
                        color: 'rgba(255,255,255,0.4)',
                        cursor: 'pointer',
                        fontSize: '1.1rem',
                        padding: '4px',
                        display: 'none', // shown via media query in CSS
                        alignItems: 'center',
                        justifyContent: 'center'
                    }}
                >
                    <i className="fa-solid fa-xmark"></i>
                </button>
            </div>
            <nav className="nav-menu">
                {menuItems.map((item, idx) => {
                    if (item.isHeader) {
                        return (
                            <div key={idx} className="sidebar-header" style={{ padding: '16px 16px 8px', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: '#6f849b', fontWeight: 'bold' }}>
                                {item.label}
                            </div>
                        );
                    }
                    return (
                        <Link 
                            key={item.path}
                            to={item.path} 
                            className={`nav-item ${location.pathname === item.path ? 'active' : ''}`}
                            onClick={onClose}
                        >
                            <i className={`fa-solid ${item.icon}`}></i> {item.label}
                        </Link>
                    );
                })}
            </nav>
        </aside>
    );
}
