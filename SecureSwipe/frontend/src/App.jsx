import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';

// Pages
import Intro from './pages/Intro';
import GetStarted from './pages/GetStarted';
import Login from './pages/Login';
import CreateAccount from './pages/CreateAccount';
import Dashboard from './pages/Dashboard';
import Upload from './pages/Upload';
import Processing from './pages/Processing';
import Manual from './pages/Manual';
import Result from './pages/Result';
import History from './pages/History';
import Shap from './pages/Shap';
import Settings from './pages/Settings';
import Support from './pages/Support';
import About from './pages/About';
import ForgotPassword from './pages/ForgotPassword';

// Bank Pages
import BankDashboard from './pages/BankDashboard';
import BankUpload from './pages/BankUpload';
import BankManual from './pages/BankManual';
import BankResult from './pages/BankResult';
import BankShap from './pages/BankShap';
import BankHistory from './pages/BankHistory';

export default function App() {
    return (
        <Router>
            <Routes>
                <Route path="/" element={<Intro />} />
                <Route path="/about" element={<About />} />
                <Route path="/getstarted" element={<GetStarted />} />
                <Route path="/login" element={<Login />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/create-account" element={<CreateAccount />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/upload" element={<Upload />} />
                <Route path="/processing" element={<Processing />} />
                <Route path="/manual" element={<Manual />} />
                <Route path="/result" element={<Result />} />
                <Route path="/history" element={<History />} />
                <Route path="/shap" element={<Shap />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/support" element={<Support />} />
                
                {/* Bank Routes */}
                <Route path="/bank-dashboard" element={<BankDashboard />} />
                <Route path="/bank-upload" element={<BankUpload />} />
                <Route path="/bank-manual" element={<BankManual />} />
                <Route path="/bank-result" element={<BankResult />} />
                <Route path="/bank-shap" element={<BankShap />} />
                <Route path="/bank-history" element={<BankHistory />} />
                
                {/* Fallback */}
                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
        </Router>
    );
}
