"""Static companion downloads served over the LAN by the POS API.

The Electron admin shell is loaded from ``file://`` and the Vite dev server is
not running in an installed deployment, so pairing/APK QR codes must point at
this HTTP origin instead of the renderer's location.
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

router = APIRouter()

APK_FILENAME = "pos-add-product.apk"
APK_MEDIA_TYPE = "application/vnd.android.package-archive"


def resolve_apk_path() -> Path | None:
    """Find the companion APK in packaged, configured, or source layouts."""
    configured = os.getenv("POS_APK_PATH")
    candidates: list[Path] = []
    if configured:
        candidates.append(Path(configured).expanduser())

    if getattr(sys, "frozen", False):
        # pos-server.exe ships the APK in dist/pos-server/downloads.
        candidates.append(Path(sys.executable).resolve().parent / "downloads" / APK_FILENAME)

    candidates.extend(
        [
            Path.cwd() / "downloads" / APK_FILENAME,
            # Source checkout: services/api/app/api/downloads.py -> repo root.
            Path(__file__).resolve().parents[4] / "frontend" / "public" / "downloads" / APK_FILENAME,
        ]
    )

    for candidate in candidates:
        if candidate.is_file():
            return candidate
    return None


@router.get("/downloads/pos-add-product.apk", include_in_schema=False)
def download_apk() -> FileResponse:
    path = resolve_apk_path()
    if path is None:
        raise HTTPException(
            status_code=404,
            detail=(
                "Companion APK is not installed. Rebuild the release or set "
                "POS_APK_PATH to pos-add-product.apk."
            ),
        )
    return FileResponse(
        path,
        media_type=APK_MEDIA_TYPE,
        filename=APK_FILENAME,
        headers={"Cache-Control": "no-cache"},
    )
