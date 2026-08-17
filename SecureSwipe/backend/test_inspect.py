import joblib
import pandas as pd
from app import app, init_db, get_db
from src.bank_preprocess import FEATURE_COLS

init_db()
pipeline = joblib.load('bank_statement_preprocessor.pkl')
model = joblib.load('bank_statement_fraud_model.pkl')

with get_db() as conn:
    rows = conn.execute(
        "SELECT date, description, debit, credit, balance, reference_number, transaction_type, bank_name "
        "FROM bank_transactions WHERE user_email = 'test@secureswipe.com' ORDER BY date ASC, id ASC"
    ).fetchall()

history = [dict(r) for r in rows]

# Mock high value fraud
curr_tx = {
    'date': '2026-06-19',
    'description': 'IMPS OUTWARD / URGENT_TRANSFER_BENEF_99',
    'debit': 220000.0,
    'credit': 0.0,
    'balance': 1000.0,
    'reference_number': 'IMPS982348',
    'transaction_type': 'IMPS',
    'bank_name': 'State Bank of India'
}
history.append(curr_tx)

df_raw = pipeline.extract_raw_features(history)
feat_input = df_raw.iloc[-1:][FEATURE_COLS]

prob = model.predict_proba(feat_input)[:, 1][0]
pred = model.predict(feat_input)[0]

print("Stacking Classifier Proba:", prob)

# Check base models
print("\nBase estimators inside stacking:")
for name, est in model.named_estimators_.items():
    p = est.predict_proba(feat_input)[:, 1][0]
    print(f"  {name} proba: {p:.4f}")

print("\nEngineered Feature Values for the last transaction:")
pd.set_option('display.max_rows', None)
print(feat_input.T)
