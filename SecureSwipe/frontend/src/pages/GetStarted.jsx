import React from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';

export default function GetStarted() {
    return (
        <Layout>
            <section className="auth-page">
                <div className="auth-card wide">
                    <p className="badge-ai"><i className="fa-solid fa-sparkles"></i> QUICK SETUP</p>
                    <h1 className="cyan-gradient">Get Started In 3 Steps</h1>
                    <p className="description auth-description">
                        Create your account, upload transaction data, and get instant fraud detection insights.
                    </p>

                    <div className="start-steps">
                        <div className="start-step">
                            <span className="step-index">1</span>
                            <div>
                                <h3>Create Account</h3>
                                <p>Register with your work email and secure password.</p>
                            </div>
                        </div>
                        <div className="start-step">
                            <span className="step-index">2</span>
                            <div>
                                <h3>Upload Data</h3>
                                <p>Add CSV, XLSX, JSON, or PDF transaction files.</p>
                            </div>
                        </div>
                        <div className="start-step">
                            <span className="step-index">3</span>
                            <div>
                                <h3>Review Results</h3>
                                <p>See prediction confidence and fraud probability instantly.</p>
                            </div>
                        </div>
                    </div>

                    <div className="page-actions">
                        <Link to="/create-account" className="btn btn-teal">Create Account</Link>
                        <Link to="/login" className="btn btn-orange">Continue to Login</Link>
                    </div>
                </div>
            </section>
        </Layout>
    );
}
