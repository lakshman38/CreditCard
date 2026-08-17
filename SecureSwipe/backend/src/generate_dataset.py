import os
import random
import pandas as pd
import numpy as np
from datetime import datetime, timedelta
from bank_preprocess import BankPreprocessPipeline

# Set random seed for reproducibility
random.seed(42)
np.random.seed(42)

BANKS = [
    "State Bank of India", "HDFC Bank", "ICICI Bank", "Axis Bank", "Canara Bank",
    "Kotak Mahindra Bank", "Punjab National Bank", "Bank of Baroda",
    "Union Bank of India", "IndusInd Bank", "IDFC First Bank", "Yes Bank",
    "Federal Bank", "Indian Bank"
]

def generate_raw_transactions() -> tuple[list[dict], list[int]]:
    """
    Generate synthetic bank transactions representing 10 different account holders
    over a period of 6 months. Injects 8 distinct fraud scenarios.
    """
    transactions = []
    labels = []  # 0 for legitimate, 1 for fraud
    
    start_date = datetime(2026, 1, 1)
    
    # Generate for 10 users
    for user_id in range(1, 11):
        ac_no = f"ACC_{100 + user_id}"
        bank = random.choice(BANKS)
        balance = random.uniform(40000, 100000)
        
        user_txs = []
        user_labels = []
        
        current_date = start_date
        
        # Simulated salary and fixed costs
        salary = random.uniform(60000, 120000)
        rent = random.uniform(15000, 25000)
        utilities = random.uniform(2000, 5000)
        
        # 6 months of data
        for month in range(6):
            # 1. Salary Credit on the 1st
            sal_date = current_date.replace(day=1) + timedelta(days=month * 30)
            balance += salary
            user_txs.append({
                'date': sal_date.strftime("%Y-%m-%d"),
                'description': f"SALARY CREDIT / IND_CORP_{random.randint(10,99)}",
                'debit': 0.0,
                'credit': salary,
                'balance': balance,
                'transaction_type': 'NEFT',
                'bank_name': bank
            })
            user_labels.append(0)
            
            # 2. Rent Debit on the 5th
            rent_date = sal_date.replace(day=5)
            balance -= rent
            user_txs.append({
                'date': rent_date.strftime("%Y-%m-%d"),
                'description': f"RENT PAYMENT / LANDLORD_AC_{random.randint(100,999)}",
                'debit': rent,
                'credit': 0.0,
                'balance': balance,
                'transaction_type': 'IMPS',
                'bank_name': bank
            })
            user_labels.append(0)
            
            # 3. Utility Debit on the 10th
            util_date = sal_date.replace(day=10)
            balance -= utilities
            user_txs.append({
                'date': util_date.strftime("%Y-%m-%d"),
                'description': f"ELECTRICITY BILL / POWER_BOARD_{random.randint(1,9)}",
                'debit': utilities,
                'credit': 0.0,
                'balance': balance,
                'transaction_type': 'UPI',
                'bank_name': bank
            })
            user_labels.append(0)
            
            # Generate random normal daily transactions (15 to 25 transactions per month)
            num_daily_tx = random.randint(15, 25)
            for _ in range(num_daily_tx):
                day = random.randint(1, 28)
                tx_date = sal_date.replace(day=day)
                
                # Exclude fixed cost days
                if day in (1, 5, 10):
                    tx_date = tx_date + timedelta(days=1)
                
                tx_type = random.choice(['UPI', 'POS', 'ATM', 'UPI'])
                amt = 0.0
                is_debit = random.random() < 0.85 # 85% debits
                
                if is_debit:
                    if tx_type == 'ATM':
                        amt = float(random.choice([1000, 2000, 5000, 10000]))
                        desc = f"ATM CASH WITHDRAWAL / {bank.upper()[:4]}_ATM"
                    elif tx_type == 'POS':
                        amt = random.uniform(500, 8000)
                        desc = f"POS PURCHASE / MERCHANT_{random.randint(100,999)}"
                    else: # UPI
                        amt = random.uniform(50, 2000)
                        desc = f"UPI / SENT / PAYEE_{random.randint(10,99)}@oksbi"
                    
                    if balance - amt > 1000:
                        balance -= amt
                        user_txs.append({
                            'date': tx_date.strftime("%Y-%m-%d"),
                            'description': desc,
                            'debit': amt,
                            'credit': 0.0,
                            'balance': balance,
                            'transaction_type': tx_type,
                            'bank_name': bank
                        })
                        user_labels.append(0)
                else: # Credit
                    amt = random.uniform(200, 5000)
                    desc = f"UPI / RECEIVED / PAYER_{random.randint(10,99)}@okaxis"
                    balance += amt
                    user_txs.append({
                        'date': tx_date.strftime("%Y-%m-%d"),
                        'description': desc,
                        'debit': 0.0,
                        'credit': amt,
                        'balance': balance,
                        'transaction_type': 'UPI',
                        'bank_name': bank
                    })
                    user_labels.append(0)
        
        # Inject Fraud Scenarios (One per user, for 8 users, to maintain some non-fraud users)
        # We inject them on month 4 or 5
        fraud_date = start_date + timedelta(days=130)
        
        if user_id == 1:
            # Scenario 1: Unauthorized UPI transfers at 3:00 AM (Rapid sequence)
            for k in range(5):
                amt = random.uniform(8500, 9900)
                balance -= amt
                user_txs.append({
                    'date': (fraud_date + timedelta(minutes=k*4)).strftime("%Y-%m-%d"),
                    'description': f"UPI / TRANSFER TO SUSP_BENEF_{k}@okicici",
                    'debit': amt,
                    'credit': 0.0,
                    'balance': balance,
                    'transaction_type': 'UPI',
                    'bank_name': bank
                })
                user_labels.append(1)
                
        elif user_id == 2:
            # Scenario 2: ATM cash-out attack (Multiple rapid ATM withdrawals)
            for k in range(4):
                amt = 10000.0
                balance -= amt
                user_txs.append({
                    'date': (fraud_date + timedelta(minutes=k*7)).strftime("%Y-%m-%d"),
                    'description': f"ATM CASH WDL / OFFSHORE_ATM_{k}",
                    'debit': amt,
                    'credit': 0.0,
                    'balance': balance,
                    'transaction_type': 'ATM',
                    'bank_name': bank
                })
                user_labels.append(1)
                
        elif user_id == 3:
            # Scenario 3: Sudden high-value transfer draining the account
            amt = balance * 0.92
            balance -= amt
            user_txs.append({
                'date': fraud_date.strftime("%Y-%m-%d"),
                'description': f"IMPS OUTWARD / URGENT_TRANSFER_BENEF_{random.randint(100,999)}",
                'debit': amt,
                'credit': 0.0,
                'balance': balance,
                'transaction_type': 'IMPS',
                'bank_name': bank
            })
            user_labels.append(1)
            
        elif user_id == 4:
            # Scenario 4: Multiple rapid micro-transactions (10 UPI transfers in short time)
            for k in range(10):
                amt = 1000.0  # round amount
                balance -= amt
                user_txs.append({
                    'date': (fraud_date + timedelta(minutes=k*2)).strftime("%Y-%m-%d"),
                    'description': f"UPI / PAY_MICRO_BENEF_{k}@paytm",
                    'debit': amt,
                    'credit': 0.0,
                    'balance': balance,
                    'transaction_type': 'UPI',
                    'bank_name': bank
                })
                user_labels.append(1)
                
        elif user_id == 5:
            # Scenario 5: Repeated transactions to same new beneficiary
            for k in range(3):
                amt = 25000.0
                balance -= amt
                user_txs.append({
                    'date': (fraud_date + timedelta(hours=k*1.5)).strftime("%Y-%m-%d"),
                    'description': f"IMPS / SENT / NEW_PAYEE_XYZ",
                    'debit': amt,
                    'credit': 0.0,
                    'balance': balance,
                    'transaction_type': 'IMPS',
                    'bank_name': bank
                })
                user_labels.append(1)
                
        elif user_id == 6:
            # Scenario 6: Account takeover (Large transfer followed by ATM withdrawals)
            amt1 = balance * 0.70
            balance -= amt1
            user_txs.append({
                'date': fraud_date.strftime("%Y-%m-%d"),
                'description': "RTGS OUTWARD / SECURITY_UPGRADE_REF",
                'debit': amt1,
                'credit': 0.0,
                'balance': balance,
                'transaction_type': 'RTGS',
                'bank_name': bank
            })
            user_labels.append(1)
            for k in range(2):
                amt2 = 10000.0
                balance -= amt2
                user_txs.append({
                    'date': (fraud_date + timedelta(minutes=15+k*5)).strftime("%Y-%m-%d"),
                    'description': "ATM CASH WITHDRAWAL / HIGH_RISK_LOC",
                    'debit': amt2,
                    'credit': 0.0,
                    'balance': balance,
                    'transaction_type': 'ATM',
                    'bank_name': bank
                })
                user_labels.append(1)
                
        elif user_id == 7:
            # Scenario 7: Mule Account behavior (Large Credit followed by rapid Outward transfers)
            amt_in = 300000.0
            balance += amt_in
            user_txs.append({
                'date': fraud_date.strftime("%Y-%m-%d"),
                'description': "NEFT INWARD / CREDITOR_UNKNOWN_LLP",
                'debit': 0.0,
                'credit': amt_in,
                'balance': balance,
                'transaction_type': 'NEFT',
                'bank_name': bank
            })
            user_labels.append(0)  # Incoming credit itself may look normal but is the trigger
            
            # Immediate split out
            for k in range(5):
                amt_out = 60000.0
                balance -= amt_out
                user_txs.append({
                    'date': (fraud_date + timedelta(minutes=5+k*3)).strftime("%Y-%m-%d"),
                    'description': f"UPI / TRANSFER OUT / MULE_OUT_{k}@oksbi",
                    'debit': amt_out,
                    'credit': 0.0,
                    'balance': balance,
                    'transaction_type': 'UPI',
                    'bank_name': bank
                })
                user_labels.append(1)
                
        elif user_id == 8:
            # Scenario 8: International Suspicious Wire
            amt = random.uniform(80000, 150000)
            balance -= amt
            user_txs.append({
                'date': fraud_date.strftime("%Y-%m-%d"),
                'description': "FOREX OUTWARD / TXN_INTL_WIRE / RECIPIENT_MALTA",
                'debit': amt,
                'credit': 0.0,
                'balance': balance,
                'transaction_type': 'RTGS',
                'bank_name': bank
            })
            user_labels.append(1)

        # Sort chronological
        try:
            user_txs.sort(key=lambda x: x['date'])
        except Exception:
            pass
            
        transactions.extend(user_txs)
        # We need to map labels to matching index
        # Let's align labels with sorted transactions. To do this properly, we store label inside tx dict during creation
        # and extract them afterwards.
        # Let's fix label alignment.
        
    return transactions, labels

def generate_balanced_dataset():
    """Generates synthetic dataset, processes features, labels classes, and writes files."""
    print("Generating raw transactions...")
    
    # Re-designing generator to keep labels aligned with sorted transactions
    user_dfs = []
    pipeline = BankPreprocessPipeline()
    
    start_date = datetime(2026, 1, 1)
    
    for user_id in range(1, 41):
        ac_no = f"ACC_{100 + user_id}"
        bank = random.choice(BANKS)
        balance = random.uniform(40000, 100000)
        
        user_txs = []
        salary = random.uniform(60000, 120000)
        rent = random.uniform(15000, 25000)
        utilities = random.uniform(2000, 5000)
        
        for month in range(6):
            sal_date = current_date_calc(start_date, month, 1)
            balance += salary
            user_txs.append({
                'date': sal_date.strftime("%Y-%m-%d"),
                'description': f"SALARY CREDIT / IND_CORP_{random.randint(10,99)}",
                'debit': 0.0,
                'credit': salary,
                'balance': balance,
                'transaction_type': 'NEFT',
                'bank_name': bank,
                'label': 0
            })
            
            rent_date = current_date_calc(start_date, month, 5)
            balance -= rent
            user_txs.append({
                'date': rent_date.strftime("%Y-%m-%d"),
                'description': f"RENT PAYMENT / LANDLORD_AC_{random.randint(100,999)}",
                'debit': rent,
                'credit': 0.0,
                'balance': balance,
                'transaction_type': 'IMPS',
                'bank_name': bank,
                'label': 0
            })
            
            util_date = current_date_calc(start_date, month, 10)
            balance -= utilities
            user_txs.append({
                'date': util_date.strftime("%Y-%m-%d"),
                'description': f"ELECTRICITY BILL / POWER_BOARD_{random.randint(1,9)}",
                'debit': utilities,
                'credit': 0.0,
                'balance': balance,
                'transaction_type': 'UPI',
                'bank_name': bank,
                'label': 0
            })
            
            if user_id % 3 == 0:
                num_daily_tx = random.randint(15, 25)
            elif user_id % 3 == 1:
                num_daily_tx = random.randint(5, 12)
            else:
                num_daily_tx = random.randint(1, 4)
            for _ in range(num_daily_tx):
                day = random.randint(1, 28)
                tx_date = current_date_calc(start_date, month, day)
                if day in (1, 5, 10):
                    tx_date = tx_date + timedelta(days=1)
                
                tx_type = random.choice(['UPI', 'POS', 'ATM', 'UPI'])
                is_debit = random.random() < 0.85
                
                if is_debit:
                    if tx_type == 'ATM':
                        amt = float(random.choice([1000, 2000, 5000, 10000]))
                        desc = f"ATM CASH WITHDRAWAL / {bank.upper()[:4]}_ATM"
                    elif tx_type == 'POS':
                        amt = random.uniform(500, 8000)
                        desc = f"POS PURCHASE / MERCHANT_{random.randint(100,999)}"
                    else:
                        amt = random.uniform(50, 2000)
                        desc = f"UPI / SENT / PAYEE_{random.randint(10,99)}@oksbi"
                    
                    if balance - amt > 1000:
                        balance -= amt
                        user_txs.append({
                            'date': tx_date.strftime("%Y-%m-%d"),
                            'description': desc,
                            'debit': amt,
                            'credit': 0.0,
                            'balance': balance,
                            'transaction_type': tx_type,
                            'bank_name': bank,
                            'label': 0
                        })
                else:
                    amt = random.uniform(200, 5000)
                    desc = f"UPI / RECEIVED / PAYER_{random.randint(10,99)}@okaxis"
                    balance += amt
                    user_txs.append({
                        'date': tx_date.strftime("%Y-%m-%d"),
                        'description': desc,
                        'debit': 0.0,
                        'credit': amt,
                        'balance': balance,
                        'transaction_type': 'UPI',
                        'bank_name': bank,
                        'label': 0
                    })
        
        # Inject Fraud
        fraud_date = start_date + timedelta(days=random.randint(100, 160))
        scenario = user_id % 9
        if scenario == 1:
            for k in range(5):
                amt = random.uniform(8500, 9900)
                balance -= amt
                user_txs.append({
                    'date': (fraud_date + timedelta(minutes=k*4)).strftime("%Y-%m-%d"),
                    'description': f"UPI / TRANSFER TO SUSP_BENEF_{k}@okicici",
                    'debit': amt,
                    'credit': 0.0,
                    'balance': balance,
                    'transaction_type': 'UPI',
                    'bank_name': bank,
                    'label': 1
                })
        elif scenario == 2:
            for k in range(4):
                amt = 10000.0
                balance -= amt
                user_txs.append({
                    'date': (fraud_date + timedelta(minutes=k*7)).strftime("%Y-%m-%d"),
                    'description': f"ATM CASH WDL / OFFSHORE_ATM_{k}",
                    'debit': amt,
                    'credit': 0.0,
                    'balance': balance,
                    'transaction_type': 'ATM',
                    'bank_name': bank,
                    'label': 1
                })
        elif scenario == 3:
            amt = balance * 0.92
            balance -= amt
            user_txs.append({
                'date': fraud_date.strftime("%Y-%m-%d"),
                'description': f"IMPS OUTWARD / URGENT_TRANSFER_BENEF_{random.randint(100,999)}",
                'debit': amt,
                'credit': 0.0,
                'balance': balance,
                'transaction_type': 'IMPS',
                'bank_name': bank,
                'label': 1
            })
        elif scenario == 4:
            for k in range(10):
                amt = 1000.0
                balance -= amt
                user_txs.append({
                    'date': (fraud_date + timedelta(minutes=k*2)).strftime("%Y-%m-%d"),
                    'description': f"UPI / PAY_MICRO_BENEF_{k}@paytm",
                    'debit': amt,
                    'credit': 0.0,
                    'balance': balance,
                    'transaction_type': 'UPI',
                    'bank_name': bank,
                    'label': 1
                })
        elif scenario == 5:
            for k in range(3):
                amt = 25000.0
                balance -= amt
                user_txs.append({
                    'date': (fraud_date + timedelta(hours=k*1.5)).strftime("%Y-%m-%d"),
                    'description': f"IMPS / SENT / NEW_PAYEE_XYZ",
                    'debit': amt,
                    'credit': 0.0,
                    'balance': balance,
                    'transaction_type': 'IMPS',
                    'bank_name': bank,
                    'label': 1
                })
        elif scenario == 6:
            amt1 = balance * 0.70
            balance -= amt1
            user_txs.append({
                'date': fraud_date.strftime("%Y-%m-%d"),
                'description': "RTGS OUTWARD / SECURITY_UPGRADE_REF",
                'debit': amt1,
                'credit': 0.0,
                'balance': balance,
                'transaction_type': 'RTGS',
                'bank_name': bank,
                'label': 1
            })
            for k in range(2):
                amt2 = 10000.0
                balance -= amt2
                user_txs.append({
                    'date': (fraud_date + timedelta(minutes=15+k*5)).strftime("%Y-%m-%d"),
                    'description': "ATM CASH WITHDRAWAL / HIGH_RISK_LOC",
                    'debit': amt2,
                    'credit': 0.0,
                    'balance': balance,
                    'transaction_type': 'ATM',
                    'bank_name': bank,
                    'label': 1
                })
        elif scenario == 7:
            amt_in = 300000.0
            balance += amt_in
            user_txs.append({
                'date': fraud_date.strftime("%Y-%m-%d"),
                'description': "NEFT INWARD / CREDITOR_UNKNOWN_LLP",
                'debit': 0.0,
                'credit': amt_in,
                'balance': balance,
                'transaction_type': 'NEFT',
                'bank_name': bank,
                'label': 0
            })
            for k in range(5):
                amt_out = 60000.0
                balance -= amt_out
                user_txs.append({
                    'date': (fraud_date + timedelta(minutes=5+k*3)).strftime("%Y-%m-%d"),
                    'description': f"UPI / TRANSFER OUT / MULE_OUT_{k}@oksbi",
                    'debit': amt_out,
                    'credit': 0.0,
                    'balance': balance,
                    'transaction_type': 'UPI',
                    'bank_name': bank,
                    'label': 1
                })
        elif scenario == 8:
            amt = random.uniform(80000, 150000)
            balance -= amt
            user_txs.append({
                'date': fraud_date.strftime("%Y-%m-%d"),
                'description': "FOREX OUTWARD / TXN_INTL_WIRE / RECIPIENT_MALTA",
                'debit': amt,
                'credit': 0.0,
                'balance': balance,
                'transaction_type': 'RTGS',
                'bank_name': bank,
                'label': 1
            })

        # Sort the user's transactions by date
        user_txs.sort(key=lambda x: x['date'])
        df_user = pipeline.extract_raw_features(user_txs)
        user_dfs.append(df_user)

    print("Computing features for synthetic transactions...")
    df_raw = pd.concat(user_dfs, ignore_index=True)
    
    # Save the dataset
    dataset_path = os.path.join(os.path.dirname(__file__), "..", "bank_transactions_dataset.csv")
    df_raw.to_csv(dataset_path, index=False)
    print(f"Dataset generated and saved to: {dataset_path}")
    print(f"Total transactions: {len(df_raw)}")
    print(f"Fraud count: {df_raw['label'].sum()}")
    print(f"Legit count: {len(df_raw) - df_raw['label'].sum()}")
    print(f"Fraud rate: {df_raw['label'].mean() * 100:.2f}%")

def current_date_calc(start_date, month, day):
    # Calculate date safely
    res = start_date + timedelta(days=month * 30)
    try:
        return res.replace(day=day)
    except ValueError:
        # Day out of range for month (e.g. Feb 30)
        return res + timedelta(days=day-1)

if __name__ == "__main__":
    generate_balanced_dataset()
