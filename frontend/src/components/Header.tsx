import { ExternalLink, LogOut, Mail, MessageSquare, Unplug } from "lucide-react";
import { api } from "../services/api";
import type { SlackStatus, User } from "../types";
import { Button } from "./ui/Button";

interface HeaderProps {
  user: User;
  slackStatus: SlackStatus;
  onDisconnectSlack: () => Promise<void>;
  onLogout: () => Promise<void>;
}

export function Header({
  user,
  slackStatus,
  onDisconnectSlack,
  onLogout,
}: HeaderProps) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-3.5">
        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
            <Mail className="h-5 w-5" />
          </div>
          <div>
            <span className="text-base font-bold tracking-tight text-slate-900">
              ReachInbox
            </span>
            <p className="text-xs text-slate-500">Email Job Scheduler</p>
          </div>
        </div>

        {/* Right Controls: Bull Board, Slack OAuth, User Profile, Logout */}
        <div className="flex flex-wrap items-center gap-3">
          <a
            href={api.getBullBoardUrl()}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            Queue Dashboard
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          {slackStatus.connected ? (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800">
              <MessageSquare className="h-3.5 w-3.5 text-emerald-600" />
              <span className="font-medium">
                Slack: {slackStatus.channelName || slackStatus.teamName || "Connected"}
              </span>
              <button
                onClick={onDisconnectSlack}
                title="Disconnect Slack"
                className="ml-1 rounded p-0.5 text-emerald-700 hover:bg-emerald-200/70"
              >
                <Unplug className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <a href={api.getSlackConnectUrl()}>
              <Button variant="secondary" size="sm">
                <MessageSquare className="h-3.5 w-3.5" />
                Connect Slack
              </Button>
            </a>
          )}

          <div className="h-6 w-px bg-slate-200" />

          {/* User Avatar, Name & Email */}
          <div className="flex items-center gap-2.5">
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.name}
                referrerPolicy="no-referrer"
                className="h-8 w-8 rounded-full border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700">
                {user.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="hidden text-left sm:block">
              <p className="text-xs font-semibold text-slate-900">{user.name}</p>
              <p className="text-[11px] text-slate-500">{user.email}</p>
            </div>
          </div>

          <Button variant="ghost" size="sm" onClick={onLogout} title="Logout">
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Logout</span>
          </Button>
        </div>
      </div>
    </header>
  );
}