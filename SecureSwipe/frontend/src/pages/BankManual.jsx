import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';

export default function BankManual() {
    const navigate = useNavigate();
    const [formData, setFormData] = useState({
        Date: new Date().toISOString().split('T')[0],
        Description: '',
        Debit: 0,
        Credit: 0,
        Balance: 50000,
        "Transaction Reference Number": '',
        "Transaction Type": 'UPI',
        "Bank Name": 'State Bank of India'
    });
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [error, setError] = useState('');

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
        setIsAnalyzing(true);
        setError('');

        try {
            const resp = await fetch("/api/bank/predict", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(formData),
            });
            const data = await resp.json();

            if (resp.ok) {
                sessionStorage.setItem("prediction_result", JSON.stringify({
                    type: "manual",
                    module: "bank",
                    data: data
                }));
                navigate("/processing");
            } else {
                setError(data.error || "Prediction failed.");
                setIsAnalyzing(false);
            }
        } catch (err) {
            setError("Network error: " + err.message);
            setIsAnalyzing(false);
        }
    };

    return (
        <Layout>
            <div className="manual-card" style={{ maxWidth: '640px', margin: '0 auto' }}>
                <h1 className="cyan-gradient">Bank Manual Entry</h1>
                <p style={{ color: '#6f849b', marginBottom: '24px' }}>Analyze a single transaction against the current user account history.</p>
                {error && <div className="form-message error" style={{ display: 'block', marginBottom: '16px' }}>{error}</div>}
                
                <form className="manual-form-grid" onSubmit={handleSubmit} style={{ display: 'grid', gap: '16px' }}>
                    <div className="field-group">
                        <label>Date</label>
                        <input name="Date" type="date" value={formData.Date} onChange={handleChange} required />
                    </div>
                    
                    <div className="field-group">
                        <label>Description</label>
                        <input name="Description" type="text" placeholder="e.g. UPI/SENT/PAYEE@okaxis" value={formData.Description} onChange={handleChange} required />
                    </div>
                    
                    <div className="field-group">
                        <label>Debit (Withdrawals)</label>
                        <input name="Debit" type="number" step="any" value={formData.Debit} onChange={handleChange} />
                    </div>

                    <div className="field-group">
                        <label>Credit (Deposits)</label>
                        <input name="Credit" type="number" step="any" value={formData.Credit} onChange={handleChange} />
                    </div>

                    <div className="field-group">
                        <label>Closing Balance</label>
                        <input name="Balance" type="number" step="any" value={formData.Balance} onChange={handleChange} required />
                    </div>

                    <div className="field-group">
                        <label>Reference Number</label>
                        <input name="Transaction Reference Number" type="text" placeholder="e.g. 12-digit UPI Ref" value={formData["Transaction Reference Number"]} onChange={handleChange} />
                    </div>

                    <div className="field-group">
                        <label>Transaction Type</label>
                        <select name="Transaction Type" value={formData["Transaction Type"]} onChange={handleChange} style={{ background: '#081225', color: '#fff', border: '1px solid rgba(173,230,255,0.2)', padding: '10px', borderRadius: '8px' }}>
                            <option value="UPI">UPI Transfer</option>
                            <option value="ATM">ATM Cash Withdrawal</option>
                            <option value="NEFT">NEFT Transfer</option>
                            <option value="RTGS">RTGS Transfer</option>
                            <option value="IMPS">IMPS Outward</option>
                            <option value="POS">POS Merchant Purchase</option>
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
                            <option value="Generic Bank">Other / Generic Bank</option>
                        </select>
                    </div>

                    <button type="submit" className="btn btn-teal" style={{ marginTop: '16px' }} disabled={isAnalyzing}>
                        {isAnalyzing ? "Processing..." : "Run Statement Audit"}
                    </button>
                </form>
            </div>
        </Layout>
    );
}
