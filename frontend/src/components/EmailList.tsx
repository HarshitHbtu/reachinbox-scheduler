import { useState } from "react";
import { Clock, Inbox, Star } from "lucide-react";
import type { EmailRecord } from "../types";

interface EmailListProps {
  tab: "scheduled" | "sent";
  emails: EmailRecord[];
  loading: boolean;
  searchQuery: string;
  onSelectEmail: (email: EmailRecord) => void;
}

function formatScheduledPill(iso: string): string {
  const date = new Date(iso);
  const weekday = date.toLocaleDateString(undefined, { weekday: "short" });
  const time = date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
  return `${weekday} ${time}`;
}

export function EmailList({
  tab,
  emails,
  loading,
  searchQuery,
  onSelectEmail,
}: EmailListProps) {
  const [starredIds, setStarredIds] = useState<Set<string>>(new Set());

  const toggleStar = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setStarredIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (loading) {
    return (
      <div className="divide-y divide-gray-100">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex items-center gap-6 px-4 py-4">
            <div className="h-4 w-44 animate-pulse rounded bg-gray-200" />
            <div className="h-5 w-28 animate-pulse rounded-full bg-gray-100" />
            <div className="h-4 flex-1 animate-pulse rounded bg-gray-100" />
          </div>
        ))}
      </div>
    );
  }

  if (emails.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-gray-400">
          {tab === "scheduled" ? (
            <Clock className="h-5 w-5" />
          ) : (
            <Inbox className="h-5 w-5" />
          )}
        </div>
        <p className="text-sm font-medium text-gray-900">
          {searchQuery
            ? `No ${tab} emails matching "${searchQuery}"`
            : tab === "scheduled"
              ? "No scheduled emails"
              : "No sent emails yet"}
        </p>
        <p className="mt-1 text-xs text-gray-400">
          {searchQuery
            ? "Try a different search keyword."
            : 'Click "Compose" in the left sidebar to schedule your first batch.'}
        </p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-gray-100">
      {emails.map((email) => {
        const isStarred = starredIds.has(email.id);

        return (
          <div
            key={email.id}
            onClick={() => onSelectEmail(email)}
            className="flex cursor-pointer items-center gap-4 px-4 py-3.5 text-sm transition hover:bg-gray-50/80"
          >
            {/* Recipient Column */}
            <div className="w-56 shrink-0 truncate font-medium text-gray-900">
              To: {email.recipientEmail}
            </div>

            {/* Inline Status Pill + Subject + Preview */}
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              {tab === "scheduled" ? (
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    email.status === "RATE_LIMITED"
                      ? "bg-purple-50 text-purple-700"
                      : "bg-[#FEF3E6] text-[#B45309]"
                  }`}
                >
                  <Clock className="h-3 w-3" />
                  {formatScheduledPill(email.scheduledAt)}
                  {email.status === "RATE_LIMITED" ? " · Delayed" : ""}
                </span>
              ) : (
                <span
                  className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    email.status === "FAILED"
                      ? "bg-rose-50 text-rose-700"
                      : "bg-[#F1F3F5] text-gray-600"
                  }`}
                >
                  {email.status === "FAILED" ? "Failed" : "Sent"}
                </span>
              )}

              <p className="truncate text-sm">
                <span className="font-semibold text-gray-900">
                  {email.subject}
                </span>
                <span className="text-gray-400"> - {email.body}</span>
              </p>
            </div>

            {/* Right Star */}
            <button
              type="button"
              onClick={(e) => toggleStar(email.id, e)}
              className="shrink-0 p-1 text-gray-300 transition hover:text-amber-400"
              aria-label="Star email"
            >
              <Star
                className={`h-4 w-4 ${
                  isStarred ? "fill-amber-400 text-amber-400" : ""
                }`}
              />
            </button>
          </div>
        );
      })}
    </div>
  );
}