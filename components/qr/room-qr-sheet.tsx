"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  buildRoomQrCardSvg,
  buildRoomQrOnlySvg,
  buildRoomScanUrl,
  buildRoomsQrSheetSvg,
  encodeQrMatrix,
  normalizeBaseUrl,
} from "@/lib/qr/room-qr.mjs";

export type RoomQrItem = {
  id: string;
  roomCode: string;
  roomName: string;
  building: string;
  floor: string;
  status: string;
  qrToken: string | null;
};

type RoomQrSheetProps = {
  rooms: RoomQrItem[];
  initialBaseUrl: string;
  initialRoomFilter?: string;
};

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadSvgText(svgText: string, filename: string) {
  const blob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
  triggerBlobDownload(blob, filename);
}

export function RoomQrSheet({
  rooms,
  initialBaseUrl,
  initialRoomFilter = "",
}: RoomQrSheetProps) {
  const [baseUrl, setBaseUrl] = useState(initialBaseUrl);
  const [search, setSearch] = useState(initialRoomFilter);
  const [buildingFilter, setBuildingFilter] = useState("ALL");
  const [statusMessage, setStatusMessage] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const buildings = useMemo(() => {
    const unique = Array.from(new Set(rooms.map((room) => room.building).filter(Boolean)));
    return unique.sort((a, b) => a.localeCompare(b, "th"));
  }, [rooms]);

  const filteredRooms = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return rooms.filter((room) => {
      if (buildingFilter !== "ALL" && room.building !== buildingFilter) return false;
      if (!needle) return true;
      return (
        room.roomCode.toLowerCase().includes(needle)
        || room.roomName.toLowerCase().includes(needle)
        || room.building.toLowerCase().includes(needle)
      );
    });
  }, [rooms, search, buildingFilter]);

  const normalizedBase = normalizeBaseUrl(baseUrl);
  const isLocalhost = normalizedBase.includes("localhost") || normalizedBase.includes("127.0.0.1");

  async function handleDownloadPng(room: RoomQrItem, qrUrl: string) {
    setBusyKey(`png-${room.id}`);
    setStatusMessage("");
    try {
      const svgString = buildRoomQrCardSvg(room, qrUrl);
      const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
      const blobUrl = URL.createObjectURL(svgBlob);
      try {
        const image = new Image();
        image.src = blobUrl;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = 840;
        canvas.height = 1060;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas unavailable");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        const pngBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
        if (!pngBlob) throw new Error("PNG export failed");
        triggerBlobDownload(pngBlob, `room-${room.roomCode}-qr.png`);
        setStatusMessage(`ดาวน์โหลด PNG ของห้อง ${room.roomCode} แล้ว`);
      } finally {
        URL.revokeObjectURL(blobUrl);
      }
    } catch {
      setStatusMessage("ไม่สามารถแปลงเป็นไฟล์ PNG ได้ กรุณาดาวน์โหลดแบบ SVG Vector แทน");
    } finally {
      setBusyKey(null);
    }
  }

  function handleDownloadCardSvg(room: RoomQrItem, qrUrl: string) {
    const svg = buildRoomQrCardSvg(room, qrUrl);
    downloadSvgText(svg, `room-${room.roomCode}-qr.svg`);
    setStatusMessage(`ดาวน์โหลด Vector SVG (การ์ด) ของห้อง ${room.roomCode} แล้ว`);
  }

  function handleDownloadQrOnlySvg(room: RoomQrItem, qrUrl: string) {
    const svg = buildRoomQrOnlySvg(qrUrl, `ห้อง ${room.roomCode}`);
    downloadSvgText(svg, `room-${room.roomCode}-qr-only.svg`);
    setStatusMessage(`ดาวน์โหลด Vector SVG (เฉพาะ QR) ของห้อง ${room.roomCode} แล้ว`);
  }

  function handleDownloadAllSheetSvg() {
    const validRooms = filteredRooms.filter((room) => Boolean(room.qrToken));
    if (validRooms.length === 0) return;
    const sheetSvg = buildRoomsQrSheetSvg(validRooms, baseUrl, { columns: 3 });
    downloadSvgText(sheetSvg, `it-kms-rooms-qr-${validRooms.length}.svg`);
    setStatusMessage(`ดาวน์โหลด Vector SVG รวม ${validRooms.length} ห้องเรียบร้อยแล้ว`);
  }

  async function handleCopyUrl(roomCode: string, qrUrl: string) {
    try {
      await navigator.clipboard.writeText(qrUrl);
      setStatusMessage(`คัดลอกลิงก์สแกนห้อง ${roomCode} แล้ว`);
    } catch {
      setStatusMessage(`ลิงก์ห้อง ${roomCode}: ${qrUrl}`);
    }
  }

  return (
    <div className="qr-sheet-container">
      <section className="detail-card qr-toolbar no-print">
        <div className="qr-toolbar-grid">
          <label className="qr-field qr-field-wide">
            <span>Base URL ใน QR Code (สำหรับสแกนจากมือถือหรือโดเมนจริง)</span>
            <div className="qr-url-row">
              <input
                type="url"
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.target.value)}
                placeholder="เช่น https://your-app.vercel.app หรือ http://192.168.1.50:3000"
              />
              <button
                type="button"
                className="outline-button"
                onClick={() => setBaseUrl(window.location.origin)}
              >
                ใช้ URL ปัจจุบัน
              </button>
            </div>
            <small className="qr-hint">
              {isLocalhost
                ? "คำเตือน: localhost ใช้สแกนทดสอบบนเครื่องนี้เท่านั้น หากสแกนจากกล้องมือถือใน Wi-Fi เดียวกัน ให้เปลี่ยนเป็น IP ของเครื่อง (เช่น http://192.168.x.x:3000) หรือเปิดผ่านลิงก์ Vercel"
                : normalizedBase
                  ? `QR ทั้งหมดชี้ไปที่ ${normalizedBase}/scan/<token>?room=<เลขห้อง>`
                  : "กำลังใช้ Relative Path (/scan/<token>?room=<เลขห้อง>) ซึ่งใช้สแกนผ่านหน้า /scan ในแอปได้"}
            </small>
          </label>

          <label className="qr-field">
            <span>ค้นหาเลขห้อง / ชื่อห้อง</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="เช่น 243, 251..."
            />
          </label>

          <label className="qr-field">
            <span>อาคาร</span>
            <select
              value={buildingFilter}
              onChange={(event) => setBuildingFilter(event.target.value)}
            >
              <option value="ALL">ทุกอาคาร ({rooms.length})</option>
              {buildings.map((building) => (
                <option key={building} value={building}>อาคาร {building}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="qr-toolbar-actions">
          <button
            type="button"
            className="primary-button"
            onClick={() => window.print()}
            disabled={filteredRooms.length === 0}
          >
            พิมพ์ทั้งหมด ({filteredRooms.length} ห้อง)
          </button>
          <button
            type="button"
            className="outline-button"
            onClick={handleDownloadAllSheetSvg}
            disabled={filteredRooms.length === 0}
          >
            ดาวน์โหลด Vector SVG รวมทุกห้อง
          </button>
          {statusMessage && <span className="qr-status-toast" role="status">{statusMessage}</span>}
        </div>
      </section>

      <section className="qr-sheet-grid" aria-label="รายการ QR Code ห้องทั้งหมด">
        {filteredRooms.map((room) => {
          if (!room.qrToken) return null;
          const qrUrl = buildRoomScanUrl(baseUrl, room.qrToken, room.roomCode);
          const matrix = encodeQrMatrix(qrUrl);
          const qrBoxSize = 264;
          const qrX = 78;
          const qrY = 178;
          const scale = qrBoxSize / matrix.viewBoxSize;

          return (
            <article className="qr-room-card" key={room.id}>
              <div className="qr-vector-wrap">
                <svg
                  className="qr-vector-svg"
                  viewBox="0 0 420 530"
                  role="img"
                  aria-label={`QR Code ห้อง ${room.roomCode}`}
                >
                  <rect x="1" y="1" width="418" height="528" rx="22" fill="#ffffff" stroke="#d5e0ec" strokeWidth="2" />
                  <rect x="1" y="1" width="418" height="12" rx="6" fill="#1d4f91" />
                  <text
                    x="210"
                    y="42"
                    textAnchor="middle"
                    fontSize="13"
                    fontWeight="700"
                    letterSpacing="1.6"
                    fill="#245ca6"
                  >
                    IT-KMS · ROOM QR CODE
                  </text>
                  <text
                    x="210"
                    y="108"
                    textAnchor="middle"
                    fontSize="56"
                    fontWeight="800"
                    fill="#112842"
                  >
                    {room.roomCode}
                  </text>
                  <text
                    x="210"
                    y="136"
                    textAnchor="middle"
                    fontSize="16"
                    fontWeight="600"
                    fill="#344b63"
                  >
                    {room.roomName}
                  </text>
                  <text
                    x="210"
                    y="158"
                    textAnchor="middle"
                    fontSize="13"
                    fontWeight="500"
                    fill="#6b7c8e"
                  >
                    อาคาร {room.building} · ชั้น {room.floor}
                  </text>
                  <rect
                    x={qrX - 10}
                    y={qrY - 10}
                    width={qrBoxSize + 20}
                    height={qrBoxSize + 20}
                    rx="14"
                    fill="#ffffff"
                    stroke="#e5ebf2"
                    strokeWidth="1.5"
                  />
                  <g transform={`translate(${qrX},${qrY}) scale(${scale.toFixed(6)})`}>
                    <rect x="0" y="0" width={matrix.viewBoxSize} height={matrix.viewBoxSize} fill="#ffffff" />
                    <path d={matrix.pathData} fill="#0e1d2c" shapeRendering="crispEdges" />
                  </g>
                  <text
                    x="210"
                    y="478"
                    textAnchor="middle"
                    fontSize="15"
                    fontWeight="700"
                    fill="#1c3552"
                  >
                    สแกนเพื่อยืม-คืนห้อง {room.roomCode}
                  </text>
                  <text
                    x="210"
                    y="502"
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="500"
                    fill="#7c8d9e"
                  >
                    ROOM {room.roomCode}
                  </text>
                </svg>
              </div>

              <div className="qr-card-controls no-print">
                <div className="qr-card-buttons">
                  <button
                    type="button"
                    className="outline-button qr-mini-button"
                    onClick={() => handleDownloadCardSvg(room, qrUrl)}
                  >
                    SVG (การ์ด)
                  </button>
                  <button
                    type="button"
                    className="outline-button qr-mini-button"
                    onClick={() => handleDownloadQrOnlySvg(room, qrUrl)}
                  >
                    SVG (เฉพาะ QR)
                  </button>
                  <button
                    type="button"
                    className="outline-button qr-mini-button"
                    disabled={busyKey === `png-${room.id}`}
                    onClick={() => void handleDownloadPng(room, qrUrl)}
                  >
                    {busyKey === `png-${room.id}` ? "กำลังสร้าง..." : "PNG"}
                  </button>
                </div>
                <div className="qr-card-links">
                  <button
                    type="button"
                    className="text-link qr-copy-button"
                    onClick={() => void handleCopyUrl(room.roomCode, qrUrl)}
                  >
                    คัดลอกลิงก์
                  </button>
                  <Link
                    className="text-link"
                    href={`/scan/${encodeURIComponent(room.qrToken)}?room=${encodeURIComponent(room.roomCode)}`}
                  >
                    ทดสอบยืม-คืนห้องนี้ →
                  </Link>
                </div>
              </div>
            </article>
          );
        })}

        {filteredRooms.length === 0 && (
          <p className="empty-state">ไม่พบห้องที่ตรงกับคำค้นหา</p>
        )}
      </section>
    </div>
  );
}
