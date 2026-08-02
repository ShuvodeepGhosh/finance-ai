CATEGORY_RULES = {
    "Food": ["swiggy", "zomato", "restaurant", "dominos"],
    "Transport": ["uber", "ola", "rapido", "fuel", "petrol"],
    "Shopping": ["amazon", "flipkart", "myntra"],
    "Bills": ["electricity", "mobile", "recharge", "broadband"],
    "Income": ["salary", "interest", "refund"],
    "ATM": ["atm withdrawal"],
}
import pandas as pd

RULE_FILE = "./data/raw/processed/rules/merchant_categories.csv"
# \data\raw\processed\rules\merchant_categories.csv


def load_rules():
    print(f"Loading rules from: {RULE_FILE}");
    rules_df = pd.read_csv(RULE_FILE)

    rule_dict = dict(zip(rules_df["merchant"].str.strip(), rules_df["category"].str.strip()))
    print("Loaded rules:\n", rule_dict)
    return rule_dict

def detect_category(description: str) -> str:

    desc = description.lower()

    for category, keywords in CATEGORY_RULES.items():
        for keyword in keywords:
            if keyword in desc:
                return category

    return "Others"

def categorize_transactions(df):

    df["category"] = df["description"].apply(detect_category)

    return df

def export_to_csv(df, output_path):
    df.to_csv(output_path, index=False)

def categorize_by_merchant(df):

    rules = load_rules()

    def get_category(merchant):

        merchant = merchant.lower()

        for key in rules:
            if key in merchant:
                return rules[key]

        return "Others"

    df["category"] = df["merchant"].apply(get_category)

    return df

def update_merchant_category_rule(merchant: str, category: str):
    import os
    rules = {}
    if os.path.exists(RULE_FILE):
        try:
            rules_df = pd.read_csv(RULE_FILE)
            rules = dict(zip(rules_df["merchant"].str.strip(), rules_df["category"].str.strip()))
        except Exception as e:
            print(f"Error loading existing rules: {e}")

    # Standardize merchant keys to lowercase / strip
    # Keep original case for rules mapping but compare case-insensitively or match the format
    m_clean = merchant.strip()
    # We find if there is a case-insensitive match in existing rules, delete/replace it
    m_lower = m_clean.lower()
    matching_key = None
    for k in rules:
        if k.lower() == m_lower:
            matching_key = k
            break
    
    if matching_key:
        rules[matching_key] = category.strip()
    else:
        rules[m_clean] = category.strip()

    try:
        # Ensure parent directories exist
        os.makedirs(os.path.dirname(RULE_FILE), exist_ok=True)
        new_df = pd.DataFrame(list(rules.items()), columns=["merchant", "category"])
        new_df.to_csv(RULE_FILE, index=False)
        print(f"Updated rule: {m_clean} -> {category}")
    except Exception as e:
        print(f"Error writing rules: {e}")