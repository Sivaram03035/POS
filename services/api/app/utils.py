from __future__ import annotations

from datetime import datetime, timezone


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def build_invoice_no(prefix: str, number: int, date_str: str | None = None) -> str:
    clean_prefix = (prefix or "INV").strip().upper() or "INV"
    year = datetime.now().year
    if date_str:
        try:
            year = datetime.fromisoformat(str(date_str).replace("Z", "+00:00")).year
        except ValueError:
            pass
    return f"{clean_prefix}-{year}-{max(0, int(number)):04d}"


def build_return_no(prefix: str, number: int) -> str:
    clean_prefix = (prefix or "INV").strip().upper() or "INV"
    return f"{clean_prefix}-R{max(0, int(number)):03d}"
