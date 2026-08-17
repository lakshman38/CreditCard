import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';

export default function Result() {
    const [results, setResults] = useState(null);
    const [summary, setSummary] = useState({ total: '─', fraud: '─', legit: '─', rate: '─' });

    useEffect(() => {
        const stored = sessionStorage.getItem("prediction_result");
        if (stored) {
            const parsed = JSON.parse(stored);
            let rows = [];
            if (parsed.type === "manual") {
                const r = parsed.data;
                rows = [{ amount: r.amount, time: r.time, prediction: r.prediction, confidence: r.confidence }];
                setSummary({ total: 1, fraud: r.is_fraud ? 1 : 0, legit: r.is_fraud ? 0 : 1, rate: r.is_fraud ? "100%" : "0%" });
            } else if (parsed.type === "upload") {
                const d = parsed.data;
                rows = d.results || [];
                setSummary({ total: d.total_transactions, fraud: d.fraud_count, legit: d.legitimate_count, rate: `${d.fraud_rate}%` });
            }
            setResults(rows);
        }
    }, []);

    return (
        <Layout>
            <div className="result-header">
                <h1 className="cyan-gradient">Analysis Results</h1>
                <div className="result-summary-bar">
                    <div className="summary-pill total"><span>{summary.total}</span> Total</div>
                    <div className="summary-pill fraud"><span>{summary.fraud}</span> Fraud</div>
                    <div className="summary-pill safe"><span>{summary.legit}</span> Legitimate</div>
                    <div className="summary-pill rate"><span>{summary.rate}</span> Fraud Rate</div>
                </div>
            </div>
            {results ? (
                <div className="result-table-wrapper">
                    <table className="result-table">
                        <thead><tr><th>Amount</th><th>Time</th><th>Prediction</th><th>Confidence</th></tr></thead>
                        <tbody>
                            {results.map((r, i) => (
                                <tr key={i} className={r.prediction === "FRAUD" ? "fraud-row" : ""}>
                                    <td>${Number(r.amount).toFixed(2)}</td><td>{r.time}</td>
                                    <td><span className={`badge ${r.prediction === "FRAUD" ? "badge-fraud" : "badge-safe"}`}>{r.prediction}</span></td>
                                    <td>{r.confidence}%</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : <p>No results found.</p>}
            <div className="page-actions compact">
                <Link to="/upload" className="btn btn-teal">New Upload</Link>
                <Link to="/manual" className="btn btn-orange">New Entry</Link>
            </div>
        </Layout>
    );
}
