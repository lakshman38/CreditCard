import os
import io
import unittest
import json
import pandas as pd
from app import app, init_db

class SecureSwipeBankTest(unittest.TestCase):
    def setUp(self):
        # Configure app for testing
        app.config['TESTING'] = True
        app.config['WTF_CSRF_ENABLED'] = False
        app.secret_key = 'test-secret-key'
        self.client = app.test_client()
        
        # Initialize database tables
        init_db()
        
        # Set session user for auth
        with self.client.session_transaction() as sess:
            sess['user'] = 'test@secureswipe.com'

        # Insert historical legitimate transactions for test user context
        from app import get_db
        with get_db() as conn:
            conn.execute("DELETE FROM bank_transactions WHERE user_email = 'test@secureswipe.com'")
            # Salary credit
            conn.execute(
                """
                INSERT INTO bank_transactions (user_email, date, description, debit, credit, balance, reference_number, transaction_type, bank_name, prediction, confidence, probability_fraud, source, created_at)
                VALUES ('test@secureswipe.com', '2026-05-01', 'SALARY CREDIT / IND_CORP_99', 0.0, 80000.0, 80000.0, 'REF92834729', 'NEFT', 'State Bank of India', 'LEGITIMATE', 100.0, 0.0, 'upload', '2026-05-01T00:00:00')
                """
            )
            # Regular UPI spending items
            current_bal = 80000.0
            for day, amt in [("05", 1200.0), ("10", 2500.0), ("15", 800.0), ("20", 3000.0)]:
                current_bal -= amt
                conn.execute(
                    f"""
                    INSERT INTO bank_transactions (user_email, date, description, debit, credit, balance, reference_number, transaction_type, bank_name, prediction, confidence, probability_fraud, source, created_at)
                    VALUES ('test@secureswipe.com', '2026-05-{day}', 'UPI / SENT / PAYEE@okaxis', {amt}, 0.0, {current_bal}, 'REF', 'UPI', 'State Bank of India', 'LEGITIMATE', 100.0, 0.0, 'upload', '2026-05-{day}T00:00:00')
                    """
                )

    def test_normal_salary_credit(self):
        """Test classification of a normal monthly salary deposit."""
        payload = {
            "Date": "2026-06-01",
            "Description": "SALARY CREDIT / IND_CORP_99",
            "Debit": 0,
            "Credit": 85000,
            "Balance": 95000,
            "Transaction Reference Number": "REF92834729",
            "Transaction Type": "NEFT",
            "Bank Name": "HDFC Bank"
        }
        resp = self.client.post("/api/bank/predict", json=payload)
        self.assertEqual(resp.status_code, 200)
        data = json.loads(resp.data)
        self.assertEqual(data["status"], "success")
        self.assertEqual(data["prediction"], "LEGITIMATE")
        self.assertLess(data["probability"], 50)
        self.assertIn("shap", data)

    def test_normal_utility_payment(self):
        """Test classification of a normal utility payment transaction."""
        payload = {
            "Date": "2026-06-10",
            "Description": "ELECTRICITY BILL / POWER_BOARD",
            "Debit": 3500,
            "Credit": 0,
            "Balance": 91500,
            "Transaction Reference Number": "REF123456",
            "Transaction Type": "UPI",
            "Bank Name": "HDFC Bank"
        }
        resp = self.client.post("/api/bank/predict", json=payload)
        self.assertEqual(resp.status_code, 200)
        data = json.loads(resp.data)
        self.assertEqual(data["prediction"], "LEGITIMATE")

    def test_normal_atm_withdrawal(self):
        """Test classification of a normal ATM cash withdrawal."""
        payload = {
            "Date": "2026-06-15",
            "Description": "ATM CASH WITHDRAWAL / HDFC_ATM",
            "Debit": 5000,
            "Credit": 0,
            "Balance": 86500,
            "Transaction Reference Number": "ATM987654",
            "Transaction Type": "ATM",
            "Bank Name": "HDFC Bank"
        }
        resp = self.client.post("/api/bank/predict", json=payload)
        self.assertEqual(resp.status_code, 200)
        data = json.loads(resp.data)
        self.assertEqual(data["prediction"], "LEGITIMATE")

    def test_normal_upi_transfer(self):
        """Test classification of a normal UPI shopping transfer."""
        payload = {
            "Date": "2026-06-16",
            "Description": "UPI / SENT / AMAZON_MERCHANT@oksbi",
            "Debit": 1500,
            "Credit": 0,
            "Balance": 85000,
            "Transaction Reference Number": "UPI928374",
            "Transaction Type": "UPI",
            "Bank Name": "HDFC Bank"
        }
        resp = self.client.post("/api/bank/predict", json=payload)
        self.assertEqual(resp.status_code, 200)
        data = json.loads(resp.data)
        self.assertEqual(data["prediction"], "LEGITIMATE")

    def test_high_value_fraud(self):
        """Test classification of a sudden high-value outgoing transfer."""
        payload = {
            "Date": "2026-06-19",
            "Description": "IMPS OUTWARD / URGENT_TRANSFER_BENEF_99",
            "Debit": 220000,
            "Credit": 0,
            "Balance": 1000,
            "Transaction Reference Number": "IMPS982348",
            "Transaction Type": "IMPS",
            "Bank Name": "State Bank of India"
        }
        resp = self.client.post("/api/bank/predict", json=payload)
        self.assertEqual(resp.status_code, 200)
        data = json.loads(resp.data)
        self.assertEqual(data["prediction"], "FRAUD")
        self.assertGreater(data["probability"], 50)
        self.assertGreater(len(data["shap"]["top_features"]), 0)

    def test_beneficiary_fraud(self):
        """Test classification of multiple high-value transfers to a new beneficiary."""
        # We can trigger this by inputting a transaction that drains the balance or represents a high-amount transfer
        payload = {
            "Date": "2026-06-19",
            "Description": "IMPS / SENT / NEW_PAYEE_SUSPICIOUS",
            "Debit": 45000,
            "Credit": 0,
            "Balance": 5000,
            "Transaction Reference Number": "IMPS123",
            "Transaction Type": "IMPS",
            "Bank Name": "State Bank of India"
        }
        resp = self.client.post("/api/bank/predict", json=payload)
        self.assertEqual(resp.status_code, 200)
        data = json.loads(resp.data)
        # Should be classified as Fraud due to High Amount + New Beneficiary
        self.assertEqual(data["prediction"], "FRAUD")

    def test_invalid_file_upload(self):
        """Test error handling when uploading a file of unsupported type."""
        data = {
            'file': (io.BytesIO(b"dummy file content"), 'test.txt')
        }
        resp = self.client.post("/api/bank/upload", data=data, content_type='multipart/form-data')
        # Unsupported format returns 415 or 422
        self.assertIn(resp.status_code, (415, 422, 400))

    def test_empty_statement_upload(self):
        """Test error handling when uploading an empty statement file."""
        data = {
            'file': (io.BytesIO(b""), 'empty.csv')
        }
        resp = self.client.post("/api/bank/upload", data=data, content_type='multipart/form-data')
        self.assertEqual(resp.status_code, 422)
        resp_data = json.loads(resp.data)
        self.assertIn("error", resp_data)

    def test_bank_report_download(self):
        """Test that the bank audit report PDF endpoint works."""
        resp = self.client.get("/api/bank/report")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.mimetype, "application/pdf")
        self.assertGreater(len(resp.data), 0)

    def test_credit_card_report_download(self):
        """Test that the credit card audit report PDF endpoint works."""
        resp = self.client.get("/api/report")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.mimetype, "application/pdf")
        self.assertGreater(len(resp.data), 0)

if __name__ == "__main__":
    unittest.main()
