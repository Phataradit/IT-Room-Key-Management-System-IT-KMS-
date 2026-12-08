import { z } from "zod";
import { extractRequestMeta } from "@/lib/audit/auth-events";
import { PASSWORD_MAX_LENGTH } from "@/lib/auth/password-policy.mjs";
import { PasswordResetError, completePasswordReset } from "@/lib/auth/password-reset";

const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(1, "ไม่พบโทเค็นสำหรับรีเซ็ตรหัสผ่าน").max(256),
    newPassword: z.string().min(1, "กรุณากรอกรหัสผ่านใหม่").max(PASSWORD_MAX_LENGTH),
    confirmPassword: z.string().min(1, "กรุณายืนยันรหัสผ่านใหม่").max(PASSWORD_MAX_LENGTH),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "ยืนยันรหัสผ่านใหม่ไม่ตรงกัน",
  });

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, message: "รูปแบบข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  const parsed = resetPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        success: false,
        message: parsed.error.issues[0]?.message ?? "ข้อมูลที่ส่งมาไม่ถูกต้อง",
      },
      { status: 422 },
    );
  }

  try {
    await completePasswordReset({
      rawToken: parsed.data.token,
      newPassword: parsed.data.newPassword,
      ...extractRequestMeta(request.headers),
    });

    return Response.json({
      success: true,
      data: { redirectTo: "/login?reset=success" },
    });
  } catch (error) {
    if (error instanceof PasswordResetError) {
      return Response.json({ success: false, message: error.message }, { status: error.status });
    }
    console.error("Reset password error:", error);
    return Response.json(
      { success: false, message: "ไม่สามารถตั้งรหัสผ่านใหม่ได้ กรุณาลองใหม่อีกครั้ง" },
      { status: 500 },
    );
  }
}
