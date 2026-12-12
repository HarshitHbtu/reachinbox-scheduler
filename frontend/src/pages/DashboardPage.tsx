import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Filter, RotateCw, Search } from "lucide-react";
import { toast } from "sonner";
import { api } from "../services/api";
import type { EmailRecord, SlackStatus, User } from "../types";
import { Sidebar } from "../components/Sidebar";
import { EmailList } from "../components/EmailList";

export function DashboardPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [slackStatus, setSlackStatus] = useState<SlackStatus>({ connected: false });

  const [activeTab, setActiveTab] = useState<"scheduled" | "sent">("scheduled");
  const [counts, setCounts] = useState({ scheduled: 0, sent: 0 });
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [searchSource, setSearchSource] = useState<"elasticsearch" | "postgres">("postgres");

  const [emails, setEmails] = useState<EmailRecord[]>([]);
  const [loadingEmails, setLoadingEmails] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchInput), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const slackParam = searchParams.get("slack");
    if (!slackParam) return;
    if (slackParam === "connected") {
      toast.success("Slack connected! Rate-limit alerts are now active.");
    } else {
      toast.error("Failed to connect Slack.");
    }
    searchParams.delete("slack");
    setSearchParams(searchParams, { replace: true });
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    async function init() {
      try {
        const [{ user: me }, slack] = await Promise.all([
          api.getMe(),
          api.getSlackStatus(),
        ]);
        setUser(me);
        setSlackStatus(slack);
      } catch {
        navigate("/login", { replace: true });
      } finally {
        setAuthLoading(false);
      }
    }
    init();
  }, [navigate]);

  const fetchDashboardData = useCallback(async () => {
    if (!user) return;
    setLoadingEmails(true);
    try {
      const [listData, countData] = await Promise.all([
        api.getEmails({ tab: activeTab, q: debouncedSearch, limit: 50 }),
        api.getEmailCounts(),
      ]);
      setEmails(listData.emails);
      setSearchSource(listData.source);
      setCounts(countData);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load emails");
    } finally {
      setLoadingEmails(false);
    }
  }, [user, activeTab, debouncedSearch]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const handleDisconnectSlack = async () => {
    try {
      await api.disconnectSlack();
      setSlackStatus({ connected: false });
      toast.success("Slack disconnected.");
    } catch {
      toast.error("Could not disconnect Slack.");
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
      navigate("/login", { replace: true });
    } catch {
      toast.error("Logout failed.");
    }
  };

  if (authLoading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white text-sm text-gray-400">
        Loading workspace...
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-white">
      <Sidebar
        user={user}
        activeTab={activeTab}
        counts={counts}
        slackStatus={slackStatus}
        onSelectTab={setActiveTab}
        onCompose={() => navigate("/compose")}
        onDisconnectSlack={handleDisconnectSlack}
        onLogout={handleLogout}
      />

      <main className="flex min-w-0 flex-1 flex-col px-6 py-4">
        {/* Top Search Bar + Filter & Refresh Icons */}
        <div className="mb-4 flex items-center gap-4">
          <div className="relative w-full max-w-xl">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search"
              className="w-full rounded-full bg-[#F4F5F6] py-2.5 pl-10 pr-4 text-sm text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#47A84A]/25"
            />
          </div>

          <button
            type="button"
            onClick={() =>
              toast.info(
                debouncedSearch
                  ? `Search powered by ${searchSource}`
                  : "Type in the Search bar to query Elasticsearch across subject, body & recipients."
              )
            }
            className="rounded-lg p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600"
            title="Search engine info"
          >
            <Filter className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={fetchDashboardData}
            className="rounded-lg p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600"
            title="Refresh"
          >
            <RotateCw className={`h-4 w-4 ${loadingEmails ? "animate-spin" : ""}`} />
          </button>

          {debouncedSearch.trim() && (
            <span className="rounded-full bg-[#EBF7EE] px-2.5 py-0.5 text-[11px] font-medium text-[#2D7A31]">
              via {searchSource}
            </span>
          )}
        </div>

        {/* Email Rows */}
        <EmailList
          tab={activeTab}
          emails={emails}
          loading={loadingEmails}
          searchQuery={debouncedSearch}
          onSelectEmail={(email) => navigate(`/emails/${email.id}`)}
        />
      </main>
    </div>
  );
}