import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

export type MailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

let cachedTransporter: Transporter | null = null;
let cachedConfigSignature = "";

function readSmtpConfig() {
  const host = process.env.SMTP_HOST?.trim() ?? "";
  const portRaw = process.env.SMTP_PORT?.trim() || "465";
  const port = Number(portRaw);
  const user = process.env.SMTP_USER?.trim() ?? "";
  const pass = process.env.SMTP_PASS ?? "";
  const from = process.env.MAIL_FROM?.trim() || user;

  return {
    host,
    port: Number.isFinite(port) && port > 0 ? port : 465,
    user,
    pass,
    from,
  };
}

export function isMailConfigured(): boolean {
  const config = readSmtpConfig();
  return Boolean(config.host && config.user && config.pass);
}

function getTransporter() {
  const config = readSmtpConfig();
  if (!config.host || !config.user || !config.pass) {
    console.error("[mail] SMTP environment variables are not configured.");
    throw new Error("MAIL_NOT_CONFIGURED");
  }

  const signature = `${config.host}:${config.port}:${config.user}:${config.pass.length}`;
  if (!cachedTransporter || cachedConfigSignature !== signature) {
    cachedTransporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.port === 465,
      auth: {
        user: config.user,
        pass: config.pass,
      },
    });
    cachedConfigSignature = signature;
  }

  return { transporter: cachedTransporter, from: config.from };
}

export async function sendMail(message: MailMessage): Promise<void> {
  const { transporter, from } = getTransporter();
  await transporter.sendMail({
    from,
    to: message.to,
    subject: message.subject,
    html: message.html,
    text: message.text,
  });
}
