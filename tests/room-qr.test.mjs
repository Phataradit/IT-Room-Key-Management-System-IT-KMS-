import test from "node:test";
import assert from "node:assert/strict";
import {
  BinaryBitmap,
  HybridBinarizer,
  LuminanceSource,
  QRCodeReader,
} from "@zxing/library";
import {
  buildRoomQrCardSvg,
  buildRoomQrOnlySvg,
  buildRoomScanUrl,
  buildRoomsQrSheetSvg,
  encodeQrMatrix,
  normalizeBaseUrl,
} from "../lib/qr/room-qr.mjs";

class MatrixLuminanceSource extends LuminanceSource {
  constructor(width, height, pixels) {
    super(width, height);
    this.pixels = pixels;
  }

  getRow(y, row) {
    const width = this.getWidth();
    const out = row && row.length >= width ? row : new Uint8ClampedArray(width);
    const offset = y * width;
    for (let x = 0; x < width; x += 1) {
      out[x] = this.pixels[offset + x];
    }
    return out;
  }

  getMatrix() {
    return this.pixels;
  }
}

function decodeSvgPathQr(qrData, scale = 4) {
  const size = qrData.viewBoxSize * scale;
  const pixels = new Uint8ClampedArray(size * size).fill(255);
  const runRegex = /M(\d+) (\d+)h(\d+)v1h-\d+z/g;

  let match = runRegex.exec(qrData.pathData);
  while (match !== null) {
    const startX = Number(match[1]);
    const y = Number(match[2]);
    const runWidth = Number(match[3]);
    for (let dy = 0; dy < scale; dy += 1) {
      const py = y * scale + dy;
      for (let dx = 0; dx < runWidth * scale; dx += 1) {
        const px = startX * scale + dx;
        pixels[py * size + px] = 0;
      }
    }
    match = runRegex.exec(qrData.pathData);
  }

  const source = new MatrixLuminanceSource(size, size, pixels);
  const bitmap = new BinaryBitmap(new HybridBinarizer(source));
  return new QRCodeReader().decode(bitmap).getText();
}

test("normalizeBaseUrl and buildRoomScanUrl include token and room number", () => {
  assert.equal(normalizeBaseUrl("https://it-kms.vercel.app/"), "https://it-kms.vercel.app");
  assert.equal(normalizeBaseUrl("javascript:alert(1)"), "");

  assert.equal(
    buildRoomScanUrl("https://it-kms.vercel.app/", "tok_243_secret_1234567890", "243"),
    "https://it-kms.vercel.app/scan/tok_243_secret_1234567890?room=243",
  );
  assert.equal(
    buildRoomScanUrl("", "tok_251_secret_1234567890", "251"),
    "/scan/tok_251_secret_1234567890?room=251",
  );
});

test("QR vector path decodes back to the exact scan URL with room code", () => {
  const urls = [
    buildRoomScanUrl("https://it-kms.vercel.app", "AbCdEfGhIjKlMnOpQrStUvWxYz012345", "243"),
    buildRoomScanUrl("http://192.168.1.50:3000", "ZyXwVuTsRqPoNmLkJiHgFeDcBa987654", "251"),
  ];

  for (const url of urls) {
    const matrix = encodeQrMatrix(url);
    assert.ok(matrix.moduleCount >= 21);
    assert.ok(matrix.pathData.startsWith("M"));
    assert.equal(decodeSvgPathQr(matrix), url);
  }
});

test("buildRoomQrCardSvg, buildRoomQrOnlySvg, and buildRoomsQrSheetSvg produce valid escaped vector SVGs", () => {
  const rooms = [
    { roomCode: "243", roomName: "ห้องปฏิบัติการ 243", building: "2", floor: "4", qrToken: "token_room_243_abcdefghijklmnop" },
    { roomCode: "251", roomName: "ห้อง <251> & Lab", building: "2", floor: "5", qrToken: "token_room_251_abcdefghijklmnop" },
  ];

  const cardSvg = buildRoomQrCardSvg(
    rooms[1],
    buildRoomScanUrl("https://it-kms.vercel.app", rooms[1].qrToken, rooms[1].roomCode),
  );
  assert.ok(cardSvg.includes("<svg xmlns=\"http://www.w3.org/2000/svg\""));
  assert.ok(cardSvg.includes("251"));
  assert.ok(cardSvg.includes("ห้อง &lt;251&gt; &amp; Lab"));
  assert.ok(cardSvg.includes("<path d=\"M"));

  const onlySvg = buildRoomQrOnlySvg(
    buildRoomScanUrl("https://it-kms.vercel.app", rooms[0].qrToken, rooms[0].roomCode),
    "243",
  );
  assert.ok(onlySvg.includes("shape-rendering=\"crispEdges\""));
  assert.ok(onlySvg.includes("<path d=\"M"));

  const sheetSvg = buildRoomsQrSheetSvg(rooms, "https://it-kms.vercel.app");
  assert.ok(sheetSvg.includes("243"));
  assert.ok(sheetSvg.includes("251"));
  assert.ok(sheetSvg.includes("2 ห้อง"));
});
