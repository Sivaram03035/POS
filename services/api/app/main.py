from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import admin_routes, auth_routes, downloads, health, license_routes, sync, ws


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Tables are managed by Alembic migrations. We do not auto-create here.
    yield


app = FastAPI(title="POS LAN Sync Hub", version="2.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(downloads.router)
app.include_router(auth_routes.router)
app.include_router(admin_routes.router)
app.include_router(license_routes.router)
app.include_router(sync.router)
app.include_router(ws.router)


@app.get("/")
def root() -> dict:
    return {"status": "ok", "service": "pos-api"}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=False)
