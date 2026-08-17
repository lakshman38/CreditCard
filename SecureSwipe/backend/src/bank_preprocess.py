import re
import pandas as pd
import numpy as np
from datetime import datetime, timedelta
import joblib

# Define the exact list of feature columns our models will train on
FEATURE_COLS = [
    'amount',
    'debit_credit_flag',
    'hour',
    'day_of_week',
    'weekend_indicator',
    'high_amount_indicator',
    'sudden_increase_in_spending',
    'multiple_transactions_short_time',
    'repeated_transactions_same_beneficiary',
    'balance_deviation',
    'avg_transaction_amount',
    'std_transaction_amount',
    'frequency_of_transactions',
    'round_amount_indicator',
    'new_beneficiary_indicator',
    'international_transfer_indicator',
    'cash_withdrawal_frequency',
    'consecutive_failed_patterns',
    # Encoded categorical features:
    'merchant_category_encoded',
    'transaction_type_encoded',
    'bank_name_encoded'
]

# Categorical mappings to ensure consistency between training and inference
MERCHANT_MAP = {
    'CASH / ATM': 0,
    'UTILITY / BILLS': 1,
    'SHOPPING / MERCHANT': 2,
    'TRANSFER / FRIEND': 3,
    'SALARY / INCOME': 4,
    'OTHER': 5
}

TYPE_MAP = {
    'UPI': 0,
    'ATM': 1,
    'NEFT': 2,
    'RTGS': 3,
    'IMPS': 4,
    'POS': 5,
    'OTHER': 6
}

BANK_MAP = {
    'STATE BANK OF INDIA': 0,
    'HDFC BANK': 1,
    'ICICI BANK': 2,
    'AXIS BANK': 3,
    'CANARA BANK': 4,
    'KOTAK MAHINDRA BANK': 5,
    'PUNJAB NATIONAL BANK': 6,
    'BANK OF BARODA': 7,
    'UNION BANK OF INDIA': 8,
    'INDUSIND BANK': 9,
    'IDFC FIRST BANK': 10,
    'YES BANK': 11,
    'FEDERAL BANK': 12,
    'INDIAN BANK': 13,
    'GENERIC BANK': 14
}

class BankPreprocessPipeline:
    def __init__(self):
        # We will store scaling/normalization state here if needed
        self.fitted = False
        self.means = {}
        self.stds = {}

    def extract_beneficiary(self, description: str) -> str:
        """Helper to extract a normalized beneficiary name from the description."""
        desc = str(description).upper()
        # Clean common prefixes/suffixes
        desc = re.sub(r'(UPI/|IMPS/|NEFT/|RTGS/|TRANSFER TO|TRANSFER FROM|SENT TO|RECEIVED FROM)', '', desc)
        # Split by slashes, dashes, or spaces and take the first few words as identifier
        parts = re.split(r'[/-]', desc)
        beneficiary = parts[0].strip()
        if len(beneficiary) < 3:
            beneficiary = desc.strip()
        return beneficiary[:30] # cap length

    def fit(self, df_features: pd.DataFrame):
        """Fit standard scalers or gather stats for the pipeline."""
        for col in FEATURE_COLS:
            if col in df_features.columns:
                self.means[col] = float(df_features[col].mean())
                self.stds[col] = float(df_features[col].std())
        self.fitted = True
        return self

    def extract_raw_features(self, transactions: list[dict]) -> pd.DataFrame:
        """
        Takes a list of transaction dicts (sorted chronologically) and computes engineered features.
        Each transaction should have keys matching our standard schema.
        """
        # Ensure they are sorted chronologically
        txs = sorted(transactions, key=lambda x: x.get('date', ''))
        
        records = []
        seen_beneficiaries = set()
        
        # Keep sliding history buffers
        history = [] # list of (datetime_obj, amount, debit_credit, balance, beneficiary, type, desc)

        for i, tx in enumerate(txs):
            # Parse Date
            date_str = tx.get('date', '')
            try:
                dt = datetime.strptime(date_str, "%Y-%m-%d")
            except ValueError:
                dt = datetime.utcnow()

            # Set a default hour (e.g. 12) if none in date. If time exists, parse it
            hour = 12
            
            debit = float(tx.get('debit', 0.0))
            credit = float(tx.get('credit', 0.0))
            amount = max(debit, credit)
            debit_credit_flag = 1 if debit > 0 else 0
            balance = float(tx.get('balance', 0.0))
            desc = tx.get('description', '')
            tx_type = tx.get('transaction_type', 'OTHER')
            bank_name = tx.get('bank_name', 'Generic Bank')

            # Day of week & Weekend indicator
            day_of_week = dt.weekday()
            weekend_indicator = 1 if day_of_week in (5, 6) else 0

            # Categorize Merchant
            desc_upper = desc.upper()
            merchant_category = 'OTHER'
            if any(x in desc_upper for x in ('ATM', 'CASH', 'WDL', 'WITHDRAWAL')):
                merchant_category = 'CASH / ATM'
            elif any(x in desc_upper for x in ('TELEPHONE', 'ELECTRICITY', 'POWER', 'WATER', 'BILL', 'RENT', 'BROADBAND', 'INSUR', 'LIC')):
                merchant_category = 'UTILITY / BILLS'
            elif any(x in desc_upper for x in ('AMAZON', 'FLIPKART', 'MYNTRA', 'RETAIL', 'GROCERY', 'SUPERMARKET', 'ZOMATO', 'SWIGGY', 'DMART')):
                merchant_category = 'SHOPPING / MERCHANT'
            elif any(x in desc_upper for x in ('UPI', 'IMPS', 'NEFT', 'RTGS', 'TRANSFER', 'FT TO', 'SENT', 'RECEIVED')):
                merchant_category = 'TRANSFER / FRIEND'
            elif any(x in desc_upper for x in ('SALARY', 'DIRECT DEP', 'CREDIT', 'INTEREST')):
                merchant_category = 'SALARY / INCOME'

            # Beneficiary
            beneficiary = self.extract_beneficiary(desc)
            new_beneficiary_indicator = 0
            if debit_credit_flag == 1: # only track outgoing beneficiaries for fraud
                if beneficiary not in seen_beneficiaries:
                    new_beneficiary_indicator = 1
                    seen_beneficiaries.add(beneficiary)

            # High Amount Indicator (absolute threshold: 50,000 INR)
            high_amount_indicator = 1 if amount > 50000 else 0

            # Round amount indicator
            round_amount_indicator = 1 if (amount > 0 and amount % 100 == 0) else 0

            # International indicator
            intl_keywords = ('FOREX', 'INTL', 'IBAN', 'SWIFT', 'USD', 'EUR', 'GBP', 'CROSS BORDER')
            international_transfer_indicator = 1 if any(x in desc_upper for x in intl_keywords) else 0

            # Calculate rolling/history features
            past_txs = history
            
            # 1. Sudden increase in spending (ratio of current to average of last 5 spending txs)
            recent_spending = [h[1] for h in past_txs if h[2] == 1][-5:]
            if recent_spending:
                avg_recent = np.mean(recent_spending)
                sudden_increase_in_spending = amount / (avg_recent + 1.0)
            else:
                sudden_increase_in_spending = 1.0

            # 2. Multiple transactions in short time (count within last 1 hour)
            # Since date statement typically doesn't have seconds/minutes, we use "same day" if no hours.
            # However, for realistic simulation, we will assume timestamps. 
            # In standard statements, if we only have days, we check count on the same date.
            same_day_txs = [h for h in past_txs if h[0].date() == dt.date()]
            multiple_transactions_short_time = len(same_day_txs)

            # 3. Repeated transactions to same beneficiary (count in last 24h)
            repeated_transactions_same_beneficiary = len([
                h for h in past_txs 
                if h[4] == beneficiary and (dt - h[0]) <= timedelta(days=1)
            ])

            # 4. Average transaction amount and standard deviation
            all_spending = [h[1] for h in past_txs]
            if all_spending:
                avg_transaction_amount = np.mean(all_spending)
                std_transaction_amount = np.std(all_spending) if len(all_spending) > 1 else 0.0
            else:
                avg_transaction_amount = amount
                std_transaction_amount = 0.0

            # 5. Frequency of transactions (rolling count in last 7 days)
            frequency_of_transactions = len([
                h for h in past_txs if (dt - h[0]) <= timedelta(days=7)
            ])

            # 6. Cash withdrawal frequency (ATM count in last 7 days)
            cash_withdrawal_frequency = len([
                h for h in past_txs 
                if h[5] == 'ATM' and (dt - h[0]) <= timedelta(days=7)
            ])

            # 7. Consecutive failed patterns (flag if any of the last 3 transactions contained failure words)
            consecutive_failed_patterns = 0
            failed_keywords = ('FAILED', 'DECLINED', 'REJECTED', 'BOUNCED', 'FAIL')
            recent_failed = [
                1 if any(f in h[6] for f in failed_keywords) else 0 
                for h in past_txs[-3:]
            ]
            if recent_failed and sum(recent_failed) > 0:
                consecutive_failed_patterns = 1

            # 8. Balance deviation (deviation of current balance from running average balance)
            all_balances = [h[3] for h in past_txs]
            if all_balances:
                mean_bal = np.mean(all_balances)
                balance_deviation = abs(balance - mean_bal) / (mean_bal + 1.0)
            else:
                balance_deviation = 0.0

            # Categorical encoding
            merchant_category_encoded = MERCHANT_MAP.get(merchant_category, MERCHANT_MAP['OTHER'])
            transaction_type_encoded = TYPE_MAP.get(tx_type, TYPE_MAP['OTHER'])
            bank_name_encoded = BANK_MAP.get(bank_name.upper(), BANK_MAP['GENERIC BANK'])

            # Build record
            rec = {
                'amount': amount,
                'debit_credit_flag': debit_credit_flag,
                'hour': hour,
                'day_of_week': day_of_week,
                'weekend_indicator': weekend_indicator,
                'high_amount_indicator': high_amount_indicator,
                'sudden_increase_in_spending': sudden_increase_in_spending,
                'multiple_transactions_short_time': multiple_transactions_short_time,
                'repeated_transactions_same_beneficiary': repeated_transactions_same_beneficiary,
                'balance_deviation': balance_deviation,
                'avg_transaction_amount': avg_transaction_amount,
                'std_transaction_amount': std_transaction_amount,
                'frequency_of_transactions': frequency_of_transactions,
                'round_amount_indicator': round_amount_indicator,
                'new_beneficiary_indicator': new_beneficiary_indicator,
                'international_transfer_indicator': international_transfer_indicator,
                'cash_withdrawal_frequency': cash_withdrawal_frequency,
                'consecutive_failed_patterns': consecutive_failed_patterns,
                'merchant_category_encoded': merchant_category_encoded,
                'transaction_type_encoded': transaction_type_encoded,
                'bank_name_encoded': bank_name_encoded,
                # Keep tracking labels for output
                'date': date_str,
                'description': desc,
                'debit': debit,
                'credit': credit,
                'balance': balance,
                'transaction_type': tx_type,
                'bank_name': bank_name,
                'merchant_category': merchant_category
            }
            if 'label' in tx:
                rec['label'] = tx['label']
            records.append(rec)

            # Append current to history
            history.append((dt, amount, debit_credit_flag, balance, beneficiary, tx_type, desc_upper))

        return pd.DataFrame(records)

    def transform(self, transactions: list[dict]) -> pd.DataFrame:
        """Processes transaction list and returns feature matrix ready for model prediction."""
        df_raw = self.extract_raw_features(transactions)
        if df_raw.empty:
            return pd.DataFrame(columns=FEATURE_COLS)
        return df_raw[FEATURE_COLS]

import re
