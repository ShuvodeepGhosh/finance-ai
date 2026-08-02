from fastapi import FastAPI, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
import os
import tempfile
import pandas as pd
import json
import uuid
from typing import Dict, Any, List, Optional
from pydantic import BaseModel

from parser.transaction_parser import parse_transactions, get_excel_preview
from categorizer.transaction_categorizer import categorize_transactions, categorize_by_merchant, update_merchant_category_rule
from analytics.financial_metrics import calculate_basic_metrics, calculate_weekly_spending
from analytics.financial_health import calculate_financial_metrics, category_spending
from extractor.financial_extractor import extract_merchant
from utils.transaction_id import generate_transaction_id
from ai.financial_advisor import generate_ai_advice
class TransactionItem(BaseModel):
    id: str
    date: str
    description: str
    merchant: str
    amount: float
    type: str
    category: str
    flags: List[str]

class RuleUpdate(BaseModel):
    merchant: str
    category: str

class RecalculateRequest(BaseModel):
    transactions: List[TransactionItem]
    updateRules: Optional[List[RuleUpdate]] = None
    disable_ai: Optional[bool] = False

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Adjust in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)

@app.post("/api/analyze")
async def analyze_file(
    file: Optional[UploadFile] = File(None),
    mapping: Optional[str] = Form(None),
    temp_filename: Optional[str] = Form(None),
    disable_ai: Optional[bool] = Form(False)
) -> Dict[str, Any]:
    try:
        parsed_mapping = None
        if mapping:
            parsed_mapping = json.loads(mapping)

        # Determine file path to parse
        if temp_filename:
            # We are parsing a previously uploaded file using a custom mapping
            # Ensure the file path is safe and in UPLOAD_DIR
            safe_filename = os.path.basename(temp_filename)
            temp_filepath = os.path.join(UPLOAD_DIR, safe_filename)
            if not os.path.exists(temp_filepath):
                raise ValueError("Uploaded file session expired or not found")
        else:
            if not file:
                raise ValueError("No file uploaded")
            
            # Save uploaded content to a file in UPLOAD_DIR
            ext = os.path.splitext(file.filename)[1] or ".xlsx"
            unique_filename = f"{uuid.uuid4()}{ext}"
            temp_filepath = os.path.join(UPLOAD_DIR, unique_filename)
            
            with open(temp_filepath, "wb") as f:
                contents = await file.read()
                f.write(contents)

        # Parse transactions
        try:
            df = parse_transactions(temp_filepath, mapping=parsed_mapping)
        except ValueError as ve:
            if "Could not find required columns" in str(ve) and not mapping:
                try:
                    preview = get_excel_preview(temp_filepath)
                    return {
                        "status": "MAPPING_REQUIRED",
                        "preview_rows": preview,
                        "temp_filename": os.path.basename(temp_filepath),
                        "error": str(ve)
                    }
                except Exception:
                    raise ve
            # Cleanup temp file on failure if we are not requesting mapping
            try:
                os.remove(temp_filepath)
            except Exception:
                pass
            raise ve

        # Clean up file once successfully parsed
        try:
            os.remove(temp_filepath)
        except Exception:
            pass

        # Enhance data
        df["merchant"] = df["description"].apply(extract_merchant)
        df["transaction_id"] = df.apply(generate_transaction_id, axis=1)

        # Categorize
        df = categorize_by_merchant(df)

        # Calculate metrics
        metrics = calculate_financial_metrics(df)
        categories = category_spending(df)
        weekly_spending = calculate_weekly_spending(df)
        
        # Generate AI Advice
        if not disable_ai:
            ai_advice = generate_ai_advice(metrics, categories)
        else:
            ai_advice = ""

        # Prepare transactions for frontend
        frontend_transactions = []
        for _, row in df.iterrows():
            # Check for flags (HighSpend, etc.)
            flags = []
            if abs(row["amount"]) > 5000: # Simple threshold for mock
                flags.append("HighSpend")

            frontend_transactions.append({
                "id": str(row["transaction_id"]),
                "date": str(row["date"]),
                "description": row["description"],
                "merchant": row["merchant"],
                "amount": float(row["amount"]),
                "type": row["type"],
                "category": row["category"],
                "flags": flags
            })

        # Format Categories for Chart
        category_data = [{"name": k, "value": v} for k, v in categories.items()]

        trend_data = [{"month": f"Wk {row['week']} ({row['year']})", "income": 0, "expense": float(row['amount'])} for _, row in weekly_spending.iterrows()]

        # Format AI Insights
        insights = []
        for i, advice in enumerate(ai_advice.split('\n')):
            if advice.strip():
                insights.append({
                    "id": str(i),
                    "type": "positive" if "great" in advice.lower() or "good" in advice.lower() else "warning" if "high" in advice.lower() else "info",
                    "title": "Insight",
                    "description": advice.strip()
                })

        summary = {
            "totalIncome": metrics.get("income", 0),
            "totalExpense": metrics.get("expenses", 0),
            "netSavings": metrics.get("net_savings", 0),
            "highestSpendCategory": max(categories, key=categories.get) if categories else "N/A"
        }

        return {
            "summary": summary,
            "trendData": trend_data,
            "categoryData": category_data,
            "transactions": frontend_transactions,
            "insights": insights
        }
    except Exception as e:
        return {"error": str(e)}

@app.post("/api/recalculate")
async def recalculate_transactions(request: RecalculateRequest) -> Dict[str, Any]:
    try:
        # 1. Update rules if provided
        if request.updateRules:
            for rule in request.updateRules:
                update_merchant_category_rule(rule.merchant, rule.category)

        # 2. Build DataFrame
        rows = []
        for t in request.transactions:
            rows.append({
                "transaction_id": t.id,
                "date": t.date,
                "description": t.description,
                "merchant": t.merchant,
                "amount": t.amount,
                "type": t.type,
                "category": t.category
            })
        df = pd.DataFrame(rows)

        # 3. Calculate metrics
        metrics = calculate_financial_metrics(df)
        categories = category_spending(df)
        weekly_spending = calculate_weekly_spending(df)

        # 4. Generate AI advice
        if not request.disable_ai:
            ai_advice = generate_ai_advice(metrics, categories)
        else:
            ai_advice = ""

        # 5. Format outputs
        category_data = [{"name": k, "value": v} for k, v in categories.items()]
        trend_data = [{"month": f"Wk {row['week']} ({row['year']})", "income": 0, "expense": float(row['amount'])} for _, row in weekly_spending.iterrows()]

        insights = []
        for i, advice in enumerate(ai_advice.split('\n')):
            if advice.strip():
                insights.append({
                    "id": str(i),
                    "type": "positive" if "great" in advice.lower() or "good" in advice.lower() else "warning" if "high" in advice.lower() else "info",
                    "title": "Insight",
                    "description": advice.strip()
                })

        summary = {
            "totalIncome": metrics.get("income", 0),
            "totalExpense": metrics.get("expenses", 0),
            "netSavings": metrics.get("net_savings", 0),
            "highestSpendCategory": max(categories, key=categories.get) if categories else "N/A"
        }

        # Keep the incoming transaction structure
        frontend_transactions = []
        for t in request.transactions:
            frontend_transactions.append({
                "id": t.id,
                "date": t.date,
                "description": t.description,
                "merchant": t.merchant,
                "amount": t.amount,
                "type": t.type,
                "category": t.category,
                "flags": t.flags
            })

        return {
            "summary": summary,
            "trendData": trend_data,
            "categoryData": category_data,
            "transactions": frontend_transactions,
            "insights": insights
        }
    except Exception as e:
        return {"error": str(e)}

# Serve static frontend in production
frontend_dist = os.path.join(os.path.dirname(__file__), "frontend", "dist")
if os.path.exists(frontend_dist):
    assets_dir = os.path.join(frontend_dist, "assets")
    if os.path.exists(assets_dir):
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{catchall:path}")
    async def serve_react_app(catchall: str):
        if catchall.startswith("api"):
            return {"error": "Not Found"}
        index_file = os.path.join(frontend_dist, "index.html")
        return FileResponse(index_file)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
