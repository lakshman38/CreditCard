import React, { useState } from 'react';
import Layout from '../components/Layout';

export default function Settings() {
    const [threshold, setThreshold] = useState(0.5);
    return (
        <Layout>
            <h1 className="cyan-gradient">Settings</h1>
            <div className="panel-grid">
                <div className="setting-row stack">
                    <label>Fraud Threshold: <strong>{threshold.toFixed(2)}</strong></label>
                    <input type="range" min="0" max="1" step="0.01" value={threshold} onChange={e => setThreshold(parseFloat(e.target.value))} />
                </div>
                <button className="btn btn-teal">Save System Config</button>
            </div>
        </Layout>
    );
}
