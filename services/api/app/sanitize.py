from __future__ import annotations

import copy
from typing import Any


def sanitize_for_biller(state: dict[str, Any]) -> dict[str, Any]:
    """Strip sensitive admin-only financials from a full state blob."""
    if not state:
        return {}

    products = []
    for p in state.get("products", []):
        clean_p = {k: v for k, v in p.items() if k != "purchase_price"}
        products.append(clean_p)

    sales = []
    for s in state.get("sales", []):
        clean_items = [
            {k: v for k, v in it.items() if k != "cost_price"}
            for it in (s.get("items") or [])
        ]
        sales.append({**s, "items": clean_items})

    companies = [
        {k: v for k, v in c.items() if k not in ("opening_cash", "opening_bank")}
        for c in state.get("companies", [])
    ]

    return {
        "schemaVersion": state.get("schemaVersion", 4),
        "seeded": state.get("seeded", True),
        "demo": state.get("demo", False),
        "activeCompanyId": state.get("activeCompanyId"),
        "companies": companies,
        "products": products,
        "categories": state.get("categories", []),
        "customers": state.get("customers", []),
        "sales": sales,
        "returns": state.get("returns", []),
        "parkedBills": state.get("parkedBills", []),
        "settings": state.get("settings", {}),
        "counters": {"return": (state.get("counters") or {}).get("return", 0)},
    }
