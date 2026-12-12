import { useState } from "react";
import {
  ChevronDown,
  Clock,
  ExternalLink,
  LogOut,
  MessageSquare,
  Send,
  Unplug,
} from "lucide-react";
import { api } from "../services/api";
import type { SlackStatus, User } from "../types";

interface SidebarProps {
  user: User;
  activeTab: "scheduled" | "sent";
  counts: { scheduled: number; sent: number };
  slackStatus: SlackStatus;
  onSelectTab: (tab: "scheduled" | "sent") => void;
  onCompose: () => void;
  onDisconnectSlack: () => Promise<void>;
  onLogout: () => Promise<void>;
}

export function Sidebar({
  user,
  activeTab,
  counts,
  slackStatus,
  onSelectTab,
  onCompose,
  onDisconnectSlack,
  onLogout,
}: SidebarProps) {
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-gray-100 bg-white px-4 py-5">
      {/* ONB Logo */}
      <div className="mb-5 px-1">
        <span className="font-mono text-2xl font-black tracking-tighter text-black select-none">
          ONB
        </span>
      </div>

      {/* User Profile Card + Dropdown */}
      <div className="relative mb-4">
        <button
          type="button"
          onClick={() => setProfileMenuOpen((prev) => !prev)}
          className="flex w-full items-center justify-between gap-2.5 rounded-2xl bg-[#F5F6F7] px-3 py-2.5 text-left transition hover:bg-[#ECEEF0]"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.name}
                referrerPolicy="no-referrer"
                className="h-9 w-9 shrink-0 rounded-full object-cover"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#47A84A] text-xs font-semibold text-white">
                {user.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold text-gray-900">
                {user.name}
              </p>
              <p className="truncate text-[11px] text-gray-500">{user.email}</p>
            </div>
          </div>
          <ChevronDown className="h-4 w-4 shrink-0 text-gray-400" />
        </button>

        {profileMenuOpen && (
          <div className="absolute left-0 right-0 top-full z-20 mt-1.5 rounded-xl border border-gray-200 bg-white p-1.5 shadow-lg">
            <button
              type="button"
              onClick={onLogout}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
          </div>
        )}
      </div>

      {/* Compose Button */}
      <button
        type="button"
        onClick={onCompose}
        className="mb-6 w-full rounded-full border border-[#47A84A] bg-white py-2 text-sm font-medium text-[#47A84A] transition hover:bg-[#EBF7EE]"
      >
        Compose
      </button>

      {/* CORE Navigation */}
      <div className="mb-6">
        <p className="mb-2 px-3 text-[11px] font-medium uppercase tracking-wider text-gray-400">
          Core
        </p>
        <nav className="space-y-1">
          <button
            type="button"
            onClick={() => onSelectTab("scheduled")}
            className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm transition ${
              activeTab === "scheduled"
                ? "bg-[#EBF7EE] font-semibold text-gray-900"
                : "text-gray-600 hover:bg-gray-50"
            }`}
          >
            <span className="flex items-center gap-3">
              <Clock className="h-4 w-4 text-gray-700" />
              Scheduled
            </span>
            <span className="text-xs font-medium text-gray-500">
              {counts.scheduled}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab("sent")}
            className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm transition ${
              activeTab === "sent"
                ? "bg-[#EBF7EE] font-semibold text-gray-900"
                : "text-gray-600 hover:bg-gray-50"
            }`}
          >
            <span className="flex items-center gap-3">
              <Send className="h-4 w-4 text-gray-700" />
              Sent
            </span>
            <span className="text-xs font-medium text-gray-500">
              {counts.sent}
            </span>
          </button>
        </nav>
      </div>

      {/* INTEGRATIONS (Slack OAuth + Live BullMQ Board) */}
      <div className="mt-auto border-t border-gray-100 pt-4">
        <p className="mb-2 px-3 text-[11px] font-medium uppercase tracking-wider text-gray-400">
          Integrations
        </p>

        <div className="space-y-1.5">
          {slackStatus.connected ? (
            <div className="flex items-center justify-between rounded-xl bg-[#EBF7EE] px-3 py-2 text-xs text-[#2D7A31]">
              <span className="flex min-w-0 items-center gap-2 font-medium">
                <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {slackStatus.channelName || "Slack Connected"}
                </span>
              </span>
              <button
                type="button"
                onClick={onDisconnectSlack}
                title="Disconnect Slack"
                className="rounded p-1 hover:bg-[#D5EEDB]"
              >
                <Unplug className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <a
              href={api.getSlackConnectUrl()}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-gray-600 transition hover:bg-gray-50 hover:text-gray-900"
            >
              <MessageSquare className="h-3.5 w-3.5 text-gray-500" />
              Connect Slack
            </a>
          )}

          <a
            href={api.getBullBoardUrl()}
            target="_blank"
            rel="noreferrer"
            className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-gray-600 transition hover:bg-gray-50 hover:text-gray-900"
          >
            <span>BullMQ Queue</span>
            <ExternalLink className="h-3.5 w-3.5 text-gray-400" />
          </a>
        </div>
      </div>
    </aside>
  );
}