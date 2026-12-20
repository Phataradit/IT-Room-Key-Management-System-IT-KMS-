import { UserRole } from "@prisma/client";
import { getApiUser } from "@/lib/auth/api-user";
import { unauthorizedResponse } from "@/lib/borrowings/http";
import { dispatchExternalNotification } from "@/lib/notifications/dispatcher";

export async function POST() {
  try {
    const actor = await getApiUser();
    if (!actor) return unauthorizedResponse();
    if (actor.role !== UserRole.ADMIN) {
      return Response.json(
        { success: false, message: "เฉพาะผู้ดูแลระบบเท่านั้นที่ทดสอบช่องทางแจ้งเตือนได้" },
        { status: 403 },
      );
    }

    const results = await dispatchExternalNotification({
      title: "ทดสอบการแจ้งเตือนจาก IT-KMS",
      message: `ส่งโดย ${actor.firstName} ${actor.lastName} (${actor.username}) เพื่อตรวจสอบการเชื่อมต่อ Webhook / LINE`,
      priority: "NORMAL",
      actionUrl: "/admin/settings",
      userIds: [actor.id],
    });

    return Response.json({ success: true, data: results });
  } catch (error) {
    console.error("POST /api/notifications/test-channel error:", error);
    return Response.json({ success: false, message: "ทดสอบส่งแจ้งเตือนไม่สำเร็จ" }, { status: 500 });
  }
}
