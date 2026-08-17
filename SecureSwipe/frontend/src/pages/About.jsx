import React from 'react';
import Layout from '../components/Layout';

export default function About() {
    return (
        <Layout>
            <div className="bg-confetti"></div>

            <section className="page-shell" id="about-page">
                <h1 className="cyan-gradient">About SecureSwipe</h1>
                <p className="description">SecureSwipe is a high-fidelity, AI-powered fraud detection intelligence suite designed for the modern fintech landscape.</p>

                <div className="panel-grid">
                    <div className="grid-head">
                        <h3>Project Overview</h3>
                    </div>
                    <div className="content-text" style={{ color: '#9aa0a6', lineHeight: '1.6' }}>
                        <p>Our platform leverages state-of-the-art machine learning algorithms to monitor and analyze credit card transactions in real-time. By utilizing advanced neural mapping and feature importance analysis, SecureSwipe provides unparalleled accuracy in detecting fraudulent patterns before they impact your business.</p>
                    </div>
                </div>

                <div className="panel-grid" style={{ marginTop: '24px' }}>
                    <div className="grid-head">
                        <h3>Technical Core</h3>
                    </div>
                    <ul className="description" style={{ listStyleType: 'disc', paddingLeft: '20px', color: '#9aa0a6' }}>
                        <li style={{ marginBottom: '8px' }}><strong>Machine Learning:</strong> Gradient Boosted Decision Trees and Random Forest models trained on millions of transaction records.</li>
                        <li style={{ marginBottom: '8px' }}><strong>Explainable AI (XAI):</strong> Integration with SHAP (SHapley Additive exPlanations) to provide deep insights into why any specific transaction was flagged.</li>
                        <li style={{ marginBottom: '8px' }}><strong>Real-time Processing:</strong> Multi-stage detection pipeline with millisecond latency.</li>
                        <li style={{ marginBottom: '8px' }}><strong>Secure Storage:</strong> Encrypted SQLite database for transaction history and manual audit logs.</li>
                    </ul>
                </div>

                <div className="panel-grid" style={{ marginTop: '24px' }}>
                    <div className="grid-head">
                        <h3>Key Features</h3>
                    </div>
                    <div className="h-stats-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px' }}>
                        <div className="h-stat" style={{ textAlign: 'left', padding: '15px' }}>
                            <label style={{ fontSize: '1.1rem', color: '#00c8ff' }}>Batch Processing</label>
                            <p style={{ fontSize: '0.88rem', color: '#9aa0a6' }}>Upload bulk transaction data via CSV, XLSX, or JSON for automated screening.</p>
                        </div>
                        <div className="h-stat" style={{ textAlign: 'left', padding: '15px' }}>
                            <label style={{ fontSize: '1.1rem', color: '#00c8ff' }}>Manual Audit</label>
                            <p style={{ fontSize: '0.88rem', color: '#9aa0a6' }}>Individually test transaction parameters (V1-V28) for precision verification.</p>
                        </div>
                        <div className="h-stat" style={{ textAlign: 'left', padding: '15px' }}>
                            <label style={{ fontSize: '1.1rem', color: '#00c8ff' }}>Visual Intelligence</label>
                            <p style={{ fontSize: '0.88rem', color: '#9aa0a6' }}>Interactive SHAP plots and dashboard statistics for data-driven decision making.</p>
                        </div>
                    </div>
                </div>
            </section>
        </Layout>
    );
}
