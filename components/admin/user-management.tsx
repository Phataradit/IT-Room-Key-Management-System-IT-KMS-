"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  CopyOutlined,
  DeleteOutlined,
  EditOutlined,
  KeyOutlined,
  LogoutOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import {
  Alert,
  Button,
  Card,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  message,
  type TableProps,
} from "antd";
import type { UserRole, UserStatus } from "@prisma/client";
import { getRoleLabel } from "@/lib/auth/roles";

type UserRow = {
  id: string;
  username: string;
  email: string;
  prefix: string | null;
  firstName: string;
  lastName: string;
  studentId: string | null;
  employeeId: string | null;
  phone: string | null;
  role: UserRole;
  department: string | null;
  classRoom: string | null;
  status: UserStatus;
  mustChangePassword: boolean;
  passwordChangedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
};

type Filters = {
  q: string;
  role: string;
  status: string;
  classRoom: string;
  department: string;
};

const EMPTY_FILTERS: Filters = {
  q: "",
  role: "",
  status: "",
  classRoom: "",
  department: "",
};

type UserFormState = {
  username: string;
  email: string;
  prefix: string;
  firstName: string;
  lastName: string;
  studentId: string;
  employeeId: string;
  phone: string;
  role: UserRole;
  status: UserStatus;
  department: string;
  classRoom: string;
  password: string;
};

const DEFAULT_CREATE_FORM: UserFormState = {
  username: "",
  email: "",
  prefix: "",
  firstName: "",
  lastName: "",
  studentId: "",
  employeeId: "",
  phone: "",
  role: "STUDENT",
  status: "ACTIVE",
  department: "",
  classRoom: "",
  password: "",
};

function formatBangkokDateTime(iso: string | null) {
  if (!iso) return "ยังไม่เคยเข้าสู่ระบบ";
  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Bangkok",
  }).format(new Date(iso));
}

function statusTag(status: UserStatus) {
  switch (status) {
    case "ACTIVE":
      return <Tag color="green">ใช้งานอยู่</Tag>;
    case "SUSPENDED":
      return <Tag color="red">ถูกระงับ</Tag>;
    case "INACTIVE":
      return <Tag color="default">ปิดใช้งาน</Tag>;
  }
}

function roleTag(role: UserRole) {
  switch (role) {
    case "ADMIN":
      return <Tag color="purple">{getRoleLabel(role)}</Tag>;
    case "TEACHER":
      return <Tag color="blue">{getRoleLabel(role)}</Tag>;
    case "STUDENT":
      return <Tag color="cyan">{getRoleLabel(role)}</Tag>;
  }
}

export function UserManagement({ currentAdminId }: { currentAdminId: string }) {
  const [messageApi, contextHolder] = message.useMessage();
  const [draft, setDraft] = useState<Filters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<Filters>(EMPTY_FILTERS);
  const [items, setItems] = useState<UserRow[]>([]);
  const [classRooms, setClassRooms] = useState<string[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [refreshTick, setRefreshTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<UserFormState>(DEFAULT_CREATE_FORM);
  const [createError, setCreateError] = useState("");
  const [createSubmitting, setCreateSubmitting] = useState(false);

  const [editTarget, setEditTarget] = useState<UserRow | null>(null);
  const [editForm, setEditForm] = useState<UserFormState>(DEFAULT_CREATE_FORM);
  const [editError, setEditError] = useState("");
  const [editSubmitting, setEditSubmitting] = useState(false);

  const [tempPasswordModal, setTempPasswordModal] = useState<{
    username: string;
    fullName: string;
    temporaryPassword: string;
  } | null>(null);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadUsers() {
      try {
        const params = new URLSearchParams();
        if (applied.q.trim()) params.set("q", applied.q.trim());
        if (applied.role) params.set("role", applied.role);
        if (applied.status) params.set("status", applied.status);
        if (applied.classRoom) params.set("classRoom", applied.classRoom);
        if (applied.department) params.set("department", applied.department);
        params.set("page", String(page));
        params.set("pageSize", String(pageSize));

        const response = await fetch(`/api/admin/users?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const json = await response.json();
        if (!response.ok || !json?.success) {
          throw new Error(json?.message ?? "ไม่สามารถโหลดรายชื่อผู้ใช้ได้");
        }

        if (!controller.signal.aborted) {
          setItems(json.data.items ?? []);
          setTotal(json.data.total ?? 0);
          setClassRooms(json.data.filters?.classRooms ?? []);
          setDepartments(json.data.filters?.departments ?? []);
          setError("");
          setLoading(false);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล");
        setLoading(false);
      }
    }

    void loadUsers();
    return () => controller.abort();
  }, [applied, page, pageSize, refreshTick]);

  function reload() {
    setLoading(true);
    setError("");
    setRefreshTick((tick) => tick + 1);
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setPage(1);
    setApplied({ ...draft });
    setRefreshTick((tick) => tick + 1);
  }

  function handleResetFilters() {
    setLoading(true);
    setError("");
    setDraft(EMPTY_FILTERS);
    setPage(1);
    setApplied(EMPTY_FILTERS);
    setRefreshTick((tick) => tick + 1);
  }

  function openEditModal(row: UserRow) {
    setEditTarget(row);
    setEditError("");
    setEditForm({
      username: row.username,
      email: row.email,
      prefix: row.prefix ?? "",
      firstName: row.firstName,
      lastName: row.lastName,
      studentId: row.studentId ?? "",
      employeeId: row.employeeId ?? "",
      phone: row.phone ?? "",
      role: row.role,
      status: row.status,
      department: row.department ?? "",
      classRoom: row.classRoom ?? "",
      password: "",
    });
  }

  async function handleCreateSubmit() {
    if (createSubmitting) return;
    setCreateError("");
    setCreateSubmitting(true);

    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: createForm.username,
          email: createForm.email,
          prefix: createForm.prefix,
          firstName: createForm.firstName,
          lastName: createForm.lastName,
          studentId: createForm.studentId,
          employeeId: createForm.employeeId,
          phone: createForm.phone,
          role: createForm.role,
          department: createForm.department,
          classRoom: createForm.classRoom,
          password: createForm.password,
        }),
      });
      const json = await response.json();
      if (!response.ok || !json?.success) {
        setCreateError(json?.message ?? "สร้างผู้ใช้ไม่สำเร็จ");
        setCreateSubmitting(false);
        return;
      }

      setCreateOpen(false);
      setCreateForm(DEFAULT_CREATE_FORM);
      setCreateSubmitting(false);
      messageApi.success(`สร้างบัญชี @${json.data.user.username} เรียบร้อยแล้ว`);
      if (json.data.temporaryPassword) {
        setTempPasswordModal({
          username: json.data.user.username,
          fullName: `${json.data.user.firstName} ${json.data.user.lastName}`,
          temporaryPassword: json.data.temporaryPassword,
        });
      }
      reload();
    } catch {
      setCreateError("เกิดข้อผิดพลาดในการเชื่อมต่อ");
      setCreateSubmitting(false);
    }
  }

  async function handleEditSubmit() {
    if (!editTarget || editSubmitting) return;
    setEditError("");
    setEditSubmitting(true);

    try {
      const response = await fetch(`/api/admin/users/${editTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: editForm.email,
          prefix: editForm.prefix,
          firstName: editForm.firstName,
          lastName: editForm.lastName,
          studentId: editForm.studentId,
          employeeId: editForm.employeeId,
          phone: editForm.phone,
          role: editForm.role,
          status: editForm.status,
          department: editForm.department,
          classRoom: editForm.classRoom,
        }),
      });
      const json = await response.json();
      if (!response.ok || !json?.success) {
        setEditError(json?.message ?? "แก้ไขข้อมูลผู้ใช้ไม่สำเร็จ");
        setEditSubmitting(false);
        return;
      }

      setEditTarget(null);
      setEditSubmitting(false);
      messageApi.success("บันทึกข้อมูลผู้ใช้เรียบร้อยแล้ว");
      reload();
    } catch {
      setEditError("เกิดข้อผิดพลาดในการเชื่อมต่อ");
      setEditSubmitting(false);
    }
  }

  async function handleToggleSuspend(row: UserRow) {
    setBusyRowId(row.id);
    const nextStatus: UserStatus = row.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";

    try {
      const response = await fetch(`/api/admin/users/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await response.json();
      if (!response.ok || !json?.success) {
        messageApi.error(json?.message ?? "เปลี่ยนสถานะบัญชีไม่สำเร็จ");
        return;
      }
      messageApi.success(
        nextStatus === "SUSPENDED"
          ? `ระงับบัญชี @${row.username} และเพิกถอน Session แล้ว`
          : `เปิดใช้งานบัญชี @${row.username} แล้ว`,
      );
      reload();
    } catch {
      messageApi.error("เกิดข้อผิดพลาดในการเชื่อมต่อ");
    } finally {
      setBusyRowId(null);
    }
  }

  async function handleResetPassword(row: UserRow) {
    setBusyRowId(row.id);
    try {
      const response = await fetch(`/api/admin/users/${row.id}/reset-password`, {
        method: "POST",
      });
      const json = await response.json();
      if (!response.ok || !json?.success) {
        messageApi.error(json?.message ?? "รีเซ็ตรหัสผ่านไม่สำเร็จ");
        return;
      }

      setTempPasswordModal({
        username: json.data.username,
        fullName: json.data.fullName,
        temporaryPassword: json.data.temporaryPassword,
      });
      reload();
    } catch {
      messageApi.error("เกิดข้อผิดพลาดในการเชื่อมต่อ");
    } finally {
      setBusyRowId(null);
    }
  }

  async function handleRevokeSessions(row: UserRow) {
    setBusyRowId(row.id);
    try {
      const response = await fetch(`/api/admin/users/${row.id}/revoke-sessions`, {
        method: "POST",
      });
      const json = await response.json();
      if (!response.ok || !json?.success) {
        messageApi.error(json?.message ?? "สั่งออกจากระบบไม่สำเร็จ");
        return;
      }
      messageApi.success(
        `ยกเลิก Session ของ @${row.username} แล้ว (${json.data.revokedCount} รายการ)`,
      );
    } catch {
      messageApi.error("เกิดข้อผิดพลาดในการเชื่อมต่อ");
    } finally {
      setBusyRowId(null);
    }
  }

  async function handleDeleteUser(row: UserRow) {
    setBusyRowId(row.id);
    try {
      const response = await fetch(`/api/admin/users/${row.id}`, {
        method: "DELETE",
      });
      const json = await response.json();
      if (!response.ok || !json?.success) {
        messageApi.error(json?.message ?? "ลบบัญชีผู้ใช้ไม่สำเร็จ");
        return;
      }
      messageApi.success(`ลบบัญชี @${row.username} เรียบร้อยแล้ว`);
      reload();
    } catch {
      messageApi.error("เกิดข้อผิดพลาดในการเชื่อมต่อ");
    } finally {
      setBusyRowId(null);
    }
  }

  async function copyTempPassword() {
    if (!tempPasswordModal) return;
    try {
      await navigator.clipboard.writeText(tempPasswordModal.temporaryPassword);
      messageApi.success("คัดลอกรหัสผ่านชั่วคราวแล้ว");
    } catch {
      messageApi.warning("ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาคัดลอกด้วยตนเอง");
    }
  }

  const columns: TableProps<UserRow>["columns"] = [
    {
      title: "ชื่อ-สกุล / บัญชี",
      key: "name",
      width: 240,
      render: (_, row) => (
        <div>
          <div>
            <strong>
              {row.prefix ? `${row.prefix}` : ""}
              {row.firstName} {row.lastName}
            </strong>
          </div>
          <small style={{ color: "var(--text-muted)" }}>
            @{row.username}
            {row.studentId ? ` · รหัส ${row.studentId}` : ""}
            {row.employeeId ? ` · บุคลากร ${row.employeeId}` : ""}
          </small>
        </div>
      ),
    },
    {
      title: "อีเมล",
      dataIndex: "email",
      key: "email",
      width: 220,
    },
    {
      title: "บทบาท / สถานะ",
      key: "roleStatus",
      width: 200,
      render: (_, row) => (
        <Space size={[4, 4]} wrap>
          {roleTag(row.role)}
          {statusTag(row.status)}
          {row.mustChangePassword && <Tag color="orange">ต้องเปลี่ยนรหัส</Tag>}
        </Space>
      ),
    },
    {
      title: "ห้อง / แผนก",
      key: "org",
      width: 170,
      render: (_, row) => row.classRoom ?? row.department ?? "—",
    },
    {
      title: "เข้าสู่ระบบล่าสุด",
      dataIndex: "lastLoginAt",
      key: "lastLoginAt",
      width: 180,
      render: (value: string | null) => formatBangkokDateTime(value),
    },
    {
      title: "จัดการ",
      key: "actions",
      width: 280,
      render: (_, row) => {
        const isSelf = row.id === currentAdminId;
        const rowBusy = busyRowId === row.id;

        return (
          <Space size="small" wrap>
            <Button
              size="small"
              icon={<EditOutlined />}
              onClick={() => openEditModal(row)}
              disabled={rowBusy}
            >
              แก้ไข
            </Button>
            <Popconfirm
              title={`รีเซ็ตรหัสผ่านของ @${row.username}?`}
              description="ระบบจะสร้างรหัสผ่านชั่วคราวใหม่ บังคับเปลี่ยนเมื่อเข้าใช้ และออกจากระบบทุกอุปกรณ์"
              okText="ยืนยันรีเซ็ต"
              cancelText="ยกเลิก"
              onConfirm={() => void handleResetPassword(row)}
            >
              <Button size="small" icon={<KeyOutlined />} loading={rowBusy}>
                รีเซ็ต
              </Button>
            </Popconfirm>
            <Popconfirm
              title={`สั่งออกจากระบบทุกอุปกรณ์ของ @${row.username}?`}
              okText="ยืนยัน"
              cancelText="ยกเลิก"
              onConfirm={() => void handleRevokeSessions(row)}
            >
              <Button size="small" icon={<LogoutOutlined />} disabled={rowBusy}>
                ออกทุกเครื่อง
              </Button>
            </Popconfirm>
            {!isSelf && (
              <Popconfirm
                title={
                  row.status === "ACTIVE"
                    ? `ระงับบัญชี @${row.username}?`
                    : `เปิดใช้งานบัญชี @${row.username}?`
                }
                okText="ยืนยัน"
                cancelText="ยกเลิก"
                onConfirm={() => void handleToggleSuspend(row)}
              >
                <Button
                  size="small"
                  danger={row.status === "ACTIVE"}
                  disabled={rowBusy}
                >
                  {row.status === "ACTIVE" ? "ระงับ" : "เปิดใช้"}
                </Button>
              </Popconfirm>
            )}
            {!isSelf && (
              <Popconfirm
                title={`ลบบัญชี @${row.username}?`}
                description="บัญชีจะถูกปิดใช้งานและเพิกถอน Session ทั้งหมด"
                okText="ลบบัญชี"
                okButtonProps={{ danger: true }}
                cancelText="ยกเลิก"
                onConfirm={() => void handleDeleteUser(row)}
              >
                <Button size="small" danger icon={<DeleteOutlined />} disabled={rowBusy} />
              </Popconfirm>
            )}
          </Space>
        );
      },
    },
  ];

  return (
    <div className="dashboard-content">
      {contextHolder}
      <div className="welcome-row">
        <div>
          <p className="eyebrow">ผู้ดูแลระบบ</p>
          <h1>จัดการผู้ใช้งาน</h1>
          <p className="welcome-subtitle">
            ค้นหา แก้ไขข้อมูลและอีเมล ระงับบัญชี รีเซ็ตรหัสผ่านชั่วคราว และนำเข้านักศึกษาจากไฟล์ CSV/Excel
          </p>
        </div>
        <Space wrap>
          <Link href="/admin/users/import">
            <Button icon={<UploadOutlined />}>นำเข้า CSV / Excel</Button>
          </Link>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              setCreateForm(DEFAULT_CREATE_FORM);
              setCreateError("");
              setCreateOpen(true);
            }}
          >
            เพิ่มผู้ใช้
          </Button>
        </Space>
      </div>

      <Card style={{ marginBottom: 16 }}>
        <form className="audit-filter-form" onSubmit={handleSearchSubmit}>
          <div className="audit-filter-grid">
            <div className="audit-filter-field">
              <label htmlFor="users-q">ค้นหาผู้ใช้</label>
              <Input
                id="users-q"
                allowClear
                placeholder="ชื่อ, username, รหัสนักศึกษา, อีเมล"
                prefix={<SearchOutlined />}
                value={draft.q}
                onChange={(event) => setDraft((prev) => ({ ...prev, q: event.target.value }))}
              />
            </div>

            <div className="audit-filter-field">
              <label htmlFor="users-role">บทบาท</label>
              <Select
                id="users-role"
                style={{ width: "100%" }}
                value={draft.role}
                onChange={(value) => setDraft((prev) => ({ ...prev, role: value }))}
                options={[
                  { value: "", label: "ทั้งหมด" },
                  { value: "STUDENT", label: "นักเรียน/นักศึกษา" },
                  { value: "TEACHER", label: "คุณครู" },
                  { value: "ADMIN", label: "Admin" },
                ]}
              />
            </div>

            <div className="audit-filter-field">
              <label htmlFor="users-status">สถานะ</label>
              <Select
                id="users-status"
                style={{ width: "100%" }}
                value={draft.status}
                onChange={(value) => setDraft((prev) => ({ ...prev, status: value }))}
                options={[
                  { value: "", label: "ทั้งหมด" },
                  { value: "ACTIVE", label: "ใช้งานอยู่" },
                  { value: "SUSPENDED", label: "ถูกระงับ" },
                  { value: "INACTIVE", label: "ปิดใช้งาน" },
                ]}
              />
            </div>

            <div className="audit-filter-field">
              <label htmlFor="users-class">ห้องเรียน</label>
              <Select
                id="users-class"
                style={{ width: "100%" }}
                value={draft.classRoom}
                onChange={(value) => setDraft((prev) => ({ ...prev, classRoom: value }))}
                options={[
                  { value: "", label: "ทั้งหมด" },
                  ...classRooms.map((item) => ({ value: item, label: item })),
                ]}
              />
            </div>

            <div className="audit-filter-field">
              <label htmlFor="users-dept">แผนก / สาขาวิชา</label>
              <Select
                id="users-dept"
                style={{ width: "100%" }}
                value={draft.department}
                onChange={(value) => setDraft((prev) => ({ ...prev, department: value }))}
                options={[
                  { value: "", label: "ทั้งหมด" },
                  ...departments.map((item) => ({ value: item, label: item })),
                ]}
              />
            </div>
          </div>

          <Space wrap className="audit-filter-actions">
            <Button type="primary" htmlType="submit" icon={<SearchOutlined />} loading={loading}>
              ค้นหา
            </Button>
            <Button onClick={handleResetFilters} disabled={loading}>
              ล้างตัวกรอง
            </Button>
            <Button icon={<ReloadOutlined />} onClick={reload} disabled={loading}>
              รีเฟรช
            </Button>
          </Space>
        </form>
      </Card>

      {error && (
        <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />
      )}

      <Card>
        <Table<UserRow>
          rowKey="id"
          columns={columns}
          dataSource={items}
          loading={loading}
          scroll={{ x: "max-content" }}
          locale={{ emptyText: "ไม่พบข้อมูลผู้ใช้ตามเงื่อนไขที่เลือก" }}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: true,
            pageSizeOptions: [10, 20, 50, 100],
            showTotal: (count) => `ทั้งหมด ${count} บัญชี`,
            onChange: (nextPage, nextPageSize) => {
              setLoading(true);
              setError("");
              setPage(nextPageSize !== pageSize ? 1 : nextPage);
              setPageSize(nextPageSize);
            },
          }}
        />
      </Card>

      <Modal
        title="เพิ่มผู้ใช้งานใหม่"
        open={createOpen}
        onCancel={() => setCreateOpen(false)}
        onOk={() => void handleCreateSubmit()}
        okText="สร้างบัญชี"
        cancelText="ยกเลิก"
        confirmLoading={createSubmitting}
      >
        <div className="user-modal-form">
          {createError && (
            <Alert type="error" showIcon message={createError} style={{ marginBottom: 12 }} />
          )}
          <div className="user-modal-grid">
            <div>
              <label htmlFor="create-username">ชื่อผู้ใช้ (Username) *</label>
              <Input
                id="create-username"
                value={createForm.username}
                onChange={(e) => setCreateForm((p) => ({ ...p, username: e.target.value }))}
                placeholder="เช่น 67123456 หรือ somchai"
              />
            </div>
            <div>
              <label htmlFor="create-email">อีเมล *</label>
              <Input
                id="create-email"
                type="email"
                value={createForm.email}
                onChange={(e) => setCreateForm((p) => ({ ...p, email: e.target.value }))}
                placeholder="example@panitthon.ac.th"
              />
            </div>
            <div>
              <label htmlFor="create-prefix">คำนำหน้า</label>
              <Input
                id="create-prefix"
                value={createForm.prefix}
                onChange={(e) => setCreateForm((p) => ({ ...p, prefix: e.target.value }))}
                placeholder="นาย / นางสาว / อาจารย์"
              />
            </div>
            <div>
              <label htmlFor="create-role">บทบาท *</label>
              <Select
                id="create-role"
                style={{ width: "100%" }}
                value={createForm.role}
                onChange={(value: UserRole) => setCreateForm((p) => ({ ...p, role: value }))}
                options={[
                  { value: "STUDENT", label: "นักเรียน/นักศึกษา" },
                  { value: "TEACHER", label: "คุณครู" },
                  { value: "ADMIN", label: "Admin" },
                ]}
              />
            </div>
            <div>
              <label htmlFor="create-firstName">ชื่อจริง *</label>
              <Input
                id="create-firstName"
                value={createForm.firstName}
                onChange={(e) => setCreateForm((p) => ({ ...p, firstName: e.target.value }))}
              />
            </div>
            <div>
              <label htmlFor="create-lastName">นามสกุล *</label>
              <Input
                id="create-lastName"
                value={createForm.lastName}
                onChange={(e) => setCreateForm((p) => ({ ...p, lastName: e.target.value }))}
              />
            </div>
            <div>
              <label htmlFor="create-studentId">รหัสนักศึกษา</label>
              <Input
                id="create-studentId"
                value={createForm.studentId}
                onChange={(e) => setCreateForm((p) => ({ ...p, studentId: e.target.value }))}
              />
            </div>
            <div>
              <label htmlFor="create-employeeId">รหัสบุคลากร</label>
              <Input
                id="create-employeeId"
                value={createForm.employeeId}
                onChange={(e) => setCreateForm((p) => ({ ...p, employeeId: e.target.value }))}
              />
            </div>
            <div>
              <label htmlFor="create-classRoom">ห้องเรียน</label>
              <Input
                id="create-classRoom"
                value={createForm.classRoom}
                onChange={(e) => setCreateForm((p) => ({ ...p, classRoom: e.target.value }))}
                placeholder="เช่น ปวช. 3/1"
              />
            </div>
            <div>
              <label htmlFor="create-department">แผนก / สาขาวิชา</label>
              <Input
                id="create-department"
                value={createForm.department}
                onChange={(e) => setCreateForm((p) => ({ ...p, department: e.target.value }))}
              />
            </div>
            <div>
              <label htmlFor="create-phone">เบอร์โทรศัพท์</label>
              <Input
                id="create-phone"
                value={createForm.phone}
                onChange={(e) => setCreateForm((p) => ({ ...p, phone: e.target.value }))}
              />
            </div>
            <div>
              <label htmlFor="create-password">รหัสผ่านเริ่มต้น (เว้นว่างให้ระบบสุ่ม)</label>
              <Input.Password
                id="create-password"
                value={createForm.password}
                onChange={(e) => setCreateForm((p) => ({ ...p, password: e.target.value }))}
                placeholder="สุ่มอัตโนมัติถ้าเว้นว่าง"
              />
            </div>
          </div>
          <p className="user-modal-hint">
            ผู้ใช้ที่สร้างใหม่จะถูกบังคับให้เปลี่ยนรหัสผ่านเมื่อเข้าสู่ระบบครั้งแรก
          </p>
        </div>
      </Modal>

      <Modal
        title={editTarget ? `แก้ไขผู้ใช้ @${editTarget.username}` : "แก้ไขผู้ใช้"}
        open={Boolean(editTarget)}
        onCancel={() => setEditTarget(null)}
        onOk={() => void handleEditSubmit()}
        okText="บันทึกการแก้ไข"
        cancelText="ยกเลิก"
        confirmLoading={editSubmitting}
      >
        <div className="user-modal-form">
          {editError && (
            <Alert type="error" showIcon message={editError} style={{ marginBottom: 12 }} />
          )}
          <div className="user-modal-grid">
            <div>
              <label htmlFor="edit-email">อีเมล *</label>
              <Input
                id="edit-email"
                type="email"
                value={editForm.email}
                onChange={(e) => setEditForm((p) => ({ ...p, email: e.target.value }))}
              />
            </div>
            <div>
              <label htmlFor="edit-prefix">คำนำหน้า</label>
              <Input
                id="edit-prefix"
                value={editForm.prefix}
                onChange={(e) => setEditForm((p) => ({ ...p, prefix: e.target.value }))}
              />
            </div>
            <div>
              <label htmlFor="edit-firstName">ชื่อจริง *</label>
              <Input
                id="edit-firstName"
                value={editForm.firstName}
                onChange={(e) => setEditForm((p) => ({ ...p, firstName: e.target.value }))}
              />
            </div>
            <div>
              <label htmlFor="edit-lastName">นามสกุล *</label>
              <Input
                id="edit-lastName"
                value={editForm.lastName}
                onChange={(e) => setEditForm((p) => ({ ...p, lastName: e.target.value }))}
              />
            </div>
            <div>
              <label htmlFor="edit-role">บทบาท</label>
              <Select
                id="edit-role"
                style={{ width: "100%" }}
                value={editForm.role}
                disabled={editTarget?.id === currentAdminId}
                onChange={(value: UserRole) => setEditForm((p) => ({ ...p, role: value }))}
                options={[
                  { value: "STUDENT", label: "นักเรียน/นักศึกษา" },
                  { value: "TEACHER", label: "คุณครู" },
                  { value: "ADMIN", label: "Admin" },
                ]}
              />
            </div>
            <div>
              <label htmlFor="edit-status">สถานะ</label>
              <Select
                id="edit-status"
                style={{ width: "100%" }}
                value={editForm.status}
                disabled={editTarget?.id === currentAdminId}
                onChange={(value: UserStatus) => setEditForm((p) => ({ ...p, status: value }))}
                options={[
                  { value: "ACTIVE", label: "ใช้งานอยู่" },
                  { value: "SUSPENDED", label: "ถูกระงับ" },
                  { value: "INACTIVE", label: "ปิดใช้งาน" },
                ]}
              />
            </div>
            <div>
              <label htmlFor="edit-studentId">รหัสนักศึกษา</label>
              <Input
                id="edit-studentId"
                value={editForm.studentId}
                onChange={(e) => setEditForm((p) => ({ ...p, studentId: e.target.value }))}
              />
            </div>
            <div>
              <label htmlFor="edit-employeeId">รหัสบุคลากร</label>
              <Input
                id="edit-employeeId"
                value={editForm.employeeId}
                onChange={(e) => setEditForm((p) => ({ ...p, employeeId: e.target.value }))}
              />
            </div>
            <div>
              <label htmlFor="edit-classRoom">ห้องเรียน</label>
              <Input
                id="edit-classRoom"
                value={editForm.classRoom}
                onChange={(e) => setEditForm((p) => ({ ...p, classRoom: e.target.value }))}
              />
            </div>
            <div>
              <label htmlFor="edit-department">แผนก / สาขาวิชา</label>
              <Input
                id="edit-department"
                value={editForm.department}
                onChange={(e) => setEditForm((p) => ({ ...p, department: e.target.value }))}
              />
            </div>
            <div>
              <label htmlFor="edit-phone">เบอร์โทรศัพท์</label>
              <Input
                id="edit-phone"
                value={editForm.phone}
                onChange={(e) => setEditForm((p) => ({ ...p, phone: e.target.value }))}
              />
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        title="รหัสผ่านชั่วคราว (แสดงเพียงครั้งเดียว)"
        open={Boolean(tempPasswordModal)}
        onCancel={() => setTempPasswordModal(null)}
        footer={[
          <Button key="copy" type="primary" icon={<CopyOutlined />} onClick={() => void copyTempPassword()}>
            คัดลอกรหัสผ่าน
          </Button>,
          <Button key="close" onClick={() => setTempPasswordModal(null)}>
            ปิดหน้าต่าง
          </Button>,
        ]}
      >
        {tempPasswordModal && (
          <Space direction="vertical" style={{ width: "100%" }} size="middle">
            <div>
              บัญชี: <strong>{tempPasswordModal.fullName}</strong> (@{tempPasswordModal.username})
            </div>
            <div className="temp-password-box">
              <code>{tempPasswordModal.temporaryPassword}</code>
            </div>
            <Alert
              type="info"
              showIcon
              message="กรุณาส่งมอบรหัสผ่านนี้ให้เจ้าตัวโดยตรง"
              description="รหัสผ่านนี้จะไม่แสดงซ้ำอีก และผู้ใช้จะต้องตั้งรหัสผ่านใหม่ทันทีที่เข้าสู่ระบบครั้งถัดไป"
            />
          </Space>
        )}
      </Modal>
    </div>
  );
}
