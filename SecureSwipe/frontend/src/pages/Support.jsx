import React, { useState } from 'react';
import Layout from '../components/Layout';

export default function Support() {
    const [form, setForm] = useState({ name: '', email: '', message: '' });
    const [isLoading, setIsLoading] = useState(false);
    const [success, setSuccess] = useState('');
    const [error, setError] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        setError('');
        setSuccess('');

        try {
            // Submit to Flask backend (which inserts directly into the Supabase PostgreSQL database, bypassing RLS)
            const resp = await fetch("/api/support", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(form)
            });
            const data = await resp.json();

            if (resp.ok) {
                setSuccess("Support request submitted! Our team will contact you soon.");
                setForm({ name: '', email: '', message: '' });
            } else {
                setError(data.error || "Failed to submit support request.");
            }
        } catch (err) {
            setError("Error: " + err.message);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <Layout>
            <h1 className="cyan-gradient">Support Center</h1>
            
            {success && <div className="form-message success" style={{ display: 'block', backgroundColor: 'rgba(0, 255, 170, 0.1)', borderColor: '#00ffaa', color: '#00ffaa', padding: '12px', borderRadius: '6px', marginBottom: '16px', fontSize: '0.85rem', border: '1px solid' }}>{success}</div>}
            {error && <div className="form-message error" style={{ display: 'block', backgroundColor: 'rgba(255, 141, 141, 0.1)', borderColor: '#ff8d8d', color: '#ff8d8d', padding: '12px', borderRadius: '6px', marginBottom: '16px', fontSize: '0.85rem', border: '1px solid' }}>{error}</div>}

            <form className="panel-grid" onSubmit={handleSubmit}>
                <div className="field-group">
                    <label htmlFor="support-name">Name</label>
                    <input 
                        id="support-name"
                        type="text" 
                        value={form.name} 
                        onChange={e => setForm({ ...form, name: e.target.value })} 
                        required 
                    />
                </div>
                <div className="field-group">
                    <label htmlFor="support-email">Email</label>
                    <input 
                        id="support-email"
                        type="email" 
                        value={form.email} 
                        onChange={e => setForm({ ...form, email: e.target.value })} 
                        required 
                    />
                </div>
                <div className="field-group stack">
                    <label htmlFor="support-message">Message</label>
                    <textarea 
                        id="support-message"
                        rows="5" 
                        value={form.message} 
                        onChange={e => setForm({ ...form, message: e.target.value })} 
                        required
                    ></textarea>
                </div>
                <button type="submit" className="btn btn-teal" disabled={isLoading}>
                    {isLoading ? 'Submitting...' : 'Submit Request'}
                </button>
            </form>
        </Layout>
    );
}
