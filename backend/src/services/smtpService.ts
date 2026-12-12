import nodemailer, { type Transporter } from "nodemailer";
import path from "path";
import { UPLOADS_DIR } from "../routes/uploadRoutes";

export interface SenderCredentials {
  id: string;
  name: string;
  email: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
}

export interface StoredAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  storedFilename: string;
  url: string;
}

const transporterCache = new Map<string, Transporter>();

function getTransporter(sender: SenderCredentials): Transporter {
  const existing = transporterCache.get(sender.id);
  if (existing) return existing;

  const host = process.env.SMTP_OVERRIDE_HOST || sender.smtpHost;
  const port = Number(process.env.SMTP_OVERRIDE_PORT) || sender.smtpPort;
  const isOverride = Boolean(process.env.SMTP_OVERRIDE_HOST);

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    ignoreTLS: isOverride,
    pool: true,
    maxConnections: 5,
    auth: {
      user: sender.smtpUser,
      pass: sender.smtpPass,
    },
  });

  transporterCache.set(sender.id, transporter);
  return transporter;
}

export async function sendViaEthereal(
  sender: SenderCredentials,
  to: string,
  subject: string,
  body: string,
  attachments: StoredAttachment[] = []
): Promise<{ messageId: string; previewUrl: string | null }> {
  const transporter = getTransporter(sender);
  
  const info = await transporter.sendMail({
    from: `"${sender.name}" <${sender.email}>`,
    to,
    subject,
    text: body,
    html: `<div style="font-family: sans-serif; line-height: 1.6;">${body.replace(/\n/g, "<br/>")}</div>`,
    attachments: attachments.map((att) => ({
      filename: att.name,
      path: path.join(UPLOADS_DIR, path.basename(att.storedFilename)),
      contentType: att.mimeType,
    })),
  });
  
  const etherealPreview = nodemailer.getTestMessageUrl(info) || null;
  const mailpitUrl = process.env.MAILPIT_PUBLIC_URL?.replace(/\/$/, "") || null;
  const previewUrl = etherealPreview || mailpitUrl;
  return { messageId: info.messageId, previewUrl };
}