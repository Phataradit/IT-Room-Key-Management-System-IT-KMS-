"use client";

import Link from "next/link";
import type { BookingStatus, BorrowStatus, UserRole } from "@prisma/client";
import { ClockCircleOutlined, KeyOutlined, QrcodeOutlined } from "@ant-design/icons";
import { DashboardShell } from "@/components/layout/dashboard-shell";

export type DashboardBookingItem = {
  id: string;
  bookingNo: string;
  status: BookingStatus;
  startsAt: string;
  endsAt: string;
  purpose: string;
  roomCode: string;
  roomName: string;
};

export type DashboardBorrowItem = {
  id: string;
  transactionNo: string;
  status: BorrowStatus;
  borrowedAt: string;
  expectedReturnAt: string;
  purpose: string;
  roomCode: string;
  roomName: string;
};

export type DashboardRoomItem = {
  code: string;
  name: string;
  place: string;
  status: "available" | "borrowed" | "maintenance" | "disabled";
  text: string;
};

type DashboardViewProps = {
  userName: string;
  roleLabel: string;
  userRole: UserRole;
  activeBookings: DashboardBookingItem[];
  activeBorrow: DashboardBorrowItem | null;
  pendingApprovalCount: number;
  rooms: DashboardRoomItem[];
};

function formatBangkokRange(startIso: string, endIso: string) {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const dateFmt = new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Bangkok",
  });
  const timeFmt = new Intl.DateTimeFormat("th-TH", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Bangkok",
  });
  return `${dateFmt.format(start)} · ${timeFmt.format(start)}–${timeFmt.format(end)} น.`;
}

function bookingStatusMeta(status: BookingStatus) {
  switch (status) {
    case "USING":
      return { className: "status-borrowed", label: "กำลังใช้งาน" };
    case "APPROVED":
      return { className: "status-available", label: "อนุมัติแล้ว" };
    case "PENDING":
    default:
      return { className: "status-maintenance", label: "รออนุมัติ" };
  }
}

function borrowStatusMeta(status: BorrowStatus) {
  switch (status) {
    case "OVERDUE":
      return { className: "status-maintenance", label: "เกินกำหนด" };
    case "BORROWED":
      return { className: "status-borrowed", label: "กำลังยืมกุญแจ" };
    default:
      return { className: "status-empty", label: "รอดำเนินการ" };
  }
}

export function DashboardView({
  userName,
  roleLabel,
  userRole,
  activeBookings,
  activeBorrow,
  pendingApprovalCount,
  rooms,
}: DashboardViewProps) {
  const hasActivity = activeBookings.length > 0 || Boolean(activeBorrow);

  return (
    <DashboardShell userName={userName} roleLabel={roleLabel} userRole={userRole} active="dashboard">
      <div className="dashboard-content">
        <div className="welcome-row">
          <div>
            <p className="eyebrow">
              {new Intl.DateTimeFormat("th-TH", { dateStyle: "full", timeZone: "Asia/Bangkok" }).format(new Date())}
            </p>
            <h1>สวัสดี, {userName.split(" ")[0]} <span aria-hidden="true">👋</span></h1>
            <p className="welcome-subtitle">จัดการการยืม-คืนกุญแจห้องของคุณได้ที่นี่</p>
          </div>
          <span className="role-chip">{roleLabel}</span>
        </div>

        <section className="quick-actions" aria-label="เมนูด่วน">
          <Link className="scan-action" href="/scan">
            <span className="scan-icon"><QrcodeOutlined /></span>
            <span><strong>สแกน QR Code</strong><small>สแกนเพื่อยืม-คืนหรือดูข้อมูลห้อง</small></span>
            <span className="action-arrow">→</span>
          </Link>
          <Link className="secondary-action" href="/rooms">
            <span className="secondary-icon"><KeyOutlined /></span>
            <span><strong>ค้นหาห้อง</strong><small>ดูสถานะและรายละเอียด</small></span>
            <span className="action-arrow">→</span>
          </Link>
        </section>

        {userRole === "TEACHER" && pendingApprovalCount > 0 && (
          <section className="section-block" aria-label="คำขอรออนุมัติ">
            <div className="borrow-card">
              <div className="borrow-card-icon"><ClockCircleOutlined /></div>
              <div className="borrow-card-copy">
                <span className="status-pill status-maintenance"><span /> รอการอนุมัติ</span>
                <h3>มีคำขอจองห้องรออนุมัติ {pendingApprovalCount} รายการ</h3>
                <p>กรุณาตรวจสอบและอนุมัติหรือปฏิเสธคำขอของนักเรียน</p>
              </div>
              <Link className="primary-button" href="/borrowings?status=PENDING">ตรวจสอบคำขอ</Link>
            </div>
          </section>
        )}

        <section className="section-block">
          <div className="section-heading">
            <div><h2>สถานะการยืมของคุณ</h2><p>รายการที่กำลังดำเนินการและที่กำลังจะมาถึง</p></div>
            <Link href="/history" className="text-link">ประวัติทั้งหมด <span>→</span></Link>
          </div>
          {!hasActivity ? (
            <div className="borrow-card">
              <div className="borrow-card-icon"><KeyOutlined /></div>
              <div className="borrow-card-copy">
                <span className="status-pill status-empty"><span /> ยังไม่มีรายการยืม</span>
                <h3>ยังไม่มีรายการยืมที่กำลังดำเนินการ</h3>
                <p>สแกน QR Code หรือค้นหาห้องเพื่อเริ่มยืมกุญแจหรือจองห้อง</p>
              </div>
              <Link className="outline-button" href="/rooms">ดูห้องทั้งหมด</Link>
            </div>
          ) : (
            <div className="room-list">
              {activeBorrow && (
                <Link className="room-row" href="/borrowings">
                  <div className="room-code"><KeyOutlined /></div>
                  <div className="room-info">
                    <strong>{activeBorrow.roomCode} · {activeBorrow.roomName}</strong>
                    <span>
                      {activeBorrow.transactionNo} <i>·</i> {formatBangkokRange(activeBorrow.borrowedAt, activeBorrow.expectedReturnAt)}
                    </span>
                  </div>
                  <span className={`status-pill ${borrowStatusMeta(activeBorrow.status).className}`}>
                    <span />{borrowStatusMeta(activeBorrow.status).label}
                  </span>
                  <span className="room-chevron">›</span>
                </Link>
              )}
              {activeBookings.map((booking) => {
                const meta = bookingStatusMeta(booking.status);
                return (
                  <Link className="room-row" href={`/borrowings?status=${booking.status}`} key={booking.id}>
                    <div className="room-code">{booking.roomCode.slice(0, 3)}</div>
                    <div className="room-info">
                      <strong>{booking.roomCode} · {booking.roomName}</strong>
                      <span>
                        {booking.bookingNo} <i>·</i> {formatBangkokRange(booking.startsAt, booking.endsAt)} <i>·</i> {booking.purpose}
                      </span>
                    </div>
                    <span className={`status-pill ${meta.className}`}><span />{meta.label}</span>
                    <span className="room-chevron">›</span>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        <section className="section-block rooms-section">
          <div className="section-heading">
            <div><h2>สถานะห้องล่าสุด</h2><p>ตรวจสอบห้องและความพร้อมใช้งานจริง</p></div>
            <Link href="/rooms" className="text-link">ดูห้องทั้งหมด <span>→</span></Link>
          </div>
          <div className="room-list">
            {rooms.map((room) => (
              <Link className="room-row" href={`/rooms/${encodeURIComponent(room.code)}`} key={room.code}>
                <div className="room-code">{room.code.slice(0, 1)}</div>
                <div className="room-info"><strong>{room.code} · {room.name}</strong><span>{room.place}</span></div>
                <span className={`status-pill status-${room.status === "disabled" ? "maintenance" : room.status}`}><span />{room.text}</span>
                <span className="room-chevron">›</span>
              </Link>
            ))}
            {rooms.length === 0 && <p className="empty-state">ยังไม่มีข้อมูลห้องในระบบ</p>}
          </div>
        </section>

        <div className="dashboard-footnote">
          <ClockCircleOutlined />
          <span>หากต้องการความช่วยเหลือ กรุณาติดต่อผู้ดูแลระบบ</span>
        </div>
      </div>
    </DashboardShell>
  );
}
