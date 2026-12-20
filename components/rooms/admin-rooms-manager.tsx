"use client";

import { useState } from "react";
import Link from "next/link";
import { Alert, Button, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Table, Tag, message } from "antd";
import { DeleteOutlined, EditOutlined, KeyOutlined, PlusOutlined, QrcodeOutlined } from "@ant-design/icons";
import type { KeyCondition, KeyStatus, RoomStatus, RoomType } from "@prisma/client";

export type TeacherOption = {
  id: string;
  firstName: string;
  lastName: string;
  username: string;
  employeeId: string | null;
};

export type AdminRoomKeyItem = {
  id: string;
  keyCode: string;
  keyName: string;
  status: KeyStatus;
  condition: KeyCondition;
};

export type AdminRoomItem = {
  id: string;
  roomCode: string;
  roomName: string;
  building: string;
  floor: string;
  roomType: RoomType;
  capacity: number | null;
  description: string | null;
  status: RoomStatus;
  keys: AdminRoomKeyItem[];
  teachers: Array<{ teacher: TeacherOption }>;
  activeCount: number;
};

type AdminRoomsManagerProps = {
  initialRooms: AdminRoomItem[];
  teachers: TeacherOption[];
};

const roomTypeLabels: Record<RoomType, string> = {
  COMPUTER_LAB: "ห้องปฏิบัติการคอมพิวเตอร์",
  CLASSROOM: "ห้องเรียน",
  SERVER_ROOM: "ห้องเซิร์ฟเวอร์",
  STORAGE_ROOM: "ห้องเก็บของ",
  OFFICE: "ห้องพัก/สำนักงาน",
  OTHER: "อื่นๆ",
};

const roomStatusLabels: Record<RoomStatus, { label: string; color: string }> = {
  AVAILABLE: { label: "พร้อมใช้งาน", color: "green" },
  BORROWED: { label: "กำลังใช้งาน", color: "blue" },
  MAINTENANCE: { label: "ปิดปรับปรุง", color: "orange" },
  DISABLED: { label: "ปิดใช้งาน", color: "default" },
};

const keyStatusLabels: Record<KeyStatus, { label: string; color: string }> = {
  AVAILABLE: { label: "พร้อมใช้", color: "green" },
  BORROWED: { label: "ถูกยืม", color: "blue" },
  LOST: { label: "สูญหาย", color: "red" },
  DAMAGED: { label: "ชำรุด", color: "orange" },
  DISABLED: { label: "ปิดใช้งาน", color: "default" },
};

const keyConditionLabels: Record<KeyCondition, { label: string; color: string }> = {
  GOOD: { label: "ดี", color: "green" },
  FAIR: { label: "พอใช้", color: "gold" },
  DAMAGED: { label: "ชำรุด", color: "red" },
};

export function AdminRoomsManager({ initialRooms, teachers }: AdminRoomsManagerProps) {
  const [rooms, setRooms] = useState<AdminRoomItem[]>(initialRooms);
  const [search, setSearch] = useState("");
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<AdminRoomItem | null>(null);
  const [keysModalRoom, setKeysModalRoom] = useState<AdminRoomItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [roomForm] = Form.useForm();
  const [keyForm] = Form.useForm();
  const [msgApi, contextHolder] = message.useMessage();

  async function refreshRooms() {
    const response = await fetch("/api/admin/rooms", { cache: "no-store" });
    const json = await response.json();
    if (!response.ok || !json.success) {
      throw new Error(json.message ?? "โหลดข้อมูลห้องไม่สำเร็จ");
    }
    const mapped: AdminRoomItem[] = (json.data as Array<{
      id: string;
      roomCode: string;
      roomName: string;
      building: string;
      floor: string;
      roomType: RoomType;
      capacity: number | null;
      description: string | null;
      status: RoomStatus;
      keys: AdminRoomKeyItem[];
      teachers: Array<{ teacher: TeacherOption }>;
      _count?: { bookings: number; borrows: number };
    }>).map((r) => ({
      id: r.id,
      roomCode: r.roomCode,
      roomName: r.roomName,
      building: r.building,
      floor: r.floor,
      roomType: r.roomType,
      capacity: r.capacity,
      description: r.description,
      status: r.status,
      keys: r.keys,
      teachers: r.teachers,
      activeCount: (r._count?.bookings ?? 0) + (r._count?.borrows ?? 0),
    }));
    setRooms(mapped);
    if (keysModalRoom) {
      const updatedTarget = mapped.find((r) => r.id === keysModalRoom.id) ?? null;
      setKeysModalRoom(updatedTarget);
    }
  }

  function openCreateRoom() {
    setEditingRoom(null);
    setErrorText(null);
    roomForm.resetFields();
    roomForm.setFieldsValue({
      roomType: "CLASSROOM",
      status: "AVAILABLE",
      teacherIds: [],
    });
    setRoomModalOpen(true);
  }

  function openEditRoom(room: AdminRoomItem) {
    setEditingRoom(room);
    setErrorText(null);
    roomForm.setFieldsValue({
      roomCode: room.roomCode,
      roomName: room.roomName,
      building: room.building,
      floor: room.floor,
      roomType: room.roomType,
      capacity: room.capacity,
      description: room.description ?? "",
      status: room.status,
      teacherIds: room.teachers.map((item) => item.teacher.id),
    });
    setRoomModalOpen(true);
  }

  async function handleSaveRoom() {
    try {
      const values = await roomForm.validateFields();
      setSaving(true);
      setErrorText(null);
      const url = editingRoom ? `/api/admin/rooms/${editingRoom.id}` : "/api/admin/rooms";
      const method = editingRoom ? "PUT" : "POST";
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          capacity: values.capacity ?? null,
          description: values.description || null,
          teacherIds: values.teacherIds ?? [],
        }),
      });
      const json = await response.json();
      if (!response.ok || !json.success) {
        setErrorText(json.message ?? "บันทึกข้อมูลห้องไม่สำเร็จ");
        return;
      }
      await refreshRooms();
      setRoomModalOpen(false);
      msgApi.success(editingRoom ? "อัปเดตข้อมูลห้องสำเร็จ" : "เพิ่มห้องสำเร็จ");
    } catch (error) {
      if (error && typeof error === "object" && "errorFields" in error) return;
      setErrorText(error instanceof Error ? error.message : "เกิดข้อผิดพลาด");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteRoom(roomId: string) {
    try {
      const response = await fetch(`/api/admin/rooms/${roomId}`, { method: "DELETE" });
      const json = await response.json();
      if (!response.ok || !json.success) {
        msgApi.error(json.message ?? "ลบห้องไม่สำเร็จ");
        return;
      }
      await refreshRooms();
      msgApi.success("ลบห้องเรียบร้อยแล้ว");
    } catch {
      msgApi.error("เกิดข้อผิดพลาดในการลบห้อง");
    }
  }

  async function handleAddKey() {
    if (!keysModalRoom) return;
    try {
      const values = await keyForm.validateFields();
      setSaving(true);
      const response = await fetch(`/api/admin/rooms/${keysModalRoom.id}/keys`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const json = await response.json();
      if (!response.ok || !json.success) {
        msgApi.error(json.message ?? "เพิ่มกุญแจไม่สำเร็จ");
        return;
      }
      keyForm.resetFields();
      keyForm.setFieldsValue({ status: "AVAILABLE", condition: "GOOD" });
      await refreshRooms();
      msgApi.success("เพิ่มกุญแจสำเร็จ");
    } catch (error) {
      if (error && typeof error === "object" && "errorFields" in error) return;
      msgApi.error("เกิดข้อผิดพลาดในการเพิ่มกุญแจ");
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateKey(roomId: string, keyId: string, patch: { status?: KeyStatus; condition?: KeyCondition }) {
    try {
      const response = await fetch(`/api/admin/rooms/${roomId}/keys/${keyId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = await response.json();
      if (!response.ok || !json.success) {
        msgApi.error(json.message ?? "อัปเดตกุญแจไม่สำเร็จ");
        return;
      }
      await refreshRooms();
      msgApi.success("อัปเดตสถานะกุญแจสำเร็จ");
    } catch {
      msgApi.error("เกิดข้อผิดพลาดในการอัปเดตกุญแจ");
    }
  }

  async function handleDeleteKey(roomId: string, keyId: string) {
    try {
      const response = await fetch(`/api/admin/rooms/${roomId}/keys/${keyId}`, { method: "DELETE" });
      const json = await response.json();
      if (!response.ok || !json.success) {
        msgApi.error(json.message ?? "ลบกุญแจไม่สำเร็จ");
        return;
      }
      await refreshRooms();
      msgApi.success(json.message ?? "ลบกุญแจเรียบร้อยแล้ว");
    } catch {
      msgApi.error("เกิดข้อผิดพลาดในการลบกุญแจ");
    }
  }

  const filteredRooms = rooms.filter((room) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${room.roomCode} ${room.roomName} ${room.building} ${room.floor}`.toLowerCase().includes(q);
  });

  return (
    <div className="dashboard-content">
      {contextHolder}
      <div className="welcome-row">
        <div>
          <p className="eyebrow">ADMINISTRATION / ROOMS & KEYS</p>
          <h1>จัดการห้องและกุญแจ</h1>
          <p className="welcome-subtitle">เพิ่ม/แก้ไขห้อง เปลี่ยนสถานะ ผูกครูผู้รับผิดชอบ และดูแลสภาพกุญแจรายดอก</p>
        </div>
        <Space wrap>
          <Link className="outline-button" href="/rooms/qr">
            <QrcodeOutlined /> จัดการ QR Code
          </Link>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreateRoom}>
            เพิ่มห้องใหม่
          </Button>
        </Space>
      </div>

      <div style={{ marginBottom: 16 }}>
        <Input.Search
          placeholder="ค้นหารหัสห้อง ชื่อห้อง อาคาร หรือชั้น..."
          allowClear
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ maxWidth: 420 }}
        />
      </div>

      <Table<AdminRoomItem>
        rowKey="id"
        dataSource={filteredRooms}
        scroll={{ x: 880 }}
        pagination={{ pageSize: 15, showSizeChanger: false }}
        columns={[
          {
            title: "รหัสห้อง",
            dataIndex: "roomCode",
            width: 110,
            render: (code: string) => <Link href={`/rooms/${encodeURIComponent(code)}`}><strong>{code}</strong></Link>,
          },
          {
            title: "ชื่อห้อง / ที่ตั้ง",
            key: "info",
            render: (_, room) => (
              <div>
                <div>{room.roomName}</div>
                <div style={{ fontSize: 12, opacity: 0.7 }}>
                  อาคาร {room.building} · ชั้น {room.floor} · {roomTypeLabels[room.roomType]}
                  {room.capacity ? ` · ${room.capacity} คน` : ""}
                </div>
              </div>
            ),
          },
          {
            title: "สถานะ",
            dataIndex: "status",
            width: 130,
            render: (status: RoomStatus) => (
              <Tag color={roomStatusLabels[status].color}>{roomStatusLabels[status].label}</Tag>
            ),
          },
          {
            title: "ครูผู้รับผิดชอบ",
            key: "teachers",
            render: (_, room) =>
              room.teachers.length > 0 ? (
                <Space wrap size={[4, 4]}>
                  {room.teachers.map((t) => (
                    <Tag key={t.teacher.id}>{t.teacher.firstName} {t.teacher.lastName}</Tag>
                  ))}
                </Space>
              ) : (
                <span style={{ opacity: 0.5 }}>ยังไม่ระบุ</span>
              ),
          },
          {
            title: "กุญแจ",
            key: "keys",
            width: 120,
            render: (_, room) => (
              <Button
                size="small"
                icon={<KeyOutlined />}
                onClick={() => {
                  keyForm.resetFields();
                  keyForm.setFieldsValue({ status: "AVAILABLE", condition: "GOOD" });
                  setKeysModalRoom(room);
                }}
              >
                {room.keys.length} ดอก
              </Button>
            ),
          },
          {
            title: "จัดการ",
            key: "actions",
            width: 160,
            render: (_, room) => (
              <Space>
                <Button size="small" icon={<EditOutlined />} onClick={() => openEditRoom(room)}>
                  แก้ไข
                </Button>
                <Popconfirm
                  title={`ยืนยันลบห้อง ${room.roomCode}?`}
                  description={room.activeCount > 0 ? "ห้องนี้มีรายการจอง/ยืมที่ยังไม่เสร็จสิ้น" : "ระบบจะปิดใช้งานและซ่อนห้องนี้จากรายการ"}
                  okText="ลบห้อง"
                  cancelText="ยกเลิก"
                  onConfirm={() => handleDeleteRoom(room.id)}
                >
                  <Button size="small" danger icon={<DeleteOutlined />} disabled={room.activeCount > 0} />
                </Popconfirm>
              </Space>
            ),
          },
        ]}
      />

      <Modal
        open={roomModalOpen}
        title={editingRoom ? `แก้ไขห้อง ${editingRoom.roomCode}` : "เพิ่มห้องใหม่"}
        okText="บันทึก"
        cancelText="ยกเลิก"
        confirmLoading={saving}
        onOk={handleSaveRoom}
        onCancel={() => setRoomModalOpen(false)}
        destroyOnHidden
      >
        {errorText && <Alert type="error" message={errorText} style={{ marginBottom: 12 }} />}
        <Form form={roomForm} layout="vertical">
          <Space style={{ display: "flex" }} styles={{ item: { flex: 1 } }}>
            <Form.Item name="roomCode" label="รหัสห้อง" rules={[{ required: true, message: "กรุณาระบุรหัสห้อง" }]}>
              <Input placeholder="เช่น 251, 841" />
            </Form.Item>
            <Form.Item name="roomName" label="ชื่อห้อง" rules={[{ required: true, message: "กรุณาระบุชื่อห้อง" }]}>
              <Input placeholder="เช่น ห้องปฏิบัติการคอมพิวเตอร์ 1" />
            </Form.Item>
          </Space>
          <Space style={{ display: "flex" }} styles={{ item: { flex: 1 } }}>
            <Form.Item name="building" label="อาคาร" rules={[{ required: true, message: "กรุณาระบุอาคาร" }]}>
              <Input placeholder="เช่น 2, 8" />
            </Form.Item>
            <Form.Item name="floor" label="ชั้น" rules={[{ required: true, message: "กรุณาระบุชั้น" }]}>
              <Input placeholder="เช่น 5" />
            </Form.Item>
            <Form.Item name="capacity" label="ความจุ (คน)">
              <InputNumber min={1} max={1000} style={{ width: "100%" }} />
            </Form.Item>
          </Space>
          <Space style={{ display: "flex" }} styles={{ item: { flex: 1 } }}>
            <Form.Item name="roomType" label="ประเภทห้อง" rules={[{ required: true }]}>
              <Select
                options={Object.entries(roomTypeLabels).map(([value, label]) => ({ value, label }))}
              />
            </Form.Item>
            <Form.Item name="status" label="สถานะห้อง" rules={[{ required: true }]}>
              <Select
                options={[
                  { value: "AVAILABLE", label: "พร้อมใช้งาน" },
                  { value: "MAINTENANCE", label: "ปิดปรับปรุง" },
                  { value: "DISABLED", label: "ปิดใช้งาน" },
                ]}
              />
            </Form.Item>
          </Space>
          <Form.Item name="teacherIds" label="ครูผู้รับผิดชอบห้อง">
            <Select
              mode="multiple"
              allowClear
              placeholder="เลือกครูผู้รับผิดชอบ"
              optionFilterProp="label"
              options={teachers.map((t) => ({
                value: t.id,
                label: `${t.firstName} ${t.lastName} (${t.username})`,
              }))}
            />
          </Form.Item>
          <Form.Item name="description" label="รายละเอียดเพิ่มเติม">
            <Input.TextArea rows={3} maxLength={500} placeholder="หมายเหตุอุปกรณ์ประจำห้องหรือข้อกำหนด" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={Boolean(keysModalRoom)}
        title={keysModalRoom ? `จัดการกุญแจห้อง ${keysModalRoom.roomCode} (${keysModalRoom.roomName})` : "จัดการกุญแจ"}
        footer={null}
        width={720}
        onCancel={() => setKeysModalRoom(null)}
        destroyOnHidden
      >
        {keysModalRoom && (
          <div style={{ display: "grid", gap: 16 }}>
            <Form form={keyForm} layout="inline" onFinish={handleAddKey} style={{ gap: 8, flexWrap: "wrap" }}>
              <Form.Item name="keyCode" rules={[{ required: true, message: "ระบุรหัสกุญแจ" }]}>
                <Input placeholder="รหัสกุญแจ เช่น K-251-1" style={{ width: 150 }} />
              </Form.Item>
              <Form.Item name="keyName" rules={[{ required: true, message: "ระบุชื่อกุญแจ" }]}>
                <Input placeholder="ชื่อ เช่น ดอกหลัก" style={{ width: 150 }} />
              </Form.Item>
              <Form.Item name="condition">
                <Select
                  style={{ width: 110 }}
                  options={Object.entries(keyConditionLabels).map(([value, meta]) => ({ value, label: `สภาพ: ${meta.label}` }))}
                />
              </Form.Item>
              <Form.Item name="status">
                <Select
                  style={{ width: 120 }}
                  options={Object.entries(keyStatusLabels).map(([value, meta]) => ({ value, label: meta.label }))}
                />
              </Form.Item>
              <Button type="primary" htmlType="submit" icon={<PlusOutlined />} loading={saving}>
                เพิ่ม
              </Button>
            </Form>

            <Table<AdminRoomKeyItem>
              rowKey="id"
              size="small"
              pagination={false}
              dataSource={keysModalRoom.keys}
              locale={{ emptyText: "ยังไม่มีกุญแจในห้องนี้" }}
              columns={[
                { title: "รหัส", dataIndex: "keyCode", width: 120 },
                { title: "ชื่อกุญแจ", dataIndex: "keyName" },
                {
                  title: "สภาพ",
                  dataIndex: "condition",
                  width: 130,
                  render: (condition: KeyCondition, key) => (
                    <Select
                      size="small"
                      value={condition}
                      style={{ width: 105 }}
                      onChange={(value) => handleUpdateKey(keysModalRoom.id, key.id, { condition: value })}
                      options={Object.entries(keyConditionLabels).map(([value, meta]) => ({ value, label: meta.label }))}
                    />
                  ),
                },
                {
                  title: "สถานะ",
                  dataIndex: "status",
                  width: 140,
                  render: (status: KeyStatus, key) => (
                    <Select
                      size="small"
                      value={status}
                      style={{ width: 120 }}
                      onChange={(value) => handleUpdateKey(keysModalRoom.id, key.id, { status: value })}
                      options={Object.entries(keyStatusLabels).map(([value, meta]) => ({ value, label: meta.label }))}
                    />
                  ),
                },
                {
                  title: "ลบ",
                  key: "delete",
                  width: 60,
                  render: (_, key) => (
                    <Popconfirm
                      title={`ยืนยันลบกุญแจ ${key.keyCode}?`}
                      onConfirm={() => handleDeleteKey(keysModalRoom.id, key.id)}
                      okText="ลบ"
                      cancelText="ยกเลิก"
                    >
                      <Button size="small" danger icon={<DeleteOutlined />} />
                    </Popconfirm>
                  ),
                },
              ]}
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
