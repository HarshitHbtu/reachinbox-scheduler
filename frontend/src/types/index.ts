export interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}

export interface SlackStatus {
  connected: boolean;
  teamName?: string | null;
  channelName?: string | null;
  connectedAt?: string;
}

export interface SenderAccount {
  id: string;
  name: string;
  email: string;
  hourlyLimit: number;
}

export type EmailStatus =
  | "SCHEDULED"
  | "PROCESSING"
  | "SENT"
  | "FAILED"
  | "RATE_LIMITED";

export interface EmailRecord {
  id: string;
  recipientEmail: string;
  subject: string;
  body: string;
  status: EmailStatus;
  scheduledAt: string;
  sentAt: string | null;
  etherealUrl: string | null;
  errorMessage: string | null;
  sender?: {
    name: string;
    email: string;
  };
  attachments?: EmailAttachment[];
}

export interface EmailsResponse {
  source: "elasticsearch" | "postgres";
  emails: EmailRecord[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ScheduleEmailPayload {
  senderId?: string;
  subject: string;
  body: string;
  recipients: string[];
  startTime: string;
  delaySeconds: number;
  hourlyLimit?: number;
  attachments?: EmailAttachment[];
}

export interface EmailAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  storedFilename: string;
  url: string;
}