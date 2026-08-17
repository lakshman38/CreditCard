"""
SecureSwipe – Credit Card Fraud Detection
Flask Backend
"""

import json
import pickle
import re
import os
import psycopg2
import psycopg2.extras
from contextlib import contextmanager
from datetime import datetime
from functools import wraps
from pathlib import Path

import numpy as np
import pandas as pd
import matplotlib
from flask import Flask, jsonify, redirect, render_template, request, session, url_for, send_file
from flask_cors import CORS
from PyPDF2 import PdfReader
import io

matplotlib.use("Agg")
import matplotlib.pyplot as plt

# ── Bank statement imports ─────────────────────────────────────────────────
import sys
try:
    from src.bank_parser import parse_file as parse_bank_file
    import src.bank_preprocess
    sys.modules['bank_preprocess'] = src.bank_preprocess
    from src.bank_preprocess import BankPreprocessPipeline
    from src.bank_explain import generate_shap_explanation as explain_bank_transaction
except ImportError:
    parse_bank_file = None
    BankPreprocessPipeline = None
    explain_bank_transaction = None

# ── Try joblib (preferred), fall back to pickle ────────────────────────────
try:
    import joblib
except ImportError:
    joblib = None

try:
    import shap
except ImportError:
    shap = None

is_production = "RENDER" in os.environ or os.environ.get("ENV") == "production"

# Configure CORS allowed origins: local dev plus production FRONTEND_URL env var
frontend_origins = [
    "http://localhost:5173", 
    "http://127.0.0.1:5173"
]
frontend_url = os.environ.get("FRONTEND_URL")
if frontend_url:
    frontend_origins.append(frontend_url.rstrip("/"))

# ── Flask app setup ────────────────────────────────────────────────────────
app = Flask(__name__)
CORS(
    app,
    origins=frontend_origins,
    supports_credentials=True,
    expose_headers=["Content-Disposition"]
)

# Secret Key validation
secret_key = os.environ.get("SECRET_KEY")
if not secret_key:
    if is_production:
        raise RuntimeError("CRITICAL CONFIGURATION ERROR: SECRET_KEY environment variable must be defined in production!")
    else:
        app.secret_key = "change-this-in-development"
else:
    app.secret_key = secret_key

# Session cookie configurations for secure storage and cross-origin persistence
if is_production:
    app.config.update(
        SESSION_COOKIE_SECURE=True,
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="None",
    )
else:
    app.config.update(
        SESSION_COOKIE_SECURE=False,
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
    )
app.config["MAX_CONTENT_LENGTH"] = 5 * 1024 * 1024  # 5 MB

# ── Paths ──────────────────────────────────────────────────────────────────
BASE_DIR = Path(__file__).parent
SHAP_DIR = BASE_DIR / "static" / "shap"
MODEL_CANDIDATES = [
    BASE_DIR / "fraud_detection_model_latest.pkl",
    BASE_DIR / "fraud_model.pkl",
    BASE_DIR.parent / "fraud_detection_model_latest.pkl",
    BASE_DIR.parent / "fraud_model.pkl",
]

# Expected feature columns (standard Kaggle Credit Card Fraud dataset)
FEATURE_COLS = ["Time"] + [f"V{i}" for i in range(1, 29)] + ["Amount"]


# ══════════════════════════════════════════════════════════════════════════════
# ML Model
# ══════════════════════════════════════════════════════════════════════════════

_model = None
_model_path = None


def load_model():
    """Load the trained fraud detection model from the best available model file."""
    global _model, _model_path

    model_path = next((p for p in MODEL_CANDIDATES if p.exists()), None)
    if model_path is None:
        app.logger.warning(
            "No model file found (looked for fraud_detection_model_latest.pkl / fraud_model.pkl) "
            "— predictions will use a heuristic fallback."
        )
        return None

    try:
        _model = joblib.load(model_path) if joblib is not None else pickle.loads(model_path.read_bytes())
        _model_path = model_path
        app.logger.info("Model loaded from %s", model_path)
    except Exception as exc:
        app.logger.error("Failed to load model: %s", exc)
    return _model


def predict_single(features: list) -> dict:
    """
    Run fraud prediction on a 30-element feature list.

    Returns:
        {
            "label":      "FRAUD" | "LEGITIMATE",
            "confidence": float (percentage, e.g. 94.3),
            "is_fraud":   bool,
            "mock":       bool   (True when no model file is present)
        }
    """
    if _model is not None:
        arr = np.array(features, dtype=float).reshape(1, -1)
        raw = int(_model.predict(arr)[0])
        try:
            proba = float(np.max(_model.predict_proba(arr)[0]))
        except AttributeError:
            proba = 0.95
        label = "FRAUD" if raw == 1 else "LEGITIMATE"
        return {"label": label, "confidence": round(proba * 100, 2), "is_fraud": raw == 1, "mock": False}

    # ── Heuristic fallback (no model present) ─────────────────────────────
    # Flags as fraud if Amount is unusually large or Time is very short.
    # Replace this with your trained model for production use.
    amount = float(features[-1]) if features else 0.0
    time_v = float(features[0]) if features else 0.0
    fraud = amount > 1000.0 or time_v < 60.0
    return {
        "label": "FRAUD" if fraud else "LEGITIMATE",
        "confidence": 87.5 if fraud else 92.3,
        "is_fraud": fraud,
        "mock": True,
    }


# ══════════════════════════════════════════════════════════════════════════════
# Database helpers
# ══════════════════════════════════════════════════════════════════════════════

from dotenv import load_dotenv
load_dotenv()

import psycopg2
import psycopg2.extras

DATABASE_URL = (
    os.environ.get("DATABASE_URL") 
    or os.environ.get("SUPABASE_DATABASE_URL")
)
if DATABASE_URL:
    DATABASE_URL = DATABASE_URL.strip()
else:
    raise RuntimeError(
        "DATABASE_URL or SUPABASE_DATABASE_URL environment variable is missing. "
        "Please configure your environment variables in a .env file."
    )

class PostgresConnectionWrapper:
    def __init__(self, conn):
        self.conn = conn

    def execute(self, sql, params=None):
        cur = self.conn.cursor()
        cur.execute(sql, params)
        return cur

    def commit(self):
        self.conn.commit()

    def rollback(self):
        self.conn.rollback()

    def close(self):
        self.conn.close()


@contextmanager
def get_db():
    """Context manager that yields a PostgreSQL connection wrapper and commits on success."""
    if not DATABASE_URL:
        raise RuntimeError("DATABASE_URL or SUPABASE_DATABASE_URL must be set before connecting to the database.")

    raw_conn = psycopg2.connect(DATABASE_URL, cursor_factory=psycopg2.extras.DictCursor)
    conn = PostgresConnectionWrapper(raw_conn)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def hash_password(password: str) -> str:
    import hashlib
    return hashlib.sha256(password.encode("utf-8")).hexdigest()


def init_db():
    """Create tables if they do not already exist in PostgreSQL."""
    with get_db() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id          SERIAL PRIMARY KEY,
                email       TEXT UNIQUE NOT NULL,
                first_name  TEXT NOT NULL DEFAULT '',
                last_name   TEXT NOT NULL DEFAULT '',
                full_name   TEXT NOT NULL DEFAULT '',
                password    TEXT NOT NULL,
                created_at  TEXT NOT NULL
            )
            """
        )
        
        # Seed default user if not exists
        default_email = "anumula.lakshmansai@gmail.com"
        row = conn.execute("SELECT id FROM users WHERE email = %s", (default_email,)).fetchone()
        if not row:
            hashed = hash_password("Lakshman12@")
            conn.execute(
                """
                INSERT INTO users (email, first_name, last_name, full_name, password, created_at)
                VALUES (%s, %s, %s, %s, %s, %s)
                """,
                (default_email, "Lakshman", "Sai", "Lakshman Sai", hashed, datetime.utcnow().isoformat())
            )

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS transactions (
                id          SERIAL PRIMARY KEY,
                amount      DOUBLE PRECISION NOT NULL DEFAULT 0,
                time        DOUBLE PRECISION NOT NULL DEFAULT 0,
                prediction  TEXT    NOT NULL DEFAULT 'UNKNOWN',
                confidence  DOUBLE PRECISION          DEFAULT 0,
                source      TEXT             DEFAULT 'manual',
                date        TEXT    NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS bank_transactions (
                id                      SERIAL PRIMARY KEY,
                user_email              TEXT NOT NULL,
                date                    TEXT NOT NULL,
                description             TEXT NOT NULL DEFAULT '',
                debit                   DOUBLE PRECISION DEFAULT 0.0,
                credit                  DOUBLE PRECISION DEFAULT 0.0,
                balance                 DOUBLE PRECISION DEFAULT 0.0,
                reference_number        TEXT DEFAULT '',
                transaction_type        TEXT DEFAULT '',
                bank_name               TEXT DEFAULT '',
                prediction              TEXT NOT NULL DEFAULT 'UNKNOWN',
                confidence              DOUBLE PRECISION DEFAULT 0.0,
                probability_fraud       DOUBLE PRECISION DEFAULT 0.0,
                source                  TEXT DEFAULT 'upload',
                created_at              TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS settings (
                id               SERIAL PRIMARY KEY,
                theme            TEXT    NOT NULL DEFAULT 'dark',
                alerts_enabled   INTEGER NOT NULL DEFAULT 1,
                fraud_threshold  DOUBLE PRECISION NOT NULL DEFAULT 0.50
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS support_requests (
                id       SERIAL PRIMARY KEY,
                name     TEXT NOT NULL,
                email    TEXT NOT NULL,
                message  TEXT NOT NULL,
                date     TEXT NOT NULL
            )
            """
        )

        has_settings = conn.execute("SELECT COUNT(*) FROM settings").fetchone()[0]
        if has_settings == 0:
            conn.execute(
                """
                INSERT INTO settings (theme, alerts_enabled, fraud_threshold)
                VALUES ('dark', 1, 0.50)
                """
            )

def save_bank_transaction(*, user_email: str, date: str, description: str,
                          debit: float, credit: float, balance: float,
                          reference_number: str, transaction_type: str,
                          bank_name: str, prediction: str, confidence: float,
                          probability_fraud: float, source: str = "upload"):
    """Insert a bank statement transaction record into the database."""
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO bank_transactions (
                user_email, date, description, debit, credit, balance,
                reference_number, transaction_type, bank_name, prediction,
                confidence, probability_fraud, source, created_at
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (
                user_email, date, description, debit, credit, balance,
                reference_number, transaction_type, bank_name, prediction,
                confidence, probability_fraud, source, datetime.utcnow().isoformat()
            ),
        )


def save_transaction(*, amount: float, time_val: float, prediction: str,
                     confidence: float, source: str = "manual"):
    """Insert a transaction record into the database."""
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO transactions (amount, time, prediction, confidence, source, date)
            VALUES (%s, %s, %s, %s, %s, %s)
            """,
            (amount, time_val, prediction, confidence, source, datetime.utcnow().isoformat()),
        )


def parse_features_payload(data: dict) -> tuple[list | None, list]:
    """Return parsed feature list and missing field names."""
    missing = [k for k in FEATURE_COLS if k not in data]
    if missing:
        return None, missing
    try:
        return [float(data[k]) for k in FEATURE_COLS], []
    except (ValueError, TypeError):
        return None, []


def get_settings_row() -> dict:
    """Load current settings from PostgreSQL."""
    with get_db() as conn:
        row = conn.execute(
            """
            SELECT id, theme, alerts_enabled, fraud_threshold
            FROM settings
            ORDER BY id ASC
            LIMIT 1
            """
        ).fetchone()
    return {
        "id": row["id"],
        "theme": row["theme"],
        "alerts_enabled": bool(row["alerts_enabled"]),
        "fraud_threshold": float(row["fraud_threshold"]),
    }


def login_required(view_func):
    """Decorator that redirects anonymous users to the login page or returns 401 JSON for APIs."""
    @wraps(view_func)
    def wrapped(*args, **kwargs):
        if "user" not in session:
            if request.path.startswith("/api"):
                return jsonify({"error": "Authentication required. Please login.", "code": 401}), 401
            return redirect(url_for("login"))
        return view_func(*args, **kwargs)
    return wrapped


def parse_uploaded_dataframe(uploaded) -> tuple[pd.DataFrame | None, str | None]:
    """Parse CSV/XLSX/JSON/PDF into a DataFrame shaped for model input."""
    filename = (uploaded.filename or "").lower()

    try:
        uploaded.stream.seek(0)
        if filename.endswith(".csv"):
            frame = pd.read_csv(uploaded.stream)
        elif filename.endswith(".xlsx"):
            frame = pd.read_excel(uploaded.stream)
        elif filename.endswith(".json"):
            raw = uploaded.read()
            payload = json.loads(raw.decode("utf-8"))
            if isinstance(payload, list):
                frame = pd.DataFrame(payload)
            elif isinstance(payload, dict):
                if all(key in payload for key in FEATURE_COLS):
                    frame = pd.DataFrame([payload])
                elif "transactions" in payload and isinstance(payload["transactions"], list):
                    frame = pd.DataFrame(payload["transactions"])
                else:
                    return None, "JSON must contain a list of rows or a transaction object with model features."
            else:
                return None, "Unsupported JSON structure."
        elif filename.endswith(".pdf"):
            reader = PdfReader(uploaded.stream)
            extracted = "\n".join((page.extract_text() or "") for page in reader.pages)
            numbers = [float(x) for x in re.findall(r"[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?", extracted)]
            if len(numbers) < len(FEATURE_COLS):
                return None, "PDF does not contain enough numeric values. Provide at least 30 values per transaction."

            rows = []
            for i in range(0, len(numbers), len(FEATURE_COLS)):
                chunk = numbers[i:i + len(FEATURE_COLS)]
                if len(chunk) == len(FEATURE_COLS):
                    rows.append(chunk)
            if not rows:
                return None, "PDF data could not be mapped to model features."
            frame = pd.DataFrame(rows, columns=FEATURE_COLS)
        else:
            return None, "Unsupported file format. Allowed: .csv, .xlsx, .json, .pdf"
    except Exception as exc:
        return None, f"Failed to parse file: {exc}"

    if all(col in frame.columns for col in FEATURE_COLS):
        cleaned = frame[FEATURE_COLS].copy()
    elif frame.shape[1] == len(FEATURE_COLS):
        cleaned = frame.copy()
        cleaned.columns = FEATURE_COLS
    else:
        return None, "File structure mismatch. Expected model columns Time, V1..V28, Amount or exactly 30 columns."

    cleaned = cleaned.apply(pd.to_numeric, errors="coerce").dropna(axis=0, how="any")
    if cleaned.empty:
        return None, "No valid transaction rows after validation."

    return cleaned, None


# ══════════════════════════════════════════════════════════════════════════════
# Page routes
# ══════════════════════════════════════════════════════════════════════════════

@app.route("/")
def index():
    return jsonify({"status": "healthy", "service": "SecureSwipe API"})


@app.route("/dashboard")
@login_required
def dashboard():
    return render_template("index.html")


@app.route("/upload")
@login_required
def upload():
    return render_template("upload.html")


@app.route("/manual")
@login_required
def manual():
    return render_template("manual.html")


@app.route("/result")
def result():
    return render_template("result.html")


@app.route("/history")
@login_required
def history():
    return render_template("history.html")


@app.route("/shap")
def shap_page():
    return render_template("shap.html")


@app.route("/settings", methods=["GET"])
def settings_page_or_api():
    # Return JSON when explicitly requested, otherwise render the settings page.
    wants_json = request.args.get("format") == "json" or request.headers.get("X-Requested-With") == "XMLHttpRequest"
    if wants_json:
        return jsonify({"status": "success", "settings": get_settings_row()})
    return render_template("settings.html")


@app.route("/support", methods=["GET"])
def support_page():
    return render_template("support.html")


@app.route("/getstarted")
def getstarted():
    return render_template("getstarted.html")


@app.route("/processing")
def processing():
    return render_template("processing.html")


@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "GET":
        return render_template("login.html")

    data = request.get_json(silent=True) or request.form.to_dict()
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", "")).strip()

    if not email or not password:
        return jsonify({"error": "email and password are required."}), 400

    hashed = hash_password(password)
    with get_db() as conn:
        user_row = conn.execute("SELECT password FROM users WHERE email = %s", (email,)).fetchone()
        if not user_row or user_row["password"] != hashed:
            return jsonify({"error": "Invalid email or password."}), 401

    session["user"] = email
    return jsonify({"status": "success", "message": "Login successful.", "redirect": "/dashboard"})


@app.route("/api/logout")
@app.route("/logout")
def logout():
    session.clear()
    return redirect(url_for("login"))


@app.route("/create-account")
def create_account():
    return render_template("create-account.html")


# ══════════════════════════════════════════════════════════════════════════════
# API – File Upload  →  POST /api/upload
# ══════════════════════════════════════════════════════════════════════════════

@app.route("/api/upload", methods=["POST"])
@login_required
def api_upload():
    """
    Accepts a multipart CSV file, runs per-row fraud prediction, persists results.

    Request:
        Content-Type: multipart/form-data
        Field name  : "file"

    Success response (200):
        {
            "status": "success",
            "total_transactions": 284807,
            "fraud_count": 492,
            "legitimate_count": 284315,
            "fraud_rate": 0.17,
            "results": [
                {"amount": 149.62, "time": 0.0, "prediction": "LEGITIMATE", "confidence": 92.3},
                ...
            ]
        }
    """
    if request.content_length and request.content_length > app.config["MAX_CONTENT_LENGTH"]:
        return jsonify({"error": "File too large. Maximum allowed size is 5MB."}), 413

    if "file" not in request.files:
        return jsonify({"error": "No file field in request. Use field name 'file'."}), 400

    uploaded = request.files["file"]
    if not uploaded.filename:
        return jsonify({"error": "No file selected."}), 400

    allowed = (".csv", ".xlsx", ".json", ".pdf")
    lower_name = uploaded.filename.lower()
    if not lower_name.endswith(allowed):
        return jsonify({"error": "Unsupported file format. Allowed: .csv, .xlsx, .json, .pdf"}), 415

    df, parse_error = parse_uploaded_dataframe(uploaded)
    if parse_error:
        return jsonify({"error": parse_error}), 422
    if df is None:
        return jsonify({"error": "Parsed file is empty or invalid."}), 422

    results = []
    fraud_count = 0
    from datetime import datetime

    with get_db() as conn:
        for _, row in df[FEATURE_COLS].iterrows():
            features = [float(v) for v in row]
            pred = predict_single(features)
            amt = float(row["Amount"])
            t = float(row["Time"])
            if pred["is_fraud"]:
                fraud_count += 1
            
            conn.execute(
                """
                INSERT INTO transactions (amount, time, prediction, confidence, source, date)
                VALUES (%s, %s, %s, %s, %s, %s)
                """,
                (amt, t, pred["label"], pred["confidence"], "upload", datetime.utcnow().isoformat()),
            )
            results.append({
                "amount": round(amt, 2),
                "time": round(t, 2),
                "prediction": pred["label"],
                "confidence": pred["confidence"],
            })

    total = len(results)
    return jsonify({
        "status": "success",
        "total_transactions": total,
        "fraud_count": fraud_count,
        "legitimate_count": total - fraud_count,
        "fraud_rate": round((fraud_count / total) * 100, 2) if total else 0.0,
        "results": results,
    })


@app.route("/api/parse_transaction_file", methods=["POST"])
@login_required
def api_parse_transaction_file():
    """
    Accepts a multipart file (CSV, XLSX, JSON, PDF), parses it,
    and returns all parsed transaction rows of features.
    """
    if "file" not in request.files:
        return jsonify({"error": "No file field in request."}), 400

    uploaded = request.files["file"]
    if not uploaded.filename:
        return jsonify({"error": "No file selected."}), 400

    allowed = (".csv", ".xlsx", ".json", ".pdf")
    lower_name = uploaded.filename.lower()
    if not lower_name.endswith(allowed):
        return jsonify({"error": "Unsupported file format. Allowed: .csv, .xlsx, .json, .pdf"}), 415

    df, parse_error = parse_uploaded_dataframe(uploaded)
    if parse_error:
        return jsonify({"error": parse_error}), 422
    if df is None or df.empty:
        return jsonify({"error": "Parsed file is empty or invalid."}), 422

    # Get all rows as a list of dictionaries
    all_rows = df.to_dict(orient="records")
    response_data = [{k: str(v) for k, v in row.items()} for row in all_rows]
    return jsonify({
        "status": "success",
        "transactions": response_data
    })


# ══════════════════════════════════════════════════════════════════════════════
# API – Manual Prediction  →  POST /api/predict
# ══════════════════════════════════════════════════════════════════════════════

@app.route("/api/predict", methods=["POST"])
@login_required
def api_predict():
    """
    Accepts transaction features as JSON and returns a fraud prediction.

    Request body (JSON):
        {
            "Time": 0,
            "V1": -1.3598071, ..., "V28": -0.02103,
            "Amount": 149.62
        }

    Success response (200):
        {
            "status": "success",
            "prediction": "LEGITIMATE",
            "confidence": 92.3,
            "amount": 149.62,
            "time": 0.0,
            "is_fraud": false
        }
    """
    data = request.get_json(silent=True) or request.form.to_dict()
    if not data:
        return jsonify({"error": "Request body is empty."}), 400

    missing = [k for k in FEATURE_COLS if k not in data]
    if missing:
        return jsonify({"error": "Missing required fields.", "missing": missing}), 422

    try:
        features = [float(data[k]) for k in FEATURE_COLS]
    except (ValueError, TypeError) as exc:
        return jsonify({"error": f"Invalid numeric value: {exc}"}), 422

    pred = predict_single(features)
    amt = float(data["Amount"])
    t = float(data["Time"])
    save_transaction(amount=amt, time_val=t, prediction=pred["label"],
                     confidence=pred["confidence"], source="manual")

    return jsonify({
        "status": "success",
        "prediction": pred["label"],
        "confidence": pred["confidence"],
        "amount": round(amt, 2),
        "time": round(t, 2),
        "is_fraud": pred["is_fraud"],
    })


# ══════════════════════════════════════════════════════════════════════════════
# API – SHAP Explainability  →  POST /shap_values
# ══════════════════════════════════════════════════════════════════════════════

@app.route("/shap_values", methods=["POST"])
@app.route("/api/shap_values", methods=["POST"])
def api_shap_values():
    """
    Accepts transaction features and returns SHAP explainability data.

    Request body (JSON):
        {"Time": ..., "V1": ..., ... "V28": ..., "Amount": ...}

    Success response (200):
        {
            "status": "success",
            "prediction": "FRAUD",
            "confidence": 98.12,
            "summary_plot": "/static/shap/summary_....png",
            "force_plot": "/static/shap/force_....png",
            "feature_importance": [ ... ]
        }
    """
    if shap is None:
        return jsonify({"error": "SHAP is not installed. Install dependencies from requirements.txt."}), 503

    if _model is None:
        return jsonify({"error": "Model not loaded. Place fraud_model.pkl in the project root."}), 503

    data = request.get_json(silent=True) or request.form.to_dict()
    if not data:
        return jsonify({"error": "Request body is empty."}), 400

    features, missing = parse_features_payload(data)
    if missing:
        return jsonify({"error": "Missing required fields.", "missing": missing}), 422
    if features is None:
        return jsonify({"error": "Invalid numeric value in request body."}), 422

    feature_frame = pd.DataFrame([features], columns=FEATURE_COLS)
    background_df = pd.DataFrame(np.zeros((10, len(FEATURE_COLS))), columns=FEATURE_COLS)

    try:
        # Predict probability of fraud (class 1) to get continuous, non-zero attributions
        def predict_probability(x):
            return _model.predict_proba(x)[:, 1]

        explainer = shap.Explainer(predict_probability, background_df)
        shap_values = explainer(feature_frame)
        shap_matrix = np.array(getattr(shap_values, "values", shap_values))
        vals = shap_matrix.reshape(-1, len(FEATURE_COLS))[0]
    except Exception as exc:
        # Fallback background baseline using predict and single row frame
        try:
            explainer = shap.Explainer(_model.predict, feature_frame)
            shap_values = explainer(feature_frame)
            shap_matrix = np.array(getattr(shap_values, "values", shap_values))
            vals = shap_matrix.reshape(-1, len(FEATURE_COLS))[0]
        except Exception as e2:
            return jsonify({"error": f"Failed to compute SHAP values: {exc} | Fallback failed: {e2}"}), 500

    # Build ranked feature importance payload.
    ranking = np.argsort(np.abs(vals))[::-1]
    feature_importance = [
        {
            "feature": FEATURE_COLS[idx],
            "feature_value": round(float(features[idx]), 6),
            "shap_value": round(float(vals[idx]), 6),
            "abs_shap": round(float(abs(vals[idx])), 6),
        }
        for idx in ranking
    ]

    SHAP_DIR.mkdir(parents=True, exist_ok=True)
    stamp = datetime.utcnow().strftime("%Y%m%d_%H%M%S_%f")
    summary_name = f"summary_{stamp}.png"
    force_name = f"force_{stamp}.png"
    summary_path = SHAP_DIR / summary_name
    force_path = SHAP_DIR / force_name

    # Generate summary plot image.
    try:
        plt.figure(figsize=(11, 4.5))
        shap.summary_plot(shap_matrix, feature_frame, show=False, plot_type="bar")
        plt.tight_layout()
        plt.savefig(summary_path, dpi=160, bbox_inches="tight")
        plt.close()
    except Exception as exc:
        return jsonify({"error": f"Failed to generate SHAP summary plot: {exc}"}), 500

    # Optional force/waterfall-like plot image.
    force_rel = None
    try:
        plt.figure(figsize=(11, 4.5))
        shap.plots.waterfall(shap_values[0], max_display=12, show=False)
        plt.tight_layout()
        plt.savefig(force_path, dpi=160, bbox_inches="tight")
        plt.close()
        force_rel = f"/static/shap/{force_name}"
    except Exception:
        plt.close()

    prediction = predict_single(features)
    explanation = (
        f"Top driver is {feature_importance[0]['feature']} with SHAP value "
        f"{feature_importance[0]['shap_value']}"
        if feature_importance
        else "No feature importance available."
    )

    return jsonify({
        "status": "success",
        "prediction": prediction["label"],
        "confidence": prediction["confidence"],
        "summary_plot": f"/static/shap/{summary_name}",
        "force_plot": force_rel,
        "feature_importance": feature_importance,
        "explanation": explanation,
    })


@app.route("/api/shap/report", methods=["POST"])
@login_required
def api_shap_report():
    """
    Generates a PDF report for a SHAP explanation, including the generated plots.
    """
    data = request.get_json(silent=True) or {}
    if not data:
        return jsonify({"error": "Request body is empty."}), 400

    summary_plot_url = data.get("summary_plot")
    force_plot_url = data.get("force_plot")
    prediction = data.get("prediction", "UNKNOWN")
    confidence = data.get("confidence", 0.0)
    features = data.get("features", {})

    if not summary_plot_url:
        return jsonify({"error": "Missing summary_plot url."}), 400

    # Extract filenames from URLs
    summary_filename = Path(summary_plot_url).name
    force_filename = Path(force_plot_url).name if force_plot_url else None

    # Load images
    summary_img_path = SHAP_DIR / summary_filename
    force_img_path = SHAP_DIR / force_filename if force_filename else None

    import io
    import matplotlib.pyplot as plt
    from matplotlib.backends.backend_pdf import PdfPages
    from datetime import datetime

    pdf_buf = io.BytesIO()

    try:
        with PdfPages(pdf_buf) as pdf:
            # Create a 8.5x11 inches page
            fig = plt.figure(figsize=(8.5, 11))
            
            # 1. Header Banner (Deep Blue background)
            ax_banner = fig.add_axes([0, 0.9, 1, 0.1])
            ax_banner.axis('off')
            ax_banner.fill_between([0, 1], [0, 0], [1, 1], color='#081225')
            ax_banner.text(0.05, 0.5, "SECURESWIPE - TRANSACTION SHAP REPORT", color='#ffffff', fontsize=16, fontweight='bold', va='center')
            ax_banner.text(0.95, 0.5, datetime.utcnow().strftime("%Y-%m-%d"), color='#00f0ff', fontsize=10, ha='right', va='center')

            # 2. Transaction Summary Details
            ax_details = fig.add_axes([0.05, 0.72, 0.9, 0.15])
            ax_details.axis('off')
            ax_details.text(0, 0.8, "TRANSACTION SUMMARY", color='#081225', fontsize=12, fontweight='bold')
            ax_details.text(0, 0.5, f"Prediction: {prediction}", color='#ff6b6b' if prediction == "FRAUD" else '#00a86b', fontsize=11, fontweight='bold')
            ax_details.text(0, 0.3, f"Confidence: {confidence:.2f}%", color='#081225', fontsize=10)
            ax_details.text(0.4, 0.5, f"Amount: ${float(features.get('Amount', 0)):.2f}", color='#081225', fontsize=10)
            ax_details.text(0.4, 0.3, f"Time: {float(features.get('Time', 0)):.1f}s", color='#081225', fontsize=10)
            
            # Bottom boundary line
            ax_details.plot([0, 1], [0.1, 0.1], color='#e0e0e0', transform=ax_details.transAxes, lw=1)

            # 3. Waterfall Explanation Plot (if exists)
            y_offset = 0.42
            if force_img_path and force_img_path.exists():
                try:
                    img_waterfall = plt.imread(str(force_img_path))
                    ax_waterfall = fig.add_axes([0.05, 0.45, 0.9, 0.23])
                    ax_waterfall.axis('off')
                    ax_waterfall.imshow(img_waterfall)
                    ax_waterfall.text(0, 1.05, "Waterfall Explanation (Feature Impact on Prediction)", color='#081225', fontsize=11, fontweight='bold', transform=ax_waterfall.transAxes)
                except Exception as e:
                    print("Error loading waterfall image:", e)
                    y_offset = 0.55
            else:
                y_offset = 0.65

            # 4. Feature Summary Bar Plot
            if summary_img_path.exists():
                try:
                    img_summary = plt.imread(str(summary_img_path))
                    ax_summary = fig.add_axes([0.05, y_offset - 0.25, 0.9, 0.23])
                    ax_summary.axis('off')
                    ax_summary.imshow(img_summary)
                    ax_summary.text(0, 1.05, "Feature Summary (Top Driver Analysis)", color='#081225', fontsize=11, fontweight='bold', transform=ax_summary.transAxes)
                except Exception as e:
                    print("Error loading summary image:", e)

            # Footer
            ax_footer = fig.add_axes([0, 0, 1, 0.05])
            ax_footer.axis('off')
            ax_footer.text(0.5, 0.4, "CONFIDENTIAL - SECURESWIPE FRAUD AUDIT INTELLIGENCE SYSTEM", color='#999999', fontsize=8, ha='center')

            pdf.savefig(fig)
            plt.close(fig)

        pdf_buf.seek(0)
        return send_file(
            pdf_buf,
            as_attachment=True,
            download_name=f"transaction_shap_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}.pdf",
            mimetype="application/pdf"
        )
    except Exception as exc:
        return jsonify({"error": f"Failed to generate SHAP PDF report: {exc}"}), 500


@app.route("/api/download_sample_excel", methods=["GET"])
@login_required
def api_download_sample_excel():
    """
    Returns the Test file.xlsx sample file for credit card data upload testing.
    """
    sample_path = Path(__file__).parent.parent / "Test file.xlsx"
    if not sample_path.exists():
        return jsonify({"error": "Sample file not found."}), 404
        
    return send_file(
        sample_path,
        as_attachment=True,
        download_name="sample_credit_card_data.xlsx",
        mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )


# ══════════════════════════════════════════════════════════════════════════════
# API – Settings  →  POST /settings/update
# ══════════════════════════════════════════════════════════════════════════════

@app.route("/settings/update", methods=["POST"])
@app.route("/api/settings/update", methods=["POST"])
def api_update_settings():
    """
    Updates persisted user preferences in SQLite.

    Request body (JSON):
        {
            "theme": "dark",
            "alerts_enabled": true,
            "fraud_threshold": 0.65
        }
    """
    data = request.get_json(silent=True) or request.form.to_dict()
    if not data:
        return jsonify({"error": "Request body is empty."}), 400

    theme = str(data.get("theme", "dark")).strip().lower()
    if theme not in {"dark", "light"}:
        return jsonify({"error": "theme must be either 'dark' or 'light'."}), 422

    alerts_raw = data.get("alerts_enabled", True)
    if isinstance(alerts_raw, str):
        alerts_enabled = alerts_raw.strip().lower() in {"true", "1", "yes", "on"}
    else:
        alerts_enabled = bool(alerts_raw)

    try:
        fraud_threshold = float(data.get("fraud_threshold", 0.5))
    except (TypeError, ValueError):
        return jsonify({"error": "fraud_threshold must be a number between 0 and 1."}), 422

    if fraud_threshold < 0 or fraud_threshold > 1:
        return jsonify({"error": "fraud_threshold must be in range 0..1."}), 422

    with get_db() as conn:
        row = conn.execute("SELECT id FROM settings ORDER BY id ASC LIMIT 1").fetchone()
        conn.execute(
            """
            UPDATE settings
            SET theme = %s, alerts_enabled = %s, fraud_threshold = %s
            WHERE id = %s
            """,
            (theme, int(alerts_enabled), fraud_threshold, row["id"]),
        )

    return jsonify({"status": "success", "settings": get_settings_row()})


# ══════════════════════════════════════════════════════════════════════════════
# API – Support  →  POST /support
# ══════════════════════════════════════════════════════════════════════════════

@app.route("/support", methods=["POST"])
@app.route("/api/support", methods=["POST"])
def api_support():
    """
    Accepts support request details and stores them in SQLite.

    Request body (JSON):
        {
            "name": "John Doe",
            "email": "john@example.com",
            "message": "I need help with fraud alerts"
        }
    """
    data = request.get_json(silent=True) or request.form.to_dict()
    if not data:
        return jsonify({"error": "Request body is empty."}), 400

    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip()
    message = str(data.get("message", "")).strip()

    if not name or not email or not message:
        return jsonify({"error": "name, email, and message are required."}), 422
    if "@" not in email:
        return jsonify({"error": "Invalid email format."}), 422

    created_at = datetime.utcnow().isoformat()
    with get_db() as conn:
        cursor = conn.execute(
            """
            INSERT INTO support_requests (name, email, message, date)
            VALUES (%s, %s, %s, %s)
            RETURNING id
            """,
            (name, email, message, created_at),
        )
        request_id = cursor.fetchone()[0]

    # Simulate outbound support email.
    app.logger.info("Support request #%s from %s <%s>: %s", request_id, name, email, message)

    return jsonify({
        "status": "success",
        "message": "Support request submitted successfully.",
        "request_id": request_id,
        "date": created_at,
    })


# ══════════════════════════════════════════════════════════════════════════════
# API – Transaction History  →  GET /api/history
# ══════════════════════════════════════════════════════════════════════════════

@app.route("/api/history", methods=["GET"])
@login_required
def api_history():
    """
    Returns paginated transaction history.

    Query params:
        limit  int  (default 50, max 200)
        page   int  (default 1)

    Success response (200):
        {
            "status": "success",
            "page": 1,
            "limit": 50,
            "total": 1240,
            "pages": 25,
            "transactions": [ ... ]
        }
    """
    try:
        limit = min(int(request.args.get("limit", 50)), 200)
        page = max(int(request.args.get("page", 1)), 1)
    except ValueError:
        return jsonify({"error": "limit and page must be integers."}), 400

    offset = (page - 1) * limit

    with get_db() as conn:
        total = conn.execute("SELECT COUNT(*) FROM transactions").fetchone()[0]
        rows = conn.execute(
            """
            SELECT id, amount, time, prediction, confidence, source, date
            FROM transactions
            ORDER BY id DESC
            LIMIT %s OFFSET %s
            """,
            (limit, offset),
        ).fetchall()

    transactions = [dict(row) for row in rows]
    return jsonify({
        "status": "success",
        "page": page,
        "limit": limit,
        "total": total,
        "pages": max((total + limit - 1) // limit, 1),
        "transactions": transactions,
    })


@app.route("/api/history/<int:transaction_id>", methods=["DELETE"])
@login_required
def api_delete_transaction(transaction_id):
    """
    DELETE /api/history/<id>
    Remove a single transaction record.

    Success response (200):
        {"status": "success", "deleted_id": 42}
    """
    with get_db() as conn:
        cursor = conn.execute("DELETE FROM transactions WHERE id = %s", (transaction_id,))
    if cursor.rowcount == 0:
        return jsonify({"error": "Transaction not found."}), 404
    return jsonify({"status": "success", "deleted_id": transaction_id})


# ══════════════════════════════════════════════════════════════════════════════
# API – Dashboard Stats  →  GET /api/stats
# ══════════════════════════════════════════════════════════════════════════════

@app.route("/api/stats", methods=["GET"])
@login_required
def api_stats():
    """
    Returns summary statistics for the dashboard.

    Success response (200):
        {
            "status": "success",
            "total_transactions": 1240,
            "fraud_detected": 47,
            "legitimate": 1193,
            "fraud_rate": 3.79,
            "avg_confidence": 91.4
        }
    """
    with get_db() as conn:
        total = conn.execute("SELECT COUNT(*) FROM transactions").fetchone()[0]
        fraud = conn.execute(
            "SELECT COUNT(*) FROM transactions WHERE prediction = 'FRAUD'"
        ).fetchone()[0]
        avg_conf_raw = conn.execute("SELECT AVG(confidence) FROM transactions").fetchone()[0]
        avg_conf = float(avg_conf_raw) if avg_conf_raw is not None else 0.0

    return jsonify({
        "status": "success",
        "total_transactions": total,
        "fraud_detected": fraud,
        "legitimate": total - fraud,
        "fraud_rate": round((fraud / total) * 100, 2) if total else 0.0,
        "avg_confidence": round(avg_conf or 0.0, 2),
    })
# ══════════════════════════════════════════════════════════════════════════════
# API – Auth stubs  (extend with a users table for production)
# ══════════════════════════════════════════════════════════════════════════════

@app.route("/api/register", methods=["POST"])
def api_register():
    data = request.get_json(silent=True) or {}
    name = str(data.get("fullName", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))

    if not name or not email or not password:
        return jsonify({"error": "fullName, email, and password are required."}), 400
    if len(password) < 8:
        return jsonify({"error": "Password must be at least 8 characters."}), 400

    parts = name.split(None, 1)
    first_name = parts[0] if parts else ""
    last_name = parts[1] if len(parts) > 1 else ""

    with get_db() as conn:
        existing = conn.execute("SELECT id FROM users WHERE email = %s", (email,)).fetchone()
        if existing:
            return jsonify({"error": "An account with this email already exists."}), 400
        
        hashed = hash_password(password)
        conn.execute(
            """
            INSERT INTO users (email, first_name, last_name, full_name, password, created_at)
            VALUES (%s, %s, %s, %s, %s, %s)
            """,
            (email, first_name, last_name, name, hashed, datetime.utcnow().isoformat())
        )

    return jsonify({"status": "success", "message": "Account created successfully.", "email": email})


@app.route("/api/register/rollback", methods=["POST"])
def api_register_rollback():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email", "")).strip().lower()
    if not email:
        return jsonify({"error": "email is required."}), 400

    with get_db() as conn:
        conn.execute("DELETE FROM users WHERE email = %s", (email,))
    return jsonify({"status": "success", "message": "Rollback successful.", "email": email})


@app.route("/api/login", methods=["POST"])
def api_login():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))

    if not email or not password:
        return jsonify({"error": "email and password are required."}), 400

    hashed = hash_password(password)
    with get_db() as conn:
        user_row = conn.execute("SELECT password FROM users WHERE email = %s", (email,)).fetchone()
        if not user_row or user_row["password"] != hashed:
            return jsonify({"error": "Invalid email or password."}), 401

    session["user"] = email
    return jsonify({"status": "success", "message": "Login successful.", "email": email, "redirect": "/dashboard"})


@app.route("/api/login/otp-session", methods=["POST"])
def api_login_otp_session():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email", "")).strip().lower()

    if not email:
        return jsonify({"error": "email is required."}), 400

    with get_db() as conn:
        user_row = conn.execute("SELECT id FROM users WHERE email = %s", (email,)).fetchone()
        if not user_row:
            return jsonify({"error": "No account found with this email. Please sign up first."}), 404

    session["user"] = email
    return jsonify({"status": "success", "message": "Login successful.", "email": email, "redirect": "/dashboard"})


@app.route("/api/auth/reset-password", methods=["POST"])
def api_reset_password():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email", "")).strip().lower()
    new_password = str(data.get("newPassword", ""))

    if not email or not new_password:
        return jsonify({"error": "email and newPassword are required."}), 400
    if len(new_password) < 8:
        return jsonify({"error": "Password must be at least 8 characters long."}), 400

    with get_db() as conn:
        # Check if user exists in public.users
        user_row = conn.execute("SELECT id FROM users WHERE email = %s", (email,)).fetchone()
        if not user_row:
            return jsonify({"error": "No account found with this email."}), 404

        # Update local public.users table
        hashed_local = hash_password(new_password)
        conn.execute(
            "UPDATE users SET password = %s WHERE email = %s",
            (hashed_local, email)
        )

    return jsonify({"status": "success", "message": "Password updated successfully."})


@app.route("/api/profile", methods=["GET"])
@login_required
def api_get_profile():
    email = session.get("user")
    with get_db() as conn:
        row = conn.execute(
            "SELECT email, first_name, last_name, full_name FROM users WHERE email = %s",
            (email,)
        ).fetchone()
        
    if not row:
        return jsonify({"error": "User profile not found."}), 404
        
    return jsonify({
        "status": "success",
        "profile": {
            "email": row["email"],
            "firstName": row["first_name"],
            "lastName": row["last_name"],
            "fullName": row["full_name"]
        }
    })


@app.route("/api/profile/update", methods=["POST"])
@login_required
def api_update_profile():
    email = session.get("user")
    data = request.get_json(silent=True) or {}
    first_name = str(data.get("firstName", "")).strip()
    last_name = str(data.get("lastName", "")).strip()
    new_password = str(data.get("password", ""))
    
    if not first_name:
        return jsonify({"error": "First name is required."}), 400

    full_name = f"{first_name} {last_name}".strip()

    with get_db() as conn:
        # Check if user exists
        user_row = conn.execute("SELECT id FROM users WHERE email = %s", (email,)).fetchone()
        if not user_row:
            return jsonify({"error": "User not found."}), 404
            
        if new_password:
            if len(new_password) < 8:
                return jsonify({"error": "Password must be at least 8 characters long."}), 400
            hashed_pw = hash_password(new_password)
            conn.execute(
                """
                UPDATE users
                SET first_name = %s, last_name = %s, full_name = %s, password = %s
                WHERE email = %s
                """,
                (first_name, last_name, full_name, hashed_pw, email)
            )
        else:
            conn.execute(
                """
                UPDATE users
                SET first_name = %s, last_name = %s, full_name = %s
                WHERE email = %s
                """,
                (first_name, last_name, full_name, email)
            )

    return jsonify({"status": "success", "message": "Profile updated successfully."})


@app.route("/api/auth/status", methods=["GET"])
def api_auth_status():
    """Returns current login state for frontend guard checks with secure diagnostic logging."""
    origin = request.headers.get("Origin")
    cookie_header = request.headers.get("Cookie")
    has_session_user = "user" in session
    user_email = session.get("user")
    
    # Safe debugging logs
    app.logger.info(
        "[DEBUG AUTH STATUS] Origin: %s | Has Session User: %s | Cookie Present: %s",
        origin,
        has_session_user,
        cookie_header is not None
    )
    if has_session_user and user_email:
        app.logger.info("[DEBUG AUTH STATUS] Logged in user email: %s", user_email)

    return jsonify({"logged_in": has_session_user, "user": user_email})


# ══════════════════════════════════════════════════════════════════════════════
# Error handlers
# ══════════════════════════════════════════════════════════════════════════════

@app.errorhandler(404)
def not_found(_exc):
    return jsonify({"error": "Endpoint not found.", "code": 404}), 404


@app.errorhandler(405)
def method_not_allowed(_exc):
    return jsonify({"error": "Method not allowed.", "code": 405}), 405


@app.errorhandler(500)
def internal_error(_exc):
    return jsonify({"error": "Internal server error.", "code": 500}), 500


@app.errorhandler(413)
def payload_too_large(_exc):
    return jsonify({"error": "File too large. Maximum allowed size is 5MB.", "code": 413}), 413


# ══════════════════════════════════════════════════════════════════════════════
# API – Bank Statement Endpoints
# ══════════════════════════════════════════════════════════════════════════════

@app.route("/api/bank/upload", methods=["POST"])
@login_required
def api_bank_upload():
    if "file" not in request.files:
        return jsonify({"error": "No file field in request."}), 400
    uploaded = request.files["file"]
    if not uploaded.filename:
        return jsonify({"error": "No file selected."}), 400
        
    temp_dir = BASE_DIR / "temp"
    temp_dir.mkdir(exist_ok=True)
    temp_path = temp_dir / uploaded.filename
    uploaded.save(str(temp_path))
    
    try:
        raw_txs = parse_bank_file(str(temp_path))
    except Exception as exc:
        if temp_path.exists():
            os.remove(temp_path)
        return jsonify({"error": f"Failed to parse statement: {exc}"}), 422
        
    if temp_path.exists():
        os.remove(temp_path)
        
    if not raw_txs:
        return jsonify({"error": "No valid transaction rows found in the statement."}), 422
        
    pipeline_path = BASE_DIR / "bank_statement_preprocessor.pkl"
    model_path = BASE_DIR / "bank_statement_fraud_model.pkl"
    if not pipeline_path.exists() or not model_path.exists():
        return jsonify({"error": "Bank statement model not trained yet."}), 503
        
    pipeline = joblib.load(pipeline_path)
    model = joblib.load(model_path)
    
    try:
        raw_txs.sort(key=lambda x: x['date'])
    except Exception:
        pass
        
    df_features = pipeline.extract_raw_features(raw_txs)
    
    results = []
    fraud_count = 0
    user_email = session.get("user", "guest@secureswipe.com")
    from datetime import datetime
    
    from src.bank_preprocess import FEATURE_COLS
    
    with get_db() as conn:
        for idx, row_feat in df_features.iterrows():
            feat_input = pd.DataFrame([row_feat[FEATURE_COLS]])
            prob = float(model.predict_proba(feat_input)[:, 1][0])
            is_fraud = prob > 0.5
            pred_label = "FRAUD" if is_fraud else "LEGITIMATE"
            
            if is_fraud:
                fraud_count += 1
                
            tx_orig = raw_txs[idx]
            
            conn.execute(
                """
                INSERT INTO bank_transactions (
                    user_email, date, description, debit, credit, balance,
                    reference_number, transaction_type, bank_name, prediction,
                    confidence, probability_fraud, source, created_at
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    user_email, tx_orig['date'], tx_orig['description'], tx_orig['debit'],
                    tx_orig['credit'], tx_orig['balance'], tx_orig['reference_number'],
                    tx_orig['transaction_type'], tx_orig['bank_name'], pred_label,
                    round(prob * 100, 2) if is_fraud else round((1 - prob) * 100, 2),
                    round(prob * 100, 2), "upload", datetime.utcnow().isoformat()
                )
            )
            
            results.append({
                "date": tx_orig['date'],
                "description": tx_orig['description'],
                "debit": tx_orig['debit'],
                "credit": tx_orig['credit'],
                "balance": tx_orig['balance'],
                "transaction_type": tx_orig['transaction_type'],
                "bank_name": tx_orig['bank_name'],
                "reference_number": tx_orig['reference_number'],
                "prediction": pred_label,
                "confidence": round(prob * 100, 2) if is_fraud else round((1 - prob) * 100, 2),
                "probability": round(prob * 100, 2)
            })
        
    total = len(results)
    return jsonify({
        "status": "success",
        "total_transactions": total,
        "fraud_count": fraud_count,
        "legitimate_count": total - fraud_count,
        "fraud_rate": round((fraud_count / total) * 100, 2) if total else 0.0,
        "results": results
    })


@app.route("/api/bank/predict", methods=["POST"])
@login_required
def api_bank_predict():
    data = request.get_json(silent=True) or request.form.to_dict()
    if not data:
        return jsonify({"error": "Request body is empty."}), 400
        
    date_val = str(data.get("Date", "")).strip()
    description = str(data.get("Description", "")).strip()
    debit = float(data.get("Debit", 0.0) or 0.0)
    credit = float(data.get("Credit", 0.0) or 0.0)
    balance = float(data.get("Balance", 0.0) or 0.0)
    ref_num = str(data.get("Transaction Reference Number", "")).strip()
    tx_type = str(data.get("Transaction Type", "OTHER")).strip().upper()
    bank_name = str(data.get("Bank Name", "Generic Bank")).strip()
    
    if not date_val or not description:
        return jsonify({"error": "Date and Description are required."}), 422
        
    user_email = session.get("user", "guest@secureswipe.com")
    
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT date, description, debit, credit, balance, reference_number, transaction_type, bank_name
            FROM bank_transactions
            WHERE user_email = %s
            ORDER BY date ASC, id ASC
            """,
            (user_email,)
        ).fetchall()
        
    history = [dict(row) for row in rows]
    curr_tx = {
        'date': date_val,
        'description': description,
        'debit': debit,
        'credit': credit,
        'balance': balance,
        'reference_number': ref_num,
        'transaction_type': tx_type,
        'bank_name': bank_name
    }
    history.append(curr_tx)
    
    pipeline_path = BASE_DIR / "bank_statement_preprocessor.pkl"
    model_path = BASE_DIR / "bank_statement_fraud_model.pkl"
    if not pipeline_path.exists() or not model_path.exists():
        return jsonify({"error": "Bank statement model not trained."}), 503
        
    pipeline = joblib.load(pipeline_path)
    model = joblib.load(model_path)
    
    df_raw_features = pipeline.extract_raw_features(history)
    curr_features = df_raw_features.iloc[-1:]
    
    from src.bank_preprocess import FEATURE_COLS
    feat_input = curr_features[FEATURE_COLS]
    
    prob = float(model.predict_proba(feat_input)[:, 1][0])
    is_fraud = prob > 0.5
    pred_label = "FRAUD" if is_fraud else "LEGITIMATE"
    confidence = round(prob * 100, 2) if is_fraud else round((1 - prob) * 100, 2)
    
    save_bank_transaction(
        user_email=user_email,
        date=date_val,
        description=description,
        debit=debit,
        credit=credit,
        balance=balance,
        reference_number=ref_num,
        transaction_type=tx_type,
        bank_name=bank_name,
        prediction=pred_label,
        confidence=confidence,
        probability_fraud=round(prob * 100, 2),
        source="manual"
    )
    
    explanation_data = explain_bank_transaction(feat_input)
    
    return jsonify({
        "status": "success",
        "prediction": pred_label,
        "confidence": confidence,
        "probability": round(prob * 100, 2),
        "is_fraud": is_fraud,
        "amount": max(debit, credit),
        "shap": explanation_data
    })


@app.route("/api/parse_bank_file", methods=["POST"])
@login_required
def api_parse_bank_file():
    """
    Accepts a multipart file (CSV, XLSX, JSON, PDF), parses it using
    the bank statement parser, and returns all parsed transaction rows.
    """
    if "file" not in request.files:
        return jsonify({"error": "No file field in request."}), 400

    uploaded = request.files["file"]
    if not uploaded.filename:
        return jsonify({"error": "No file selected."}), 400

    allowed = (".csv", ".xlsx", ".xls", ".json", ".pdf")
    lower_name = uploaded.filename.lower()
    if not lower_name.endswith(allowed):
        return jsonify({"error": "Unsupported file format. Allowed: .csv, .xlsx, .xls, .json, .pdf"}), 415

    temp_dir = BASE_DIR / "temp"
    temp_dir.mkdir(exist_ok=True)
    temp_path = temp_dir / uploaded.filename
    uploaded.save(str(temp_path))

    try:
        raw_txs = parse_bank_file(str(temp_path))
    except Exception as exc:
        if temp_path.exists():
            os.remove(temp_path)
        return jsonify({"error": f"Failed to parse statement: {exc}"}), 422
        
    if temp_path.exists():
        os.remove(temp_path)

    if not raw_txs:
        return jsonify({"error": "No valid transaction rows found in the statement."}), 422

    # Map keys to match frontend bank shape form fields
    formatted_txs = []
    for tx in raw_txs:
        # Format date to YYYY-MM-DD
        d_val = tx.get("date", "")
        if d_val and len(d_val) >= 10:
            d_val = d_val[:10]
        
        formatted_txs.append({
            "Date": d_val,
            "Description": tx.get("description", ""),
            "Debit": float(tx.get("debit", 0.0) or 0.0),
            "Credit": float(tx.get("credit", 0.0) or 0.0),
            "Balance": float(tx.get("balance", 0.0) or 0.0),
            "Transaction Reference Number": tx.get("reference_number", ""),
            "Transaction Type": tx.get("transaction_type", "OTHER"),
            "Bank Name": tx.get("bank_name", "Generic Bank")
        })

    return jsonify({
        "status": "success",
        "transactions": formatted_txs
    })


@app.route("/api/bank/shap/report", methods=["POST"])
@login_required
def api_bank_shap_report():
    """
    Generates a PDF report for a Bank SHAP explanation, including the generated plots.
    """
    data = request.get_json(silent=True) or {}
    if not data:
        return jsonify({"error": "Request body is empty."}), 400

    summary_plot_url = data.get("summary_plot")
    force_plot_url = data.get("force_plot")
    prediction = data.get("prediction", "UNKNOWN")
    probability = data.get("probability", 0.0)
    features = data.get("features", {})

    if not summary_plot_url:
        return jsonify({"error": "Missing summary_plot url."}), 400

    # Extract filenames from URLs
    summary_filename = Path(summary_plot_url).name
    force_filename = Path(force_plot_url).name if force_plot_url else None

    # Load images
    summary_img_path = SHAP_DIR / summary_filename
    force_img_path = SHAP_DIR / force_filename if force_filename else None

    import io
    import matplotlib.pyplot as plt
    from matplotlib.backends.backend_pdf import PdfPages
    from datetime import datetime

    pdf_buf = io.BytesIO()

    try:
        with PdfPages(pdf_buf) as pdf:
            fig = plt.figure(figsize=(8.5, 11))
            
            # 1. Header Banner (Deep Blue background)
            ax_banner = fig.add_axes([0, 0.9, 1, 0.1])
            ax_banner.axis('off')
            ax_banner.fill_between([0, 1], [0, 0], [1, 1], color='#081225')
            ax_banner.text(0.05, 0.5, "SECURESWIPE - BANK STATEMENT SHAP REPORT", color='#ffffff', fontsize=16, fontweight='bold', va='center')
            ax_banner.text(0.95, 0.5, datetime.utcnow().strftime("%Y-%m-%d"), color='#00f0ff', fontsize=10, ha='right', va='center')

            # 2. Transaction Summary Details
            ax_details = fig.add_axes([0.05, 0.70, 0.9, 0.17])
            ax_details.axis('off')
            ax_details.text(0, 0.85, "BANK TRANSACTION AUDIT DETAILS", color='#081225', fontsize=12, fontweight='bold')
            ax_details.text(0, 0.6, f"Prediction: {prediction}", color='#ff6b6b' if prediction == "FRAUD" else '#00a86b', fontsize=11, fontweight='bold')
            ax_details.text(0, 0.35, f"Probability: {probability:.2f}%", color='#081225', fontsize=10)
            ax_details.text(0, 0.1, f"Date: {features.get('Date', '')}", color='#081225', fontsize=10)
            
            ax_details.text(0.35, 0.6, f"Bank: {features.get('Bank Name', 'Generic Bank')}", color='#081225', fontsize=10)
            ax_details.text(0.35, 0.35, f"Type: {features.get('Transaction Type', 'OTHER')}", color='#081225', fontsize=10)
            ax_details.text(0.35, 0.1, f"Ref: {features.get('Transaction Reference Number', '-')}", color='#081225', fontsize=10)

            debit_val = float(features.get('Debit', 0.0) or 0.0)
            credit_val = float(features.get('Credit', 0.0) or 0.0)
            bal_val = float(features.get('Balance', 0.0) or 0.0)
            ax_details.text(0.7, 0.6, f"Debit: Rs. {debit_val:.2f}" if debit_val > 0 else "Debit: -", color='#081225', fontsize=10)
            ax_details.text(0.7, 0.35, f"Credit: Rs. {credit_val:.2f}" if credit_val > 0 else "Credit: -", color='#081225', fontsize=10)
            ax_details.text(0.7, 0.1, f"Balance: Rs. {bal_val:.2f}", color='#081225', fontsize=10)
            
            # Bottom boundary line
            ax_details.plot([0, 1], [0.02, 0.02], color='#e0e0e0', transform=ax_details.transAxes, lw=1)

            # 3. Waterfall Explanation Plot
            y_offset = 0.40
            if force_img_path and force_img_path.exists():
                try:
                    img_waterfall = plt.imread(str(force_img_path))
                    ax_waterfall = fig.add_axes([0.05, 0.43, 0.9, 0.23])
                    ax_waterfall.axis('off')
                    ax_waterfall.imshow(img_waterfall)
                    ax_waterfall.text(0, 1.05, "Waterfall Explanation (Feature Impact on Prediction)", color='#081225', fontsize=11, fontweight='bold', transform=ax_waterfall.transAxes)
                except Exception as e:
                    print("Error loading waterfall image:", e)
                    y_offset = 0.55
            else:
                y_offset = 0.65

            # 4. Feature Summary Bar Plot
            if summary_img_path.exists():
                try:
                    img_summary = plt.imread(str(summary_img_path))
                    ax_summary = fig.add_axes([0.05, y_offset - 0.25, 0.9, 0.23])
                    ax_summary.axis('off')
                    ax_summary.imshow(img_summary)
                    ax_summary.text(0, 1.05, "Feature Summary (Top Driver Analysis)", color='#081225', fontsize=11, fontweight='bold', transform=ax_summary.transAxes)
                except Exception as e:
                    print("Error loading summary image:", e)

            # Footer
            ax_footer = fig.add_axes([0, 0, 1, 0.05])
            ax_footer.axis('off')
            ax_footer.text(0.5, 0.4, "CONFIDENTIAL - SECURESWIPE BANK STATEMENT AUDIT SYSTEM", color='#999999', fontsize=8, ha='center')

            pdf.savefig(fig)
            plt.close(fig)

        pdf_buf.seek(0)
        return send_file(
            pdf_buf,
            as_attachment=True,
            download_name=f"bank_transaction_shap_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}.pdf",
            mimetype="application/pdf"
        )
    except Exception as exc:
        return jsonify({"error": f"Failed to generate Bank SHAP PDF report: {exc}"}), 500


@app.route("/api/bank/stats", methods=["GET"])
@login_required
def api_bank_stats():
    user_email = session.get("user", "guest@secureswipe.com")
    with get_db() as conn:
        total = conn.execute("SELECT COUNT(*) FROM bank_transactions WHERE user_email = %s", (user_email,)).fetchone()[0]
        fraud = conn.execute("SELECT COUNT(*) FROM bank_transactions WHERE user_email = %s AND prediction = 'FRAUD'", (user_email,)).fetchone()[0]
        avg_conf_raw = conn.execute("SELECT AVG(confidence) FROM bank_transactions WHERE user_email = %s", (user_email,)).fetchone()[0]
        avg_conf = float(avg_conf_raw) if avg_conf_raw is not None else 0.0
        
        rows = conn.execute(
            """
            SELECT id, date, bank_name, description, debit, credit, prediction, confidence, probability_fraud
            FROM bank_transactions
            WHERE user_email = %s
            ORDER BY date DESC, id DESC
            LIMIT 10
            """,
            (user_email,)
        ).fetchall()
        
    recent = []
    for r in rows:
        recent.append({
            "id": r["id"],
            "date": r["date"],
            "bank_name": r["bank_name"],
            "description": r["description"],
            "amount": max(r["debit"] or 0, r["credit"] or 0),
            "prediction": r["prediction"],
            "confidence": r["confidence"],
            "probability_fraud": r["probability_fraud"]
        })
        
    return jsonify({
        "status": "success",
        "total_transactions": total,
        "fraud_detected": fraud,
        "legitimate": total - fraud,
        "fraud_rate": round((fraud / total) * 100, 2) if total else 0.0,
        "avg_confidence": round(avg_conf, 2),
        "recent_transactions": recent
    })


@app.route("/api/bank/history", methods=["GET"])
@login_required
def api_bank_history():
    user_email = session.get("user", "guest@secureswipe.com")
    try:
        limit = min(int(request.args.get("limit", 50)), 200)
        page = max(int(request.args.get("page", 1)), 1)
    except ValueError:
        return jsonify({"error": "limit and page must be integers."}), 400
        
    offset = (page - 1) * limit
    with get_db() as conn:
        total = conn.execute("SELECT COUNT(*) FROM bank_transactions WHERE user_email = %s", (user_email,)).fetchone()[0]
        rows = conn.execute(
            """
            SELECT id, date, description, debit, credit, balance, reference_number, transaction_type, bank_name, prediction, confidence, probability_fraud, source, created_at
            FROM bank_transactions
            WHERE user_email = %s
            ORDER BY date DESC, id DESC
            LIMIT %s OFFSET %s
            """,
            (user_email, limit, offset)
        ).fetchall()
        
    transactions = [dict(row) for row in rows]
    return jsonify({
        "status": "success",
        "page": page,
        "limit": limit,
        "total": total,
        "pages": max((total + limit - 1) // limit, 1),
        "transactions": transactions
    })


@app.route("/api/bank/history/<int:transaction_id>", methods=["DELETE"])
@login_required
def api_bank_delete_transaction(transaction_id):
    user_email = session.get("user", "guest@secureswipe.com")
    with get_db() as conn:
        cursor = conn.execute("DELETE FROM bank_transactions WHERE id = %s AND user_email = %s", (transaction_id, user_email))
    if cursor.rowcount == 0:
        return jsonify({"error": "Transaction not found."}), 404
    return jsonify({"status": "success", "deleted_id": transaction_id})


def generate_pdf_report_helper(report_type, user_email, rows_dict):
    import matplotlib.pyplot as plt
    from matplotlib.backends.backend_pdf import PdfPages
    import io
    from datetime import datetime
    
    total = len(rows_dict)
    if report_type == 'bank':
        fraud_rows = [r for r in rows_dict if r.get("prediction") == "FRAUD"]
        columns = ['Date', 'Bank', 'Type', 'Debit', 'Credit', 'Confidence', 'Description']
    else:
        fraud_rows = [r for r in rows_dict if str(r.get("prediction")).upper() in ("FRAUD", "1", "ANOMALY")]
        columns = ['Date', 'Amount', 'Source', 'Prediction', 'Confidence']
        
    fraud_count = len(fraud_rows)
    fraud_rate = f"{round((fraud_count/total)*100, 2) if total else 0.0}%"
    
    # Build list of transactions to show in detail
    table_data = []
    for fr in fraud_rows:
        if report_type == 'bank':
            debit_val = fr.get('debit') or 0.0
            credit_val = fr.get('credit') or 0.0
            debit_str = f"Rs. {debit_val:.2f}" if debit_val > 0 else "-"
            credit_str = f"Rs. {credit_val:.2f}" if credit_val > 0 else "-"
            desc = fr.get('description', '')
            if len(desc) > 30:
                desc = desc[:28] + "..."
            
            # Format date to YYYY-MM-DD
            d_raw = fr.get('date', '')
            if d_raw and len(d_raw) >= 10:
                d_str = d_raw[:10]
            else:
                d_str = d_raw
                
            table_data.append([
                d_str,
                str(fr.get('bank_name', ''))[:12],
                str(fr.get('transaction_type', '')),
                debit_str,
                credit_str,
                f"{fr.get('confidence', 0.0):.1f}%",
                desc
            ])
        else:
            amount_val = fr.get('amount') or 0.0
            # Format date
            d_raw = fr.get('date', '')
            if d_raw and len(d_raw) >= 10:
                d_str = d_raw[:10]
            else:
                d_str = d_raw
            table_data.append([
                d_str,
                f"${amount_val:.2f}",
                str(fr.get('source', '')),
                str(fr.get('prediction', '')),
                f"{fr.get('confidence', 0.0):.1f}%"
            ])
            
    pdf_buf = io.BytesIO()
    
    with PdfPages(pdf_buf) as pdf:
        # Page 1
        fig, ax = plt.subplots(figsize=(8.5, 11))
        ax.axis('off')
        
        # Header Banner (Deep Blue)
        ax.fill_between([0, 1], [0.88, 0.88], [1, 1], color='#081225', transform=ax.transAxes)
        ax.text(0.05, 0.94, "SECURESWIPE - AUDIT REPORT", color='#ffffff', fontsize=18, fontweight='bold', transform=ax.transAxes)
        subtitle_str = "Bank Statement Fraud Audit Engine" if report_type == 'bank' else "Credit Card Anomaly Detection Engine"
        ax.text(0.05, 0.91, subtitle_str, color='#00f0ff', fontsize=11, fontweight='semibold', transform=ax.transAxes)
        
        # Metadata
        ax.text(0.05, 0.84, f"Target User: {user_email}", color='#333333', fontsize=10, transform=ax.transAxes)
        ax.text(0.05, 0.81, f"Report Date: {datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S UTC')}", color='#333333', fontsize=10, transform=ax.transAxes)
        ax.text(0.55, 0.84, f"Audit Type: {'SAVINGS ACCOUNT' if report_type == 'bank' else 'CREDIT CARD'}", color='#333333', fontsize=10, transform=ax.transAxes)
        ax.text(0.55, 0.81, f"System Status: SECURED", color='#00a86b' if fraud_count == 0 else '#ff6b6b', fontsize=10, fontweight='bold', transform=ax.transAxes)
        
        ax.axhline(0.79, color='#e0e0e0', xmin=0.05, xmax=0.95, linewidth=1)
        
        # Summary Cards
        # Total
        ax.fill_between([0.05, 0.32], [0.68, 0.68], [0.76, 0.76], color='#f4f7fa', transform=ax.transAxes)
        ax.text(0.185, 0.73, str(total), color='#081225', fontsize=16, fontweight='bold', ha='center', transform=ax.transAxes)
        ax.text(0.185, 0.70, "Total Transactions", color='#6f849b', fontsize=8, ha='center', transform=ax.transAxes)
        
        # Flagged
        ax.fill_between([0.36, 0.63], [0.68, 0.68], [0.76, 0.76], color='#fff1f1' if fraud_count > 0 else '#f4f7fa', transform=ax.transAxes)
        ax.text(0.495, 0.73, str(fraud_count), color='#ff6b6b' if fraud_count > 0 else '#081225', fontsize=16, fontweight='bold', ha='center', transform=ax.transAxes)
        ax.text(0.495, 0.70, "Flagged Suspicious", color='#6f849b', fontsize=8, ha='center', transform=ax.transAxes)
        
        # Risk Rate
        ax.fill_between([0.67, 0.94], [0.68, 0.68], [0.76, 0.76], color='#fff9f2' if fraud_count > 0 else '#f4f7fa', transform=ax.transAxes)
        ax.text(0.805, 0.73, fraud_rate, color='#ff9a34' if fraud_count > 0 else '#00f0ff', fontsize=16, fontweight='bold', ha='center', transform=ax.transAxes)
        ax.text(0.805, 0.70, "Overall Risk Rate", color='#6f849b', fontsize=8, ha='center', transform=ax.transAxes)
        
        # List Title
        ax.text(0.05, 0.63, "FLAGGED SUSPICIOUS TRANSACTIONS DETAILED LIST", color='#081225', fontsize=11, fontweight='bold', transform=ax.transAxes)
        
        # Footer
        ax.text(0.5, 0.04, "Page 1 - CONFIDENTIAL - SECURESWIPE AUDIT SYSTEM", color='#999999', fontsize=8, ha='center', transform=ax.transAxes)
        
        if not table_data:
            # Draw beautiful empty state banner
            ax.fill_between([0.05, 0.94], [0.35, 0.35], [0.55, 0.55], color='#e8f9f2', transform=ax.transAxes)
            ax.text(0.5, 0.47, "✓ Verification Passed", color='#00a86b', fontsize=16, fontweight='bold', ha='center', transform=ax.transAxes)
            ax.text(0.5, 0.40, "No suspicious transactions or fraudulent patterns detected in this account.", color='#2f5f4b', fontsize=10, ha='center', transform=ax.transAxes)
            
            pdf.savefig(fig)
            plt.close(fig)
        else:
            # Render first page table rows (up to 12 rows)
            first_page_rows = table_data[:12]
            table_ax = fig.add_axes([0.05, 0.1, 0.9, 0.5])
            table_ax.axis('off')
            
            if report_type == 'bank':
                col_widths = [0.12, 0.15, 0.08, 0.12, 0.12, 0.12, 0.29]
            else:
                col_widths = [0.25, 0.18, 0.18, 0.18, 0.21]
                
            tab = table_ax.table(
                cellText=first_page_rows,
                colLabels=columns,
                colWidths=col_widths,
                loc='upper center',
                cellLoc='center'
            )
            tab.auto_set_font_size(False)
            tab.set_fontsize(8)
            
            # Style header and rows
            for (row_idx, col_idx), cell in tab.get_celld().items():
                cell.set_height(0.038)
                if row_idx == 0:
                    cell.set_text_props(weight='bold', color='#ffffff')
                    cell.set_facecolor('#081225')
                    cell.set_edgecolor('#081225')
                else:
                    cell.set_facecolor('#fff6f6')
                    cell.set_edgecolor('#e0e0e0')
                    
            pdf.savefig(fig)
            plt.close(fig)
            
            # Render remaining rows if any
            remaining_data = table_data[12:]
            page_num = 2
            rows_per_page = 22
            
            for start_idx in range(0, len(remaining_data), rows_per_page):
                page_rows = remaining_data[start_idx:start_idx + rows_per_page]
                fig, ax = plt.subplots(figsize=(8.5, 11))
                ax.axis('off')
                
                # Small Header Banner
                ax.fill_between([0, 1], [0.93, 0.93], [1, 1], color='#081225', transform=ax.transAxes)
                ax.text(0.05, 0.96, f"SECURESWIPE - AUDIT REPORT (CONTINUED)", color='#ffffff', fontsize=12, fontweight='bold', transform=ax.transAxes)
                
                # Footer
                ax.text(0.5, 0.04, f"Page {page_num} - CONFIDENTIAL - SECURESWIPE AUDIT SYSTEM", color='#999999', fontsize=8, ha='center', transform=ax.transAxes)
                
                table_ax = fig.add_axes([0.05, 0.08, 0.9, 0.82])
                table_ax.axis('off')
                
                tab = table_ax.table(
                    cellText=page_rows,
                    colLabels=columns,
                    colWidths=col_widths,
                    loc='upper center',
                    cellLoc='center'
                )
                tab.auto_set_font_size(False)
                tab.set_fontsize(8)
                
                for (row_idx, col_idx), cell in tab.get_celld().items():
                    cell.set_height(0.035)
                    if row_idx == 0:
                        cell.set_text_props(weight='bold', color='#ffffff')
                        cell.set_facecolor('#081225')
                        cell.set_edgecolor('#081225')
                    else:
                        cell.set_facecolor('#fff6f6')
                        cell.set_edgecolor('#e0e0e0')
                        
                pdf.savefig(fig)
                plt.close(fig)
                page_num += 1
                
    pdf_buf.seek(0)
    return pdf_buf


@app.route("/api/bank/report", methods=["GET"])
@login_required
def api_bank_report():
    user_email = session.get("user", "guest@secureswipe.com")
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT date, description, debit, credit, balance, transaction_type, bank_name, prediction, confidence
            FROM bank_transactions
            WHERE user_email = %s
            ORDER BY date DESC, id DESC
            """,
            (user_email,)
        ).fetchall()
        
    rows_dict = []
    for r in rows:
        rows_dict.append(dict(r))
        
    pdf_buf = generate_pdf_report_helper('bank', user_email, rows_dict)
    return send_file(
        pdf_buf,
        as_attachment=True,
        download_name="bank_statement.pdf",
        mimetype="application/pdf"
    )


@app.route("/api/report", methods=["GET"])
@app.route("/api/credit/report", methods=["GET"])
@login_required
def api_cc_report():
    user_email = session.get("user", "guest@secureswipe.com")
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT id, amount, time, prediction, confidence, source, date
            FROM transactions
            ORDER BY date DESC, id DESC
            """
        ).fetchall()
        
    rows_dict = []
    for r in rows:
        rows_dict.append(dict(r))
        
    pdf_buf = generate_pdf_report_helper('credit_card', user_email, rows_dict)
    return send_file(
        pdf_buf,
        as_attachment=True,
        download_name="transaction_report.pdf",
        mimetype="application/pdf"
    )


# ══════════════════════════════════════════════════════════════════════════════
# Entry point
# ══════════════════════════════════════════════════════════════════════════════

# Initialize database, load models, and setup directories on startup (for both local and Gunicorn production)
try:
    init_db()
except Exception as db_err:
    print("Warning: Database initialization failed on startup:", db_err)
load_model()
SHAP_DIR.mkdir(parents=True, exist_ok=True)

if __name__ == "__main__":
    # Set debug=False in production
    app.run(debug=True, host="0.0.0.0", port=5000)
