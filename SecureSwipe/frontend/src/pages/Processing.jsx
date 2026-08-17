import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { Shield, Scan, FileSearch, CheckCircle } from "lucide-react";
import Layout from "../components/Layout";

const stages = [
  { icon: FileSearch, label: "Parsing file structure...", duration: 400 },
  { icon: Scan, label: "Running fraud detection models...", duration: 600 },
  { icon: Shield, label: "Generating risk assessment...", duration: 400 },
  { icon: CheckCircle, label: "Analysis complete!", duration: 200 },
];

const styles = {
  container: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    minHeight: "60vh",
    maxWidth: "420px",
    margin: "0 auto",
    padding: "40px 20px",
    textAlign: "center",
    position: "relative",
    zIndex: 2
  },
  scanContainer: {
    position: "relative",
    width: "128px",
    height: "128px",
    margin: "0 auto 32px"
  },
  scannerBox: {
    position: "absolute",
    inset: 0,
    borderRadius: "24px",
    border: "2px solid rgba(0, 240, 255, 0.25)",
    backgroundColor: "rgba(0, 240, 255, 0.04)",
    overflow: "hidden"
  },
  scanLine: {
    position: "absolute",
    left: 0,
    right: 0,
    height: "4px",
    background: "linear-gradient(90deg, transparent, #00f0ff, transparent)",
    boxShadow: "0 0 12px #00f0ff, 0 0 24px rgba(0, 240, 255, 0.6)"
  },
  iconWrapper: {
    position: "absolute",
    inset: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center"
  },
  shieldIcon: {
    width: "48px",
    height: "48px",
    color: "#00f0ff",
    filter: "drop-shadow(0 0 10px rgba(0, 240, 255, 0.5))"
  },
  title: {
    fontFamily: "'Outfit', 'Inter', sans-serif",
    fontSize: "1.8rem",
    fontWeight: "700",
    marginBottom: "24px",
    background: "linear-gradient(104deg, #dbfbff 0%, #00f0ff 54%, #ffffff 100%)",
    WebkitBackgroundClip: "text",
    WebkitTextFillColor: "transparent",
    backgroundClip: "text"
  },
  stagesList: {
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    width: "100%",
    margin: "0 auto 32px",
    textAlign: "left"
  },
  stageRow: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    fontSize: "0.9rem",
    fontFamily: "'JetBrains Mono', monospace",
    transition: "color 0.3s ease"
  },
  progressBarContainer: {
    width: "100%",
    height: "8px",
    borderRadius: "999px",
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    overflow: "hidden",
    border: "1px solid rgba(255, 255, 255, 0.05)",
    marginBottom: "8px"
  },
  progressBarFill: {
    height: "100%",
    background: "linear-gradient(125deg, #00aec2 0%, #00f0ff 50%, #4dc5ff 100%)",
    borderRadius: "999px"
  },
  progressText: {
    color: "#6f849b",
    fontSize: "0.8rem",
    fontFamily: "'JetBrains Mono', monospace"
  }
};

const Processing = () => {
  const navigate = useNavigate();
  const [currentStage, setCurrentStage] = useState(0);
  const [progress, setProgress] = useState(0);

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
    const totalDuration = stages.reduce((sum, s) => sum + s.duration, 0);
    let elapsed = 0;

    const interval = setInterval(() => {
      elapsed += 50;
      setProgress(Math.min((elapsed / totalDuration) * 100, 100));

      let cumulative = 0;
      for (let i = 0; i < stages.length; i++) {
        cumulative += stages[i].duration;
        if (elapsed < cumulative) {
          setCurrentStage(i);
          break;
        }
        if (i === stages.length - 1) {
          setCurrentStage(i);
        }
      }

      if (elapsed >= totalDuration) {
        clearInterval(interval);
        const stored = sessionStorage.getItem("prediction_result");
        const isBank = stored && JSON.parse(stored).module === "bank";
        setTimeout(() => navigate(isBank ? "/bank-result" : "/result"), 800);
      }
    }, 50);

    return () => clearInterval(interval);
  }, [navigate]);

  return (
    <Layout>
      <div style={styles.container}>
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          style={{ width: "100%" }}
        >
          {/* Scan animation */}
          <div style={styles.scanContainer}>
            <div style={styles.scannerBox}>
              <motion.div
                style={styles.scanLine}
                animate={{ top: ["0%", "100%", "0%"] }}
                transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
              />
            </div>
            <motion.div
              animate={{ opacity: [0.4, 1, 0.4] }}
              transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
              style={styles.iconWrapper}
            >
              <Shield style={styles.shieldIcon} />
            </motion.div>
          </div>

          <h2 style={styles.title}>Analyzing Your File</h2>

          {/* Stages */}
          <div style={styles.stagesList}>
            {stages.map((stage, i) => {
              const StageIcon = stage.icon;
              const isActive = i === currentStage;
              const isDone = i < currentStage;

              let textColor = "#6f849b"; // muted
              if (isDone) textColor = "#00f0ff"; // cyan-1
              else if (isActive) textColor = "#eff7ff"; // text-primary

              return (
                <div key={i} style={{ ...styles.stageRow, color: textColor }}>
                  {isActive ? (
                    <motion.div
                      animate={{ opacity: [0.5, 1, 0.5] }}
                      transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
                      style={{ display: "flex", alignItems: "center" }}
                    >
                      <StageIcon style={{ width: "16px", height: "16px", flexShrink: 0 }} />
                    </motion.div>
                  ) : (
                    <StageIcon style={{ width: "16px", height: "16px", flexShrink: 0 }} />
                  )}
                  <span>{stage.label}</span>
                  {isDone && <CheckCircle style={{ width: "14px", height: "14px", color: "#00f0ff", marginLeft: "auto" }} />}
                </div>
              );
            })}
          </div>

          {/* Progress bar */}
          <div style={styles.progressBarContainer}>
            <motion.div
              style={{ ...styles.progressBarFill, width: `${progress}%` }}
              transition={{ duration: 0.1 }}
            />
          </div>
          <p style={styles.progressText}>{Math.round(progress)}% complete</p>
        </motion.div>
      </div>
    </Layout>
  );
};

export default Processing;
