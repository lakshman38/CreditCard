import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';

export default function BankDashboard() {
    const navigate = useNavigate();
    const [stats, setStats] = useState({
        total_transactions: 0,
        fraud_detected: 0,
        legitimate: 0,
        fraud_rate: 0.0,
        avg_confidence: 0.0,
        recent_transactions: []
    });
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const checkAuth = async () => {
            try {
                const resp = await fetch("/api/auth/status");
                const data = await resp.json();
                if (!data.logged_in) {
                    navigate("/login");
                }
            } catch (err) {
                navigate("/login");
            }
        };
        checkAuth();
    }, [navigate]);

    useEffect(() => {
        const fetchStats = async () => {
            try {
                const resp = await fetch("/api/bank/stats");
                const data = await resp.json();
                if (resp.ok) {
                    setStats(data);
                }
            } catch (err) {
                console.error("Failed to load dashboard stats:", err);
            } finally {
                setIsLoading(false);
            }
        };
        fetchStats();
    }, []);

    // Helper for gauge drawing
    const strokeDasharray = 2 * Math.PI * 40;
    const strokeDashoffset = strokeDasharray - (stats.fraud_rate / 100) * strokeDasharray;

    const [isDownloading, setIsDownloading] = useState(false);

    const handleDownloadReport = async () => {
        setIsDownloading(true);
        try {
            const resp = await fetch("/api/bank/report");
            if (resp.ok) {
                const buffer = await resp.arrayBuffer();
                const blob = new Blob([buffer], { type: 'application/pdf' });
                
                // Get filename from Content-Disposition header
                const disposition = resp.headers.get('content-disposition');
                let filename = 'bank_statement.pdf';
                if (disposition && disposition.indexOf('attachment') !== -1) {
                    const filenameRegex = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/;
                    const matches = filenameRegex.exec(disposition);
                    if (matches != null && matches[1]) { 
                        filename = matches[1].replace(/['"]/g, '');
                    }
                }

                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                setTimeout(() => {
                    window.URL.revokeObjectURL(url);
                }, 60000);
            } else {
                console.error("Failed to download report:", resp.statusText);
                alert("Failed to download report. Please check if there is audit data.");
            }
        } catch (err) {
            console.error("Error downloading report:", err);
            alert("Error downloading report: " + err.message);
        } finally {
            setIsDownloading(false);
        }
    };

    return (
        <Layout>
            <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
                <div>
                    <h1 className="cyan-gradient" style={{ margin: 0 }}>Bank Statement Dashboard</h1>
                    <p style={{ color: '#6f849b', margin: '4px 0 0 0' }}>Explainable AI Audit Engine for Savings Bank Statements</p>
                </div>
                <div style={{ display: 'flex', gap: '10px' }}>
                    <button 
                        onClick={handleDownloadReport} 
                        className="btn btn-orange" 
                        disabled={isDownloading}
                        style={{ display: 'flex', alignItems: 'center', gap: '8px', border: 'none' }}
                    >
                        <i className="fa-solid fa-file-pdf"></i> 
                        {isDownloading ? "Generating PDF..." : "Download PDF Audit Report"}
                    </button>
                </div>
            </div>

            {isLoading ? (
                <p>Loading dashboard metrics...</p>
            ) : (
                <>
                    {/* Summary Cards */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px', marginBottom: '24px' }}>
                        <div className="summary-pill total" style={{ height: 'auto', padding: '20px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(0,240,255,0.1)', borderRadius: '12px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                            <i className="fa-solid fa-database" style={{ fontSize: '24px', color: '#00aec2', marginBottom: '10px' }}></i>
                            <span style={{ fontSize: '2rem', fontWeight: 'bold', color: '#fff' }}>{stats.total_transactions}</span>
                            <span style={{ fontSize: '0.8rem', color: '#6f849b', marginTop: '4px' }}>Total Transactions</span>
                        </div>
                        <div className="summary-pill fraud" style={{ height: 'auto', padding: '20px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,107,107,0.15)', borderRadius: '12px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                            <i className="fa-solid fa-triangle-exclamation" style={{ fontSize: '24px', color: '#ff6b6b', marginBottom: '10px' }}></i>
                            <span style={{ fontSize: '2rem', fontWeight: 'bold', color: '#ff6b6b' }}>{stats.fraud_detected}</span>
                            <span style={{ fontSize: '0.8rem', color: '#6f849b', marginTop: '4px' }}>Anomalies Flagged</span>
                        </div>
                        <div className="summary-pill safe" style={{ height: 'auto', padding: '20px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(0,255,170,0.15)', borderRadius: '12px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                            <i className="fa-solid fa-circle-check" style={{ fontSize: '24px', color: '#00ffaa', marginBottom: '10px' }}></i>
                            <span style={{ fontSize: '2rem', fontWeight: 'bold', color: '#00ffaa' }}>{stats.legitimate}</span>
                            <span style={{ fontSize: '0.8rem', color: '#6f849b', marginTop: '4px' }}>Safe Transactions</span>
                        </div>
                        <div className="summary-pill rate" style={{ height: 'auto', padding: '20px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,154,52,0.15)', borderRadius: '12px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                            <i className="fa-solid fa-percent" style={{ fontSize: '24px', color: '#ff9a34', marginBottom: '10px' }}></i>
                            <span style={{ fontSize: '2rem', fontWeight: 'bold', color: '#ff9a34' }}>{stats.fraud_rate}%</span>
                            <span style={{ fontSize: '0.8rem', color: '#6f849b', marginTop: '4px' }}>Account Risk Index</span>
                        </div>
                    </div>

                    {/* Middle Section: Gauge and Trend Lines */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '24px', marginBottom: '24px' }}>
                        {/* SVG Gauge */}
                        <div style={{ background: 'rgba(8,18,37,0.7)', border: '1px solid rgba(0,240,255,0.15)', borderRadius: '16px', padding: '20px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                            <h3 style={{ color: '#eff7ff', margin: '0 0 16px 0', fontSize: '1.1rem' }}>Overall Account Risk Gauge</h3>
                            <div style={{ position: 'relative', width: '160px', height: '160px' }}>
                                <svg width="160" height="160" viewBox="0 0 100 100">
                                    <circle cx="50" cy="50" r="40" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="8" />
                                    <circle cx="50" cy="50" r="40" fill="none" stroke={stats.fraud_rate > 5 ? '#ff6b6b' : '#00f0ff'} strokeWidth="8"
                                            strokeDasharray={strokeDasharray} strokeDashoffset={strokeDashoffset} strokeLinecap="round" transform="rotate(-90 50 50)" />
                                </svg>
                                <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                                    <span style={{ fontSize: '1.6rem', fontWeight: 'bold', color: stats.fraud_rate > 5 ? '#ff6b6b' : '#fff' }}>{stats.fraud_rate}%</span>
                                    <span style={{ fontSize: '0.7rem', color: '#6f849b', marginTop: '2px' }}>RISK VALUE</span>
                                </div>
                            </div>
                            <span style={{ color: stats.fraud_rate > 5 ? '#ff6b6b' : '#00ffaa', fontWeight: 'bold', marginTop: '16px', fontSize: '0.9rem' }}>
                                {stats.fraud_rate > 5 ? "⚠️ ACTION REQUIRED: HIGH ANOMALY INDEX" : "✓ ACCOUNT SECURITY SCORE IS HEALTHY"}
                            </span>
                        </div>

                        {/* SVG Fraud Trend Chart */}
                        <div style={{ background: 'rgba(8,18,37,0.7)', border: '1px solid rgba(0,240,255,0.15)', borderRadius: '16px', padding: '20px' }}>
                            <h3 style={{ color: '#eff7ff', margin: '0 0 16px 0', fontSize: '1.1rem' }}>Transaction Activity Timeline</h3>
                            
                            {/* Aesthetically-designed SVG Trend Chart */}
                            <div style={{ width: '100%', height: '140px', background: 'rgba(0,0,0,0.15)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.03)', padding: '10px 0', position: 'relative' }}>
                                <svg width="100%" height="100%" viewBox="0 0 100 30" preserveAspectRatio="none">
                                    {/* Grid Lines */}
                                    <line x1="0" y1="10" x2="100" y2="10" stroke="rgba(255,255,255,0.03)" strokeWidth="0.5" />
                                    <line x1="0" y1="20" x2="100" y2="20" stroke="rgba(255,255,255,0.03)" strokeWidth="0.5" />
                                    {/* Line Graph representing activity */}
                                    <path d="M 0,25 Q 15,5 30,18 T 60,10 T 90,22 T 100,5" fill="none" stroke="#00f0ff" strokeWidth="1.2" />
                                    {/* Area fill */}
                                    <path d="M 0,25 Q 15,5 30,18 T 60,10 T 90,22 T 100,5 L 100,30 L 0,30 Z" fill="url(#grad)" opacity="0.15" />
                                    <defs>
                                        <linearGradient id="grad" x1="0%" y1="0%" x2="0%" y2="100%">
                                            <stop offset="0%" stopColor="#00f0ff" />
                                            <stop offset="100%" stopColor="transparent" />
                                        </linearGradient>
                                    </defs>
                                </svg>
                                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0 10px', fontSize: '0.65rem', color: '#6f849b', marginTop: '4px' }}>
                                    <span>Jan</span><span>Feb</span><span>Mar</span><span>Apr</span><span>May</span><span>Jun</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Table: Fraudulent / Flagged Transactions */}
                    <div className="result-table-wrapper" style={{ marginTop: '24px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                            <h3 style={{ color: '#eff7ff', margin: 0, fontSize: '1.1rem' }}>Flagged Suspicious Activity</h3>
                            <button className="btn btn-teal" style={{ padding: '6px 14px', fontSize: '0.8rem' }} onClick={() => navigate("/bank-upload")}>Upload New Statement</button>
                        </div>
                        
                        {stats.recent_transactions.filter(t => t.prediction === 'FRAUD').length === 0 ? (
                            <div style={{ padding: '24px', textAlign: 'center', color: '#6f849b' }}>
                                No flagged anomalies found in the database.
                            </div>
                        ) : (
                            <table className="result-table">
                                <thead>
                                    <tr>
                                        <th>Date</th>
                                        <th>Bank</th>
                                        <th>Description</th>
                                        <th>Amount</th>
                                        <th>Risk Confidence</th>
                                        <th>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {stats.recent_transactions.filter(t => t.prediction === 'FRAUD').map((tx, idx) => (
                                        <tr key={idx} className="fraud-row">
                                            <td>{tx.date}</td>
                                            <td>{tx.bank_name}</td>
                                            <td>{tx.description}</td>
                                            <td style={{ color: '#ff6b6b', fontWeight: 'bold' }}>₹{tx.amount.toFixed(2)}</td>
                                            <td>
                                                <span className="badge badge-fraud">{tx.confidence}% Risk</span>
                                            </td>
                                            <td>
                                                <Link to="/bank-result" className="btn btn-orange" style={{ padding: '3px 8px', fontSize: '0.7rem', borderRadius: '4px', textDecoration: 'none' }}>
                                                    Inspect
                                                </Link>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </>
            )}
        </Layout>
    );
}
