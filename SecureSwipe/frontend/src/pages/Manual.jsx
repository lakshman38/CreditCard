import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';

export default function Manual() {
    const navigate = useNavigate();
    const [formData, setFormData] = useState({ Time: 0, Amount: 0, ...Object.fromEntries(Array.from({ length: 28 }, (_, i) => [`V${i + 1}`, 0])) });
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

    const handleChange = (e) => setFormData({ ...formData, [e.target.name]: parseFloat(e.target.value) || 0 });

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsAnalyzing(true);
        setError('');

        try {
            const resp = await fetch("/api/predict", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(formData),
            });
            const data = await resp.json();

            if (resp.ok) {
                sessionStorage.setItem("prediction_result", JSON.stringify({
                    type: "manual",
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
            <div className="manual-card">
                <h1 className="cyan-gradient">Manual Entry</h1>
                {error && <div className="form-message error" style={{ display: 'block', marginBottom: '16px' }}>{error}</div>}
                <form className="manual-form-grid" onSubmit={handleSubmit}>
                    <div className="field-group"><label>Time</label><input name="Time" type="number" step="any" onChange={handleChange} /></div>
                    {Array.from({ length: 28 }, (_, i) => (
                        <div key={i} className="field-group"><label>V{i + 1}</label><input name={`V${i + 1}`} type="number" step="any" onChange={handleChange} /></div>
                    ))}
                    <div className="field-group"><label>Amount</label><input name="Amount" type="number" step="any" onChange={handleChange} /></div>
                    <button type="submit" className="btn btn-teal" disabled={isAnalyzing}>
                        {isAnalyzing ? "Processing..." : "Run Analysis"}
                    </button>
                </form>
            </div>
        </Layout>
    );
}
