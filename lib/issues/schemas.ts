import { IssueSeverity, IssueStatus } from "@prisma/client";
import { z } from "zod";

export const issueStatusValues = [
  IssueStatus.OPEN,
  IssueStatus.IN_PROGRESS,
  IssueStatus.RESOLVED,
  IssueStatus.CLOSED,
] as const;

export const issueSeverityValues = [
  IssueSeverity.LOW,
  IssueSeverity.MEDIUM,
  IssueSeverity.HIGH,
  IssueSeverity.CRITICAL,
] as const;

export const issueCategories = [
  { value: "AIR_CON", label: "เครื่องปรับอากาศ" },
  { value: "PROJECTOR", label: "โปรเจกเตอร์/จอภาพ" },
  { value: "COMPUTER", label: "คอมพิวเตอร์/อุปกรณ์ไอที" },
  { value: "NETWORK", label: "อินเทอร์เน็ต/เครือข่าย" },
  { value: "KEY_LOCK", label: "กุญแจ/ลูกบิดประตู" },
  { value: "ELECTRICAL", label: "ไฟฟ้า/ปลั๊กไฟ" },
  { value: "CLEANLINESS", label: "ความสะอาด/สถานที่" },
  { value: "GENERAL", label: "อื่นๆ / ทั่วไป" },
] as const;

export const createIssueSchema = z.object({
  roomId: z.string().trim().min(1, "กรุณาเลือกห้อง"),
  bookingId: z.string().trim().min(1).nullable().optional(),
  title: z.string().trim().min(3, "หัวข้อต้องมีอย่างน้อย 3 ตัวอักษร").max(150, "หัวข้อต้องไม่เกิน 150 ตัวอักษร"),
  description: z.string().trim().min(5, "กรุณาระบุรายละเอียดปัญหาอย่างน้อย 5 ตัวอักษร").max(2000),
  category: z.string().trim().min(1).max(40).default("GENERAL"),
  severity: z.enum(issueSeverityValues).default(IssueSeverity.MEDIUM),
  setRoomMaintenance: z.boolean().optional().default(false),
});

export const updateIssueSchema = z.object({
  status: z.enum(issueStatusValues).optional(),
  severity: z.enum(issueSeverityValues).optional(),
  assignedToId: z.string().trim().min(1).nullable().optional(),
  resolutionNote: z.string().trim().max(1000).nullable().optional(),
  restoreRoomAvailable: z.boolean().optional().default(false),
});

export type CreateIssueInput = z.infer<typeof createIssueSchema>;
export type UpdateIssueInput = z.infer<typeof updateIssueSchema>;
