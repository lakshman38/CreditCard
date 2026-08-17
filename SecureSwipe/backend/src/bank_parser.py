import os
import re
import pandas as pd
from PyPDF2 import PdfReader
from datetime import datetime

# Common schema columns:
# - Date (string, YYYY-MM-DD or raw if parsing fails)
# - Description (string)
# - Debit (float)
# - Credit (float)
# - Balance (float)
# - ReferenceNumber (string)
# - TransactionType (string: UPI, ATM, NEFT, RTGS, IMPS, POS, OTHER)
# - BankName (string)

DATE_REGEX = re.compile(
    r'\b(\d{1,2})[-/\s]([A-Za-z]{3}|\d{1,2})[-/\s](\d{2,4})\b|\b(\d{4})[-/\s](\d{1,2})[-/\s](\d{1,2})\b'
)

def detect_bank_name(text: str) -> str:
    """Helper to detect Indian bank name from statement text."""
    text_upper = text.upper()
    if "STATE BANK OF INDIA" in text_upper or "SBI" in text_upper:
        return "State Bank of India"
    elif "HDFC" in text_upper:
        return "HDFC Bank"
    elif "ICICI" in text_upper:
        return "ICICI Bank"
    elif "AXIS" in text_upper:
        return "Axis Bank"
    elif "CANARA" in text_upper:
        return "Canara Bank"
    elif "KOTAK" in text_upper:
        return "Kotak Mahindra Bank"
    elif "PUNJAB NATIONAL" in text_upper or "PNB" in text_upper:
        return "Punjab National Bank"
    elif "BANK OF BARODA" in text_upper or "BOB" in text_upper:
        return "Bank of Baroda"
    elif "UNION BANK" in text_upper:
        return "Union Bank of India"
    elif "INDUSIND" in text_upper:
        return "IndusInd Bank"
    elif "IDFC" in text_upper:
        return "IDFC First Bank"
    elif "YES BANK" in text_upper:
        return "Yes Bank"
    elif "FEDERAL BANK" in text_upper:
        return "Federal Bank"
    elif "INDIAN BANK" in text_upper:
        return "Indian Bank"
    return "Generic Bank"

def clean_amount(val) -> float:
    """Convert value to float, handling strings with commas, currency symbols, and spaces."""
    if pd.isna(val) or val is None:
        return 0.0
    if isinstance(val, (int, float)):
        return float(val)
    val_str = str(val).strip().replace(",", "")
    if not val_str or val_str.lower() in ("-", "nil", "null", "none", "0"):
        return 0.0
    # Strip non-numeric except digits, dot and minus sign
    val_cleaned = re.sub(r'[^\d.-]', '', val_str)
    try:
        return float(val_cleaned)
    except ValueError:
        return 0.0

def infer_transaction_type(description: str, debit: float, credit: float) -> str:
    """Infer transaction type based on description and amount columns."""
    desc = str(description).upper()
    if "UPI" in desc:
        return "UPI"
    elif "ATM" in desc or "WDL" in desc or "WITHDRAWAL" in desc:
        return "ATM"
    elif "NEFT" in desc:
        return "NEFT"
    elif "RTGS" in desc:
        return "RTGS"
    elif "IMPS" in desc:
        return "IMPS"
    elif "POS" in desc or "CARD" in desc or "MERCHANT" in desc:
        return "POS"
    return "OTHER"

def normalize_date(date_str: str) -> str:
    """Normalizes date string to YYYY-MM-DD format if possible, otherwise returns raw date_str."""
    if not date_str:
        return datetime.utcnow().strftime("%Y-%m-%d")
    date_str = str(date_str).strip()
    # Try various date formats
    for fmt in ("%d-%m-%Y", "%d/%m/%Y", "%Y-%m-%d", "%d-%b-%Y", "%d %b %Y", "%d/%m/%y", "%d-%m-%y"):
        try:
            return datetime.strptime(date_str, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    return date_str

def parse_csv_or_excel(file_path: str, file_name: str) -> list[dict]:
    """Parse CSV or Excel bank statement into standard transactions."""
    if file_path.lower().endswith(".csv"):
        df = pd.read_csv(file_path)
    else:
        df = pd.read_excel(file_path)

    # Simple bank name detection based on file name or columns
    file_content_str = str(df.columns.tolist()) + " " + file_name
    bank_name = detect_bank_name(file_content_str)

    # Let's map column synonyms to standardized fields
    col_mapping = {
        'date': ['date', 'txn date', 'txndate', 'transaction date', 'value date', 'txn_date'],
        'description': ['description', 'particulars', 'remarks', 'narration', 'narrative', 'txn remarks'],
        'debit': ['debit', 'dr', 'withdrawal', 'amount (debit)', 'debit (inr)', 'withdrawal (dr)'],
        'credit': ['credit', 'cr', 'deposit', 'amount (credit)', 'credit (inr)', 'deposit (cr)'],
        'balance': ['balance', 'bal', 'running balance', 'balance (inr)', 'closing balance'],
        'reference_number': ['reference number', 'ref no', 'txn ref', 'reference', 'chq/ref no', 'ref_no']
    }

    mapped_df = pd.DataFrame()
    
    # Try to find standard columns in dataframe columns
    df_cols_lower = [str(c).lower().strip() for c in df.columns]
    
    for std_col, synonyms in col_mapping.items():
        found = False
        for syn in synonyms:
            if syn in df_cols_lower:
                idx = df_cols_lower.index(syn)
                mapped_df[std_col] = df.iloc[:, idx]
                found = True
                break
        if not found:
            mapped_df[std_col] = None

    # Drop rows where Date and Description are both null (often header or footer rows)
    mapped_df = mapped_df.dropna(subset=['date', 'description'], how='all')

    transactions = []
    for _, row in mapped_df.iterrows():
        date_raw = row['date']
        if pd.isna(date_raw):
            continue
        
        desc = str(row['description']) if not pd.isna(row['description']) else ""
        debit = clean_amount(row['debit'])
        credit = clean_amount(row['credit'])
        balance = clean_amount(row['balance'])
        ref_no = str(row['reference_number']) if not pd.isna(row['reference_number']) else ""
        
        # If both debit and credit are 0, try parsing from description or other column
        if debit == 0.0 and credit == 0.0:
            # Maybe there is an 'amount' column and 'type' column
            # Check if there is an 'amount' column in the original dataframe
            amount_cols = ['amount', 'txn amount', 'value']
            type_cols = ['type', 'cr/dr', 'txn type']
            amt_val = 0.0
            type_val = 'dr'
            
            for c in df.columns:
                c_low = str(c).lower()
                if c_low in amount_cols:
                    amt_val = clean_amount(row[c])
                if c_low in type_cols:
                    type_val = str(row[c]).lower()
            
            if amt_val > 0:
                if 'cr' in type_val or 'credit' in type_val:
                    credit = amt_val
                else:
                    debit = amt_val

        tx_type = infer_transaction_type(desc, debit, credit)
        
        transactions.append({
            'date': normalize_date(date_raw),
            'description': desc,
            'debit': debit,
            'credit': credit,
            'balance': balance,
            'reference_number': ref_no,
            'transaction_type': tx_type,
            'bank_name': bank_name
        })

    return transactions

def parse_amounts_from_tokens(number_tokens: list, line: str, description: str) -> tuple[float, float, float]:
    debit = 0.0
    credit = 0.0
    balance = 0.0
    
    if len(number_tokens) >= 3:
        vals = [n[1] for n in number_tokens]
        balance = vals[-1]
        amt1 = vals[-2]
        
        line_upper = line.upper()
        if "CR" in line_upper or "CREDIT" in line_upper:
            credit = amt1
        elif "DR" in line_upper or "DEBIT" in line_upper:
            debit = amt1
        else:
            if any(x in description.upper() for x in ("UPI DR", "DEBIT", "WDL", "WITHDRAWAL", "CHARGES", "TO ")):
                debit = amt1
            else:
                credit = amt1
    elif len(number_tokens) == 2:
        amount = number_tokens[0][1]
        balance = number_tokens[1][1]
        
        line_upper = line.upper()
        if any(x in line_upper for x in ("CR", "CREDIT", "BY ", "RECEIVED", "SALARY", "INTEREST", "DEP")):
            credit = amount
        else:
            debit = amount
    elif len(number_tokens) == 1:
        val = number_tokens[0][1]
        balance = val
        
    return debit, credit, balance

def parse_pdf(file_path: str, file_name: str) -> list[dict]:
    """Parse PDF bank statements using PyPDF2."""
    reader = PdfReader(file_path)
    full_text = ""
    pages_text = []
    for page in reader.pages:
        txt = page.extract_text() or ""
        full_text += txt + "\n"
        pages_text.append(txt)

    print(f"[DEBUG parse_pdf] Parsing file: {file_path}, name: {file_name}")
    print(f"[DEBUG parse_pdf] Number of pages: {len(reader.pages)}, text length: {len(full_text)}")
    
    # Write full text to a debug file
    try:
        debug_dir = os.path.dirname(os.path.dirname(os.path.abspath(file_path)))
        debug_path = os.path.join(debug_dir, "debug_pdf_text.txt")
        with open(debug_path, "w", encoding="utf-8") as f:
            f.write(full_text)
        print(f"[DEBUG parse_pdf] Wrote extracted text to: {debug_path}")
    except Exception as err:
        print(f"[DEBUG parse_pdf] Failed to write debug log: {err}")

    bank_name = detect_bank_name(full_text)
    print(f"[DEBUG parse_pdf] Detected bank name: {bank_name}")

    # Let's extract lines that match transaction records
    transactions = []
    
    pending_date = None
    pending_desc = ""
    pending_ref = ""

    lines = full_text.split("\n")
    for line in lines:
        line = line.strip()
        if not line:
            continue
        
        date_match = DATE_REGEX.search(line)
        
        # Split line by whitespace
        parts = line.split()
        if len(parts) < 1:
            continue

        # Look for numbers (currency values) in the line
        number_tokens = []
        for p in parts:
            p_clean = p.replace(",", "").replace("Cr", "").replace("Dr", "").strip()
            p_clean = re.sub(r'^(Rs\.?|₹|\$|EUR|GBP|USD)', '', p_clean)
            p_clean = p_clean.strip()
            if p_clean.endswith("-"):
                p_clean = "-" + p_clean[:-1]
            p_clean = re.sub(r'^\(+|\)+$', '', p_clean)
            if re.match(r'^[-+]?\d*\.?\d+$', p_clean):
                try:
                    val = float(p_clean)
                    number_tokens.append((p, val))
                except ValueError:
                    pass

        # Clean reference number from line
        ref_match = re.search(r'\b\d{10,12}\b', line)
        ref_no = ref_match.group(0) if ref_match else ""

        # Case 1: Line contains a date
        if date_match:
            date_str = date_match.group(0)
            
            # If this line contains numbers, it has transaction values
            if len(number_tokens) > 0:
                # Reconstruct description (excluding date and numbers)
                desc_parts = []
                for p in parts:
                    if p == date_str:
                        continue
                    is_num = False
                    for num_tok_str, _ in number_tokens:
                        if p == num_tok_str:
                            is_num = True
                            break
                    if not is_num:
                        desc_parts.append(p)
                description = " ".join(desc_parts)
                if ref_no and ref_no in description:
                    description = description.replace(ref_no, "").strip()
                
                debit, credit, balance = parse_amounts_from_tokens(number_tokens, line, description)
                tx_type = infer_transaction_type(description, debit, credit)
                
                transactions.append({
                    'date': normalize_date(date_str),
                    'description': description.strip(),
                    'debit': debit,
                    'credit': credit,
                    'balance': balance,
                    'reference_number': ref_no,
                    'transaction_type': tx_type,
                    'bank_name': bank_name
                })
                
                # Reset pending state
                pending_date = None
                pending_desc = ""
                pending_ref = ""
            else:
                # It has a date but no numbers -> Start of a wrapped multi-line transaction
                desc_parts = [p for p in parts if p != date_str]
                pending_date = normalize_date(date_str)
                pending_desc = " ".join(desc_parts)
                pending_ref = ref_no
        
        # Case 2: Line does NOT have a date, but we have a pending date and this line contains numbers
        elif pending_date and len(number_tokens) > 0:
            desc_parts = []
            for p in parts:
                is_num = False
                for num_tok_str, _ in number_tokens:
                    if p == num_tok_str:
                        is_num = True
                        break
                if not is_num:
                    desc_parts.append(p)
            extra_desc = " ".join(desc_parts)
            
            combined_desc = (pending_desc + " " + extra_desc).strip()
            combined_ref = ref_no if ref_no else pending_ref
            if combined_ref and combined_ref in combined_desc:
                combined_desc = combined_desc.replace(combined_ref, "").strip()
            
            debit, credit, balance = parse_amounts_from_tokens(number_tokens, line, combined_desc)
            tx_type = infer_transaction_type(combined_desc, debit, credit)
            
            transactions.append({
                'date': pending_date,
                'description': combined_desc,
                'debit': debit,
                'credit': credit,
                'balance': balance,
                'reference_number': combined_ref,
                'transaction_type': tx_type,
                'bank_name': bank_name
            })
            
            # Reset pending state
            pending_date = None
            pending_desc = ""
            pending_ref = ""
            
        # Case 3: Line does NOT have a date and does NOT have numbers, but we have a pending date
        # (This is a description-only middle line of a wrapped transaction)
        elif pending_date:
            pending_desc = (pending_desc + " " + line).strip()
            if ref_no:
                pending_ref = ref_no

    # Sort transactions chronologically
    try:
        transactions.sort(key=lambda x: x['date'])
    except Exception:
        pass

    return transactions

def parse_file(file_path: str) -> list[dict]:
    """Auto-detect format and parse statement."""
    file_name = os.path.basename(file_path)
    ext = file_name.lower().split(".")[-1]
    
    if ext in ("csv", "xlsx", "xls"):
        return parse_csv_or_excel(file_path, file_name)
    elif ext == "pdf":
        return parse_pdf(file_path, file_name)
    else:
        raise ValueError(f"Unsupported file format: {ext}")
