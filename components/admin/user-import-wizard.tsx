"use client";

import Link from "next/link";
import { useRef, useState, type ChangeEvent } from "react";
import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  DownloadOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import { Alert, Button, Card, Space, Table, Tag, message, type TableProps } from "antd";
import { buildImportErrorCsv, type NormalizedImportRow } from "@/lib/users/import-parser.mjs";

type PreviewResult = {
  fileName: string;
  totalRows: number;
  validCount: number;
  invalidCount: number;
  warningCount: number;
  rows: NormalizedImportRow[];
};

type CommitResult = {
  createdCount: number;
  skippedCount: number;
  failedRows: Array<{
    rowNumber: number;
    studentId: string;
    username: string;
    firstName: string;
    lastName: string;
    email: string;
    errors: string[];
  }>;
};

const SAMPLE_CSV =
  "\uFEFFstudentId,prefix,firstName,lastName,classRoom,department,email,username\r\n" +
  "671001,นาย,ตัวอย่าง,รักเรียน,ปวช. 3/1,เทคโนโลยีธุรกิจดิจิทัล,671001@panitthon.ac.th,671001\r\n" +
  "671002,นางสาว,กานดา,ใจดี,ปวช. 3/1,เทคโนโลยีธุรกิจดิจิทัล,671002@panitthon.ac.th,\r\n";

function downloadTextFile(filename: string, content: string, mime = "text/csv;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function UserImportWizard() {
  const [messageApi, contextHolder] = message.useMessage();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [commitResult, setCommitResult] = useState<CommitResult | null>(null);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setError("");
    setCommitResult(null);
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/admin/users/import/preview", {
        method: "POST",
        body: formData,
      });
      const json = await response.json();
      if (!response.ok || !json?.success) {
        setPreview(null);
        setError(json?.message ?? "ไม่สามารถตรวจสอบไฟล์นำเข้าได้");
        return;
      }

      setPreview(json.data);
      messageApi.info(`ตรวจสอบไฟล์ ${json.data.fileName} แล้ว (${json.data.totalRows} แถว)`);
    } catch {
      setPreview(null);
      setError("เกิดข้อผิดพลาดระหว่างอัปโหลดไฟล์");
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  async function handleCommitImport() {
    if (!preview || committing) return;
    const validRows = preview.rows.filter((row) => row.valid);
    if (validRows.length === 0) {
      messageApi.warning("ไม่มีแถวข้อมูลที่ถูกต้องสำหรับนำเข้า");
      return;
    }

    setError("");
    setCommitting(true);

    try {
      const response = await fetch("/api/admin/users/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: preview.fileName,
          rows: validRows.map((row) => ({
            rowNumber: row.rowNumber,
            studentId: row.studentId,
            username: row.username,
            email: row.email,
            prefix: row.prefix,
            firstName: row.firstName,
            lastName: row.lastName,
            classRoom: row.classRoom,
            department: row.department,
          })),
        }),
      });
      const json = await response.json();
      if (!response.ok || !json?.success) {
        setError(json?.message ?? "นำเข้าข้อมูลนักศึกษาไม่สำเร็จ");
        return;
      }

      setCommitResult(json.data);
      messageApi.success(`นำเข้านักศึกษาสำเร็จ ${json.data.createdCount} บัญชี`);
    } catch {
      setError("เกิดข้อผิดพลาดระหว่างบันทึกข้อมูล");
    } finally {
      setCommitting(false);
    }
  }

  const previewColumns: TableProps<NormalizedImportRow>["columns"] = [
    { title: "แถว", dataIndex: "rowNumber", key: "rowNumber", width: 70 },
    { title: "รหัสนักศึกษา", dataIndex: "studentId", key: "studentId", width: 130 },
    { title: "Username", dataIndex: "username", key: "username", width: 130 },
    {
      title: "ชื่อ-สกุล",
      key: "fullName",
      width: 200,
      render: (_, row) => `${row.prefix ?? ""}${row.firstName} ${row.lastName}`.trim(),
    },
    { title: "ห้อง / แผนก", key: "org", width: 170, render: (_, r) => r.classRoom ?? r.department ?? "—" },
    { title: "อีเมล", dataIndex: "email", key: "email", width: 220 },
    {
      title: "สถานะตรวจสอบ",
      key: "status",
      width: 260,
      render: (_, row) => {
        if (!row.valid) {
          return (
            <Space direction="vertical" size={2}>
              <Tag color="red">ไม่ผ่าน</Tag>
              <small style={{ color: "var(--text-danger, #c2413b)" }}>
                {row.errors.join(" · ")}
              </small>
            </Space>
          );
        }
        return (
          <Space direction="vertical" size={2}>
            <Tag color={row.emailIsPlaceholder ? "orange" : "green"}>
              {row.emailIsPlaceholder ? "พร้อมนำเข้า (ใช้อีเมลชั่วคราว)" : "พร้อมนำเข้า"}
            </Tag>
            {row.warnings.length > 0 && (
              <small style={{ color: "var(--text-muted)" }}>{row.warnings.join(" · ")}</small>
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
          <p className="eyebrow">จัดการผู้ใช้งาน</p>
          <h1>นำเข้านักศึกษาจากไฟล์ CSV / Excel</h1>
          <p className="welcome-subtitle">
            ตรวจสอบข้อมูลก่อนนำเข้า ระบบจะตั้งรหัสผ่านเริ่มต้นเป็นรหัสนักศึกษาและบังคับเปลี่ยนเมื่อเข้าสู่ระบบครั้งแรก
          </p>
        </div>
        <Space wrap>
          <Link href="/admin/users">
            <Button icon={<ArrowLeftOutlined />}>กลับไปหน้าจัดการผู้ใช้</Button>
          </Link>
          <Button
            icon={<DownloadOutlined />}
            onClick={() => downloadTextFile("student-import-template.csv", SAMPLE_CSV)}
          >
            ดาวน์โหลดไฟล์ตัวอย่าง (.csv)
          </Button>
        </Space>
      </div>

      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="ข้อควรทราบเกี่ยวกับรหัสผ่านเริ่มต้น"
        description="นักศึกษาที่นำเข้าจะใช้ 'รหัสนักศึกษา' เป็นรหัสผ่านเริ่มต้น และระบบจะบังคับให้เปลี่ยนรหัสผ่านทันทีในครั้งแรกที่เข้าสู่ระบบ แนะนำให้นักศึกษาเข้าสู่ระบบเปลี่ยนรหัสผ่านโดยเร็วหลังนำเข้า"
      />

      <Card style={{ marginBottom: 16 }}>
        <div className="import-upload-row">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx"
            onChange={(event) => void handleFileChange(event)}
            disabled={uploading || committing}
            aria-label="เลือกไฟล์ CSV หรือ Excel"
          />
          <Button
            type="primary"
            icon={<UploadOutlined />}
            loading={uploading}
            disabled={committing}
            onClick={() => fileInputRef.current?.click()}
          >
            เลือกไฟล์ .csv / .xlsx เพื่อตรวจสอบ
          </Button>
          <span style={{ color: "var(--text-muted)", fontSize: "0.875rem" }}>
            รองรับคอลัมน์: studentId, prefix, firstName, lastName, classRoom, department, email, username (สูงสุด 1,000 แถว / 5 MB)
          </span>
        </div>
      </Card>

      {error && (
        <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />
      )}

      {commitResult && (
        <Card style={{ marginBottom: 16 }}>
          <Space direction="vertical" style={{ width: "100%" }} size="middle">
            <Alert
              type={commitResult.skippedCount > 0 ? "warning" : "success"}
              showIcon
              message={`นำเข้าเสร็จสิ้น: สำเร็จ ${commitResult.createdCount} บัญชี · ข้าม/ไม่สำเร็จ ${commitResult.skippedCount} แถว`}
            />
            {commitResult.failedRows.length > 0 && (
              <Button
                icon={<DownloadOutlined />}
                onClick={() =>
                  downloadTextFile(
                    "student-import-errors.csv",
                    buildImportErrorCsv(commitResult.failedRows),
                  )
                }
              >
                ดาวน์โหลดรายการที่นำเข้าไม่สำเร็จ (.csv)
              </Button>
            )}
          </Space>
        </Card>
      )}

      {preview && (
        <Card>
          <div className="import-summary-bar">
            <Space wrap>
              <strong>ไฟล์: {preview.fileName}</strong>
              <Tag>ทั้งหมด {preview.totalRows} แถว</Tag>
              <Tag color="green">พร้อมนำเข้า {preview.validCount} แถว</Tag>
              {preview.invalidCount > 0 && (
                <Tag color="red">ไม่ผ่าน {preview.invalidCount} แถว</Tag>
              )}
              {preview.warningCount > 0 && (
                <Tag color="orange">ไม่มีอีเมลในไฟล์ {preview.warningCount} แถว</Tag>
              )}
            </Space>
            {!commitResult && (
              <Button
                type="primary"
                icon={<CheckCircleOutlined />}
                loading={committing}
                disabled={preview.validCount === 0}
                onClick={() => void handleCommitImport()}
              >
                ยืนยันนำเข้า {preview.validCount} บัญชี
              </Button>
            )}
          </div>

          <Table<NormalizedImportRow>
            rowKey="rowNumber"
            columns={previewColumns}
            dataSource={preview.rows}
            scroll={{ x: "max-content" }}
            pagination={{ pageSize: 20, showSizeChanger: true }}
          />
        </Card>
      )}
    </div>
  );
}
