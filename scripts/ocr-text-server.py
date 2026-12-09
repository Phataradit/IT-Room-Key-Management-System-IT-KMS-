"""Local-only HTTP bridge for OpenThai OCR Text."""

from __future__ import annotations

import base64
import io
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

TEXT_MODEL_DIR = Path(os.environ.get(
    "OPENTHAI_TEXT_MODEL_DIR",
    Path(__file__).resolve().parents[2] / "openthai-ocr" / "OpenThai2.0-OCR-Text",
))
PORT = int(os.environ.get("OPENTHAI_TEXT_PORT", "8765"))


def create_text_ocr():
    import sys

    sys.path.insert(0, str(TEXT_MODEL_DIR))
    from runtime.line_engine import LineOCR

    return LineOCR(str(TEXT_MODEL_DIR), threads=2)


class Handler(BaseHTTPRequestHandler):
    text_ocr_instance = None

    def do_GET(self):
        if self.path != "/health":
            self.send_error(404)
            return
        ready = Handler.text_ocr_instance is not None
        body = json.dumps({
            "ready": ready,
            "model": "OpenThai OCR Text 2.2.1",
        }).encode()
        self.send_response(200 if ready else 503)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path != "/text":
            self.send_error(404)
            return
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
            image = base64.b64decode(body["image"], validate=True)
            if len(image) > 20 * 1024 * 1024:
                raise ValueError("Image is over 20 MB")
            from PIL import Image

            with Image.open(io.BytesIO(image)) as page:
                result = Handler.text_ocr_instance.read(page.convert("RGB"))
            response = json.dumps(result, ensure_ascii=False).encode("utf-8")
            self.send_response(200)
        except Exception as error:
            response = json.dumps({"error": str(error)}, ensure_ascii=False).encode("utf-8")
            self.send_response(500)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(response)))
        self.end_headers()
        self.wfile.write(response)

    def log_message(self, _format, *_args):
        pass


if __name__ == "__main__":
    required_files = ("det.onnx", "rec.onnx", "rec2.onnx", "judge9.onnx")
    if not all((TEXT_MODEL_DIR / name).is_file() for name in required_files):
        raise SystemExit(f"OpenThai OCR Text 2.2.1 files are missing in {TEXT_MODEL_DIR}")
    Handler.text_ocr_instance = create_text_ocr()
    print(f"OpenThai OCR Text 2.2.1 ready at http://127.0.0.1:{PORT}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
