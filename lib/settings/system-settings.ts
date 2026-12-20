import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import type { SystemSettingsInput } from "@/lib/settings/schemas";

export const SYSTEM_SETTING_KEYS = {
  reminderMinutes: "ROOM_ENDING_SOON_MINUTES",
  overdueMinutes: "ROOM_OVERDUE_THRESHOLDS_MINUTES",
  notifyAdmins: "ROOM_NOTIFY_ADMINS",
  bookingOpenTime: "BOOKING_OPEN_TIME",
  bookingCloseTime: "BOOKING_CLOSE_TIME",
  bookingMaxDurationMinutes: "BOOKING_MAX_DURATION_MINUTES",
  bookingMaxAdvanceDays: "BOOKING_MAX_ADVANCE_DAYS",
  bookingRequireApproval: "BOOKING_REQUIRE_APPROVAL",
  webhookEnabled: "EXT_NOTIFY_WEBHOOK_ENABLED",
  webhookUrl: "EXT_NOTIFY_WEBHOOK_URL",
  lineEnabled: "EXT_NOTIFY_LINE_ENABLED",
  lineTargetId: "EXT_NOTIFY_LINE_TARGET_ID",
} as const;

export const DEFAULT_SYSTEM_SETTINGS: SystemSettingsInput = {
  reminderMinutes: 15,
  overdueMinutes: [5, 15, 30],
  notifyAdmins: false,
  bookingOpenTime: "07:00",
  bookingCloseTime: "21:00",
  bookingMaxDurationMinutes: 480,
  bookingMaxAdvanceDays: 30,
  bookingRequireApproval: true,
  webhookEnabled: false,
  webhookUrl: "",
  lineEnabled: false,
  lineTargetId: "",
};

function parsePositiveInt(raw: string | undefined, fallback: number, min: number, max: number) {
  const num = Number(raw);
  return Number.isInteger(num) && num >= min && num <= max ? num : fallback;
}

function parseTime(raw: string | undefined, fallback: string) {
  return raw && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw) ? raw : fallback;
}

function parseThresholds(raw: string | undefined) {
  if (!raw) return DEFAULT_SYSTEM_SETTINGS.overdueMinutes;
  const list = Array.from(
    new Set(
      raw
        .split(",")
        .map((item) => Number(item.trim()))
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= 1440),
    ),
  ).sort((a, b) => a - b);
  return list.length > 0 ? list : DEFAULT_SYSTEM_SETTINGS.overdueMinutes;
}

export async function getSystemSettings(): Promise<SystemSettingsInput> {
  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: Object.values(SYSTEM_SETTING_KEYS) } },
    select: { key: true, value: true },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));

  return {
    reminderMinutes: parsePositiveInt(
      map.get(SYSTEM_SETTING_KEYS.reminderMinutes),
      DEFAULT_SYSTEM_SETTINGS.reminderMinutes,
      1,
      180,
    ),
    overdueMinutes: parseThresholds(map.get(SYSTEM_SETTING_KEYS.overdueMinutes)),
    notifyAdmins: map.get(SYSTEM_SETTING_KEYS.notifyAdmins) === "true",
    bookingOpenTime: parseTime(map.get(SYSTEM_SETTING_KEYS.bookingOpenTime), DEFAULT_SYSTEM_SETTINGS.bookingOpenTime),
    bookingCloseTime: parseTime(map.get(SYSTEM_SETTING_KEYS.bookingCloseTime), DEFAULT_SYSTEM_SETTINGS.bookingCloseTime),
    bookingMaxDurationMinutes: parsePositiveInt(
      map.get(SYSTEM_SETTING_KEYS.bookingMaxDurationMinutes),
      DEFAULT_SYSTEM_SETTINGS.bookingMaxDurationMinutes,
      30,
      1440,
    ),
    bookingMaxAdvanceDays: parsePositiveInt(
      map.get(SYSTEM_SETTING_KEYS.bookingMaxAdvanceDays),
      DEFAULT_SYSTEM_SETTINGS.bookingMaxAdvanceDays,
      1,
      365,
    ),
    bookingRequireApproval:
      map.get(SYSTEM_SETTING_KEYS.bookingRequireApproval) === undefined
        ? DEFAULT_SYSTEM_SETTINGS.bookingRequireApproval
        : map.get(SYSTEM_SETTING_KEYS.bookingRequireApproval) === "true",
    webhookEnabled: map.get(SYSTEM_SETTING_KEYS.webhookEnabled) === "true",
    webhookUrl: map.get(SYSTEM_SETTING_KEYS.webhookUrl) ?? "",
    lineEnabled: map.get(SYSTEM_SETTING_KEYS.lineEnabled) === "true",
    lineTargetId: map.get(SYSTEM_SETTING_KEYS.lineTargetId) ?? "",
  };
}

export async function getBookingPolicySettings(
  client: Pick<Prisma.TransactionClient, "systemSetting"> = prisma,
) {
  const rows = await client.systemSetting.findMany({
    where: {
      key: {
        in: [
          SYSTEM_SETTING_KEYS.bookingOpenTime,
          SYSTEM_SETTING_KEYS.bookingCloseTime,
          SYSTEM_SETTING_KEYS.bookingMaxDurationMinutes,
        ],
      },
    },
    select: { key: true, value: true },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    bookingOpenTime: parseTime(map.get(SYSTEM_SETTING_KEYS.bookingOpenTime), DEFAULT_SYSTEM_SETTINGS.bookingOpenTime),
    bookingCloseTime: parseTime(map.get(SYSTEM_SETTING_KEYS.bookingCloseTime), DEFAULT_SYSTEM_SETTINGS.bookingCloseTime),
    bookingMaxDurationMinutes: parsePositiveInt(
      map.get(SYSTEM_SETTING_KEYS.bookingMaxDurationMinutes),
      DEFAULT_SYSTEM_SETTINGS.bookingMaxDurationMinutes,
      30,
      1440,
    ),
  };
}

export async function saveSystemSettings(input: SystemSettingsInput, actorId: string) {
  const sortedOverdue = Array.from(new Set(input.overdueMinutes)).sort((a, b) => a - b);
  const normalized: SystemSettingsInput = { ...input, overdueMinutes: sortedOverdue };

  const entries: Array<[string, string, string]> = [
    [SYSTEM_SETTING_KEYS.reminderMinutes, String(normalized.reminderMinutes), "จำนวนนาทีก่อนแจ้งเตือนใกล้หมดเวลา"],
    [SYSTEM_SETTING_KEYS.overdueMinutes, normalized.overdueMinutes.join(","), "นาทีหลังหมดเวลาที่แจ้งเตือนเกินเวลา"],
    [SYSTEM_SETTING_KEYS.notifyAdmins, String(normalized.notifyAdmins), "ส่งแจ้งเตือนการใช้ห้องให้ Admin"],
    [SYSTEM_SETTING_KEYS.bookingOpenTime, normalized.bookingOpenTime, "เวลาเปิดให้จองห้อง (HH:MM)"],
    [SYSTEM_SETTING_KEYS.bookingCloseTime, normalized.bookingCloseTime, "เวลาปิดรับการจองห้อง (HH:MM)"],
    [SYSTEM_SETTING_KEYS.bookingMaxDurationMinutes, String(normalized.bookingMaxDurationMinutes), "ระยะเวลาจองสูงสุดต่อครั้ง (นาที)"],
    [SYSTEM_SETTING_KEYS.bookingMaxAdvanceDays, String(normalized.bookingMaxAdvanceDays), "จำนวนวันจองล่วงหน้าสูงสุด"],
    [SYSTEM_SETTING_KEYS.bookingRequireApproval, String(normalized.bookingRequireApproval), "ต้องรออนุมัติคำขอจองห้อง"],
    [SYSTEM_SETTING_KEYS.webhookEnabled, String(normalized.webhookEnabled), "เปิดใช้งานแจ้งเตือน Webhook ภายนอก"],
    [SYSTEM_SETTING_KEYS.webhookUrl, normalized.webhookUrl, "Webhook URL สำหรับแจ้งเตือนภายนอก"],
    [SYSTEM_SETTING_KEYS.lineEnabled, String(normalized.lineEnabled), "เปิดใช้งานแจ้งเตือน LINE Messaging API"],
    [SYSTEM_SETTING_KEYS.lineTargetId, normalized.lineTargetId, "LINE User/Group ID ปลายทาง"],
  ];

  await prisma.$transaction(async (tx) => {
    for (const [key, value, description] of entries) {
      await tx.systemSetting.upsert({
        where: { key },
        update: { value, description },
        create: { key, value, description },
      });
    }
    await tx.auditLog.create({
      data: {
        userId: actorId,
        action: "SYSTEM_SETTINGS_UPDATE",
        entity: "SYSTEM_SETTING",
        newValue: {
          ...normalized,
          webhookUrl: normalized.webhookUrl ? "[CONFIGURED]" : "",
        },
      },
    });
  });

  return normalized;
}
