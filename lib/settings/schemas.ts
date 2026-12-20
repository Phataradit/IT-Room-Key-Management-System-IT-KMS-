import { z } from "zod";
import { isValidHttpUrl } from "@/lib/notifications/channels.mjs";

const timeStringSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "รูปแบบเวลาต้องเป็น HH:MM เช่น 07:30");

export const systemSettingsSchema = z.object({
  // Notification timing
  reminderMinutes: z.number().int().min(1).max(180),
  overdueMinutes: z.array(z.number().int().min(1).max(1440)).min(1).max(10),
  notifyAdmins: z.boolean(),

  // Booking policy
  bookingOpenTime: timeStringSchema,
  bookingCloseTime: timeStringSchema,
  bookingMaxDurationMinutes: z.number().int().min(30).max(1440),
  bookingMaxAdvanceDays: z.number().int().min(1).max(365),
  bookingRequireApproval: z.boolean(),

  // External channels
  webhookEnabled: z.boolean(),
  webhookUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === "" || isValidHttpUrl(v), "Webhook URL ต้องขึ้นต้นด้วย http:// หรือ https://"),
  lineEnabled: z.boolean(),
  lineTargetId: z.string().trim().max(120),
}).refine((data) => data.bookingOpenTime < data.bookingCloseTime, {
  message: "เวลาเปิดจองต้องน้อยกว่าเวลาปิดจอง",
  path: ["bookingCloseTime"],
});

export type SystemSettingsInput = z.infer<typeof systemSettingsSchema>;
