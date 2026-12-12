import type { EmailStatus } from "../../types";

const statusStyles: Record<EmailStatus, string> = {
  SCHEDULED: "bg-amber-50 text-amber-700 border-amber-200",
  PROCESSING: "bg-blue-50 text-blue-700 border-blue-200",
  RATE_LIMITED: "bg-purple-50 text-purple-700 border-purple-200",
  SENT: "bg-emerald-50 text-emerald-700 border-emerald-200",
  FAILED: "bg-rose-50 text-rose-700 border-rose-200",
};

const statusLabels: Record<EmailStatus, string> = {
  SCHEDULED: "Scheduled",
  PROCESSING: "Sending...",
  RATE_LIMITED: "Rate Limited (Rescheduled)",
  SENT: "Sent",
  FAILED: "Failed",
};

export function StatusBadge({ status }: { status: EmailStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusStyles[status]}`}
    >
      {statusLabels[status]}
    </span>
  );
}