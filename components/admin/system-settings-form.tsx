"use client";

import { useState } from "react";
import { Alert, Button, Card, Form, Input, InputNumber, Space, Switch, Tabs, message } from "antd";
import { SaveOutlined, SendOutlined } from "@ant-design/icons";
import type { SystemSettingsInput } from "@/lib/settings/schemas";

type SystemSettingsFormProps = {
  initialSettings: SystemSettingsInput;
  lineAccessTokenPresent: boolean;
  vapidConfigured: boolean;
};

export function SystemSettingsForm({
  initialSettings,
  lineAccessTokenPresent,
  vapidConfigured,
}: SystemSettingsFormProps) {
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResults, setTestResults] = useState<Array<{ channel: string; attempted: boolean; ok: boolean; detail?: string }> | null>(null);
  const [msgApi, contextHolder] = message.useMessage();

  async function handleSave() {
    try {
      const values = await form.validateFields();
      const overdueText = String(values.overdueMinutesText ?? "5,15,30");
      const overdueMinutes = overdueText
        .split(",")
        .map((s: string) => Number(s.trim()))
        .filter((n: number) => Number.isInteger(n) && n >= 1 && n <= 1440);
      if (overdueMinutes.length === 0) {
        msgApi.error("กรุณาระบุนาทีแจ้งเตือนเกินเวลาอย่างน้อย 1 ค่า เช่น 5, 15, 30");
        return;
      }

      setSaving(true);
      const response = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reminderMinutes: values.reminderMinutes,
          overdueMinutes,
          notifyAdmins: Boolean(values.notifyAdmins),
          bookingOpenTime: values.bookingOpenTime,
          bookingCloseTime: values.bookingCloseTime,
          bookingMaxDurationMinutes: values.bookingMaxDurationMinutes,
          bookingMaxAdvanceDays: values.bookingMaxAdvanceDays,
          bookingRequireApproval: Boolean(values.bookingRequireApproval),
          webhookEnabled: Boolean(values.webhookEnabled),
          webhookUrl: values.webhookUrl ?? "",
          lineEnabled: Boolean(values.lineEnabled),
          lineTargetId: values.lineTargetId ?? "",
        }),
      });
      const json = await response.json();
      if (!response.ok || !json.success) {
        msgApi.error(json.message ?? "บันทึกการตั้งค่าไม่สำเร็จ");
        return;
      }
      msgApi.success("บันทึกการตั้งค่าระบบเรียบร้อยแล้ว");
    } catch (error) {
      if (error && typeof error === "object" && "errorFields" in error) return;
      msgApi.error("เกิดข้อผิดพลาดในการบันทึก");
    } finally {
      setSaving(false);
    }
  }

  async function handleTestChannel() {
    try {
      setTesting(true);
      setTestResults(null);
      const response = await fetch("/api/notifications/test-channel", { method: "POST" });
      const json = await response.json();
      if (!response.ok || !json.success) {
        msgApi.error(json.message ?? "ทดสอบไม่สำเร็จ");
        return;
      }
      setTestResults(json.data);
      msgApi.success("ทดสอบส่งแจ้งเตือนเสร็จสิ้น");
    } catch {
      msgApi.error("เกิดข้อผิดพลาดในการทดสอบ");
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="dashboard-content">
      {contextHolder}
      <div className="welcome-row">
        <div>
          <p className="eyebrow">ADMINISTRATION / SYSTEM SETTINGS</p>
          <h1>ตั้งค่าระบบ</h1>
          <p className="welcome-subtitle">ปรับนโยบายการจองห้อง เวลาแจ้งเตือน และช่องทางแจ้งเตือนภายนอกได้โดยไม่ต้องแก้ฐานข้อมูล</p>
        </div>
        <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={handleSave}>
          บันทึกการตั้งค่า
        </Button>
      </div>

      <Form
        form={form}
        layout="vertical"
        initialValues={{
          ...initialSettings,
          overdueMinutesText: initialSettings.overdueMinutes.join(", "),
        }}
      >
        <Tabs
          items={[
            {
              key: "booking",
              label: "นโยบายการจองห้อง",
              children: (
                <Card>
                  <Space style={{ display: "flex", flexWrap: "wrap" }} size="large">
                    <Form.Item
                      name="bookingOpenTime"
                      label="เวลาเปิดให้จอง (HH:MM)"
                      rules={[{ required: true, pattern: /^([01]\d|2[0-3]):[0-5]\d$/, message: "รูปแบบ HH:MM เช่น 07:00" }]}
                    >
                      <Input style={{ width: 160 }} placeholder="07:00" />
                    </Form.Item>
                    <Form.Item
                      name="bookingCloseTime"
                      label="เวลาปิดรับการจอง (HH:MM)"
                      rules={[{ required: true, pattern: /^([01]\d|2[0-3]):[0-5]\d$/, message: "รูปแบบ HH:MM เช่น 21:00" }]}
                    >
                      <Input style={{ width: 160 }} placeholder="21:00" />
                    </Form.Item>
                  </Space>
                  <Space style={{ display: "flex", flexWrap: "wrap" }} size="large">
                    <Form.Item
                      name="bookingMaxDurationMinutes"
                      label="ระยะเวลาจองสูงสุดต่อครั้ง (นาที)"
                      rules={[{ required: true }]}
                    >
                      <InputNumber min={30} max={1440} step={30} style={{ width: 200 }} />
                    </Form.Item>
                    <Form.Item
                      name="bookingMaxAdvanceDays"
                      label="จองล่วงหน้าได้สูงสุด (วัน)"
                      rules={[{ required: true }]}
                    >
                      <InputNumber min={1} max={365} style={{ width: 200 }} />
                    </Form.Item>
                  </Space>
                  <Form.Item
                    name="bookingRequireApproval"
                    label="ต้องรอครู/ผู้ดูแลอนุมัติคำขอจอง"
                    valuePropName="checked"
                  >
                    <Switch />
                  </Form.Item>
                </Card>
              ),
            },
            {
              key: "notifications",
              label: "เวลาการแจ้งเตือน",
              children: (
                <Card>
                  <Form.Item
                    name="reminderMinutes"
                    label="แจ้งเตือนก่อนหมดเวลา (นาที)"
                    rules={[{ required: true }]}
                  >
                    <InputNumber min={1} max={180} style={{ width: 200 }} />
                  </Form.Item>
                  <Form.Item
                    name="overdueMinutesText"
                    label="แจ้งเตือนหลังเกินเวลา (นาที, คั่นด้วยจุลภาค)"
                    rules={[{ required: true }]}
                  >
                    <Input placeholder="5, 15, 30" style={{ maxWidth: 320 }} />
                  </Form.Item>
                  <Form.Item
                    name="notifyAdmins"
                    label="ส่งการแจ้งเตือนการใช้ห้องให้ผู้ดูแลระบบ (Admin) ด้วย"
                    valuePropName="checked"
                  >
                    <Switch />
                  </Form.Item>
                </Card>
              ),
            },
            {
              key: "channels",
              label: "ช่องทางแจ้งเตือนภายนอก",
              children: (
                <Card>
                  <Space direction="vertical" style={{ width: "100%" }} size="middle">
                    <Alert
                      type="info"
                      showIcon
                      message="สถานะตัวแปร Environment"
                      description={
                        <div>
                          <div>LINE_CHANNEL_ACCESS_TOKEN: {lineAccessTokenPresent ? "ตั้งค่าแล้ว" : "ยังไม่ได้ตั้งค่า"}</div>
                          <div>VAPID Keys (Web Push): {vapidConfigured ? "ตั้งค่าแล้ว" : "ยังไม่ได้ตั้งค่า"}</div>
                        </div>
                      }
                    />
                    <Form.Item name="webhookEnabled" label="เปิดใช้งาน Generic Webhook (Discord / Slack / n8n)" valuePropName="checked">
                      <Switch />
                    </Form.Item>
                    <Form.Item name="webhookUrl" label="Webhook URL">
                      <Input placeholder="https://..." style={{ maxWidth: 540 }} />
                    </Form.Item>
                    <Form.Item name="lineEnabled" label="เปิดใช้งาน LINE Messaging API Push" valuePropName="checked">
                      <Switch />
                    </Form.Item>
                    <Form.Item name="lineTargetId" label="LINE User ID หรือ Group ID ปลายทาง">
                      <Input placeholder="Uxxxxxxxx / Cxxxxxxxx" style={{ maxWidth: 420 }} />
                    </Form.Item>
                    <Button icon={<SendOutlined />} loading={testing} onClick={handleTestChannel}>
                      ทดสอบส่งแจ้งเตือน
                    </Button>
                    {testResults && (
                      <Alert
                        type={testResults.every((r) => r.ok) ? "success" : "warning"}
                        message="ผลการทดสอบช่องทาง"
                        description={
                          <ul style={{ margin: 0, paddingLeft: 18 }}>
                            {testResults.map((res) => (
                              <li key={res.channel}>
                                <strong>{res.channel}</strong>: {res.attempted ? (res.ok ? "สำเร็จ" : "ล้มเหลว") : "ข้าม"} — {res.detail ?? ""}
                              </li>
                            ))}
                          </ul>
                        }
                      />
                    )}
                  </Space>
                </Card>
              ),
            },
          ]}
        />
      </Form>
    </div>
  );
}
