import { z, ZodError } from "zod";
import { getApiUser } from "@/lib/auth/api-user";
import { unauthorizedResponse } from "@/lib/borrowings/http";
import { prisma } from "@/lib/db/prisma";

const subscribeSchema = z.object({
  endpoint: z.string().url().max(1000),
  keys: z.object({
    p256dh: z.string().min(10).max(500),
    auth: z.string().min(6).max(200),
  }),
});

const unsubscribeSchema = z.object({
  endpoint: z.string().url().max(1000),
});

export async function POST(request: Request) {
  try {
    const actor = await getApiUser();
    if (!actor) return unauthorizedResponse();

    const payload = subscribeSchema.parse(await request.json());
    const userAgent = request.headers.get("user-agent") ?? null;

    const subscription = await prisma.pushSubscription.upsert({
      where: { endpoint: payload.endpoint },
      update: {
        userId: actor.id,
        p256dh: payload.keys.p256dh,
        auth: payload.keys.auth,
        userAgent,
      },
      create: {
        userId: actor.id,
        endpoint: payload.endpoint,
        p256dh: payload.keys.p256dh,
        auth: payload.keys.auth,
        userAgent,
      },
      select: { id: true, endpoint: true, createdAt: true },
    });

    return Response.json({ success: true, data: subscription }, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json({ success: false, message: "ข้อมูล Push Subscription ไม่ถูกต้อง" }, { status: 422 });
    }
    console.error("POST /api/notifications/push/subscribe error:", error);
    return Response.json({ success: false, message: "ไม่สามารถบันทึกการแจ้งเตือนอุปกรณ์ได้" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const actor = await getApiUser();
    if (!actor) return unauthorizedResponse();

    const payload = unsubscribeSchema.parse(await request.json());
    await prisma.pushSubscription.deleteMany({
      where: { endpoint: payload.endpoint, userId: actor.id },
    });

    return Response.json({ success: true, message: "ยกเลิกการรับแจ้งเตือนอุปกรณ์แล้ว" });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json({ success: false, message: "ข้อมูล endpoint ไม่ถูกต้อง" }, { status: 422 });
    }
    console.error("DELETE /api/notifications/push/subscribe error:", error);
    return Response.json({ success: false, message: "ไม่สามารถยกเลิกการแจ้งเตือนอุปกรณ์ได้" }, { status: 500 });
  }
}
