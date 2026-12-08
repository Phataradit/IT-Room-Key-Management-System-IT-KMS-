import { timingSafeEqual } from "node:crypto";
import { pruneOldLoginAttempts } from "@/lib/auth/login-delay";
import { pruneExpiredPasswordResetTokens } from "@/lib/auth/password-reset";

function authorized(request: Request) {
  const expected = process.env.CRON_SECRET;
  const received = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!expected || !received) return false;
  const expectedBytes = Buffer.from(expected);
  const receivedBytes = Buffer.from(received);
  return (
    expectedBytes.length === receivedBytes.length &&
    timingSafeEqual(expectedBytes, receivedBytes)
  );
}

async function handleCleanup(request: Request) {
  if (!process.env.CRON_SECRET) {
    return Response.json(
      {
        success: false,
        code: "SCHEDULER_NOT_CONFIGURED",
        message: "ยังไม่ได้ตั้งค่า CRON_SECRET",
      },
      { status: 503 },
    );
  }

  if (!authorized(request)) {
    return Response.json(
      {
        success: false,
        code: "UNAUTHORIZED",
        message: "ไม่มีสิทธิ์เรียก Cleanup Job",
      },
      { status: 401 },
    );
  }

  try {
    const [loginAttempts, resetTokens] = await Promise.all([
      pruneOldLoginAttempts(),
      pruneExpiredPasswordResetTokens(),
    ]);
    return Response.json({ success: true, data: { loginAttempts, resetTokens } });
  } catch (error) {
    console.error("Auth attempt cleanup job failed:", error);
    return Response.json(
      {
        success: false,
        code: "CLEANUP_FAILED",
        message: "ล้างข้อมูลประวัติการพยายามเข้าสู่ระบบไม่สำเร็จ",
      },
      { status: 500 },
    );
  }
}

export async function GET(request: Request) {
  return handleCleanup(request);
}

export async function POST(request: Request) {
  return handleCleanup(request);
}
