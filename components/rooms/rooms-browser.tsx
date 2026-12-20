"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { RoomType } from "@prisma/client";
import { CloseCircleOutlined, QrcodeOutlined, SearchOutlined, SettingOutlined } from "@ant-design/icons";

export type RoomAvailabilityStatus = "AVAILABLE" | "BORROWED" | "MAINTENANCE" | "DISABLED";

export type RoomBrowserItem = {
  id: string;
  roomCode: string;
  roomName: string;
  building: string;
  floor: string;
  roomType: RoomType;
  capacity: number | null;
  description: string | null;
  keyCount: number;
  availabilityStatus: RoomAvailabilityStatus;
};

type RoomsBrowserProps = {
  rooms: RoomBrowserItem[];
  canManageQr: boolean;
  isAdmin: boolean;
};

const roomTypeLabels: Record<RoomType, string> = {
  COMPUTER_LAB: "ห้องปฏิบัติการคอมพิวเตอร์",
  CLASSROOM: "ห้องเรียน",
  SERVER_ROOM: "ห้องเซิร์ฟเวอร์",
  STORAGE_ROOM: "ห้องเก็บของ",
  OFFICE: "ห้องพัก/สำนักงาน",
  OTHER: "อื่นๆ",
};

const statusOptions: Array<{ value: "ALL" | RoomAvailabilityStatus; label: string }> = [
  { value: "ALL", label: "ทั้งหมด" },
  { value: "AVAILABLE", label: "ว่าง" },
  { value: "BORROWED", label: "กำลังใช้งาน" },
  { value: "MAINTENANCE", label: "ปิดปรับปรุง" },
  { value: "DISABLED", label: "ปิดใช้งาน" },
];

function statusMeta(status: RoomAvailabilityStatus) {
  switch (status) {
    case "BORROWED":
      return { className: "status-borrowed", label: "กำลังใช้งาน" };
    case "MAINTENANCE":
      return { className: "status-maintenance", label: "ปิดปรับปรุง" };
    case "DISABLED":
      return { className: "status-empty", label: "ปิดใช้งาน" };
    case "AVAILABLE":
    default:
      return { className: "status-available", label: "ว่าง" };
  }
}

export function RoomsBrowser({ rooms, canManageQr, isAdmin }: RoomsBrowserProps) {
  const [search, setSearch] = useState("");
  const [building, setBuilding] = useState("ALL");
  const [floor, setFloor] = useState("ALL");
  const [roomType, setRoomType] = useState<"ALL" | RoomType>("ALL");
  const [status, setStatus] = useState<"ALL" | RoomAvailabilityStatus>("ALL");

  const buildings = useMemo(
    () => Array.from(new Set(rooms.map((room) => room.building).filter(Boolean))).sort((a, b) => a.localeCompare(b, "th")),
    [rooms],
  );

  const floors = useMemo(() => {
    const source = building === "ALL" ? rooms : rooms.filter((room) => room.building === building);
    return Array.from(new Set(source.map((room) => room.floor).filter(Boolean))).sort((a, b) => a.localeCompare(b, "th"));
  }, [rooms, building]);

  const roomTypes = useMemo(
    () => Array.from(new Set(rooms.map((room) => room.roomType))).sort(),
    [rooms],
  );

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rooms.filter((room) => {
      if (building !== "ALL" && room.building !== building) return false;
      if (floor !== "ALL" && room.floor !== floor) return false;
      if (roomType !== "ALL" && room.roomType !== roomType) return false;
      if (status !== "ALL" && room.availabilityStatus !== status) return false;
      if (q) {
        const hay = `${room.roomCode} ${room.roomName} ${room.description ?? ""} ${room.building} ${room.floor}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rooms, search, building, floor, roomType, status]);

  const hasFilters = Boolean(search.trim()) || building !== "ALL" || floor !== "ALL" || roomType !== "ALL" || status !== "ALL";

  function clearFilters() {
    setSearch("");
    setBuilding("ALL");
    setFloor("ALL");
    setRoomType("ALL");
    setStatus("ALL");
  }

  return (
    <div className="dashboard-content">
      <div className="welcome-row">
        <div>
          <p className="eyebrow">IT ROOM KEY MANAGEMENT SYSTEM</p>
          <h1>ห้องทั้งหมด</h1>
          <p className="welcome-subtitle">
            ค้นหาและตรวจสอบสถานะห้องในวิทยาลัย ({filteredRooms.length} จาก {rooms.length} ห้อง)
          </p>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {isAdmin && (
            <Link className="outline-button" href="/admin/rooms">
              <SettingOutlined /> จัดการห้องและกุญแจ
            </Link>
          )}
          {canManageQr && (
            <Link className="primary-button" href="/rooms/qr">
              <QrcodeOutlined /> QR Code ห้องทั้งหมด
            </Link>
          )}
        </div>
      </div>

      <section
        aria-label="ค้นหาและกรองห้อง"
        style={{
          display: "grid",
          gap: 12,
          padding: 16,
          borderRadius: 16,
          border: "1px solid var(--border-color)",
          background: "var(--surface)",
          marginBottom: 16,
        }}
      >
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "8px 12px",
              borderRadius: 10,
              border: "1px solid var(--border-input)",
              background: "var(--surface-elevated)",
              color: "var(--text-primary)",
              gridColumn: "span 1",
            }}
          >
            <SearchOutlined style={{ opacity: 0.6 }} />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="ค้นหารหัสห้อง ชื่อห้อง รายละเอียด..."
              style={{ width: "100%", border: 0, outline: "none", background: "transparent", color: "var(--text-primary)" }}
              aria-label="ค้นหาห้อง"
            />
          </label>

          <select
            value={building}
            onChange={(event) => {
              setBuilding(event.target.value);
              setFloor("ALL");
            }}
            aria-label="กรองตามอาคาร"
            style={{
              padding: "8px 12px",
              borderRadius: 10,
              border: "1px solid var(--border-input)",
              background: "var(--surface-elevated)",
              color: "var(--text-primary)",
            }}
          >
            <option value="ALL">ทุกอาคาร</option>
            {buildings.map((item) => (
              <option key={item} value={item}>อาคาร {item}</option>
            ))}
          </select>

          <select
            value={floor}
            onChange={(event) => setFloor(event.target.value)}
            aria-label="กรองตามชั้น"
            style={{
              padding: "8px 12px",
              borderRadius: 10,
              border: "1px solid var(--border-input)",
              background: "var(--surface-elevated)",
              color: "var(--text-primary)",
            }}
          >
            <option value="ALL">ทุกชั้น</option>
            {floors.map((item) => (
              <option key={item} value={item}>ชั้น {item}</option>
            ))}
          </select>

          <select
            value={roomType}
            onChange={(event) => setRoomType(event.target.value as "ALL" | RoomType)}
            aria-label="กรองตามประเภทห้อง"
            style={{
              padding: "8px 12px",
              borderRadius: 10,
              border: "1px solid var(--border-input)",
              background: "var(--surface-elevated)",
              color: "var(--text-primary)",
            }}
          >
            <option value="ALL">ทุกประเภทห้อง</option>
            {roomTypes.map((item) => (
              <option key={item} value={item}>{roomTypeLabels[item]}</option>
            ))}
          </select>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {statusOptions.map((option) => {
              const active = status === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setStatus(option.value)}
                  className={active ? "primary-button" : "outline-button"}
                  style={{ padding: "4px 12px", fontSize: "0.875rem" }}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="outline-button"
              style={{ padding: "4px 12px", fontSize: "0.875rem" }}
            >
              <CloseCircleOutlined /> ล้างตัวกรอง
            </button>
          )}
        </div>
      </section>

      <section className="room-list">
        {filteredRooms.map((room) => {
          const meta = statusMeta(room.availabilityStatus);
          return (
            <Link className="room-row" href={`/rooms/${encodeURIComponent(room.roomCode)}`} key={room.id}>
              <div className="room-code">{room.roomCode.slice(0, 1)}</div>
              <div className="room-info">
                <strong>{room.roomCode} · {room.roomName}</strong>
                <span>
                  อาคาร {room.building} <i>·</i> ชั้น {room.floor} <i>·</i> {roomTypeLabels[room.roomType]}
                  {room.capacity ? <> <i>·</i> รองรับ {room.capacity} คน</> : null}
                  {room.keyCount > 0 ? <> <i>·</i> กุญแจ {room.keyCount} ดอก</> : null}
                </span>
              </div>
              <span className={`status-pill ${meta.className}`}><span />{meta.label}</span>
              <span className="room-chevron">›</span>
            </Link>
          );
        })}
        {filteredRooms.length === 0 && (
          <p className="empty-state">
            {rooms.length === 0 ? "ยังไม่มีข้อมูลห้อง" : "ไม่พบห้องที่ตรงกับเงื่อนไขการค้นหา"}
          </p>
        )}
      </section>
    </div>
  );
}
