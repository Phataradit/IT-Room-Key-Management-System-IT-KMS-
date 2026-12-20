import "server-only";
import { prisma } from "@/lib/db/prisma";
import {
  buildLinePushPayload,
  buildWebhookPayload,
  isValidHttpUrl,
  shouldDispatchChannel,
  type NotificationChannelPriority,
} from "@/lib/notifications/channels.mjs";

export const externalChannelSettingKeys = {
  webhookEnabled: "EXT_NOTIFY_WEBHOOK_ENABLED",
  webhookUrl: "EXT_NOTIFY_WEBHOOK_URL",
  lineEnabled: "EXT_NOTIFY_LINE_ENABLED",
  lineTargetId: "EXT_NOTIFY_LINE_TARGET_ID",
} as const;

export type ExternalNotificationInput = {
  title: string;
  message: string;
  priority?: NotificationChannelPriority;
  actionUrl?: string | null;
  userIds?: string[];
};

export type ChannelDeliveryResult = {
  channel: "webhook" | "line" | "web_push";
  attempted: boolean;
  ok: boolean;
  status?: number;
  detail?: string;
};

export async function getExternalChannelConfig() {
  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: Object.values(externalChannelSettingKeys) } },
    select: { key: true, value: true },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    webhookEnabled: map.get(externalChannelSettingKeys.webhookEnabled) === "true",
    webhookUrl: map.get(externalChannelSettingKeys.webhookUrl) ?? "",
    lineEnabled: map.get(externalChannelSettingKeys.lineEnabled) === "true",
    lineTargetId: map.get(externalChannelSettingKeys.lineTargetId) ?? "",
    lineAccessTokenPresent: Boolean(process.env.LINE_CHANNEL_ACCESS_TOKEN),
    vapidConfigured: Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY),
  };
}

function resolveActionUrl(actionUrl?: string | null) {
  if (!actionUrl) return null;
  if (isValidHttpUrl(actionUrl)) return actionUrl;
  const base = process.env.NEXTAUTH_URL?.replace(/\/$/, "");
  if (base && actionUrl.startsWith("/")) return `${base}${actionUrl}`;
  return actionUrl;
}

export async function dispatchExternalNotification(
  input: ExternalNotificationInput,
): Promise<ChannelDeliveryResult[]> {
  const results: ChannelDeliveryResult[] = [];

  try {
    const config = await getExternalChannelConfig();
    const resolvedUrl = resolveActionUrl(input.actionUrl);
    const priority = input.priority ?? "NORMAL";

    // 1. Generic Webhook (Discord / Slack / n8n / custom endpoint)
    if (shouldDispatchChannel({ enabled: config.webhookEnabled, target: config.webhookUrl })) {
      if (!isValidHttpUrl(config.webhookUrl)) {
        results.push({ channel: "webhook", attempted: false, ok: false, detail: "URL ไม่ถูกต้อง" });
      } else {
        try {
          const payload = buildWebhookPayload({
            title: input.title,
            message: input.message,
            priority,
            actionUrl: resolvedUrl,
          });
          const res = await fetch(config.webhookUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(5000),
          });
          results.push({
            channel: "webhook",
            attempted: true,
            ok: res.ok,
            status: res.status,
            detail: res.ok ? "ส่งสำเร็จ" : `HTTP ${res.status}`,
          });
        } catch (err) {
          console.error("Webhook notification dispatch failed:", err);
          results.push({
            channel: "webhook",
            attempted: true,
            ok: false,
            detail: err instanceof Error ? err.message : "ส่งไม่สำเร็จ",
          });
        }
      }
    } else {
      results.push({ channel: "webhook", attempted: false, ok: true, detail: "ปิดใช้งานหรือยังไม่ได้ตั้งค่า" });
    }

    // 2. LINE Messaging API Push
    const lineToken = process.env.LINE_CHANNEL_ACCESS_TOKEN;
    if (shouldDispatchChannel({ enabled: config.lineEnabled, target: config.lineTargetId }) && lineToken) {
      try {
        const payload = buildLinePushPayload({
          to: config.lineTargetId,
          title: input.title,
          message: input.message,
          priority,
          actionUrl: resolvedUrl,
        });
        if (payload) {
          const res = await fetch("https://api.line.me/v2/bot/message/push", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${lineToken}`,
            },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(5000),
          });
          results.push({
            channel: "line",
            attempted: true,
            ok: res.ok,
            status: res.status,
            detail: res.ok ? "ส่ง LINE สำเร็จ" : `HTTP ${res.status}`,
          });
        }
      } catch (err) {
        console.error("LINE notification dispatch failed:", err);
        results.push({
          channel: "line",
          attempted: true,
          ok: false,
          detail: err instanceof Error ? err.message : "ส่ง LINE ไม่สำเร็จ",
        });
      }
    } else {
      results.push({
        channel: "line",
        attempted: false,
        ok: true,
        detail: config.lineEnabled && !lineToken ? "ยังไม่ได้ตั้งค่า LINE_CHANNEL_ACCESS_TOKEN ใน environment" : "ปิดใช้งานหรือยังไม่ได้ตั้งค่า",
      });
    }

    // 3. Web Push subscriptions count check (actual VAPID encryption requires optional web-push package)
    if (input.userIds && input.userIds.length > 0) {
      const subCount = await prisma.pushSubscription.count({
        where: { userId: { in: input.userIds } },
      });
      results.push({
        channel: "web_push",
        attempted: false,
        ok: true,
        detail: config.vapidConfigured
          ? `พบ ${subCount} อุปกรณ์ที่ลงทะเบียน`
          : `พบ ${subCount} อุปกรณ์ (ยังไม่ได้ตั้งค่า VAPID keys)`,
      });
    }
  } catch (err) {
    console.error("External notification dispatcher error:", err);
  }

  return results;
}
