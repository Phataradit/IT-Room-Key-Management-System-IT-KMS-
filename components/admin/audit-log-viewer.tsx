"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ReloadOutlined, SearchOutlined } from "@ant-design/icons";
import { Alert, Button, Card, Input, Select, Space, Table, Tag, type TableProps } from "antd";
import {
  ALL_AUTH_AUDIT_ACTIONS,
  AUTH_ACTION_LABELS,
  AUTH_AUDIT_ACTIONS,
  AUTH_FAILURE_REASON_LABELS,
  type AuthAuditAction,
  type AuthFailureReason,
} from "@/lib/audit/auth-constants";
import { getRoleLabel } from "@/lib/auth/roles";
import type { UserRole } from "@prisma/client";

type AuditUser = {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  email: string;
};

type AuditLogItem = {
  id: string;
  userId: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  newValue: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  user: AuditUser | null;
};

type Filters = {
  q: string;
  action: string;
  outcome: string;
  ip: string;
  from: string;
  to: string;
};

const EMPTY_FILTERS: Filters = {
  q: "",
  action: "",
  outcome: "",
  ip: "",
  from: "",
  to: "",
};

function formatBangkokDateTime(iso: string) {
  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "medium",
    timeStyle: "medium",
    timeZone: "Asia/Bangkok",
  }).format(new Date(iso));
}

function actionTagColor(action: string) {
  switch (action) {
    case AUTH_AUDIT_ACTIONS.LOGIN_SUCCESS:
      return "green";
    case AUTH_AUDIT_ACTIONS.LOGIN_FAILED:
      return "red";
    case AUTH_AUDIT_ACTIONS.LOGOUT:
      return "default";
    case AUTH_AUDIT_ACTIONS.PASSWORD_CHANGED:
    case AUTH_AUDIT_ACTIONS.PASSWORD_RESET_COMPLETED:
      return "blue";
    case AUTH_AUDIT_ACTIONS.PASSWORD_RESET_BY_ADMIN:
    case AUTH_AUDIT_ACTIONS.PASSWORD_RESET_REQUESTED:
      return "gold";
    default:
      return "default";
  }
}

function actionLabel(action: string) {
  return AUTH_ACTION_LABELS[action as AuthAuditAction] ?? action;
}

function detailText(record: AuditLogItem) {
  const payload = record.newValue;
  if (!payload || typeof payload !== "object") return "—";

  const parts: string[] = [];
  if (typeof payload.reason === "string") {
    const label =
      AUTH_FAILURE_REASON_LABELS[payload.reason as AuthFailureReason] ?? payload.reason;
    parts.push(label);
  }
  if (typeof payload.identifier === "string" && !record.user) {
    parts.push(`ชื่อที่กรอก: ${payload.identifier}`);
  }
  if (typeof payload.role === "string") {
    parts.push(`บทบาท: ${getRoleLabel(payload.role as UserRole)}`);
  }

  return parts.length > 0 ? parts.join(" · ") : "—";
}

export function AuditLogViewer() {
  const [draft, setDraft] = useState<Filters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<Filters>(EMPTY_FILTERS);
  const [items, setItems] = useState<AuditLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [refreshTick, setRefreshTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadLogs() {
      try {
        const params = new URLSearchParams();
        if (applied.q.trim()) params.set("q", applied.q.trim());
        if (applied.action) params.set("action", applied.action);
        if (applied.outcome) params.set("outcome", applied.outcome);
        if (applied.ip.trim()) params.set("ip", applied.ip.trim());
        if (applied.from) params.set("from", applied.from);
        if (applied.to) params.set("to", applied.to);
        params.set("page", String(page));
        params.set("pageSize", String(pageSize));

        const response = await fetch(`/api/admin/audit-logs?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const json = await response.json();
        if (!response.ok || !json?.success) {
          throw new Error(json?.message ?? "ไม่สามารถโหลดประวัติการเข้าสู่ระบบได้");
        }

        if (!controller.signal.aborted) {
          setItems(json.data.items ?? []);
          setTotal(json.data.total ?? 0);
          setError("");
          setLoading(false);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล");
        setLoading(false);
      }
    }

    void loadLogs();
    return () => controller.abort();
  }, [applied, page, pageSize, refreshTick]);

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setPage(1);
    setApplied({ ...draft });
    setRefreshTick((tick) => tick + 1);
  }

  function handleReset() {
    setLoading(true);
    setError("");
    setDraft(EMPTY_FILTERS);
    setPage(1);
    setApplied(EMPTY_FILTERS);
    setRefreshTick((tick) => tick + 1);
  }

  function handleRefresh() {
    setLoading(true);
    setError("");
    setRefreshTick((tick) => tick + 1);
  }

  const columns: TableProps<AuditLogItem>["columns"] = [
    {
      title: "วัน-เวลา",
      dataIndex: "createdAt",
      key: "createdAt",
      width: 190,
      render: (value: string) => formatBangkokDateTime(value),
    },
    {
      title: "ผู้ใช้",
      key: "user",
      width: 220,
      render: (_, record) => {
        if (record.user) {
          return (
            <div>
              <div><strong>{record.user.firstName} {record.user.lastName}</strong></div>
              <small style={{ color: "var(--text-muted)" }}>
                @{record.user.username} · {getRoleLabel(record.user.role)}
              </small>
            </div>
          );
        }
        const attempted =
          record.newValue && typeof record.newValue.identifier === "string"
            ? record.newValue.identifier
            : null;
        return attempted ? (
          <span>{attempted}</span>
        ) : (
          <span style={{ color: "var(--text-muted)" }}>ไม่ระบุผู้ใช้</span>
        );
      },
    },
    {
      title: "เหตุการณ์",
      dataIndex: "action",
      key: "action",
      width: 180,
      render: (action: string) => (
        <Tag color={actionTagColor(action)}>{actionLabel(action)}</Tag>
      ),
    },
    {
      title: "รายละเอียด / เหตุผล",
      key: "detail",
      width: 240,
      render: (_, record) => detailText(record),
    },
    {
      title: "IP Address",
      dataIndex: "ipAddress",
      key: "ipAddress",
      width: 150,
      render: (ip: string | null) => ip ?? "—",
    },
    {
      title: "อุปกรณ์ / User-Agent",
      dataIndex: "userAgent",
      key: "userAgent",
      ellipsis: true,
      width: 260,
      render: (ua: string | null) => (
        <span title={ua ?? undefined}>{ua ?? "—"}</span>
      ),
    },
  ];

  return (
    <div className="dashboard-content">
      <div className="welcome-row">
        <div>
          <p className="eyebrow">ความปลอดภัยและผู้ดูแลระบบ</p>
          <h1>ประวัติการเข้าสู่ระบบ</h1>
          <p className="welcome-subtitle">
            ตรวจสอบการเข้าสู่ระบบสำเร็จ ล้มเหลว การออกจากระบบ และเหตุการณ์เกี่ยวกับรหัสผ่าน
          </p>
        </div>
        <a
          className="outline-button"
          href={`/api/reports/export?type=audit${applied.from ? `&from=${encodeURIComponent(applied.from)}` : ""}${applied.to ? `&to=${encodeURIComponent(applied.to)}` : ""}`}
          download
        >
          ส่งออก CSV (Excel)
        </a>
      </div>

      <Card style={{ marginBottom: 16 }}>
        <form className="audit-filter-form" onSubmit={handleSearchSubmit}>
          <div className="audit-filter-grid">
            <div className="audit-filter-field">
              <label htmlFor="audit-q">ค้นหาผู้ใช้ / ชื่อที่กรอก</label>
              <Input
                id="audit-q"
                allowClear
                placeholder="ชื่อ, username, รหัสนักศึกษา, อีเมล"
                prefix={<SearchOutlined />}
                value={draft.q}
                onChange={(event) => setDraft((prev) => ({ ...prev, q: event.target.value }))}
              />
            </div>

            <div className="audit-filter-field">
              <label htmlFor="audit-action">ประเภทเหตุการณ์</label>
              <Select
                id="audit-action"
                style={{ width: "100%" }}
                value={draft.action}
                onChange={(value) => setDraft((prev) => ({ ...prev, action: value }))}
                options={[
                  { value: "", label: "ทั้งหมด" },
                  ...ALL_AUTH_AUDIT_ACTIONS.map((action) => ({
                    value: action,
                    label: actionLabel(action),
                  })),
                ]}
              />
            </div>

            <div className="audit-filter-field">
              <label htmlFor="audit-outcome">ผลลัพธ์</label>
              <Select
                id="audit-outcome"
                style={{ width: "100%" }}
                value={draft.outcome}
                onChange={(value) => setDraft((prev) => ({ ...prev, outcome: value }))}
                options={[
                  { value: "", label: "ทั้งหมด" },
                  { value: "success", label: "สำเร็จ / ปกติ" },
                  { value: "failed", label: "ล้มเหลว" },
                ]}
              />
            </div>

            <div className="audit-filter-field">
              <label htmlFor="audit-ip">IP Address</label>
              <Input
                id="audit-ip"
                allowClear
                placeholder="เช่น 203.0.113."
                value={draft.ip}
                onChange={(event) => setDraft((prev) => ({ ...prev, ip: event.target.value }))}
              />
            </div>

            <div className="audit-filter-field">
              <label htmlFor="audit-from">ตั้งแต่วันที่</label>
              <input
                id="audit-from"
                type="date"
                className="audit-date-input"
                value={draft.from}
                onChange={(event) => setDraft((prev) => ({ ...prev, from: event.target.value }))}
              />
            </div>

            <div className="audit-filter-field">
              <label htmlFor="audit-to">ถึงวันที่</label>
              <input
                id="audit-to"
                type="date"
                className="audit-date-input"
                value={draft.to}
                onChange={(event) => setDraft((prev) => ({ ...prev, to: event.target.value }))}
              />
            </div>
          </div>

          <Space wrap className="audit-filter-actions">
            <Button type="primary" htmlType="submit" icon={<SearchOutlined />} loading={loading}>
              ค้นหา
            </Button>
            <Button type="default" onClick={handleReset} disabled={loading}>
              ล้างตัวกรอง
            </Button>
            <Button
              type="default"
              icon={<ReloadOutlined />}
              onClick={handleRefresh}
              disabled={loading}
            >
              รีเฟรช
            </Button>
          </Space>
        </form>
      </Card>

      {error && (
        <Alert
          type="error"
          showIcon
          message={error}
          style={{ marginBottom: 16 }}
        />
      )}

      <Card>
        <Table<AuditLogItem>
          rowKey="id"
          columns={columns}
          dataSource={items}
          loading={loading}
          scroll={{ x: "max-content" }}
          locale={{ emptyText: "ไม่พบประวัติการเข้าสู่ระบบตามเงื่อนไขที่เลือก" }}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: true,
            pageSizeOptions: [10, 20, 50, 100],
            showTotal: (count) => `ทั้งหมด ${count} รายการ`,
            onChange: (nextPage, nextPageSize) => {
              setLoading(true);
              setError("");
              setPage(nextPageSize !== pageSize ? 1 : nextPage);
              setPageSize(nextPageSize);
            },
          }}
        />
      </Card>
    </div>
  );
}
