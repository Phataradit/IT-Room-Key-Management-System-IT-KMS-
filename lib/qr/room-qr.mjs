import {
  EncodeHintType,
  QRCodeDecoderErrorCorrectionLevel,
  QRCodeEncoder,
} from "@zxing/library";

const DEFAULT_QUIET_ZONE = 4;

export function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function normalizeBaseUrl(input) {
  const trimmed = String(input ?? "").trim();
  if (!trimmed) return "";

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "";
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, "");
  } catch {
    return "";
  }
}

export function buildRoomScanUrl(baseUrl, qrToken, roomCode) {
  const token = String(qrToken ?? "").trim();
  if (!token) {
    throw new Error("Room qrToken is required to build scan URL");
  }

  const normalizedBase = normalizeBaseUrl(baseUrl);
  const path = `/scan/${encodeURIComponent(token)}?room=${encodeURIComponent(String(roomCode ?? "").trim())}`;
  return normalizedBase ? `${normalizedBase}${path}` : path;
}

export function encodeQrMatrix(value, options = {}) {
  const text = String(value ?? "");
  if (!text) {
    throw new Error("QR content cannot be empty");
  }

  const quietZone = Number.isInteger(options.quietZone) && options.quietZone >= 0
    ? options.quietZone
    : DEFAULT_QUIET_ZONE;

  const hints = new Map();
  hints.set(EncodeHintType.CHARACTER_SET, "UTF-8");
  hints.set(EncodeHintType.MARGIN, quietZone);

  const code = QRCodeEncoder.encode(text, QRCodeDecoderErrorCorrectionLevel.M, hints);
  const matrix = code.getMatrix();
  if (!matrix) {
    throw new Error("Failed to generate QR matrix");
  }

  const moduleCount = matrix.getWidth();
  const viewBoxSize = moduleCount + quietZone * 2;
  const commands = [];

  for (let y = 0; y < moduleCount; y += 1) {
    let x = 0;
    while (x < moduleCount) {
      if (matrix.get(x, y) === 1) {
        const startX = x;
        while (x < moduleCount && matrix.get(x, y) === 1) {
          x += 1;
        }
        const runWidth = x - startX;
        commands.push(`M${startX + quietZone} ${y + quietZone}h${runWidth}v1h-${runWidth}z`);
      } else {
        x += 1;
      }
    }
  }

  return {
    moduleCount,
    quietZone,
    viewBoxSize,
    pathData: commands.join(""),
  };
}

function buildCardInnerMarkup(room, qrUrl, offsetX = 0, offsetY = 0) {
  const qr = encodeQrMatrix(qrUrl);
  const qrBoxSize = 264;
  const qrX = 78;
  const qrY = 178;
  const scale = qrBoxSize / qr.viewBoxSize;

  const roomCode = escapeXml(room.roomCode);
  const roomName = escapeXml(room.roomName);
  const location = escapeXml(`อาคาร ${room.building} · ชั้น ${room.floor}`);
  const scanCaption = escapeXml(`สแกนเพื่อยืม-คืนห้อง ${room.roomCode}`);

  const lines = [
    `<g transform="translate(${offsetX},${offsetY})">`,
    `<rect x="1" y="1" width="418" height="528" rx="22" fill="#ffffff" stroke="#d5e0ec" stroke-width="2" />`,
    `<rect x="1" y="1" width="418" height="12" rx="6" fill="#1d4f91" />`,
    `<text x="210" y="42" text-anchor="middle" font-family="'Segoe UI','Noto Sans Thai',sans-serif" font-size="13" font-weight="700" letter-spacing="1.6" fill="#245ca6">IT-KMS · ROOM QR CODE</text>`,
    `<text x="210" y="108" text-anchor="middle" font-family="'Segoe UI','Noto Sans Thai',sans-serif" font-size="56" font-weight="800" fill="#112842">${roomCode}</text>`,
    `<text x="210" y="136" text-anchor="middle" font-family="'Segoe UI','Noto Sans Thai',sans-serif" font-size="16" font-weight="600" fill="#344b63">${roomName}</text>`,
    `<text x="210" y="158" text-anchor="middle" font-family="'Segoe UI','Noto Sans Thai',sans-serif" font-size="13" font-weight="500" fill="#6b7c8e">${location}</text>`,
    `<rect x="${qrX - 10}" y="${qrY - 10}" width="${qrBoxSize + 20}" height="${qrBoxSize + 20}" rx="14" fill="#ffffff" stroke="#e5ebf2" stroke-width="1.5" />`,
    `<g transform="translate(${qrX},${qrY}) scale(${scale.toFixed(6)})">`,
    `<rect x="0" y="0" width="${qr.viewBoxSize}" height="${qr.viewBoxSize}" fill="#ffffff" />`,
    `<path d="${qr.pathData}" fill="#0e1d2c" shape-rendering="crispEdges" />`,
    `</g>`,
    `<text x="210" y="478" text-anchor="middle" font-family="'Segoe UI','Noto Sans Thai',sans-serif" font-size="15" font-weight="700" fill="#1c3552">${scanCaption}</text>`,
    `<text x="210" y="502" text-anchor="middle" font-family="'Segoe UI',monospace" font-size="11" font-weight="500" fill="#7c8d9e">ROOM ${roomCode}</text>`,
    `</g>`,
  ];

  return lines.join("");
}

export function buildRoomQrCardSvg(room, qrUrl) {
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="530" viewBox="0 0 420 530" role="img" aria-label="QR Code ห้อง ${escapeXml(room.roomCode)}">`,
    `<rect width="420" height="530" fill="#ffffff" />`,
    buildCardInnerMarkup(room, qrUrl, 0, 0),
    `</svg>`,
  ].join("");
}

export function buildRoomQrOnlySvg(qrUrl, label) {
  const qr = encodeQrMatrix(qrUrl);
  const aria = escapeXml(label ? `QR Code ${label}` : "QR Code");
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 ${qr.viewBoxSize} ${qr.viewBoxSize}" shape-rendering="crispEdges" role="img" aria-label="${aria}">`,
    `<rect width="${qr.viewBoxSize}" height="${qr.viewBoxSize}" fill="#ffffff" />`,
    `<path d="${qr.pathData}" fill="#0e1d2c" />`,
    `</svg>`,
  ].join("");
}

export function buildRoomsQrSheetSvg(rooms, baseUrl, options = {}) {
  const columns = Number.isInteger(options.columns) && options.columns >= 1 ? options.columns : 3;
  const cardWidth = 420;
  const cardHeight = 530;
  const gap = 28;
  const margin = 36;
  const headerHeight = 64;

  const list = Array.isArray(rooms) ? rooms.filter((room) => Boolean(room?.qrToken)) : [];
  const rows = Math.max(1, Math.ceil(list.length / columns));
  const width = margin * 2 + columns * cardWidth + (columns - 1) * gap;
  const height = margin * 2 + headerHeight + rows * cardHeight + (rows - 1) * gap;

  const cards = list.map((room, index) => {
    const col = index % columns;
    const row = Math.floor(index / columns);
    const x = margin + col * (cardWidth + gap);
    const y = margin + headerHeight + row * (cardHeight + gap);
    const qrUrl = buildRoomScanUrl(baseUrl, room.qrToken, room.roomCode);
    return buildCardInnerMarkup(room, qrUrl, x, y);
  });

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="QR Code ห้องทั้งหมด IT-KMS">`,
    `<rect width="${width}" height="${height}" fill="#f6f9fc" />`,
    `<text x="${margin}" y="${margin + 26}" font-family="'Segoe UI','Noto Sans Thai',sans-serif" font-size="24" font-weight="800" fill="#112842">IT-KMS · QR Code ห้องทั้งหมด (${list.length} ห้อง)</text>`,
    `<text x="${margin}" y="${margin + 48}" font-family="'Segoe UI','Noto Sans Thai',sans-serif" font-size="13" font-weight="500" fill="#5e7083">${escapeXml(normalizeBaseUrl(baseUrl) || "Relative /scan URL")}</text>`,
    cards.join(""),
    `</svg>`,
  ].join("");
}
