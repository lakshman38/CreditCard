import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';

export default function Upload() {
    const navigate = useNavigate();
    const fileInputRef = useRef(null);
    const [file, setFile] = useState(null);
    const [status, setStatus] = useState("No file selected.");
    const [isAnalyzing, setIsAnalyzing] = useState(false);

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

    const handleFileChange = (e) => {
        const selectedFile = e.target.files[0];
        if (selectedFile) {
            setFile(selectedFile);
            setStatus(`Selected: ${selectedFile.name}`);
        }
    };

    const handleUpload = async () => {
        if (!file) {
            setStatus("Please select a file first.");
            return;
        }
        setIsAnalyzing(true);
        setStatus("Uploading and analyzing...");

        try {
            const formData = new FormData();
            formData.append("file", file);

            const resp = await fetch("/api/upload", {
                method: "POST",
                body: formData,
            });
            const data = await resp.json();

            if (resp.ok) {
                sessionStorage.setItem("prediction_result", JSON.stringify({
                    type: "upload",
                    data: data
                }));
                navigate("/processing");
            } else {
                setStatus(data.error || "Analysis failed.");
                setIsAnalyzing(false);
            }
        } catch (err) {
            setStatus("Network error: " + err.message);
            setIsAnalyzing(false);
        }
    };

    return (
        <Layout>
            <section className="hero upload-page">
                <div className="hero-text upload-panel">
                    <h1 className="cyan-gradient">Upload Data</h1>
                    <p className="description">Support for CSV, XLSX, JSON, and PDF files.</p>
                    <div style={{ marginBottom: '16px', display: 'flex', justifyContent: 'center' }}>
                        <a 
                            href="/api/download_sample_excel" 
                            download
                            className="btn btn-outline" 
                            style={{ 
                                display: 'flex', 
                                alignItems: 'center', 
                                gap: '8px', 
                                fontSize: '0.85rem',
                                padding: '8px 16px',
                                textDecoration: 'none'
                            }}
                        >
                            <i className="fa-solid fa-file-excel" style={{ color: '#00ffaa' }}></i>
                            Download Sample Excel
                        </a>
                    </div>
                    <div className="upload-actions">
                        <input 
                            type="file" 
                            ref={fileInputRef} 
                            hidden 
                            onChange={handleFileChange} 
                            accept=".csv,.xlsx,.json,.pdf"
                        />
                        <div className="drop-zone" onClick={() => fileInputRef.current.click()}>
                            <i className="fa-solid fa-cloud-arrow-up"></i>
                            <p>Drop file here or click to browse</p>
                        </div>
                        <p className="file-status">{status}</p>
                        <button className="btn btn-teal" onClick={handleUpload} disabled={isAnalyzing}>
                            {isAnalyzing ? "Processing..." : "Start Analysis"}
                        </button>
                    </div>
                </div>
            </section>
        </Layout>
    );
}
