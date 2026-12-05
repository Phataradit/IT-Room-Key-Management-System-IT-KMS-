"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { RoomStatus, UserRole } from "@prisma/client";

type ActiveUsingBooking = {
  id: string;
  bookingNo: string;
  userId: string;
  borrowerName: string;
  borrowerIdentifier: string | null;
  purpose: string;
  startedAt: string;
  endsAt: string;
};

type ReadyApprovedBooking = {
  id: string;
  bookingNo: string;
  purpose: string;
  startsAt: string;
  endsAt: string;
};

type ScannedRoomInfo = {
  id: string;
  roomCode: string;
  roomName: string;
  building: string;
  floor: string;
  capacity: number | null;
  status: RoomStatus;
};

type ScannedRoomActionsProps = {
  token: string;
  room: ScannedRoomInfo;
  actorId: string;
  actorRole: UserRole;
  activeBooking: ActiveUsingBooking | null;
  readyApprovedBooking: ReadyApprovedBooking | null;
  currentScheduleSummary: string | null;
};

const DURATION_OPTIONS = [
  { minutes: 30, label: "30 นาที" },
  { minutes: 60, label: "1 ชม." },
  { minutes: 120, label: "2 ชม." },
  { minutes: 180, label: "3 ชม." },
  { minutes: 240, label: "4 ชม." },
];

function formatThaiDateTime(iso: string) {
  return new Date(iso).toLocaleString("th-TH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Bangkok",
  });
}

export function ScannedRoomActions({
  token,
  room,
  actorId,
  actorRole,
  activeBooking,
  readyApprovedBooking,
  currentScheduleSummary,
}: ScannedRoomActionsProps) {
  const router = useRouter();
  const [durationMinutes, setDurationMinutes] = useState(120);
  const [purpose, setPurpose] = useState("ใช้งานห้องเรียน");
  const [attendeeCount, setAttendeeCount] = useState(1);
  const [returnNote, setReturnNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const isUnavailable = room.status === "DISABLED" || room.status === "MAINTENANCE";
  const isStaff = actorRole === "TEACHER" || actorRole === "ADMIN";
  const canReturnActive = Boolean(activeBooking && (activeBooking.userId === actorId || isStaff));

  async function sendAction(body: Record<string, unknown>) {
    setSubmitting(true);
    setError("");
    setSuccessMessage("");

    try {
      const response = await fetch(`/api/scan/${encodeURIComponent(token)}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok || !data?.success) {
        setError(data?.message ?? "ดำเนินการไม่สำเร็จ กรุณาลองอีกครั้ง");
        return;
      }

      setSuccessMessage(data.message ?? "บันทึกข้อมูลเรียบร้อยแล้ว");
      setReturnNote("");
      router.refresh();
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองอีกครั้ง");
    } finally {
      setSubmitting(false);
    }
  }

  function handleBorrowSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendAction({
      action: "borrow",
      durationMinutes,
      purpose: purpose.trim() || "ใช้งานห้องเรียน",
      attendeeCount,
    });
  }

  function handleReturnSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeBooking) return;
    void sendAction({
      action: "return",
      bookingId: activeBooking.id,
      returnNote: returnNote.trim() || undefined,
    });
  }

  return (
    <section className="detail-card scan-action-card">
      <h2>ยืม-คืนห้องผ่าน QR Code</h2>

      {currentScheduleSummary && (
        <p className="scan-schedule-note">
          ตารางเรียนช่วงนี้: {currentScheduleSummary}
        </p>
      )}

      {successMessage && (
        <div className="scan-feedback scan-feedback-success" role="status">
          <strong>{successMessage}</strong>
          <div className="scan-feedback-links">
            <Link className="text-link" href="/history">ดูประวัติการยืม-คืน</Link>
            <Link className="text-link" href="/scan">สแกนห้องอื่น</Link>
          </div>
        </div>
      )}

      {error && (
        <p className="scan-feedback scan-feedback-error" role="alert">{error}</p>
      )}

      {isUnavailable ? (
        <p className="detail-description">
          ห้อง {room.roomCode} อยู่ระหว่างปิดใช้งานหรือปรับปรุง ไม่สามารถทำรายการยืมได้ในขณะนี้
        </p>
      ) : activeBooking ? (
        <div className="scan-active-box">
          <div className="scan-active-meta">
            <p><strong>รหัสรายการ:</strong> {activeBooking.bookingNo}</p>
            <p>
              <strong>ผู้ใช้งานปัจจุบัน:</strong> {activeBooking.borrowerName}
              {activeBooking.borrowerIdentifier ? ` (${activeBooking.borrowerIdentifier})` : ""}
            </p>
            <p><strong>วัตถุประสงค์:</strong> {activeBooking.purpose}</p>
            <p><strong>เริ่มใช้งานเมื่อ:</strong> {formatThaiDateTime(activeBooking.startedAt)}</p>
            <p><strong>กำหนดคืน:</strong> {formatThaiDateTime(activeBooking.endsAt)}</p>
          </div>

          {canReturnActive ? (
            <form className="scan-action-form" onSubmit={handleReturnSubmit}>
              <label className="scan-field">
                <span>หมายเหตุการคืนห้อง (ไม่บังคับ)</span>
                <input
                  type="text"
                  maxLength={500}
                  value={returnNote}
                  onChange={(event) => setReturnNote(event.target.value)}
                  placeholder="เช่น ปิดไฟ/แอร์เรียบร้อย, คืนกุญแจแล้ว"
                  disabled={submitting}
                />
              </label>
              <button className="primary-button scan-submit-button" type="submit" disabled={submitting}>
                {submitting ? "กำลังบันทึกการคืน..." : `คืนห้อง ${room.roomCode} ทันที`}
              </button>
            </form>
          ) : (
            <p className="detail-description">
              ห้องนี้กำลังถูกใช้งานโดยผู้ใช้อื่น (เฉพาะผู้ยืมหรือครู/ผู้ดูแลระบบเท่านั้นที่กดคืนห้องได้)
            </p>
          )}
        </div>
      ) : (
        <div className="scan-borrow-stack">
          {readyApprovedBooking && (
            <div className="scan-approved-box">
              <p>
                คุณมีรายการจองที่ได้รับอนุมัติแล้ว: <strong>{readyApprovedBooking.bookingNo}</strong>
              </p>
              <p>
                {formatThaiDateTime(readyApprovedBooking.startsAt)} – {formatThaiDateTime(readyApprovedBooking.endsAt)}
              </p>
              <button
                className="primary-button scan-submit-button"
                type="button"
                disabled={submitting}
                onClick={() => void sendAction({ action: "start", bookingId: readyApprovedBooking.id })}
              >
                {submitting ? "กำลังเริ่มใช้งาน..." : "เริ่มใช้งานรายการจองนี้"}
              </button>
            </div>
          )}

          <form className="scan-action-form" onSubmit={handleBorrowSubmit}>
            <div className="scan-field">
              <span>ระยะเวลายืมโดยประมาณ</span>
              <div className="scan-duration-pills" role="group" aria-label="เลือกระยะเวลายืม">
                {DURATION_OPTIONS.map((option) => (
                  <button
                    key={option.minutes}
                    type="button"
                    className={`scan-duration-pill ${durationMinutes === option.minutes ? "active" : ""}`}
                    onClick={() => setDurationMinutes(option.minutes)}
                    disabled={submitting}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="scan-form-row">
              <label className="scan-field">
                <span>วัตถุประสงค์การใช้ห้อง</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={500}
                  value={purpose}
                  onChange={(event) => setPurpose(event.target.value)}
                  disabled={submitting}
                />
              </label>
              <label className="scan-field scan-field-small">
                <span>จำนวนผู้ใช้งาน</span>
                <input
                  type="number"
                  required
                  min={1}
                  max={room.capacity ?? 1000}
                  value={attendeeCount}
                  onChange={(event) => setAttendeeCount(Math.max(1, Number(event.target.value) || 1))}
                  disabled={submitting}
                />
              </label>
            </div>

            <div className="scan-actions-row">
              <button className="primary-button scan-submit-button" type="submit" disabled={submitting}>
                {submitting ? "กำลังบันทึกการยืม..." : `ยืมห้อง ${room.roomCode} ทันที`}
              </button>
              <Link className="outline-button" href={`/borrowings/new?roomId=${encodeURIComponent(room.id)}`}>
                จองล่วงหน้า / ระบุเวลาเอง
              </Link>
              <Link className="outline-button" href={`/rooms/${encodeURIComponent(room.roomCode)}`}>
                ดูรายละเอียดห้อง
              </Link>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
