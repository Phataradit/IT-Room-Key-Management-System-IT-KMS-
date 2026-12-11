"""FastAPI server for OpenThai OCR Text v2.2.1 deployed on Vercel Python."""

from __future__ import annotations

import base64
import binascii
import hmac
import os
import sys
import threading
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel

MODEL_DIR = Path(__file__).resolve().parent / "model"
if str(MODEL_DIR) not in sys.path:
    sys.path.insert(0, str(MODEL_DIR))

from runtime.line_engine import LineOCR  # noqa: E402

app = FastAPI(title="IT-KMS OpenThai OCR Text API", version="2.2.1")

_ocr_lock = threading.Lock()
_ocr_engine: LineOCR | None = None


def get_ocr_engine() -> LineOCR:
    global _ocr_engine
    if _ocr_engine is None:
        with _ocr_lock:
            if _ocr_engine is None:
                _ocr_engine = LineOCR(str(MODEL_DIR), threads=2)
    return _ocr_engine


class OcrRequest(BaseModel):
    image: str


def verify_bearer_token(authorization: str | None) -> None:
    expected = os.environ.get("ROOM_SCHEDULE_OPENTHAI_API_KEY", "").strip()
    if not expected:
        return
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing Bearer token")
    provided = authorization[7:].strip()
    if not hmac.compare_digest(provided, expected):
        raise HTTPException(status_code=401, detail="Invalid Bearer token")


def decode_base64_image(raw: str) -> bytes:
    payload = raw.strip()
    if payload.startswith("data:") and ";base64," in payload:
        payload = payload.split(";base64,", 1)[1]
    if not payload:
        raise HTTPException(status_code=400, detail="Image payload is empty")
    try:
        return base64.b64decode(payload, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise HTTPException(status_code=400, detail="Invalid base64 image payload") from exc


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "ok": True,
        "model": "OpenThai2.2-OCR-Text-20261127",
        "version": "2.2.1",
    }


@app.post("/text")
def recognize_text(
    body: OcrRequest,
    authorization: str | None = Header(default=None),
) -> dict[str, Any]:
    verify_bearer_token(authorization)
    image_bytes = decode_base64_image(body.image)
    ocr = get_ocr_engine()
    result = ocr.read(image_bytes)
    return {
        "text": result.get("text", ""),
        "lines": result.get("lines", []),
    }
