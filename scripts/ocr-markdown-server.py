"""Local-only bridge for OpenThai OCR Text, with lazy OCR Markdown fallback."""

from __future__ import annotations

import base64
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

MODEL_DIR = Path(os.environ.get(
    "OPENTHAI_MARKDOWN_MODEL_DIR",
    Path(__file__).resolve().parents[2] / "openthai-ocr" / "OpenThai2.0-OCR-Markdown",
))
TEXT_MODEL_DIR = Path(os.environ.get(
    "OPENTHAI_TEXT_MODEL_DIR",
    Path(__file__).resolve().parents[2] / "openthai-ocr" / "OpenThai2.0-OCR-Text",
))
PORT = int(os.environ.get("OPENTHAI_MARKDOWN_PORT", "8765"))
MODULE_CACHE = Path(__file__).resolve().parents[1] / "tmp" / "huggingface-modules"
MODULE_CACHE.mkdir(parents=True, exist_ok=True)
os.environ.setdefault("HF_MODULES_CACHE", str(MODULE_CACHE))


def create_parser():
    import torch
    from nemotron_parse.inference import DocumentParser, GenerationSettings, TransformersBackend
    from transformers import AutoModel, AutoProcessor

    device = os.environ.get("OPENTHAI_MARKDOWN_DEVICE", "auto")
    if device == "auto":
        free_bytes = torch.cuda.mem_get_info()[0] if torch.cuda.is_available() else 0
        device = "cuda" if free_bytes >= 4 * 1024**3 else "cpu"
    dtype = torch.bfloat16 if device == "cuda" and torch.cuda.is_bf16_supported() else torch.float32
    try:
        model = AutoModel.from_pretrained(MODEL_DIR, trust_remote_code=True, dtype=dtype).to(device).eval()
    except (RuntimeError, MemoryError):
        if device != "cuda":
            raise
        torch.cuda.empty_cache()
        print("GPU memory was insufficient; loading OpenThai Markdown on CPU", flush=True)
        device = "cpu"
        model = AutoModel.from_pretrained(MODEL_DIR, trust_remote_code=True, dtype=torch.float32).to(device).eval()
    processor = AutoProcessor.from_pretrained(MODEL_DIR, trust_remote_code=True)

    class Backend(TransformersBackend):
        def __call__(self, image, *, prompt, **kwargs):
            return super().__call__(image, prompt="\n" + prompt, **kwargs)

    return DocumentParser(backend=Backend(model, processor), fullpage=GenerationSettings(temperature=0))


def create_text_ocr():
    import sys
    sys.path.insert(0, str(TEXT_MODEL_DIR))
    from runtime.line_engine import LineOCR
    return LineOCR(str(TEXT_MODEL_DIR), threads=2)


class Handler(BaseHTTPRequestHandler):
    parser_instance = None
    text_ocr_instance = None

    def do_GET(self):
        if self.path != "/health":
            self.send_error(404)
            return
        ready = Handler.text_ocr_instance is not None
        body = json.dumps({
            "ready": ready,
            "primaryModel": "OpenThai 2.2 OCR Text",
            "markdownLoaded": Handler.parser_instance is not None,
        }).encode()
        self.send_response(200 if ready else 503)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path not in ("/parse", "/text"):
            self.send_error(404)
            return
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
            image = base64.b64decode(body["image"], validate=True)
            if len(image) > 20 * 1024 * 1024:
                raise ValueError("Image is over 20 MB")
            from PIL import Image
            import io
            with Image.open(io.BytesIO(image)) as page:
                if self.path == "/text":
                    result = Handler.text_ocr_instance.read(page.convert("RGB"))
                else:
                    if Handler.parser_instance is None:
                        Handler.parser_instance = create_parser()
                    result = Handler.parser_instance.parse(page.convert("RGB"), mode="single")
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
    if not all((TEXT_MODEL_DIR / name).is_file() for name in ("det.onnx", "rec.onnx", "rec2.onnx", "judge9.onnx")):
        raise SystemExit(f"OpenThai OCR Text 2.2.1 files are missing in {TEXT_MODEL_DIR}")
    if not (MODEL_DIR / "model.safetensors").is_file():
        print(f"OpenThai OCR Markdown 2.2.2 is not installed; the Text OCR service will still run.", flush=True)
    Handler.text_ocr_instance = create_text_ocr()
    print(f"OpenThai OCR Text 2.2.1 ready at http://127.0.0.1:{PORT}; Markdown loads only when /parse is requested")
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
