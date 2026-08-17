import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';

const templates = [
    {
        name: "Legitimate Salary Credit",
        data: {
            Date: "2026-06-01",
            Description: "SALARY CREDIT / CORP_SERVICES",
            Debit: 0,
            Credit: 75000,
            Balance: 82000,
            "Transaction Reference Number": "928347293847",
            "Transaction Type": "NEFT",
            "Bank Name": "HDFC Bank"
        }
    },
    {
        name: "Unauthorized UPI Transfer (Odd Hours)",
        data: {
            Date: "2026-06-19",
            Description: "UPI / TRANSFER TO SUSP_BENEF_9@okicici",
            Debit: 9500,
            Credit: 0,
            Balance: 4000,
            "Transaction Reference Number": "493204932039",
            "Transaction Type": "UPI",
            "Bank Name": "State Bank of India"
        }
    },
    {
        name: "ATM Cash-out Attack",
        data: {
            Date: "2026-06-19",
            Description: "ATM CASH WDL / OFFSHORE_ATM_1",
            Debit: 10000,
            Credit: 0,
            Balance: 12000,
            "Transaction Reference Number": "203940293049",
            "Transaction Type": "ATM",
            "Bank Name": "ICICI Bank"
        }
    },
    {
        name: "Sudden High-Value Transfer",
        data: {
            Date: "2026-06-19",
            Description: "IMPS OUTWARD / URGENT_TRANSFER",
            Debit: 180000,
            Credit: 0,
            Balance: 1500,
            "Transaction Reference Number": "938204938204",
            "Transaction Type": "IMPS",
            "Bank Name": "Axis Bank"
        }
    }
];

export default function BankShap() {
    const navigate = useNavigate();
    const [formData, setFormData] = useState({ ...templates[0].data });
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

    const handleSelectTemplate = (tpl) => {
        setFormData({ ...tpl.data });
        setOutput(null);
        setSuccessMsg('');
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        if (name === "Debit" || name === "Credit" || name === "Balance") {
            setFormData({ ...formData, [name]: parseFloat(value) || 0 });
        } else {
            setFormData({ ...formData, [name]: value });
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        setError('');
        setOutput(null);

        try {
            const resp = await fetch("/api/bank/predict", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(formData)
            });
            const data = await resp.json();

            if (resp.ok) {
                setOutput(data.shap);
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
            const resp = await fetch("/api/parse_bank_file", {
                method: "POST",
                body: formDataPayload,
            });
            const data = await resp.json();

            if (resp.ok && data.transactions && data.transactions.length > 0) {
                setTransactionsList(data.transactions);
                setSelectedIdx(0);
                
                // Load the first transaction
                setFormData({ ...data.transactions[0] });
                setSuccessMsg(`Successfully loaded ${data.transactions.length} transactions from ${file.name}. First transaction loaded.`);
            } else {
                setError(data.error || "Failed to parse bank file.");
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
            const resp = await fetch("/api/bank/shap/report", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    summary_plot: output.summary_plot,
                    force_plot: output.force_plot,
                    prediction: output.prediction,
                    probability: output.probability,
                    features: formData
                })
            });

            if (resp.ok) {
                const blob = await resp.blob();
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `bank_transaction_shap_report_${Date.now()}.pdf`;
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
            <h1 className="cyan-gradient">Bank Statement SHAP AI</h1>
            <p style={{ color: '#6f849b', marginBottom: '24px' }}>Load a scenario template, upload a statement file, or input custom values to compute local SHAP contributions.</p>
            
            {/* File Upload Option */}
            <div className="panel-grid" style={{ marginBottom: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <h3 style={{ margin: 0, color: 'var(--cyan-1)', fontSize: '1.1rem' }}>Pre-fill Features from File</h3>
                <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Upload a bank statement file (CSV, XLSX, XLS, JSON, or PDF) to auto-populate the SHAP inputs.</p>
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                    <input 
                        type="file" 
                        accept=".csv,.xlsx,.xls,.json,.pdf" 
                        id="bank-shap-file-upload" 
                        onChange={handleFileUpload} 
                        style={{ display: 'none' }}
                    />
                    <label 
                        htmlFor="bank-shap-file-upload" 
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
                        <i className="fa-solid fa-file-import"></i> Choose CSV / XLSX / PDF / JSON
                    </label>
                    {successMsg && <span style={{ color: '#00ffaa', fontSize: '0.88rem' }}>{successMsg}</span>}
                </div>

                {transactionsList.length > 1 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px', borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '12px' }}>
                        <label htmlFor="bank-transaction-select" style={{ fontSize: '0.85rem', fontWeight: 600, color: '#c8e4fb' }}>Select Transaction Row ({transactionsList.length} loaded):</label>
                        <select 
                            id="bank-transaction-select"
                            value={selectedIdx}
                            onChange={(e) => {
                                const idx = parseInt(e.target.value, 10);
                                if (!isNaN(idx) && transactionsList[idx]) {
                                    setSelectedIdx(idx);
                                    setFormData({ ...transactionsList[idx] });
                                    setOutput(null);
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
                                    Row #{idx + 1} - Date: {t.Date} | Desc: {t.Description.substring(0, 30)}... | Amt: Rs. {Math.max(t.Debit, t.Credit)}
                                </option>
                            ))}
                        </select>
                    </div>
                )}
            </div>

            {/* Presets */}
            <div style={{ marginBottom: '24px' }}>
                <h4 style={{ color: '#eff7ff', marginBottom: '8px' }}>Select Scenario Preset:</h4>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    {templates.map((tpl, i) => {
                        const isSelected = formData.Description === tpl.data.Description && formData.Debit === tpl.data.Debit;
                        return (
                            <button 
                                key={i} 
                                type="button" 
                                className="btn" 
                                style={{ 
                                    background: isSelected ? 'rgba(0, 240, 255, 0.15)' : 'rgba(255, 255, 255, 0.05)', 
                                    border: isSelected ? '1px solid #00f0ff' : '1px solid rgba(0, 240, 255, 0.15)', 
                                    fontSize: '0.8rem', 
                                    padding: '8px 14px',
                                    color: isSelected ? '#00f0ff' : '#eff7ff',
                                    minWidth: 'auto',
                                    height: 'auto',
                                    borderRadius: '8px',
                                    boxShadow: isSelected ? '0 0 10px rgba(0, 240, 255, 0.2)' : 'none',
                                    transition: 'all 0.2s ease'
                                }} 
                                onClick={() => handleSelectTemplate(tpl)}
                            >
                                {tpl.name}
                            </button>
                        );
                    })}
                </div>
            </div>

            {error && <div className="form-message error" style={{ display: 'block', marginBottom: '16px' }}>{error}</div>}
            
            <form className="panel-grid" onSubmit={handleSubmit}>
                <div className="feature-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
                    <div className="field-group">
                        <label>Date</label>
                        <input name="Date" type="date" value={formData.Date} onChange={handleChange} required />
                    </div>
                    <div className="field-group">
                        <label>Description</label>
                        <input name="Description" type="text" value={formData.Description} onChange={handleChange} required />
                    </div>
                    <div className="field-group">
                        <label>Debit Amount (Withdrawals)</label>
                        <input name="Debit" type="number" step="any" value={formData.Debit} onChange={handleChange} />
                    </div>
                    <div className="field-group">
                        <label>Credit Amount (Deposits)</label>
                        <input name="Credit" type="number" step="any" value={formData.Credit} onChange={handleChange} />
                    </div>
                    <div className="field-group">
                        <label>Closing Balance</label>
                        <input name="Balance" type="number" step="any" value={formData.Balance} onChange={handleChange} required />
                    </div>
                    <div className="field-group">
                        <label>Reference Number</label>
                        <input name="Transaction Reference Number" type="text" value={formData["Transaction Reference Number"]} onChange={handleChange} />
                    </div>
                    <div className="field-group">
                        <label>Transaction Type</label>
                        <select name="Transaction Type" value={formData["Transaction Type"]} onChange={handleChange} style={{ background: '#081225', color: '#fff', border: '1px solid rgba(173,230,255,0.2)', padding: '10px', borderRadius: '8px' }}>
                            <option value="UPI">UPI</option>
                            <option value="ATM">ATM</option>
                            <option value="NEFT">NEFT</option>
                            <option value="RTGS">RTGS</option>
                            <option value="IMPS">IMPS</option>
                            <option value="POS">POS</option>
                            <option value="OTHER">Other</option>
                        </select>
                    </div>
                    <div className="field-group">
                        <label>Bank Name</label>
                        <select name="Bank Name" value={formData["Bank Name"]} onChange={handleChange} style={{ background: '#081225', color: '#fff', border: '1px solid rgba(173,230,255,0.2)', padding: '10px', borderRadius: '8px' }}>
                            <option value="State Bank of India">State Bank of India (SBI)</option>
                            <option value="HDFC Bank">HDFC Bank</option>
                            <option value="ICICI Bank">ICICI Bank</option>
                            <option value="Axis Bank">Axis Bank</option>
                            <option value="Canara Bank">Canara Bank</option>
                            <option value="Generic Bank">Generic Bank</option>
                        </select>
                    </div>
                </div>
                
                <div style={{ display: 'flex', gap: '12px', marginTop: '20px' }}>
                    <button type="submit" className="btn btn-teal" style={{ flex: 1 }} disabled={isLoading}>
                        {isLoading ? "Computing SHAP values..." : "Generate Explanation"}
                    </button>
                    <button 
                        type="button" 
                        className="btn btn-outline" 
                        onClick={() => {
                            setFormData({
                                Date: "",
                                Description: "",
                                Debit: 0,
                                Credit: 0,
                                Balance: 0,
                                "Transaction Reference Number": "",
                                "Transaction Type": "OTHER",
                                "Bank Name": "Generic Bank"
                            });
                            setOutput(null);
                            setSuccessMsg('');
                            setError('');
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
                        <h3 style={{ margin: 0 }}>Prediction: <span style={{ color: output.probability > 50 ? '#ff6b6b' : '#00ffaa' }}>{output.prediction} ({output.probability}%)</span></h3>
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
