import { z } from "zod";
import { extractRequestMeta } from "@/lib/audit/auth-events";
import { requestPasswordReset } from "@/lib/auth/password-reset";
import { isMailConfigured } from "@/lib/mail/transport";

const forgotPasswordSchema = z.object({
  identifier: z.string().trim().min(1, "กรุณากรอกชื่อผู้ใช้หรืออีเมล").max(254),
});

const GENERIC_SUCCESS_MESSAGE =
  "หากบัญชีนี้มีอีเมลที่ลงทะเบียนไว้ ระบบได้ส่งลิงก์รีเซ็ตรหัสผ่านไปยังอีเมลแล้ว (ลิงก์มีอายุ 30 นาที)";

export async function POST(request: Request) {
  if (!isMailConfigured()) {
    return Response.json(
      {
        success: false,
        message: "ระบบรีเซ็ตรหัสผ่านทางอีเมลยังไม่พร้อมใช้งาน กรุณาติดต่อเจ้าหน้าที่ห้อง IT",
      },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, message: "รูปแบบข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  const parsed = forgotPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        success: false,
        message: parsed.error.issues[0]?.message ?? "กรุณากรอกชื่อผู้ใช้หรืออีเมล",
      },
      { status: 422 },
    );
  }

  try {
    const result = await requestPasswordReset({
      identifier: parsed.data.identifier,
      ...extractRequestMeta(request.headers),
    });

    if (result.status === "rate_limited") {
      return Response.json(
        {
          success: false,
          message: "มีการขอรีเซ็ตรหัสผ่านมากเกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง",
        },
        { status: 429 },
      );
    }

    return Response.json({
      success: true,
      message: GENERIC_SUCCESS_MESSAGE,
    });
  } catch (error) {
    console.error("Forgot password request error:", error);
    return Response.json(
      {
        success: false,
        message: "ไม่สามารถส่งคำขอรีเซ็ตรหัสผ่านได้ในขณะนี้ กรุณาลองใหม่อีกครั้งหรือติดต่อเจ้าหน้าที่ห้อง IT",
      },
      { status: 500 },
    );
  }
}
