import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlignLeft,
  ArrowLeft,
  Bold,
  Calendar,
  Clock,
  Italic,
  List,
  ListOrdered,
  Paperclip,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api, API_BASE_URL } from "../services/api";
import type { EmailAttachment, SenderAccount } from "../types";

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

function toLocalDateTimeInput(date: Date): string {
  const tzOffsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - tzOffsetMs).toISOString().slice(0, 16);
}

function getTomorrowAt(hour: number, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(hour, minute, 0, 0);
  return toLocalDateTimeInput(d);
}

export function ComposePage() {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const attachInputRef = useRef<HTMLInputElement | null>(null);

  const [senders, setSenders] = useState<SenderAccount[]>([]);
  const [senderId, setSenderId] = useState("");
  const [recipients, setRecipients] = useState<string[]>([]);
  const [recipientInput, setRecipientInput] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [delaySeconds, setDelaySeconds] = useState("2");
  const [hourlyLimit, setHourlyLimit] = useState("200");
  const [attachments, setAttachments] = useState<EmailAttachment[]>([]);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);  

  const [sendLaterOpen, setSendLaterOpen] = useState(false);
  const [startTime, setStartTime] = useState(() =>
    toLocalDateTimeInput(new Date(Date.now() + 60_000))
  );
  
  useEffect(() => {
    async function load() {
      try {
        await api.getMe();
        const { senders: list } = await api.getSenders();
        setSenders(list);
        if (list[0]) setSenderId(list[0].id);
      } catch {
        navigate("/login", { replace: true });
      }
    }
    load();
  }, [navigate]);

  const addEmailsFromText = (text: string) => {
    const matches = text.match(EMAIL_REGEX) || [];
    if (matches.length === 0) return 0;
    const normalized = matches.map((m) => m.toLowerCase());
    setRecipients((prev) => Array.from(new Set([...prev, ...normalized])));
    return normalized.length;
  };

  const handleUploadList = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const matches = Array.from(
      new Set((text.match(EMAIL_REGEX) || []).map((m) => m.toLowerCase()))
    );

    if (matches.length === 0) {
      toast.error("No valid email addresses detected in the uploaded file.");
    } else {
      setRecipients((prev) => Array.from(new Set([...prev, ...matches])));
      toast.success(`${matches.length} email addresses detected from ${file.name}`);
    }
    e.target.value = "";
  };

  const handleRecipientKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === "," || e.key === " ") {
      if (recipientInput.trim()) {
        e.preventDefault();
        const added = addEmailsFromText(recipientInput);
        if (added > 0) setRecipientInput("");
        else toast.error("Enter a valid email address.");
      }
    } else if (e.key === "Backspace" && !recipientInput && recipients.length > 0) {
      setRecipients((prev) => prev.slice(0, -1));
    }
  };

  const handleAttachmentChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setUploadingImage(true);
    try {
        const uploaded = await Promise.all(files.map((file) => api.uploadImage(file)));
        setAttachments((prev) => [...prev, ...uploaded]);
        toast.success(`Uploaded ${uploaded.length} image${uploaded.length > 1 ? "s" : ""}`);
    } catch (err) {
        toast.error(err instanceof Error ? err.message : "Image upload failed");
    } finally {
        setUploadingImage(false);
        e.target.value = "";
    }
  };

  const handleScheduleSubmit = async () => {
    // Capture any typed email not yet committed with Enter
    const extraMatches = (recipientInput.match(EMAIL_REGEX) || []).map((m) =>
      m.toLowerCase()
    );
    const finalRecipients = Array.from(new Set([...recipients, ...extraMatches]));

    if (finalRecipients.length === 0) {
      toast.error('Upload a CSV/TXT list or type at least one recipient email.');
      return;
    }
    if (!subject.trim()) {
      toast.error("Subject is required.");
      return;
    }
    if (!body.trim()) {
      toast.error("Email body is required.");
      return;
    }

    setSubmitting(true);

    try {
      const result = await api.scheduleEmails({
      senderId: senderId || senders[0]?.id,
      subject: subject.trim(),
      body: body.trim(),
      recipients: finalRecipients,
      startTime: new Date(startTime).toISOString(),
      delaySeconds: Math.max(2, Number(delaySeconds) || 2),
      hourlyLimit: Math.max(1, Number(hourlyLimit) || 200),
      attachments,
    });

      toast.success(result.message);
      navigate("/dashboard");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to schedule emails"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const visiblePills = recipients.slice(0, 3);
  const remainingCount = recipients.length - visiblePills.length;

  return (
    <div className="min-h-screen bg-white">
      {/* Top Bar */}
      <header className="relative flex items-center justify-between border-b border-gray-100 px-8 py-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate("/dashboard")}
            className="rounded-lg p-1.5 text-gray-700 hover:bg-gray-100"
            aria-label="Back to dashboard"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="text-lg font-medium text-gray-900">Compose New Email</h1>
        </div>

        {/* Top-Right Controls */}
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => attachInputRef.current?.click()}
            className="relative rounded-lg p-1.5 text-gray-500 hover:bg-gray-100"
            title="Attach file"
          >
            <Paperclip
              className={`h-5 w-5 ${
                attachments.length > 0 ? "text-[#47A84A]" : ""
              }`}
            />
            {attachments.length > 0 && (
              <span className="absolute -bottom-0.5 -right-0.5 text-[10px] font-bold text-[#47A84A]">
                {attachments.length}
              </span>
            )}
          </button>
          <input
            ref={attachInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            multiple
            onChange={handleAttachmentChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => setSendLaterOpen((prev) => !prev)}
            className="rounded-lg p-1.5 text-[#47A84A] hover:bg-[#EBF7EE]"
            title="Pick schedule date & time"
          >
            <Clock className="h-5 w-5" />
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              if (sendLaterOpen) {
                setSendLaterOpen(false);
                handleScheduleSubmit();
              } else {
                setSendLaterOpen(true);
              }
            }}
            className="rounded-full border border-[#47A84A] bg-white px-5 py-1.5 text-sm font-medium text-[#47A84A] transition hover:bg-[#EBF7EE] disabled:opacity-50"
          >
            {submitting
              ? "Scheduling..."
              : sendLaterOpen
                ? "Send"
                : "Send Later"}
          </button>
        </div>

        {/* Send Later Floating Popover */}
        {sendLaterOpen && (
          <div className="absolute right-8 top-16 z-30 w-80 rounded-2xl border border-gray-200 bg-white p-5 shadow-xl">
            <h2 className="mb-4 text-base font-semibold text-gray-900">
              Send Later
            </h2>

            <div className="relative mb-4 border-b border-gray-200 pb-2">
              <input
                type="datetime-local"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full bg-transparent pr-7 text-sm text-gray-700 focus:outline-none"
              />
              <Calendar className="pointer-events-none absolute right-0 top-0.5 h-4 w-4 text-gray-400" />
            </div>

            <div className="mb-6 space-y-3 text-sm text-gray-600">
              <button
                type="button"
                onClick={() => setStartTime(getTomorrowAt(9, 0))}
                className="block w-full text-left hover:text-gray-900"
              >
                Tomorrow
              </button>
              <button
                type="button"
                onClick={() => setStartTime(getTomorrowAt(10, 0))}
                className="block w-full text-left hover:text-gray-900"
              >
                Tomorrow, 10:00 AM
              </button>
              <button
                type="button"
                onClick={() => setStartTime(getTomorrowAt(11, 0))}
                className="block w-full text-left hover:text-gray-900"
              >
                Tomorrow, 11:00 AM
              </button>
              <button
                type="button"
                onClick={() => setStartTime(getTomorrowAt(15, 0))}
                className="block w-full text-left hover:text-gray-900"
              >
                Tomorrow, 3:00 PM
              </button>
            </div>

            <div className="flex items-center justify-end gap-4">
              <button
                type="button"
                onClick={() => setSendLaterOpen(false)}
                className="text-sm font-medium text-gray-700 hover:text-gray-900"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleScheduleSubmit}
                className="rounded-full border border-[#47A84A] px-5 py-1.5 text-sm font-medium text-[#47A84A] hover:bg-[#EBF7EE] disabled:opacity-50"
              >
                {submitting ? "Scheduling..." : "Done"}
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Compose Body */}
      <div className="mx-auto max-w-4xl px-8 py-6">
        {/* From Row */}
        <div className="flex items-center gap-4 py-2.5">
          <label className="w-20 shrink-0 text-sm text-gray-600">From</label>
          <select
            value={senderId}
            onChange={(e) => setSenderId(e.target.value)}
            className="rounded-lg bg-[#F4F5F6] px-3.5 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#47A84A]/25"
          >
            {senders.map((s) => (
              <option key={s.id} value={s.id}>
                {s.email}
              </option>
            ))}
          </select>
        </div>

        {/* To Row with Mint Pills + Upload List */}
        <div className="flex items-center justify-between gap-4 border-b border-gray-100 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <label className="w-20 shrink-0 text-sm text-gray-600">To</label>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              {visiblePills.map((email) => (
                <span
                  key={email}
                  onClick={() =>
                    setRecipients((prev) => prev.filter((r) => r !== email))
                  }
                  title="Click to remove"
                  className="cursor-pointer rounded-full border border-[#86EFAC] bg-[#F0FDF4] px-3 py-0.5 text-xs text-gray-800 hover:bg-rose-50 hover:border-rose-300"
                >
                  {email}
                </span>
              ))}
              {remainingCount > 0 && (
                <span
                  title={`${recipients.length} email addresses detected`}
                  className="rounded-full border border-[#86EFAC] bg-[#F0FDF4] px-2.5 py-0.5 text-xs font-medium text-gray-800"
                >
                  +{remainingCount}
                </span>
              )}
              <input
                type="text"
                value={recipientInput}
                onChange={(e) => setRecipientInput(e.target.value)}
                onKeyDown={handleRecipientKeyDown}
                placeholder={
                  recipients.length === 0 ? "recipient@example.com" : ""
                }
                className="min-w-[160px] flex-1 bg-transparent text-sm text-gray-800 placeholder:text-gray-400 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex shrink-0 items-center gap-1.5 text-sm font-medium text-[#47A84A] hover:underline"
          >
            <Upload className="h-4 w-4" />
            Upload List
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.txt,text/csv,text/plain"
            onChange={handleUploadList}
            className="hidden"
          />
        </div>

        {/* Detected Count Helper */}
        {recipients.length > 0 && (
          <div className="flex items-center justify-between pt-2 text-xs text-[#2D7A31]">
            <span>
              {recipients.length} email address
              {recipients.length === 1 ? "" : "es"} detected
            </span>
            <button
              type="button"
              onClick={() => setRecipients([])}
              className="text-gray-400 hover:text-gray-600"
            >
              Clear list
            </button>
          </div>
        )}

        {/* Subject Row */}
        <div className="flex items-center gap-4 border-b border-gray-100 py-3">
          <label className="w-20 shrink-0 text-sm text-gray-600">Subject</label>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject"
            className="w-full bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
          />
        </div>

        {/* Delay & Hourly Limit Row */}
        <div className="flex flex-wrap items-center gap-6 py-4">
          <div className="flex items-center gap-3">
            <label className="text-sm text-gray-800">
              Delay between 2 emails
            </label>
            <input
              type="number"
              min={2}
              value={delaySeconds}
              onChange={(e) => setDelaySeconds(e.target.value)}
              placeholder="00"
              className="h-9 w-16 rounded-lg border border-gray-200 px-2 text-center text-sm text-gray-700 placeholder:text-gray-400 focus:border-[#47A84A] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-3">
            <label className="text-sm text-gray-800">Hourly Limit</label>
            <input
              type="number"
              min={1}
              value={hourlyLimit}
              onChange={(e) => setHourlyLimit(e.target.value)}
              placeholder="00"
              className="h-9 w-16 rounded-lg border border-gray-200 px-2 text-center text-sm text-gray-700 placeholder:text-gray-400 focus:border-[#47A84A] focus:outline-none"
            />
          </div>
        </div>

        {/* Soft Gray Editor Container + Toolbar */}
        <div className="rounded-2xl bg-[#FAFAFB] p-5">
          {/* Formatting Toolbar */}
          <div className="mb-4 inline-flex flex-wrap items-center gap-3 rounded-full border border-gray-100 bg-white px-4 py-2 text-gray-500 shadow-2xs">
            <Undo2 className="h-4 w-4 cursor-pointer hover:text-gray-800" />
            <Redo2 className="h-4 w-4 cursor-pointer hover:text-gray-800" />
            <span className="h-4 w-px bg-gray-200" />
            <Bold className="h-4 w-4 cursor-pointer hover:text-gray-800" />
            <Italic className="h-4 w-4 cursor-pointer hover:text-gray-800" />
            <Underline className="h-4 w-4 cursor-pointer hover:text-gray-800" />
            <span className="h-4 w-px bg-gray-200" />
            <AlignLeft className="h-4 w-4 cursor-pointer hover:text-gray-800" />
            <ListOrdered className="h-4 w-4 cursor-pointer hover:text-gray-800" />
            <List className="h-4 w-4 cursor-pointer hover:text-gray-800" />
            <Quote className="h-4 w-4 cursor-pointer hover:text-gray-800" />
            <Strikethrough className="h-4 w-4 cursor-pointer hover:text-gray-800" />
          </div>

          <textarea
            rows={11}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Type Your Reply..."
            className="w-full resize-none bg-transparent text-sm leading-relaxed text-gray-800 placeholder:text-gray-400 focus:outline-none"
          />
        </div>

        {/* Attached files preview if user added any */}
        {uploadingImage && (
          <p className="mt-3 text-xs text-gray-500">Uploading image...</p>
        )}

        {attachments.length > 0 && (
          <div className="mt-5 flex flex-wrap gap-4">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="group relative w-52 overflow-hidden rounded-xl border border-gray-200 bg-gray-50"
              >
                <button
                type="button"
                onClick={() =>
                    setAttachments((prev) => prev.filter((item) => item.id !== att.id))
                }
                title="Remove image"
                className="absolute right-2 top-2 rounded-full bg-black/60 p-1 text-white opacity-0 transition group-hover:opacity-100"
                >
                <X className="h-3.5 w-3.5" />
                </button>

                <img
                src={`${API_BASE_URL}${att.url}`}
                alt={att.name}
                className="h-32 w-full object-cover"
                />
                <div className="px-3 py-2">
                <p className="truncate text-xs font-medium text-gray-800">{att.name}</p>
                <p className="text-[11px] text-gray-400">
                    {att.size >= 1024 * 1024
                    ? `${(att.size / (1024 * 1024)).toFixed(1)} MB`
                    : `${(att.size / 1024).toFixed(0)} KB`}
                </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}