import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Archive,
  ArrowLeft,
  ExternalLink,
  Star,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { api, API_BASE_URL } from "../services/api";
import type { EmailRecord, User } from "../types";

export function EmailDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState<EmailRecord | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      if (!id) return;
      try {
        const [{ user: me }, { email: record }] = await Promise.all([
          api.getMe(),
          api.getEmailById(id),
        ]);
        setUser(me);
        setEmail(record);
      } catch {
        toast.error("Could not load email details.");
        navigate("/dashboard", { replace: true });
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id, navigate]);

  if (loading || !email) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white text-sm text-gray-400">
        Loading email...
      </div>
    );
  }

  const senderName = email.sender?.name || "ReachInbox Sender";
  const senderEmail = email.sender?.email || "";
  const displayTime = new Date(
    email.sentAt || email.scheduledAt
  ).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

  return (
    <div className="min-h-screen bg-white">
      {/* Top Bar */}
      <header className="flex items-center justify-between border-b border-gray-100 px-8 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => navigate("/dashboard")}
            className="rounded-lg p-1.5 text-gray-700 hover:bg-gray-100"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="truncate text-lg font-medium text-gray-900">
            {email.subject}
          </h1>
        </div>

        <div className="flex items-center gap-4 text-gray-400">
          <Star className="h-4 w-4 cursor-pointer hover:text-amber-400" />
          <Archive className="h-4 w-4 cursor-pointer hover:text-gray-600" />
          <Trash2 className="h-4 w-4 cursor-pointer hover:text-rose-500" />
          <span className="h-5 w-px bg-gray-200" />
          {user?.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.name}
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-full object-cover"
            />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#47A84A] text-xs font-semibold text-white">
              {user?.name?.slice(0, 2).toUpperCase() || "U"}
            </div>
          )}
        </div>
      </header>

      {/* Email Content */}
      <div className="mx-auto max-w-4xl px-8 py-8">
        <div className="mb-8 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#47A84A] text-sm font-semibold text-white">
              {senderName.charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-sm font-semibold text-gray-900">
                  {senderName}
                </span>
                <span className="text-xs text-gray-400">
                  &lt;{senderEmail}&gt;
                </span>
              </div>
              <p className="text-xs text-gray-500">
                to {email.recipientEmail}
              </p>
            </div>
          </div>

          <div className="text-right">
            <p className="text-xs text-gray-400">{displayTime}</p>
            <span className="mt-1 inline-block rounded-full bg-[#F1F3F5] px-2.5 py-0.5 text-[11px] font-medium text-gray-600">
              {email.status}
            </span>
          </div>
        </div>

        <div className="whitespace-pre-wrap pl-14 text-sm leading-7 text-gray-800">
          {email.body}
        </div>
          {email.attachments && email.attachments.length > 0 && (
              <div className="mt-8 flex flex-wrap gap-4 pl-14">
                {email.attachments.map((att) => (
                <a
                    key={att.id}
                    href={`${API_BASE_URL}${att.url}`}
                    target="_blank"
                    rel="noreferrer"
                    className="w-56 overflow-hidden rounded-xl border border-gray-200 bg-[#F7F8F9] transition hover:shadow-md"
                >
                  <img
                    src={`${API_BASE_URL}${att.url}`}
                    alt={att.name}
                    className="h-32 w-full object-cover"
                  />
                  <div className="px-3 py-2.5">
                    <p className="truncate text-xs font-medium text-gray-900">
                      {att.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-gray-500">
                      {att.size >= 1024 * 1024
                      ? `${(att.size / (1024 * 1024)).toFixed(1)} MB`
                      : `${(att.size / 1024).toFixed(0)} KB`}
                    </p>
                  </div>
                </a>
              ))}
            </div>
          )}
        {email.etherealUrl && (
          <div className="mt-8 pl-14">
            <a
              href={email.etherealUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-[#86EFAC] bg-[#F0FDF4] px-4 py-2 text-xs font-medium text-[#2D7A31] hover:bg-[#EBF7EE]"
            >
              View Sent Message on Ethereal SMTP
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}
      </div>
    </div>
  );
}