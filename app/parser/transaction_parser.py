import os
import pandas as pd


def _extract_name_from_field(field: str) -> str | None:
    """Extract the display name from fields like 'id@bank(Name Surname)'."""
    if not field or not isinstance(field, str):
        return None

    if "(" in field and ")" in field:
        start = field.find("(") + 1
        end = field.rfind(")")
        name = field[start:end].strip()
        if name:
            return name.lower()

    return None


def _parse_html_transactions(df: pd.DataFrame) -> pd.DataFrame:
    df.columns = [c.strip().lower() for c in df.columns]
    print(f"Found columns in HTML: {df.columns.tolist()}")

    required_columns = {
        "time",
        "bank name",
        "account number",
        "sender",
        "receiver",
        "payment id/reference number",
        "pay/collect",
        "amount (in rs.)",
        "dr/cr",
    }

    missing = required_columns - set(df.columns)
    if missing:
        raise ValueError(f"Missing columns in HTML file: {missing}")

    clean_rows = []

    for _, row in df.iterrows():
        date_val = row.get("date") if "date" in row.index else None
        time_val = row.get("time")

        date_time_val = None
        if pd.notna(date_val) and pd.notna(time_val):
            date_time_val = f"{date_val} {time_val}"
        elif pd.notna(date_val):
            date_time_val = date_val
        elif pd.notna(time_val):
            date_time_val = time_val

        date_time = None
        if pd.notna(date_time_val):
            try:
                date_time = pd.to_datetime(date_time_val, dayfirst=True)
            except Exception:
                date_time = None

        dr_cr = str(row.get("dr/cr", "")).strip().upper()
        amount_raw = row.get("amount (in rs.)")

        if pd.isna(amount_raw) or not str(amount_raw).strip():
            continue

        try:
            amount = float(str(amount_raw).replace(",", ""))
        except Exception:
            continue

        txn_type = "credit" if "CR" in dr_cr else "debit"

        sender = str(row.get("sender", "")).strip()
        receiver = str(row.get("receiver", "")).strip()
        pay_collect = str(row.get("pay/collect", "")).strip()
        payment_ref = str(row.get("payment id/reference number", "")).strip()

        description = " | ".join(
            [x for x in [pay_collect, payment_ref, sender, receiver] if x]
        )

        merchant = None
        if txn_type == "debit":
            merchant = _extract_name_from_field(receiver) or receiver
        else:
            merchant = _extract_name_from_field(sender) or sender

        clean_rows.append({
            "date": date_time,
            "description": description,
            "amount": amount,
            "type": txn_type,
            "balance": None,
            "merchant": merchant,
        })

    return pd.DataFrame(clean_rows)


def get_excel_preview(file_path: str, max_rows: int = 50) -> list:
    _, ext = os.path.splitext(file_path)
    ext = ext.lower()
    if ext not in [".xls", ".xlsx"]:
        raise ValueError(f"Unsupported file type: {ext}")
    df = pd.read_excel(file_path, header=None)
    preview_rows = []
    for _, row in df.head(max_rows).iterrows():
        row_list = ["" if pd.isna(x) else str(x).strip() for x in row]
        preview_rows.append(row_list)
    return preview_rows


def parse_transactions(file_path: str, mapping: dict = None) -> pd.DataFrame:
    _, ext = os.path.splitext(file_path)
    ext = ext.lower()

    if ext in [".html", ".htm"]:
        tables = pd.read_html(file_path)
        if not tables:
            raise ValueError("No table found in HTML file")
        return _parse_html_transactions(tables[0])

    if ext not in [".xls", ".xlsx"]:
        raise ValueError(f"Unsupported file type: {ext}")

    df = pd.read_excel(file_path, header=None)
    
    if mapping:
        header_row_idx = mapping.get("header_row_idx", 0)
        date_idx = mapping.get("date")
        desc_idx = mapping.get("description")
        dr_idx = mapping.get("debit")
        cr_idx = mapping.get("credit")
        bal_idx = mapping.get("balance")
        
        # Verify indices
        if any(idx is None for idx in [date_idx, desc_idx, dr_idx, cr_idx, bal_idx]):
            raise ValueError("Invalid column mapping provided")
    else:
        header_row_idx = None
        date_idx = desc_idx = dr_idx = cr_idx = bal_idx = None

        for idx, row in df.iterrows():
            cells = [str(x).strip().lower() if pd.notna(x) else "" for x in row]
            
            d_idx = next((i for i, c in enumerate(cells) if c in ["txn date", "date"]), None)
            ds_idx = next((i for i, c in enumerate(cells) if c in ["description", "narration"]), None)
            dr = next((i for i, c in enumerate(cells) if c in ["dr amount", "withdrawal amt.", "withdrawal amt", "withdrawal"]), None)
            cr = next((i for i, c in enumerate(cells) if c in ["cr amount", "deposit amt.", "deposit amt", "deposit"]), None)
            bal = next((i for i, c in enumerate(cells) if c in ["balance", "closing balance"]), None)

            if d_idx is not None and ds_idx is not None and dr is not None and cr is not None and bal is not None:
                header_row_idx = idx
                date_idx, desc_idx, dr_idx, cr_idx, bal_idx = d_idx, ds_idx, dr, cr, bal
                break

        if header_row_idx is None:
            raise ValueError("Could not find required columns (Date, Description/Narration, Debit/Withdrawal, Credit/Deposit, Balance) in Excel sheet")

    clean_rows = []
    for _, row in df.iloc[header_row_idx + 1:].iterrows():
        # Check if the row is completely empty (all cells are NaN or empty strings)
        if all(pd.isna(x) or str(x).strip() == "" for x in row):
            break

        def get_cell(row_data, idx):
            if idx is not None and idx < len(row_data):
                return row_data.iloc[idx]
            return None

        txn_date = get_cell(row, date_idx)
        desc = get_cell(row, desc_idx)
        dr = get_cell(row, dr_idx)
        cr = get_cell(row, cr_idx)
        balance = get_cell(row, bal_idx)

        if pd.isna(txn_date) and pd.isna(desc):
            continue

        def clean_val(val):
            if pd.isna(val):
                return None
            val_str = str(val).strip().replace(",", "")
            if not val_str or val_str == "." or "***" in val_str:
                return None
            try:
                return float(val_str)
            except ValueError:
                return None

        dr_val = clean_val(dr)
        cr_val = clean_val(cr)

        if dr_val is not None and dr_val > 0:
            amount = dr_val
            txn_type = "debit"
        elif cr_val is not None and cr_val > 0:
            amount = cr_val
            txn_type = "credit"
        else:
            continue

        try:
            txn_date = pd.to_datetime(txn_date, dayfirst=True)
        except Exception:
            continue

        clean_rows.append({
            "date": txn_date,
            "description": str(desc).strip() if pd.notna(desc) else "",
            "amount": float(amount),
            "type": txn_type,
            "balance": balance
        })

    return pd.DataFrame(clean_rows)
        

  


# print(parse_transactions("PNB_Statement_Jan2026.xlsx"))