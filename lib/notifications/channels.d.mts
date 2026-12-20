export type NotificationChannelPriority = "NORMAL" | "WARNING" | "CRITICAL";

export function isValidHttpUrl(value: unknown): boolean;

export function buildLinePushPayload(input: {
  to: string;
  title: string;
  message: string;
  priority?: NotificationChannelPriority;
  actionUrl?: string | null;
}): { to: string; messages: Array<{ type: "text"; text: string }> } | null;

export function buildWebhookPayload(input: {
  title: string;
  message: string;
  priority?: NotificationChannelPriority;
  actionUrl?: string | null;
  source?: string;
  timestamp?: string;
}): {
  source: string;
  priority: NotificationChannelPriority;
  title: string;
  message: string;
  actionUrl: string | null;
  timestamp: string;
  text: string;
  content: string;
};

export function shouldDispatchChannel(input: {
  enabled: boolean;
  target: string | null | undefined;
}): boolean;
