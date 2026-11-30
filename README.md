# SecureSwipe – AI-Powered Fraud Detection System

SecureSwipe is a unified fraud intelligence platform designed to detect credit card anomalies and identify bank statement fraud in real-time. Using state-of-the-art machine learning models (Stacking Classifier, Decision Trees, and Random Forests) coupled with SHAP explainability, it gives financial institutions and users immediate insights into transaction security.

---

## Key Features

1. **Credit Card Fraud Detection**: Direct prediction engine checking transaction details for anomalies.
2. **Bank Statement Audit**: Upload PDF bank statements to parse, audit, and extract potential fraud transactions automatically.
3. **SHAP Explainability**: Dynamic waterfall and summary charts highlighting *why* a specific transaction was labeled as fraud or legitimate.
4. **Direct User Auth (Supabase)**: Robust, email/password signup and signin directly integrated with Supabase Authentication and a Postgres database.
5. **Modern Premium UI**: Sleek, glassmorphism-based dark theme dashboard with custom interactive particle backgrounds and micro-animations.

---

## Tech Stack

- **Frontend**: React (v19) + Vite, React Router (v7), Framer Motion, Lucide Icons, Vanilla CSS (Modern CSS Variables system)
- **Backend**: Flask (Python 3.10+), PostgreSQL (Psycopg2), PyPDF2 (statement parser)
- **Machine Learning**: Scikit-Learn, SHAP, Joblib, Pandas, Matplotlib, NumPy
- **Database & Auth**: Supabase (PostgreSQL hosting & User Management)

---

## Project Structure

```text
SecureSwipe/
├── backend/                  # Flask application source
│   ├── src/                  # Parser & Preprocess ML pipelines
│   ├── static/               # Matplotlib & SHAP static outputs
│   ├── templates/            # HTML entry points (if any)
│   ├── app.py                # Main Flask entrypoint
│   └── requirements.txt      # Python dependencies
├── frontend/                 # React SPA application source
│   ├── src/                  # Pages, Components, and Assets
│   │   ├── pages/            # CreateAccount, Login, Dashboard, Settings, etc.
│   │   └── utils/            # SupabaseClient configuration
│   ├── package.json          # Node scripts and dependencies
│   └── vite.config.js        # Vite + React configuration
└── .gitignore                # Global git ignore configuration
```

---

## Local Setup & Development

### 1. Prerequisite: Databases
Ensure your environment variables or `DATABASE_URL` in `backend/app.py` is configured to connect to your PostgreSQL database.

### 2. Run the Backend Server
1. Navigate to the `backend/` directory.
2. Create and activate a virtual environment:
   ```bash
   python -m venv venv
   # On Windows:
   .\venv\Scripts\activate
   # On Unix/macOS:
   source venv/bin/activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Start the server:
   ```bash
   python app.py
   ```
   The API server will listen on `http://127.0.0.1:5000`.

### 3. Run the Frontend Server
1. Navigate to the `frontend/` directory.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy environment settings or configure `.env.local`:
   ```env
   VITE_SUPABASE_URL=YOUR_SUPABASE_PROJECT_URL
   VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```
   The frontend will open on `http://localhost:5173`.

---

## Deployment to Render

To deploy SecureSwipe to Render:

1. **Deploying Backend (Flask)**:
   - Create a **Web Service** pointing to your repository.
   - Root Directory: `SecureSwipe/backend` (or leave empty if you configure the start command directly).
   - Build Command: `pip install -r requirements.txt`
   - Start Command: `gunicorn app:app` (ensure you add `gunicorn` to `requirements.txt`).
   - Add environment variables:
     - `DATABASE_URL`: Set this to your Supabase PostgreSQL connection string.

2. **Deploying Frontend (React SPA)**:
   - Create a **Static Site** pointing to your repository.
   - Root Directory: `SecureSwipe/frontend`
   - Build Command: `npm run build`
   - Publish Directory: `dist`
   - Add environment variables:
     - `VITE_SUPABASE_URL`
     - `VITE_SUPABASE_ANON_KEY`
    

## 📸 Project Screenshots

### 1. Dashboard
![SecureSwipe Dashboard](Dashboard.jpeg)

### 2. SHAP Explainability Analysis
![SHAP Analysis](Shap%20Analysis.jpeg)

### 3. Bank Statement Analysis
![Bank Statement Analysis](Statement.jpeg)
   
