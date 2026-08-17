import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';

export default function Shap() {
    const navigate = useNavigate();
    const [formData, setFormData] = useState({ 
        Time: "0", 
        Amount: "149.62", 
        ...Object.fromEntries(Array.from({ length: 28 }, (_, i) => [`V${i + 1}`, "0"])) 
    });
    const [output, setOutput] = useState(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [transactionsList, setTransactionsList] = useState([]);
    const [selectedIdx, setSelectedIdx] = useState(0);
    const [isDownloadingReport, setIsDownloadingReport] = useState(false);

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

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        setError('');
        setOutput(null);

        // Convert string values to floats for model
        const parsedData = {};
        for (const [key, value] of Object.entries(formData)) {
            parsedData[key] = parseFloat(value) || 0;
        }

        try {
            const resp = await fetch("/api/shap_values", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(parsedData)
            });
            const data = await resp.json();

            if (resp.ok) {
                setOutput(data);
            } else {
                setError(data.error || "Failed to generate explanation.");
            }
        } catch (err) {
            setError("Network error: " + err.message);
        } finally {
            setIsLoading(false);
        }
    };

    const handleFileUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        setSuccessMsg('');
        setError('');
        setTransactionsList([]);
        setOutput(null);

        const formDataPayload = new FormData();
        formDataPayload.append("file", file);

        try {
            const resp = await fetch("/api/parse_transaction_file", {
                method: "POST",
                body: formDataPayload,
            });
            const data = await resp.json();

            if (resp.ok && data.transactions && data.transactions.length > 0) {
                setTransactionsList(data.transactions);
                setSelectedIdx(0);
                
                // Load the first transaction from the list
                const newFormData = { ...formData };
                Object.keys(formData).forEach(k => {
                    if (data.transactions[0][k] !== undefined) {
                        newFormData[k] = data.transactions[0][k];
                    }
                });
                setFormData(newFormData);
                setSuccessMsg(`Successfully loaded ${data.transactions.length} transactions from ${file.name}. First transaction features loaded.`);
            } else {
                setError(data.error || "Failed to parse file.");
            }
        } catch (err) {
            setError("Network error: " + err.message);
        }
    };

    const downloadPdfReport = async () => {
        if (!output) return;
        setIsDownloadingReport(true);
        setError('');
        setSuccessMsg('');

        try {
            const resp = await fetch("/api/shap/report", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    summary_plot: output.summary_plot,
                    force_plot: output.force_plot,
                    prediction: output.prediction,
                    confidence: output.confidence,
                    features: formData
                })
            });

            if (resp.ok) {
                const blob = await resp.blob();
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `transaction_shap_report_${Date.now()}.pdf`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                window.URL.revokeObjectURL(url);
                setSuccessMsg("PDF Report downloaded successfully.");
            } else {
                const data = await resp.json();
                setError(data.error || "Failed to download PDF report.");
            }
        } catch (err) {
            setError("Network error: " + err.message);
        } finally {
            setIsDownloadingReport(false);
        }
    };

    return (
        <Layout>
            <h1 className="cyan-gradient">SHAP Explainable AI</h1>
            {error && <div className="form-message error" style={{ display: 'block', marginBottom: '16px' }}>{error}</div>}
            
            {/* File Upload Option */}
            <div className="panel-grid" style={{ marginBottom: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <h3 style={{ margin: 0, color: 'var(--cyan-1)', fontSize: '1.1rem' }}>Pre-fill Features from File</h3>
                <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Upload a CSV, XLSX, JSON, or PDF transaction file to auto-populate the SHAP inputs.</p>
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                    <input 
                        type="file" 
                        accept=".csv,.xlsx,.json,.pdf" 
                        id="shap-file-upload" 
                        onChange={handleFileUpload} 
                        style={{ display: 'none' }}
                    />
                    <label 
                        htmlFor="shap-file-upload" 
                        className="btn btn-outline" 
                        style={{ 
                            cursor: 'pointer', 
                            padding: '10px 18px', 
                            display: 'flex', 
                            alignItems: 'center', 
                            gap: '8px',
                            margin: 0
                        }}
                    >
                        <i className="fa-solid fa-file-import"></i> Choose CSV / XLSX / JSON / PDF
                    </label>
                    {successMsg && <span style={{ color: '#00ffaa', fontSize: '0.88rem' }}>{successMsg}</span>}
                </div>

                {transactionsList.length > 1 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px', borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '12px' }}>
                        <label htmlFor="transaction-select" style={{ fontSize: '0.85rem', fontWeight: 600, color: '#c8e4fb' }}>Select Transaction Row ({transactionsList.length} loaded):</label>
                        <select 
                            id="transaction-select"
                            value={selectedIdx}
                            onChange={(e) => {
                                const idx = parseInt(e.target.value, 10);
                                if (!isNaN(idx) && transactionsList[idx]) {
                                    setSelectedIdx(idx);
                                    const newFormData = { ...formData };
                                    Object.keys(formData).forEach(k => {
                                        if (transactionsList[idx][k] !== undefined) {
                                            newFormData[k] = transactionsList[idx][k];
                                        }
                                    });
                                    setFormData(newFormData);
                                    setOutput(null); // Clear previous output to encourage generating a new one
                                    setSuccessMsg(`Loaded transaction #${idx + 1} from file`);
                                }
                            }}
                            style={{
                                height: '40px',
                                borderRadius: 'var(--radius-sm)',
                                border: '1px solid rgba(255, 255, 255, 0.12)',
                                backgroundColor: 'rgba(10, 22, 38, 0.8)',
                                color: 'var(--text-primary)',
                                padding: '0 10px',
                                fontSize: '0.9rem',
                                outline: 'none'
                            }}
                        >
                            {transactionsList.map((t, idx) => (
                                <option key={idx} value={idx}>
                                    Transaction #{idx + 1} - Amount: ${t.Amount || 0} | Time: {t.Time || 0}
                                </option>
                            ))}
                        </select>
                    </div>
                )}
            </div>

            <form className="panel-grid" onSubmit={handleSubmit}>
                <div className="feature-grid">
                    {Object.keys(formData).map(k => (
                        <div key={k} className="field-group">
                            <label>{k}</label>
                            <input 
                                name={k} 
                                type="text" 
                                value={formData[k]} 
                                onChange={e => {
                                    const val = e.target.value;
                                    if (val === "" || val === "-" || val === "." || val === "-." || !isNaN(val)) {
                                        setFormData({ ...formData, [k]: val });
                                    }
                                }}
                                style={{
                                    height: '38px',
                                    borderRadius: 'var(--radius-sm)',
                                    border: '1px solid rgba(255, 255, 255, 0.12)',
                                    backgroundColor: 'rgba(255, 255, 255, 0.04)',
                                    color: 'var(--text-primary)',
                                    padding: '0 10px',
                                    fontSize: '0.9rem'
                                }}
                            />
                        </div>
                    ))}
                </div>
                <div style={{ display: 'flex', gap: '12px' }}>
                    <button type="submit" className="btn btn-teal" disabled={isLoading} style={{ flex: 1 }}>
                        {isLoading ? "Computing SHAP values..." : "Generate Explanation"}
                    </button>
                    <button 
                        type="button" 
                        className="btn btn-outline" 
                        onClick={() => {
                            const cleared = {};
                            Object.keys(formData).forEach(k => {
                                cleared[k] = "";
                            });
                            setFormData(cleared);
                            setSuccessMsg('');
                            setError('');
                            setOutput(null);
                            setTransactionsList([]);
                            setSelectedIdx(0);
                        }} 
                        style={{ padding: '0 24px' }}
                    >
                        Clear All
                    </button>
                </div>
            </form>
            {output && (
                <div className="shap-output" style={{ marginTop: '24px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
                        <h3 style={{ margin: 0 }}>Prediction: {output.prediction} ({output.confidence}%)</h3>
                        <button 
                            onClick={downloadPdfReport} 
                            className="btn btn-teal"
                            disabled={isDownloadingReport}
                            style={{ 
                                display: 'flex', 
                                alignItems: 'center', 
                                gap: '8px', 
                                padding: '8px 16px',
                                fontSize: '0.85rem'
                            }}
                        >
                            <i className="fa-solid fa-file-pdf"></i>
                            {isDownloadingReport ? "Generating PDF..." : "Download PDF Report"}
                        </button>
                    </div>
                    {output.explanation && <p style={{ color: '#9ab0c7', marginBottom: '16px', fontStyle: 'italic' }}>{output.explanation}</p>}
                    <div className="shap-plots" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
                        <div className="plot-card" style={{ background: 'rgba(255,255,255,0.03)', padding: '16px', borderRadius: '12px', border: '1px solid rgba(173,230,255,0.2)' }}>
                            <h4 style={{ marginBottom: '8px', color: '#00f0ff' }}>Feature Summary Bar Plot</h4>
                            <img src={(import.meta.env.VITE_API_URL || '') + output.summary_plot} alt="Summary Plot" style={{ width: '100%', borderRadius: '8px' }} />
                        </div>
                        {output.force_plot && (
                            <div className="plot-card" style={{ background: 'rgba(255,255,255,0.03)', padding: '16px', borderRadius: '12px', border: '1px solid rgba(173,230,255,0.2)' }}>
                                <h4 style={{ marginBottom: '8px', color: '#ff9a34' }}>Waterfall Explanation Plot</h4>
                                <img src={(import.meta.env.VITE_API_URL || '') + output.force_plot} alt="Waterfall Plot" style={{ width: '100%', borderRadius: '8px' }} />
                            </div>
                        )}
                    </div>
                </div>
            )}
        </Layout>
    );
}
