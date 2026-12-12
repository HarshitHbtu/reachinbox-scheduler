import { useState, type ChangeEvent, type FormEvent } from "react";
import { Upload, CheckCircle2, Send } from "lucide-react";
import { toast } from "sonner";
import { api } from "../services/api";
import type { SenderAccount } from "../types";
import { Modal } from "./ui/Modal";
import { Button } from "./ui/Button";

interface ComposeModalProps {
  isOpen: boolean;
  onClose: () => void;
  senders: SenderAccount[];
  onScheduled: () => void;
}

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

function getDefaultStartTime(): string {
  const date = new Date(Date.now() + 60_000); // 1 minute from now
  const tzOffsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - tzOffsetMs).toISOString().slice(0, 16);
}

export function ComposeModal({
  isOpen,
  onClose,
  senders,
  onScheduled,
}: ComposeModalProps) {
  const [senderId, setSenderId] = useState<string>(senders[0]?.id || "");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [recipients, setRecipients] = useState<string[]>([]);
  const [fileName, setFileName] = useState<string>("");
  const [manualEmail, setManualEmail] = useState("");
  const [startTime, setStartTime] = useState(getDefaultStartTime);
  const [delaySeconds, setDelaySeconds] = useState(2);
  const [hourlyLimit, setHourlyLimit] = useState(200);
  const [submitting, setSubmitting] = useState(false);

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const text = await file.text();
    const matches = text.match(EMAIL_REGEX) || [];
    const unique = Array.from(new Set(matches.map((m) => m.toLowerCase())));

    setFileName(file.name);
    setRecipients(unique);

    if (unique.length === 0) {
      toast.error("No valid email addresses found in the uploaded file.");
    } else {
      toast.success(`Detected ${unique.length} unique email addresses.`);
    }
  };

  const resetForm = () => {
    setSubject("");
    setBody("");
    setRecipients([]);
    setFileName("");
    setManualEmail("");
    setStartTime(getDefaultStartTime());
    setDelaySeconds(2);
    setHourlyLimit(200);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    // Allow either CSV upload or comma-separated manual input
    const manualMatches = (manualEmail.match(EMAIL_REGEX) || []).map((m) =>
      m.toLowerCase()
    );
    const allRecipients = Array.from(new Set([...recipients, ...manualMatches]));

    if (allRecipients.length === 0) {
      toast.error("Upload a CSV/TXT file or enter at least one valid email.");
      return;
    }

    setSubmitting(true);
    try {
      const isoStartTime = new Date(startTime).toISOString();
      const result = await api.scheduleEmails({
        senderId: senderId || senders[0]?.id,
        subject,
        body,
        recipients: allRecipients,
        startTime: isoStartTime,
        delaySeconds: Number(delaySeconds),
        hourlyLimit: Number(hourlyLimit),
      });

      toast.success(result.message);
      resetForm();
      onScheduled();
      onClose();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to schedule emails"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Compose New Email">
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Sender Dropdown */}
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            From (Ethereal Sender)
          </label>
          <select
            value={senderId || senders[0]?.id || ""}
            onChange={(e) => setSenderId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          >
            {senders.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.email})
              </option>
            ))}
          </select>
        </div>

        {/* CSV / TXT Upload */}
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Recipients (Upload CSV / TXT file)
          </label>
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center transition hover:border-emerald-400 hover:bg-emerald-50/40">
            <Upload className="mb-1.5 h-6 w-6 text-slate-400" />
            <span className="text-sm font-medium text-slate-700">
              {fileName ? `Uploaded: ${fileName}` : "Click to upload leads (.csv or .txt)"}
            </span>
            <span className="mt-0.5 text-xs text-slate-500">
              Any column format — emails are extracted and deduplicated automatically
            </span>
            <input
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>

          {recipients.length > 0 && (
            <div className="mt-2 flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              {recipients.length} email address{recipients.length === 1 ? "" : "es"} detected
            </div>
          )}

          <input
            type="text"
            value={manualEmail}
            onChange={(e) => setManualEmail(e.target.value)}
            placeholder="Or type comma-separated emails (optional) e.g. alice@test.com, bob@test.com"
            className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
        </div>

        {/* Subject */}
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Subject
          </label>
          <input
            type="text"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Quick question about your outbound workflow"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
        </div>

        {/* Body */}
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Email Body
          </label>
          <textarea
            required
            rows={5}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Hi there,

Writing to share how ReachInbox automates cold outreach..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
        </div>

        {/* Scheduling & Rate Limiting Controls */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Start Time
            </label>
            <input
              type="datetime-local"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Delay Between Emails (sec)
            </label>
            <input
              type="number"
              min={2}
              max={3600}
              required
              value={delaySeconds}
              onChange={(e) => setDelaySeconds(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Hourly Limit (per sender)
            </label>
            <input
              type="number"
              min={1}
              max={10000}
              required
              value={hourlyLimit}
              onChange={(e) => setHourlyLimit(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            <Send className="h-4 w-4" />
            {submitting ? "Scheduling..." : "Schedule Emails"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}