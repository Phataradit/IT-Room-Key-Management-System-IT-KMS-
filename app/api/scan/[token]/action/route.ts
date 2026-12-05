import { getApiUser } from "@/lib/auth/api-user";
import { auditRequest, errorResponse, parseJson, unauthorizedResponse } from "@/lib/borrowings/http";
import { qrScanActionSchema } from "@/lib/borrowings/schemas";
import {
  instantBorrowRoomByQrToken,
  returnRoomByQrToken,
  startApprovedBookingByQrToken,
} from "@/lib/borrowings/service";

type TokenRouteContext = { params: Promise<{ token: string }> };

export async function POST(
  request: Request,
  context: TokenRouteContext,
) {
  try {
    const actor = await getApiUser();
    if (!actor) return unauthorizedResponse();

    const { token } = await context.params;
    const payload = await parseJson(request, qrScanActionSchema);
    const meta = auditRequest(request);

    if (payload.action === "borrow") {
      const booking = await instantBorrowRoomByQrToken(
        actor,
        token,
        {
          durationMinutes: payload.durationMinutes,
          purpose: payload.purpose,
          attendeeCount: payload.attendeeCount,
        },
        meta,
      );
      return Response.json(
        { success: true, message: "ยืมและเริ่มใช้งานห้องสำเร็จ", data: booking },
        { status: 201 },
      );
    }

    if (payload.action === "start") {
      const booking = await startApprovedBookingByQrToken(actor, token, payload.bookingId, meta);
      return Response.json({ success: true, message: "เริ่มใช้งานห้องแล้ว", data: booking });
    }

    const booking = await returnRoomByQrToken(actor, token, meta, {
      bookingId: payload.bookingId,
      returnNote: payload.returnNote,
    });
    return Response.json({ success: true, message: "คืนห้องเรียบร้อยแล้ว", data: booking });
  } catch (error) {
    return errorResponse(error);
  }
}
