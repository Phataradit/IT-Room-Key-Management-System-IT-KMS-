import { UserRole } from "@prisma/client";
import { ZodError } from "zod";
import { getApiUser } from "@/lib/auth/api-user";
import { unauthorizedResponse } from "@/lib/borrowings/http";
import { systemSettingsSchema } from "@/lib/settings/schemas";
import { getSystemSettings, saveSystemSettings } from "@/lib/settings/system-settings";

function forbidden() {
  return Response.json(
    { success: false, message: "เฉพาะผู้ดูแลระบบเท่านั้นที่ตั้งค่าระบบได้" },
    { status: 403 },
  );
}

export async function GET() {
  try {
    const actor = await getApiUser();
    if (!actor) return unauthorizedResponse();
    if (actor.role !== UserRole.ADMIN) return forbidden();
    const data = await getSystemSettings();
    return Response.json({
      success: true,
      data,
      envStatus: {
        lineAccessTokenPresent: Boolean(process.env.LINE_CHANNEL_ACCESS_TOKEN),
        vapidConfigured: Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY),
      },
    });
  } catch (error) {
    console.error("GET /api/admin/settings error:", error);
    return Response.json({ success: false, message: "ไม่สามารถโหลดการตั้งค่าระบบได้" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const actor = await getApiUser();
    if (!actor) return unauthorizedResponse();
    if (actor.role !== UserRole.ADMIN) return forbidden();

    const payload = systemSettingsSchema.parse(await request.json());
    const saved = await saveSystemSettings(payload, actor.id);
    return Response.json({ success: true, message: "บันทึกการตั้งค่าระบบเรียบร้อยแล้ว", data: saved });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json(
        { success: false, message: error.issues[0]?.message ?? "ข้อมูลการตั้งค่าไม่ถูกต้อง", errors: error.issues },
        { status: 422 },
      );
    }
    console.error("PUT /api/admin/settings error:", error);
    return Response.json({ success: false, message: "ไม่สามารถบันทึกการตั้งค่าระบบได้" }, { status: 500 });
  }
}
