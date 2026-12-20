from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.licensing import get_license_status, save_license

router = APIRouter(prefix="/api/license", tags=["license"])


class LicenseActivateRequest(BaseModel):
    payload: dict[str, Any]
    signature: str


@router.get("/status")
def license_status() -> dict[str, Any]:
    return get_license_status()


@router.post("/activate")
def activate_license(body: LicenseActivateRequest) -> dict[str, Any]:
    try:
        return save_license(body.payload, body.signature)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
