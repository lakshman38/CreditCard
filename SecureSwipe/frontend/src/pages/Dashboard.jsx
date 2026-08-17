import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import heroImg from '../static/hero.png';

export default function Dashboard() {
    const navigate = useNavigate();
    const canvasRef = useRef(null);
    const heroVisualRef = useRef(null);
    const badgesRef = useRef([]);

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

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const context = canvas.getContext("2d");
        const particles = [];
        const colors = ["#00f0ff", "#00bcd4", "#ff9a34", "#ff6b2f", "#98e9ff"];

        const resizeCanvas = () => {
            const ratio = window.devicePixelRatio || 1;
            canvas.width = Math.floor(window.innerWidth * ratio);
            canvas.height = Math.floor(window.innerHeight * ratio);
            canvas.style.width = `${window.innerWidth}px`;
            canvas.style.height = `${window.innerHeight}px`;
            context.setTransform(ratio, 0, 0, ratio, 0, 0);
        };

        const createParticle = () => ({
            x: Math.random() * window.innerWidth,
            y: Math.random() * window.innerHeight,
            size: 1.2 + Math.random() * 2.2,
            velocityX: (Math.random() - 0.5) * 0.4,
            velocityY: 0.15 + Math.random() * 0.55,
            alpha: 0.2 + Math.random() * 0.55,
            color: colors[Math.floor(Math.random() * colors.length)]
        });

        const drawParticles = () => {
            context.clearRect(0, 0, window.innerWidth, window.innerHeight);
            particles.forEach((p) => {
                p.x += p.velocityX; p.y += p.velocityY;
                if (p.y > window.innerHeight + 10) { p.y = -10; p.x = Math.random() * window.innerWidth; }
                context.beginPath(); context.globalAlpha = p.alpha; context.fillStyle = p.color;
                context.arc(p.x, p.y, p.size, 0, Math.PI * 2); context.fill();
            });
            requestAnimationFrame(drawParticles);
        };

        resizeCanvas();
        for (let i = 0; i < 60; i++) particles.push(createParticle());
        const animId = requestAnimationFrame(drawParticles);
        window.addEventListener("resize", resizeCanvas);
        return () => { cancelAnimationFrame(animId); window.removeEventListener("resize", resizeCanvas); };
    }, []);

    useEffect(() => {
        const badges = badgesRef.current;
        const visual = heroVisualRef.current;
        if (!badges.length || !visual) return;
        const animate = (time) => {
            badges.forEach((b, i) => {
                if (!b) return;
                const t = time * 0.0015 + i;
                b.style.transform = `translate(${Math.sin(t) * 10}px, ${Math.cos(t * 0.8) * 10}px)`;
            });
            requestAnimationFrame(animate);
        };
        const animId = requestAnimationFrame(animate);
        return () => cancelAnimationFrame(animId);
    }, []);

    return (
        <Layout>
            <div className="bg-confetti">
                <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0, zIndex: 0, pointerEvents: 'none' }}></canvas>
            </div>

            <section className="hero" style={{ minHeight: '80vh', position: 'relative' }}>
                {/* Left column: Hero text */}
                <div className="hero-text" style={{ position: 'relative', zIndex: 3 }}>
                    <h1 className="cyan-gradient" style={{ fontSize: 'clamp(2.5rem, 5.5vw, 4.2rem)', lineHeight: '1.05', marginBottom: '24px', fontWeight: 800 }}>
                        Credit Card <br />
                        <span style={{ color: '#ffffff', WebkitTextFillColor: '#ffffff' }}>Fraud Detection</span>
                    </h1>

                    <p className="description" style={{ fontSize: '1.05rem', color: '#9ab0c7', lineHeight: '1.7', marginBottom: '32px', maxWidth: '500px' }}>
                        Advanced AI analysis for secure transaction monitoring. Detect anomalies in real-time with our neural engine.
                    </p>

                    <div className="hero-actions">
                        <button className="btn btn-teal" onClick={() => navigate("/upload")} style={{ fontSize: '1rem', padding: '0 32px', height: '52px', borderRadius: '30px', fontWeight: 600 }}>
                            Upload Data
                        </button>
                        <button className="btn btn-orange" onClick={() => navigate("/manual")} style={{ fontSize: '1rem', padding: '0 32px', height: '52px', borderRadius: '30px', fontWeight: 600 }}>
                            Manual Entry
                        </button>
                    </div>
                </div>

                {/* Right column: Hero visual */}
                <div className="hero-visual">
                    <div className="image-container">
                        <img 
                            src={heroImg} 
                            alt="Credit Card Fraud Detection Shield" 
                            className="hero-image" 
                            style={{ width: '100%', borderRadius: '18px', display: 'block' }}
                        />
                        {/* Floating "Real-time" badge */}
                        <div 
                            className="floating-badge" 
                            style={{ 
                                position: 'absolute',
                                bottom: '46%', 
                                left: '38%',
                                transform: 'translate(-50%, -50%)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                background: 'rgba(7, 18, 33, 0.85)',
                                border: '1px solid rgba(0, 240, 255, 0.4)',
                                boxShadow: '0 0 15px rgba(0, 240, 255, 0.3)',
                                zIndex: 10,
                                padding: '10px 12px',
                                borderRadius: '999px'
                            }}
                        >
                            <i className="fa-solid fa-bolt" style={{ color: '#00f0ff', fontSize: '0.9rem' }}></i>
                            <span style={{ color: '#eff7ff', fontWeight: 600, fontSize: '0.68rem', letterSpacing: '0.06em' }}>Real-time</span>
                        </div>
                    </div>
                </div>
            </section>
        </Layout>
    );
}
