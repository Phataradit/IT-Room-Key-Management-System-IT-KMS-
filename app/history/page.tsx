import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireUser } from "@/lib/auth/guards";
import { prisma } from "@/lib/db/prisma";
import { getRoleLabel } from "@/lib/auth/roles";

export const instant = false;

function formatDate(date: Date | null) {
  return date
    ? date.toLocaleString("th-TH", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Bangkok",
      })
    : "—";
}

function personName(person: { firstName: string; lastName: string } | null) {
  return person ? `${person.firstName} ${person.lastName}`.trim() : "—";
}

function statusLabel(status: string) {
  switch (status) {
    case "RETURNED": return "คืนแล้ว";
    case "OVERDUE": return "เกินกำหนด";
    case "CANCELLED": return "ยกเลิก";
    case "REJECTED": return "ไม่อนุมัติ";
    case "PENDING": return "รออนุมัติ";
    case "APPROVED": return "อนุมัติแล้ว";
    case "USING": return "กำลังใช้งาน";
    default: return "กำลังยืม";
  }
}

function statusClass(status: string) {
  if (status === "RETURNED") return "status-available";
  if (status === "OVERDUE") return "status-maintenance";
  if (status === "CANCELLED" || status === "REJECTED") return "status-empty";
  return "status-borrowed";
}

export default async function HistoryPage() {
  const user = await requireUser();
  const staffView = user.role === "TEACHER" || user.role === "ADMIN";
  const transactions = await prisma.roomBooking.findMany({
    where: staffView ? {} : { userId: user.id },
    orderBy: { startsAt: "desc" },
    include: {
      room: { select: { roomCode: true, roomName: true } },
      user: {
        select: {
          firstName: true,
          lastName: true,
          studentId: true,
          employeeId: true,
        },
      },
      approvedBy: { select: { firstName: true, lastName: true } },
      returnedBy: { select: { firstName: true, lastName: true } },
    },
  });

  return (
    <DashboardShell userName={user.name ?? "ผู้ใช้งาน"} roleLabel={getRoleLabel(user.role)} userRole={user.role} active="history">
      <div className="dashboard-content">
        <div className="welcome-row">
          <div>
            <p className="eyebrow">{staffView ? "ภาพรวมการยืม-คืน" : "รายการของฉัน"}</p>
            <h1>ประวัติการยืม-คืน</h1>
            <p className="welcome-subtitle">
              {staffView
                ? "ตรวจสอบผู้ยืม ผู้อนุมัติ และผู้ยืนยันคืนได้จากทุกรายการ"
                : "แสดงเฉพาะรายการที่คุณเป็นผู้ยืม"}
            </p>
          </div>
          {staffView && (
            <a className="outline-button" href="/api/reports/export?type=bookings" download>
              ส่งออก CSV (Excel)
            </a>
          )}
        </div>

        <section className="room-list history-list" aria-label="รายการประวัติการยืมและคืน">
          {transactions.map((transaction) => {
            const borrowerName = personName(transaction.user);
            const borrowerId = transaction.user.studentId ?? transaction.user.employeeId;

            return (
              <article className="room-row" key={transaction.id}>
                <div className="room-info">
                  <strong>{transaction.bookingNo} · {transaction.room.roomCode} — {transaction.room.roomName}</strong>
                  <span>ผู้ยืม: {borrowerName}{borrowerId ? ` (${borrowerId})` : ""}</span>
                  <span>เริ่มใช้: {formatDate(transaction.startedAt)} · กำหนดคืน: {formatDate(transaction.endsAt)}</span>
                  <span>ผู้อนุมัติ: {personName(transaction.approvedBy)}</span>
                  <span>
                    คืนเมื่อ: {formatDate(transaction.returnedAt)}
                    {transaction.returnedAt ? ` · ยืนยันคืนโดย: ${personName(transaction.returnedBy)}` : ""}
                  </span>
                </div>
                <span className={`status-pill ${statusClass(transaction.status)}`}>
                  <span />{statusLabel(transaction.status)}
                </span>
              </article>
            );
          })}
          {transactions.length === 0 && <p className="empty-state">ยังไม่มีประวัติการยืม-คืน</p>}
        </section>
      </div>
    </DashboardShell>
  );
}
