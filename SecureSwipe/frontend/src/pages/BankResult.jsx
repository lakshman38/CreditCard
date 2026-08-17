import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';

export default function BankResult() {
    const navigate = useNavigate();
    const [results, setResults] = useState([]);
    const [summary, setSummary] = useState({ total: '─', fraud: '─', legit: '─', rate: '─' });
    const [selectedShap, setSelectedShap] = useState(null);
    const [isShapLoading, setIsShapLoading] = useState(false);
    const [shapError, setShapError] = useState('');
    const [isManualResult, setIsManualResult] = useState(false);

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
        const stored = sessionStorage.getItem("prediction_result");
        if (stored) {
            const parsed = JSON.parse(stored);
            if (parsed.module === "bank") {
                if (parsed.type === "manual") {
                    setIsManualResult(true);
                    const r = parsed.data;
                    const row = {
                        date: r.prediction === "FRAUD" ? "Suspicious" : "Legitimate",
                        description: "Manual Entry Item",
                        debit: r.amount,
                        credit: 0,
                        balance: 0,
                        prediction: r.prediction,
                        confidence: r.confidence,
                        probability: r.probability,
                        bank_name: "Generic Bank",
                        transaction_type: "Manual",
                        reference_number: "─",
                        raw_data: r  // contains shap
                    };
                    setResults([row]);
                    setSummary({
                        total: 1,
                        fraud: r.is_fraud ? 1 : 0,
                        legit: r.is_fraud ? 0 : 1,
                        rate: r.is_fraud ? "100%" : "0%"
                    });
                    if (r.shap) {
                        setSelectedShap(r.shap);
                    }
                } else if (parsed.type === "upload") {
                    setIsManualResult(false);
                    const d = parsed.data;
                    setResults(d.results || []);
                    setSummary({
                        total: d.total_transactions,
                        fraud: d.fraud_count,
                        legit: d.legitimate_count,
                        rate: `${d.fraud_rate}%`
                    });
                }
            }
        }
    }, []);

    const handleViewShap = async (tx) => {
        if (tx.raw_data && tx.raw_data.shap) {
            setSelectedShap(tx.raw_data.shap);
            return;
        }
        
        setIsShapLoading(true);
        setShapError('');
        setSelectedShap(null);
        
        try {
            // Build features payload to compute shap values
            const payload = {
                Date: tx.date,
                Description: tx.description,
                Debit: tx.debit,
                Credit: tx.credit,
                Balance: tx.balance,
                "Transaction Reference Number": tx.reference_number || '',
                "Transaction Type": tx.transaction_type || 'OTHER',
                "Bank Name": tx.bank_name || 'Generic Bank'
            };
            
            const resp = await fetch("/api/bank/predict", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
            const data = await resp.json();
            if (resp.ok) {
                setSelectedShap(data.shap);
            } else {
                setShapError(data.error || "Failed to retrieve explanation.");
            }
        } catch (err) {
            setShapError("Network error: " + err.message);
        } finally {
            setIsShapLoading(false);
        }
    };

    return (
        <Layout>
            <div className="result-header">
                <h1 className="cyan-gradient">Statement Audit Results</h1>
                <div className="result-summary-bar">
                    <div className="summary-pill total"><span>{summary.total}</span> Audited</div>
                    <div className="summary-pill fraud"><span>{summary.fraud}</span> Flagged</div>
                    <div className="summary-pill safe"><span>{summary.legit}</span> Clean</div>
                    <div className="summary-pill rate"><span>{summary.rate}</span> Risk Rate</div>
                </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: selectedShap ? '1.2fr 1fr' : '1fr', gap: '24px', alignItems: 'start' }}>
                <div className="result-table-wrapper" style={{ margin: 0 }}>
                    <table className="result-table">
                        <thead>
                            <tr>
                                <th>Date</th>
                                <th>Description</th>
                                <th>Debit/Credit</th>
                                <th>Balance</th>
                                <th>Prediction</th>
                                <th>Confidence</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {results.map((r, i) => {
                                const isFraud = r.prediction === "FRAUD" || r.prediction === "Fraud";
                                const amt = r.debit > 0 ? `-₹${r.debit.toFixed(2)}` : `+₹${r.credit.toFixed(2)}`;
                                return (
                                    <tr key={i} className={isFraud ? "fraud-row" : ""}>
                                        <td>{r.date}</td>
                                        <td title={r.description} style={{ maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                            {r.description}
                                        </td>
                                        <td style={{ color: r.debit > 0 ? '#ff6b6b' : '#00ffaa' }}>{amt}</td>
                                        <td>₹{r.balance.toFixed(2)}</td>
                                        <td>
                                            <span className={`badge ${isFraud ? "badge-fraud" : "badge-safe"}`}>
                                                {isFraud ? "FRAUD" : "LEGITIMATE"}
                                            </span>
                                        </td>
                                        <td>{r.confidence}%</td>
                                        <td>
                                            <button className="btn btn-orange" style={{ padding: '4px 10px', fontSize: '0.75rem', borderRadius: '4px' }} onClick={() => handleViewShap(r)}>
                                                Explain
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                {/* SHAP explanation box */}
                {selectedShap && (
                    <div className="shap-output" style={{ marginTop: 0, padding: '20px', background: 'rgba(8,18,37,0.85)', border: '1px solid rgba(0,240,255,0.2)', borderRadius: '12px', backdropFilter: 'blur(10px)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                            <h3 style={{ color: '#00f0ff', margin: 0 }}>SHAP Audit Explanation</h3>
                            <button className="btn" style={{ background: 'none', color: '#6f849b', padding: 0 }} onClick={() => setSelectedShap(null)}>✕</button>
                        </div>
                        <h4 style={{ marginBottom: '8px' }}>Prediction Probability: <span style={{ color: selectedShap.probability > 50 ? '#ff6b6b' : '#00ffaa' }}>{selectedShap.probability}% Fraud Risk</span></h4>
                        
                        <div style={{ margin: '16px 0', borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '16px' }}>
                            <h5 style={{ color: '#eff7ff', marginBottom: '8px' }}>Top Driver Features:</h5>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                {selectedShap.top_features && selectedShap.top_features.map((feat, idx) => (
                                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                                        <span style={{ color: '#9ab0c7' }}>{feat.feature}</span>
                                        <span style={{ color: feat.impact >= 0 ? '#ff6b6b' : '#00ffaa', fontWeight: 'bold' }}>
                                            {feat.impact >= 0 ? `+${(feat.impact*100).toFixed(1)}%` : `${(feat.impact*100).toFixed(1)}%`}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {selectedShap.summary_plot && (
                            <div className="plot-card" style={{ background: 'rgba(0,0,0,0.2)', padding: '10px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)', marginBottom: '16px' }}>
                                <h5 style={{ color: '#00f0ff', margin: '0 0 8px 0', fontSize: '0.85rem' }}>Feature Contribution</h5>
                                <img src={(import.meta.env.VITE_API_URL || '') + selectedShap.summary_plot} alt="Summary Plot" style={{ width: '100%', borderRadius: '4px' }} />
                            </div>
                        )}

                        {selectedShap.force_plot && (
                            <div className="plot-card" style={{ background: 'rgba(0,0,0,0.2)', padding: '10px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
                                <h5 style={{ color: '#ff9a34', margin: '0 0 8px 0', fontSize: '0.85rem' }}>Decision Waterfall</h5>
                                <img src={(import.meta.env.VITE_API_URL || '') + selectedShap.force_plot} alt="Waterfall Plot" style={{ width: '100%', borderRadius: '4px' }} />
                            </div>
                        )}
                    </div>
                )}
            </div>

            <div className="page-actions compact" style={{ marginTop: '24px' }}>
                <Link to="/bank-upload" className="btn btn-teal">New Upload</Link>
                <Link to="/bank-manual" className="btn btn-orange">New Entry</Link>
                <Link to="/bank-dashboard" className="btn btn-teal" style={{ background: 'linear-gradient(135deg, #0055cc, #00aec2)' }}>Go to Bank Dashboard</Link>
            </div>
        </Layout>
    );
}
