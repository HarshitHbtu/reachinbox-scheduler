import type {
  EmailAttachment,
  EmailRecord,
  EmailsResponse,
  ScheduleEmailPayload,
  SenderAccount,
  SlackStatus,
  User,
} from "../types";

export const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:4000";

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }

  return data as T;
}

export const api = {
  // Auth
  getMe: () => request<{ user: User }>("/api/auth/me"),
  logout: () => request<{ message: string }>("/api/auth/logout", { method: "POST" }),
  getGoogleLoginUrl: () => `${API_BASE_URL}/api/auth/google`,

  // Slack OAuth
  getSlackStatus: () => request<SlackStatus>("/api/slack/status"),
  getSlackConnectUrl: () => `${API_BASE_URL}/api/slack/connect`,
  disconnectSlack: () =>
    request<{ connected: boolean; message: string }>("/api/slack/disconnect", {
      method: "DELETE",
    }),

  // Senders
  getSenders: () => request<{ senders: SenderAccount[] }>("/api/senders"),

  // Emails
  getEmails: (params: {
    tab: "scheduled" | "sent";
    q?: string;
    page?: number;
    limit?: number;
  }) => {
    const query = new URLSearchParams({
      tab: params.tab,
      page: String(params.page || 1),
      limit: String(params.limit || 20),
    });
    if (params.q && params.q.trim()) {
      query.set("q", params.q.trim());
    }
    return request<EmailsResponse>(`/api/emails?${query.toString()}`);
  },

  scheduleEmails: (payload: ScheduleEmailPayload) =>
    request<{ message: string; count: number }>("/api/emails/schedule", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getBullBoardUrl: () => `${API_BASE_URL}/admin/queues`,

  getEmailCounts: () =>
    request<{ scheduled: number; sent: number }>("/api/emails/counts"),

  getEmailById: (id: string) =>
    request<{ email: EmailRecord }>(`/api/emails/${id}`),

  uploadImage: async (file: File): Promise<EmailAttachment> => {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.readAsDataURL(file);
    });

    const data = await request<{ attachment: EmailAttachment }>("/api/uploads", {
      method: "POST",
      body: JSON.stringify({
        name: file.name,
        mimeType: file.type,
        dataUrl,
      }),
    });

    return data.attachment;
  },
};
