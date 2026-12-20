"use client";

import { useMemo, useState } from "react";
import { Button, Checkbox, Form, Input, Modal, Popconfirm, Select, Space, Table, Tag, message } from "antd";
import { DeleteOutlined, DownloadOutlined, EditOutlined, PlusOutlined } from "@ant-design/icons";
import type { IssueSeverity, IssueStatus, RoomStatus, UserRole } from "@prisma/client";
import { issueCategories } from "@/lib/issues/schemas";

export type IssueRoomOption = {
  id: string;
  roomCode: string;
  roomName: string;
  status: RoomStatus;
};

export type IssueItem = {
  id: string;
  issueNo: string;
  title: string;
  description: string;
  category: string;
  severity: IssueSeverity;
  status: IssueStatus;
  resolutionNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
  room: IssueRoomOption;
  reportedBy: { id: string; firstName: string; lastName: string; role: UserRole };
  assignedTo: { id: string; firstName: string; lastName: string } | null;
  booking: { id: string; bookingNo: string } | null;
};

type IssuesManagerProps = {
  initialIssues: IssueItem[];
  rooms: IssueRoomOption[];
  isStaff: boolean;
  isAdmin: boolean;
  defaultRoomId?: string;
  defaultBookingId?: string;
};

const statusMeta: Record<IssueStatus, { label: string; color: string }> = {
  OPEN: { label: "เปิดใหม่", color: "red" },
  IN_PROGRESS: { label: "กำลังดำเนินการ", color: "blue" },
  RESOLVED: { label: "แก้ไขแล้ว", color: "green" },
  CLOSED: { label: "ปิดงาน", color: "default" },
};

const severityMeta: Record<IssueSeverity, { label: string; color: string }> = {
  LOW: { label: "ต่ำ", color: "default" },
  MEDIUM: { label: "ปานกลาง", color: "gold" },
  HIGH: { label: "สูง", color: "orange" },
  CRITICAL: { label: "ด่วนมาก", color: "red" },
};

const categoryLabelMap = new Map<string, string>(issueCategories.map((c) => [c.value, c.label]));

function formatDate(iso: string | null) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Bangkok",
  }).format(new Date(iso));
}

export function IssuesManager({
  initialIssues,
  rooms,
  isStaff,
  isAdmin,
  defaultRoomId,
  defaultBookingId,
}: IssuesManagerProps) {
  const [issues, setIssues] = useState<IssueItem[]>(initialIssues);
  const [statusFilter, setStatusFilter] = useState<"ALL" | IssueStatus>("ALL");
  const [severityFilter, setSeverityFilter] = useState<"ALL" | IssueSeverity>("ALL");
  const [roomFilter, setRoomFilter] = useState<string>("ALL");
  const [createOpen, setCreateOpen] = useState(Boolean(defaultRoomId));
  const [editing, setEditing] = useState<IssueItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [createForm] = Form.useForm();
  const [editForm] = Form.useForm();
  const [msgApi, contextHolder] = message.useMessage();

  async function refresh() {
    const response = await fetch("/api/issues", { cache: "no-store" });
    const json = await response.json();
    if (!response.ok || !json.success) {
      throw new Error(json.message ?? "โหลดรายการแจ้งปัญหาไม่สำเร็จ");
    }
    setIssues(json.data as IssueItem[]);
  }

  async function handleCreate() {
    try {
      const values = await createForm.validateFields();
      setSaving(true);
      const response = await fetch("/api/issues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          bookingId: defaultBookingId || null,
        }),
      });
      const json = await response.json();
      if (!response.ok || !json.success) {
        msgApi.error(json.message ?? "แจ้งปัญหาไม่สำเร็จ");
        return;
      }
      await refresh();
      setCreateOpen(false);
      createForm.resetFields();
      msgApi.success("ส่งรายงานปัญหาเรียบร้อยแล้ว");
    } catch (error) {
      if (error && typeof error === "object" && "errorFields" in error) return;
      msgApi.error("เกิดข้อผิดพลาดในการแจ้งปัญหา");
    } finally {
      setSaving(false);
    }
  }

  function openEdit(item: IssueItem) {
    setEditing(item);
    editForm.setFieldsValue({
      status: item.status,
      severity: item.severity,
      resolutionNote: item.resolutionNote ?? "",
      restoreRoomAvailable: item.room.status === "MAINTENANCE",
    });
  }

  async function handleUpdate() {
    if (!editing) return;
    try {
      const values = await editForm.validateFields();
      setSaving(true);
      const response = await fetch(`/api/issues/${editing.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const json = await response.json();
      if (!response.ok || !json.success) {
        msgApi.error(json.message ?? "อัปเดตสถานะไม่สำเร็จ");
        return;
      }
      await refresh();
      setEditing(null);
      msgApi.success("อัปเดตสถานะปัญหาเรียบร้อยแล้ว");
    } catch (error) {
      if (error && typeof error === "object" && "errorFields" in error) return;
      msgApi.error("เกิดข้อผิดพลาดในการอัปเดต");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      const response = await fetch(`/api/issues/${id}`, { method: "DELETE" });
      const json = await response.json();
      if (!response.ok || !json.success) {
        msgApi.error(json.message ?? "ลบรายการไม่สำเร็จ");
        return;
      }
      await refresh();
      msgApi.success("ลบรายการแล้ว");
    } catch {
      msgApi.error("เกิดข้อผิดพลาดในการลบ");
    }
  }

  const filtered = useMemo(() => {
    return issues.filter((item) => {
      if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
      if (severityFilter !== "ALL" && item.severity !== severityFilter) return false;
      if (roomFilter !== "ALL" && item.room.id !== roomFilter) return false;
      return true;
    });
  }, [issues, statusFilter, severityFilter, roomFilter]);

  return (
    <div className="dashboard-content">
      {contextHolder}
      <div className="welcome-row">
        <div>
          <p className="eyebrow">MAINTENANCE & SUPPORT</p>
          <h1>แจ้งซ่อม / ปัญหาห้อง</h1>
          <p className="welcome-subtitle">
            {isStaff
              ? "ติดตาม ดำเนินการ และปิดงานแจ้งซ่อมห้องและอุปกรณ์"
              : "แจ้งปัญหาอุปกรณ์หรือกุญแจในห้องเพื่อให้ผู้ดูแลตรวจสอบ"}
          </p>
        </div>
        <Space wrap>
          {isStaff && (
            <a className="outline-button" href="/api/reports/export?type=issues" download>
              <DownloadOutlined /> ส่งออก CSV
            </a>
          )}
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              createForm.resetFields();
              createForm.setFieldsValue({
                roomId: defaultRoomId || undefined,
                category: "GENERAL",
                severity: "MEDIUM",
                setRoomMaintenance: false,
              });
              setCreateOpen(true);
            }}
          >
            แจ้งปัญหาใหม่
          </Button>
        </Space>
      </div>

      <Space wrap style={{ marginBottom: 16 }}>
        <Select
          value={statusFilter}
          onChange={setStatusFilter}
          style={{ width: 160 }}
          options={[
            { value: "ALL", label: "ทุกสถานะ" },
            ...Object.entries(statusMeta).map(([value, meta]) => ({ value, label: meta.label })),
          ]}
        />
        <Select
          value={severityFilter}
          onChange={setSeverityFilter}
          style={{ width: 160 }}
          options={[
            { value: "ALL", label: "ทุกระดับความรุนแรง" },
            ...Object.entries(severityMeta).map(([value, meta]) => ({ value, label: meta.label })),
          ]}
        />
        <Select
          value={roomFilter}
          onChange={setRoomFilter}
          style={{ width: 200 }}
          showSearch
          optionFilterProp="label"
          options={[
            { value: "ALL", label: "ทุกห้อง" },
            ...rooms.map((r) => ({ value: r.id, label: `${r.roomCode} · ${r.roomName}` })),
          ]}
        />
      </Space>

      <Table<IssueItem>
        rowKey="id"
        dataSource={filtered}
        scroll={{ x: 900 }}
        pagination={{ pageSize: 15, showSizeChanger: false }}
        locale={{ emptyText: "ยังไม่มีรายการแจ้งปัญหา" }}
        columns={[
          { title: "เลขที่", dataIndex: "issueNo", width: 150 },
          {
            title: "ห้อง",
            key: "room",
            width: 140,
            render: (_, item) => (
              <div>
                <strong>{item.room.roomCode}</strong>
                {item.room.status === "MAINTENANCE" && (
                  <div><Tag color="orange" style={{ marginTop: 2 }}>ปิดปรับปรุง</Tag></div>
                )}
              </div>
            ),
          },
          {
            title: "รายละเอียดปัญหา",
            key: "title",
            render: (_, item) => (
              <div>
                <div><strong>{item.title}</strong></div>
                <div style={{ fontSize: 12, opacity: 0.75 }}>{item.description}</div>
                <div style={{ fontSize: 12, opacity: 0.6, marginTop: 2 }}>
                  หมวด: {categoryLabelMap.get(item.category) ?? item.category}
                  {item.resolutionNote ? ` · หมายเหตุแก้ไข: ${item.resolutionNote}` : ""}
                </div>
              </div>
            ),
          },
          {
            title: "ความรุนแรง",
            dataIndex: "severity",
            width: 110,
            render: (sev: IssueSeverity) => <Tag color={severityMeta[sev].color}>{severityMeta[sev].label}</Tag>,
          },
          {
            title: "สถานะ",
            dataIndex: "status",
            width: 130,
            render: (st: IssueStatus) => <Tag color={statusMeta[st].color}>{statusMeta[st].label}</Tag>,
          },
          {
            title: "ผู้แจ้ง / วันที่",
            key: "reporter",
            width: 170,
            render: (_, item) => (
              <div style={{ fontSize: 12 }}>
                <div>{item.reportedBy.firstName} {item.reportedBy.lastName}</div>
                <div style={{ opacity: 0.65 }}>{formatDate(item.createdAt)}</div>
              </div>
            ),
          },
          ...(isStaff
            ? [
                {
                  title: "จัดการ",
                  key: "actions",
                  width: 120,
                  render: (_: unknown, item: IssueItem) => (
                    <Space>
                      <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(item)} />
                      {isAdmin && (
                        <Popconfirm
                          title="ยืนยันลบรายการนี้?"
                          okText="ลบ"
                          cancelText="ยกเลิก"
                          onConfirm={() => handleDelete(item.id)}
                        >
                          <Button size="small" danger icon={<DeleteOutlined />} />
                        </Popconfirm>
                      )}
                    </Space>
                  ),
                },
              ]
            : []),
        ]}
      />

      <Modal
        open={createOpen}
        title="แจ้งปัญหาห้อง / อุปกรณ์"
        okText="ส่งรายงาน"
        cancelText="ยกเลิก"
        confirmLoading={saving}
        onOk={handleCreate}
        onCancel={() => setCreateOpen(false)}
        destroyOnHidden
      >
        <Form
          form={createForm}
          layout="vertical"
          initialValues={{
            roomId: defaultRoomId || undefined,
            category: "GENERAL",
            severity: "MEDIUM",
            setRoomMaintenance: false,
          }}
        >
          <Form.Item name="roomId" label="ห้องที่พบปัญหา" rules={[{ required: true, message: "กรุณาเลือกห้อง" }]}>
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="เลือกห้อง"
              options={rooms.map((r) => ({ value: r.id, label: `${r.roomCode} · ${r.roomName}` }))}
            />
          </Form.Item>
          <Space style={{ display: "flex" }} styles={{ item: { flex: 1 } }}>
            <Form.Item name="category" label="หมวดหมู่" rules={[{ required: true }]}>
              <Select options={issueCategories.map((c) => ({ value: c.value, label: c.label }))} />
            </Form.Item>
            <Form.Item name="severity" label="ความรุนแรง" rules={[{ required: true }]}>
              <Select options={Object.entries(severityMeta).map(([value, meta]) => ({ value, label: meta.label }))} />
            </Form.Item>
          </Space>
          <Form.Item name="title" label="หัวข้อปัญหา" rules={[{ required: true, min: 3, message: "กรุณาระบุหัวข้อปัญหา" }]}>
            <Input placeholder="เช่น โปรเจกเตอร์ไม่แสดงภาพ, แอร์ไม่เย็น" maxLength={150} />
          </Form.Item>
          <Form.Item name="description" label="รายละเอียด" rules={[{ required: true, min: 5, message: "กรุณาระบุรายละเอียดอย่างน้อย 5 ตัวอักษร" }]}>
            <Input.TextArea rows={4} maxLength={2000} placeholder="อธิบายอาการหรือตำแหน่งที่พบปัญหา" />
          </Form.Item>
          {isStaff && (
            <Form.Item name="setRoomMaintenance" valuePropName="checked">
              <Checkbox>เปลี่ยนสถานะห้องเป็น &quot;ปิดปรับปรุง&quot; ทันที</Checkbox>
            </Form.Item>
          )}
        </Form>
      </Modal>

      <Modal
        open={Boolean(editing)}
        title={editing ? `อัปเดต ${editing.issueNo} (${editing.room.roomCode})` : "อัปเดตสถานะ"}
        okText="บันทึก"
        cancelText="ยกเลิก"
        confirmLoading={saving}
        onOk={handleUpdate}
        onCancel={() => setEditing(null)}
        destroyOnHidden
      >
        <Form form={editForm} layout="vertical">
          <Space style={{ display: "flex" }} styles={{ item: { flex: 1 } }}>
            <Form.Item name="status" label="สถานะ" rules={[{ required: true }]}>
              <Select options={Object.entries(statusMeta).map(([value, meta]) => ({ value, label: meta.label }))} />
            </Form.Item>
            <Form.Item name="severity" label="ความรุนแรง" rules={[{ required: true }]}>
              <Select options={Object.entries(severityMeta).map(([value, meta]) => ({ value, label: meta.label }))} />
            </Form.Item>
          </Space>
          <Form.Item name="resolutionNote" label="หมายเหตุการแก้ไข">
            <Input.TextArea rows={3} maxLength={1000} placeholder="บันทึกสิ่งที่ดำเนินการแก้ไขแล้ว" />
          </Form.Item>
          {editing?.room.status === "MAINTENANCE" && (
            <Form.Item name="restoreRoomAvailable" valuePropName="checked">
              <Checkbox>เปลี่ยนสถานะห้องกลับเป็น &quot;พร้อมใช้งาน&quot; เมื่อปิดงาน (หากไม่มีปัญหาค้างอื่น)</Checkbox>
            </Form.Item>
          )}
        </Form>
      </Modal>
    </div>
  );
}
