import Link from "next/link";
import { headers } from "next/headers";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { RoomQrSheet } from "@/components/qr/room-qr-sheet";
import { requireRole } from "@/lib/auth/guards";
import { getRoleLabel } from "@/lib/auth/roles";
import { ensureActiveRoomsHaveQrTokens } from "@/lib/qr/room-tokens";

export const instant = false;

async function resolveInitialBaseUrl() {
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
  if (!host) return "";
  const forwardedProto = headerList.get("x-forwarded-proto");
  const protocol = forwardedProto ?? (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  return `${protocol}://${host}`;
}

export default async function RoomsQrPage({
  searchParams,
}: {
  searchParams: Promise<{ room?: string }>;
}) {
  const user = await requireRole(["ADMIN", "TEACHER"], "/rooms/qr");
  const [rooms, query, initialBaseUrl] = await Promise.all([
    ensureActiveRoomsHaveQrTokens(),
    searchParams,
    resolveInitialBaseUrl(),
  ]);

  const serializedRooms = rooms.map((room) => ({
    id: room.id,
    roomCode: room.roomCode,
    roomName: room.roomName,
    building: room.building,
    floor: room.floor,
    status: room.status,
    qrToken: room.qrToken,
    qrVersion: room.qrVersion,
    qrGeneratedAt: room.qrGeneratedAt ? room.qrGeneratedAt.toISOString() : null,
    qrRevokedAt: room.qrRevokedAt ? room.qrRevokedAt.toISOString() : null,
  }));

  return (
    <DashboardShell userName={user.name ?? "ผู้ใช้งาน"} roleLabel={getRoleLabel(user.role)} userRole={user.role} active="rooms">
      <div className="dashboard-content qr-page-content">
        <div className="welcome-row no-print">
          <div>
            <p className="eyebrow"><Link className="text-link" href="/rooms">ห้องทั้งหมด</Link> / QR Code ห้องทั้งหมด</p>
            <h1>สร้างและพิมพ์ QR Code ห้องทั้งหมด</h1>
            <p className="welcome-subtitle">
              แสดงป้าย Vector SVG พร้อมเลขห้องทุกห้อง ({rooms.length} ห้อง) สำหรับพิมพ์หรือดาวน์โหลดไปสแกนยืม-คืนจริง
            </p>
          </div>
          <Link className="outline-button" href="/scan">
            เปิดหน้าสแกน QR
          </Link>
        </div>

        <RoomQrSheet
          rooms={serializedRooms}
          initialBaseUrl={initialBaseUrl}
          initialRoomFilter={query.room ?? ""}
        />
      </div>
    </DashboardShell>
  );
}
