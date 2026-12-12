import { Clock, ExternalLink, Inbox, Send } from "lucide-react";
import type { EmailRecord } from "../types";
import { StatusBadge } from "./ui/StatusBadge";

interface EmailTableProps {
  tab: "scheduled" | "sent";
  emails: EmailRecord[];
  loading: boolean;
  searchQuery: string;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function EmailTable({
  tab,
  emails,
  loading,
  searchQuery,
}: EmailTableProps) {
  if (loading) {
    return (
      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex items-center gap-4 px-6 py-4">
            <div className="h-4 w-48 animate-pulse rounded bg-slate-200" />
            <div className="h-4 flex-1 animate-pulse rounded bg-slate-100" />
            <div className="h-4 w-32 animate-pulse rounded bg-slate-100" />
            <div className="h-5 w-20 animate-pulse rounded-full bg-slate-200" />
          </div>
        ))}
      </div>
    );
  }

  if (emails.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
          {tab === "scheduled" ? (
            <Clock className="h-6 w-6" />
          ) : (
            <Inbox className="h-6 w-6" />
          )}
        </div>
        <h3 className="text-sm font-semibold text-slate-900">
          {searchQuery
            ? `No ${tab} emails matching "${searchQuery}"`
            : tab === "scheduled"
              ? "No scheduled emails yet"
              : "No sent emails yet"}
        </h3>
        <p className="mt-1 max-w-sm text-xs text-slate-500">
          {searchQuery
            ? "Try searching a different recipient address, subject keyword, or body phrase."
            : tab === "scheduled"
              ? 'Click "Compose New Email" above to upload leads and schedule your first campaign.'
              : "Once scheduled emails are processed by the BullMQ worker, they will appear here."}
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-2xs">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <th className="px-6 py-3.5">Email</th>
            <th className="px-6 py-3.5">Subject</th>
            <th className="px-6 py-3.5">
              {tab === "scheduled" ? "Scheduled Time" : "Sent Time"}
            </th>
            <th className="px-6 py-3.5">Status</th>
            {tab === "sent" && <th className="px-6 py-3.5 text-right">Preview</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {emails.map((email) => (
            <tr
              key={email.id}
              className="transition hover:bg-slate-50/70"
            >
              <td className="px-6 py-4">
                <p className="font-medium text-slate-900">
                  {email.recipientEmail}
                </p>
                {email.sender && (
                  <p className="text-xs text-slate-400">
                    via {email.sender.email}
                  </p>
                )}
              </td>

              <td className="max-w-md px-6 py-4">
                <p className="truncate font-medium text-slate-800">
                  {email.subject}
                </p>
                <p className="truncate text-xs text-slate-500">{email.body}</p>
              </td>

              <td className="whitespace-nowrap px-6 py-4 text-xs text-slate-600">
                <div className="flex items-center gap-1.5">
                  {tab === "scheduled" ? (
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                  ) : (
                    <Send className="h-3.5 w-3.5 text-emerald-500" />
                  )}
                  {formatDateTime(
                    tab === "scheduled" ? email.scheduledAt : email.sentAt
                  )}
                </div>
              </td>

              <td className="whitespace-nowrap px-6 py-4">
                <StatusBadge status={email.status} />
                {email.errorMessage && (
                  <p className="mt-1 max-w-xs truncate text-[11px] text-rose-600">
                    {email.errorMessage}
                  </p>
                )}
              </td>

              {tab === "sent" && (
                <td className="whitespace-nowrap px-6 py-4 text-right">
                  {email.etherealUrl ? (
                    <a
                      href={email.etherealUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 hover:text-emerald-700 hover:underline"
                    >
                      Ethereal
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : (
                    <span className="text-xs text-slate-400">—</span>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}