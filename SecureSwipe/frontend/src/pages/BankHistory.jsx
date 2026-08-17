import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';

export default function BankHistory() {
    const navigate = useNavigate();
    const [transactions, setTransactions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedIds, setSelectedIds] = useState([]);
    const [isDeleting, setIsDeleting] = useState(null);
    const [isBulkDeleting, setIsBulkDeleting] = useState(false);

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

    const fetchHistory = async () => {
        try {
            const resp = await fetch("/api/bank/history?page=1&limit=50");
            const data = await resp.json();
            setTransactions(data.transactions || []);
        } catch (e) { 
            console.error(e); 
        } finally { 
            setLoading(false); 
        }
    };

    useEffect(() => {
        fetchHistory();
    }, []);

    const handleSelectRow = (id) => {
        setSelectedIds(prev => 
            prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
        );
    };

    const handleSelectAll = () => {
        if (selectedIds.length === transactions.length) {
            setSelectedIds([]);
        } else {
            setSelectedIds(transactions.map(t => t.id));
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm("Are you sure you want to delete this transaction record?")) {
            return;
        }
        setIsDeleting(id);
        try {
            const resp = await fetch(`/api/bank/history/${id}`, { method: "DELETE" });
            if (resp.ok) {
                setTransactions(prev => prev.filter(t => t.id !== id));
                setSelectedIds(prev => prev.filter(item => item !== id));
            } else {
                alert("Failed to delete transaction.");
            }
        } catch (err) {
            console.error("Error deleting:", err);
            alert("Error: " + err.message);
        } finally {
            setIsDeleting(null);
        }
    };

    const handleDeleteSelected = async () => {
        if (selectedIds.length === 0) return;
        if (!window.confirm(`Are you sure you want to delete the ${selectedIds.length} selected transaction records?`)) {
            return;
        }
        setIsBulkDeleting(true);
        try {
            await Promise.all(
                selectedIds.map(async (id) => {
                    const resp = await fetch(`/api/bank/history/${id}`, { method: "DELETE" });
                    if (!resp.ok) {
                        console.error(`Failed to delete transaction ID ${id}`);
                    }
                })
            );
            setTransactions(prev => prev.filter(t => !selectedIds.includes(t.id)));
            setSelectedIds([]);
        } catch (err) {
            console.error("Error deleting selected:", err);
            alert("Error: " + err.message);
        } finally {
            setIsBulkDeleting(false);
        }
    };

    const [isDownloading, setIsDownloading] = useState(false);

    const handleDownloadReport = async () => {
        setIsDownloading(true);
        try {
            const resp = await fetch("/api/bank/report");
            if (resp.ok) {
                const buffer = await resp.arrayBuffer();
                const blob = new Blob([buffer], { type: 'application/pdf' });
                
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
                    <h1 className="cyan-gradient" style={{ margin: 0 }}>Bank Statement History</h1>
                    <p style={{ color: '#6f849b', margin: '4px 0 0 0' }}>History of analyzed bank statement transactions</p>
                </div>
                <div style={{ display: 'flex', gap: '12px' }}>
                    {selectedIds.length > 0 && (
                        <button 
                            onClick={handleDeleteSelected}
                            className="btn btn-orange"
                            disabled={isBulkDeleting}
                            style={{ display: 'flex', alignItems: 'center', gap: '8px', border: 'none', height: '46px', minWidth: 'auto', padding: '0 20px', borderRadius: '10px' }}
                        >
                            <i className="fa-solid fa-trash-can"></i>
                            {isBulkDeleting ? "Deleting..." : `Delete Selected (${selectedIds.length})`}
                        </button>
                    )}
                    <button 
                        onClick={handleDownloadReport} 
                        className="btn btn-teal" 
                        disabled={isDownloading}
                        style={{ display: 'flex', alignItems: 'center', gap: '8px', border: 'none', height: '46px', minWidth: 'auto', padding: '0 20px', borderRadius: '10px' }}
                    >
                        <i className="fa-solid fa-file-pdf"></i> 
                        {isDownloading ? "Generating PDF..." : "Download PDF Audit Report"}
                    </button>
                </div>
            </div>
            <div className="history-table-wrapper">
                <table className="history-table">
                    <thead>
                        <tr>
                            <th style={{ width: '40px', textAlign: 'center' }}>
                                <input 
                                    type="checkbox" 
                                    checked={transactions.length > 0 && selectedIds.length === transactions.length}
                                    onChange={handleSelectAll}
                                    style={{ cursor: 'pointer', transform: 'scale(1.2)' }}
                                />
                            </th>
                            <th>Date</th>
                            <th>Bank</th>
                            <th>Type</th>
                            <th>Description</th>
                            <th>Debit</th>
                            <th>Credit</th>
                            <th>Balance</th>
                            <th>Prediction</th>
                            <th style={{ width: '60px', textAlign: 'center' }}>Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan="10">Loading history...</td></tr>
                        ) : transactions.length === 0 ? (
                            <tr><td colSpan="10" style={{ textAlign: 'center', padding: '24px', color: '#6f849b' }}>No bank transaction records found.</td></tr>
                        ) : transactions.map(t => {
                            const isSelected = selectedIds.includes(t.id);
                            return (
                                <tr key={t.id} className={t.prediction === "FRAUD" ? "fraud-row" : ""} style={{ backgroundColor: isSelected ? 'rgba(0, 240, 255, 0.08)' : undefined }}>
                                    <td style={{ textAlign: 'center' }}>
                                        <input 
                                            type="checkbox" 
                                            checked={isSelected}
                                            onChange={() => handleSelectRow(t.id)}
                                            style={{ cursor: 'pointer', transform: 'scale(1.2)' }}
                                        />
                                    </td>
                                    <td>{t.date}</td>
                                    <td>{t.bank_name}</td>
                                    <td><span className="badge badge-outline" style={{ border: '1px solid rgba(173,230,255,0.25)', color: '#dbfbff', padding: '2px 6px', fontSize: '0.75rem' }}>{t.transaction_type}</span></td>
                                    <td style={{ maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={t.description}>{t.description}</td>
                                    <td style={{ color: t.debit > 0 ? '#ff6b6b' : '#6f849b' }}>{t.debit > 0 ? `Rs. ${Number(t.debit).toFixed(2)}` : '-'}</td>
                                    <td style={{ color: t.credit > 0 ? '#00ffaa' : '#6f849b' }}>{t.credit > 0 ? `Rs. ${Number(t.credit).toFixed(2)}` : '-'}</td>
                                    <td>Rs. {Number(t.balance).toFixed(2)}</td>
                                    <td>
                                        <span className={`badge ${t.prediction === "FRAUD" ? "badge-fraud" : "badge-safe"}`}>
                                            {t.prediction}
                                        </span>
                                    </td>
                                    <td style={{ textAlign: 'center' }}>
                                        <button 
                                            disabled={isDeleting === t.id}
                                            onClick={() => handleDelete(t.id)}
                                            style={{ 
                                                background: 'transparent', 
                                                border: 'none', 
                                                color: '#ff6b6b', 
                                                cursor: 'pointer',
                                                padding: '4px 8px',
                                                fontSize: '1rem',
                                                transition: 'opacity 0.2s'
                                            }}
                                            title="Delete record"
                                        >
                                            <i className="fa-solid fa-trash-can"></i>
                                        </button>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </Layout>
    );
}
