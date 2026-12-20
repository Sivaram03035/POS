from __future__ import annotations

from typing import Any, Optional

from pydantic import BaseModel, ConfigDict, Field


# --- Generic / sync payloads ---

class SeedPayload(BaseModel):
    state: dict[str, Any]
    force: bool = False
    clientId: str | None = None


class SalePayload(BaseModel):
    sale: dict[str, Any]
    stockMoves: list[dict[str, Any]] = Field(default_factory=list)
    clientId: str | None = None


class ReturnPayload(BaseModel):
    ret: dict[str, Any]
    stockMoves: list[dict[str, Any]] = Field(default_factory=list)
    saleStatus: str | None = None
    clientId: str | None = None


class DebtCollectPayload(BaseModel):
    saleId: str
    collection: dict[str, Any]
    amountPaid: int
    balanceDue: int
    paymentStatus: str
    clientId: str | None = None


class CustomerPayload(BaseModel):
    customer: dict[str, Any]
    isUpdate: bool = False
    clientId: str | None = None


class ParkedPayload(BaseModel):
    parkedBills: list[dict[str, Any]]
    clientId: str | None = None


class HealthResponse(BaseModel):
    status: str = "ok"
    version: int = 0
    has_state: bool = False
    updated_at: str | None = None
    lan_ips: list[str] = Field(default_factory=list)
    terminals: list[dict[str, Any]] = Field(default_factory=list)
