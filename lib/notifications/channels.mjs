/**
 * Pure formatters and validators for external notification channels
 * (generic JSON webhook, LINE Messaging API push).
 */

export function isValidHttpUrl(value) {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function buildLinePushPayload({ to, title, message, priority = "NORMAL", actionUrl = null }) {
  const safeTo = typeof to === "string" ? to.trim() : "";
  if (!safeTo) return null;

  const prefix =
    priority === "CRITICAL" ? "🚨 [ด่วนมาก] " : priority === "WARNING" ? "⚠️ [แจ้งเตือน] " : "ℹ️ ";
  const lines = [`${prefix}${String(title ?? "").trim()}`, String(message ?? "").trim()];
  if (actionUrl && typeof actionUrl === "string") {
    lines.push(`รายละเอียด: ${actionUrl}`);
  }

  const text = lines.filter(Boolean).join("\n").slice(0, 4900);
  return {
    to: safeTo,
    messages: [{ type: "text", text }],
  };
}

export function buildWebhookPayload({
  title,
  message,
  priority = "NORMAL",
  actionUrl = null,
  source = "it-kms",
  timestamp = new Date().toISOString(),
}) {
  const safeTitle = String(title ?? "").trim();
  const safeMessage = String(message ?? "").trim();
  const text = [safeTitle, safeMessage, actionUrl ? `รายละเอียด: ${actionUrl}` : ""]
    .filter(Boolean)
    .join("\n");

  return {
    source,
    priority,
    title: safeTitle,
    message: safeMessage,
    actionUrl: actionUrl || null,
    timestamp,
    // Compatible with Slack/Discord/n8n incoming webhooks out of the box
    text,
    content: text,
  };
}

export function shouldDispatchChannel({ enabled, target }) {
  return Boolean(enabled) && typeof target === "string" && target.trim().length > 0;
}
