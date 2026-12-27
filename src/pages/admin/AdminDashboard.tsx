import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import DashboardLayout from "@/layouts/DashboardLayout";
import { toast } from "sonner";
import { AdminStatsGrid } from "@/components/admin/AdminStatsGrid";
import { AdminUserTable } from "@/components/admin/AdminUserTable";
import { AdminEventList } from "@/components/admin/AdminEventList";
import { AdminTransactionList } from "@/components/admin/AdminTransactionList";
import { AdminPartnerList } from "@/components/admin/AdminPartnerList";
import { AdminArtistFeeSettings } from "@/components/admin/AdminArtistFeeSettings";
import { AdminChallengeApprovals } from "@/components/admin/AdminChallengeApprovals";
import { AdminAllSubmissions } from "@/components/admin/AdminAllSubmissions";
import { AdminChallengeList } from "@/components/admin/AdminChallengeList";
import { Shield, BarChart3, Users, CalendarPlus, DollarSign, Handshake, Sparkles, Activity, CheckCircle2, Trophy } from "lucide-react";

export interface AdminProfile {
  id: string;
  full_name: string | null;
  username: string | null;
  email: string | null;
  phone: string | null;
  account_type: string;
  city: string | null;
  country: string | null;
  status: string | null;
  created_at: string;
}

const tabs = [
  { id: "overview" as const, label: "Overview", icon: BarChart3 },
  { id: "users" as const, label: "Users", icon: Users },
  { id: "events" as const, label: "Events", icon: CalendarPlus },
  { id: "challenges" as const, label: "Challenges", icon: Trophy },
  { id: "transactions" as const, label: "Transactions", icon: DollarSign },
  { id: "partners" as const, label: "Partners", icon: Handshake },
  { id: "artist-fees" as const, label: "Fees & Settings", icon: Sparkles },
  { id: "approvals" as const, label: "Approvals", icon: CheckCircle2 },
  { id: "submissions" as const, label: "Submissions", icon: Trophy },
  { id: "audit-logs" as const, label: "Audit Logs", icon: Activity },
];

type TabId = typeof tabs[number]["id"];

const AdminDashboard = () => {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  
  const [profiles, setProfiles] = useState<AdminProfile[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]); // <-- Added Transactions State
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  
  const [isAdmin, setIsAdmin] = useState(false);
  const [checkingAdmin, setCheckingAdmin] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>("overview");

  useEffect(() => {
    if (!loading && !user) {
      navigate("/login", { replace: true });
      return;
    }
    if (user) checkAdminRole();
  }, [user, loading]);

  const checkAdminRole = async () => {
    try {
      const { data, error } = await supabase.rpc("has_role", {
        _user_id: user!.id,
        _role: "admin",
      });
      
      if (error) {
        toast.error(`DB Error: ${error.message}`, { duration: 10000 });
        setCheckingAdmin(false);
        return; 
      }
      
      if (data) {
        setIsAdmin(true);
        fetchData();
      } else {
        toast.error("Database returned false. You don't have the role.");
      }
    } catch (error: any) {
      console.error("Code Execution Error:", error);
      toast.error(`Catch Error: ${error.message}`, { duration: 10000 });
    } finally {
      setCheckingAdmin(false);
    }
  };

  const fetchData = async () => {
    const [profilesRes, eventsRes, ordersRes, txRes] = await Promise.all([
      supabase.from("profiles").select("*").order("created_at", { ascending: false }),
      supabase.from("events").select("*, ticket_types(id, name, price, quantity, sold)").order("created_at", { ascending: false }),
      supabase.from("orders").select("*").order("created_at", { ascending: false }),
      supabase.from("transactions").select("*").order("created_at", { ascending: false }),
    ]);
    if (profilesRes.data) setProfiles(profilesRes.data as any);
    if (eventsRes.data) setEvents(eventsRes.data);
    if (ordersRes.data) setOrders(ordersRes.data);
    if (txRes.data) setTransactions(txRes.data as any[]);

    // Audit log table is optional; ignore if it does not exist.
    const logsRes = await supabase.from("admin_audit_logs" as any).select("*").order("created_at", { ascending: false }).limit(50);
    setAuditLogs(logsRes.error ? [] : ((logsRes.data as any[]) || []));
  };

  if (loading || checkingAdmin) {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-4">
          <div className="relative w-12 h-12">
            <div className="absolute inset-0 rounded-full border-t-2 border-primary animate-spin"></div>
            <div className="absolute inset-2 rounded-full border-r-2 border-accent animate-spin-reverse"></div>
          </div>
          <p className="text-sm font-medium text-muted-foreground animate-pulse">Authenticating Command Center...</p>
        </div>
      </DashboardLayout>
    );
  }

  if (!isAdmin) return null;

  // Revenue from the payments ledger. Booking payments are recorded for both
  // the payer and the entertainer, so only the payer's row is counted.
  const totalRevenue = transactions
    .filter((tx) => ["completed", "success", "paid"].includes(tx.status))
    .filter((tx) => !(tx.type === "booking_payment" && String(tx.description || "").startsWith("Booking paid")))
    .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);

  const counts: Partial<Record<TabId, number>> = {
    users: profiles.length,
    events: events.length,
    transactions: transactions.length,
  };
  const activeMeta = tabs.find((t) => t.id === activeTab)!;

  const NavButton = ({ tab, mobile }: { tab: typeof tabs[number]; mobile?: boolean }) => {
    const active = activeTab === tab.id;
    return (
      <button
        onClick={() => setActiveTab(tab.id)}
        className={
          mobile
            ? `flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium transition-colors ${
                active ? "bg-primary text-primary-foreground shadow-sm" : "bg-muted/60 text-muted-foreground hover:text-foreground"
              }`
            : `flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              }`
        }
      >
        <tab.icon className="h-4 w-4 shrink-0" />
        <span className="flex-1 text-left">{tab.label}</span>
        {!mobile && counts[tab.id] !== undefined && (
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${active ? "bg-primary/15" : "bg-muted"}`}>
            {counts[tab.id]}
          </span>
        )}
      </button>
    );
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-[1400px] space-y-6 pb-12">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-orange-600 shadow-lg shadow-primary/20">
              <Shield className="h-5 w-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold tracking-tight sm:text-2xl">Admin Panel</h1>
              <p className="text-xs text-muted-foreground sm:text-sm">Manage users, events, payments and content</p>
            </div>
          </div>
          <button
            onClick={() => { fetchData(); toast.success("Data refreshed"); }}
            className="flex items-center gap-2 self-start rounded-xl border border-border/60 px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground sm:self-auto"
          >
            <Activity className="h-3.5 w-3.5" /> Refresh data
          </button>
        </div>

        {/* Mobile tabs */}
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:hidden">
          {tabs.map((tab) => <NavButton key={tab.id} tab={tab} mobile />)}
        </div>

        <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
          {/* Desktop side nav */}
          <aside className="hidden lg:block">
            <nav className="sticky top-20 space-y-1 rounded-2xl border border-border/50 bg-background p-2">
              {tabs.map((tab) => <NavButton key={tab.id} tab={tab} />)}
            </nav>
          </aside>

          <section className="min-w-0 space-y-4">
            <div className="flex items-center gap-2">
              <activeMeta.icon className="h-5 w-5 text-primary" />
              <h2 className="font-display text-lg font-semibold">{activeMeta.label}</h2>
            </div>

            <div key={activeTab} className="animate-in fade-in slide-in-from-bottom-2 duration-300">
              {activeTab === "overview" && (
                <div className="space-y-6">
                  <AdminStatsGrid profiles={profiles} events={events} orders={orders} totalRevenue={totalRevenue} />
                  <div className="grid gap-6 xl:grid-cols-2">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold">Recent signups</h3>
                        <button onClick={() => setActiveTab("users")} className="text-xs font-medium text-primary hover:underline">View all</button>
                      </div>
                      <div className="overflow-hidden rounded-2xl border border-border/50 bg-background">
                        <AdminUserTable profiles={profiles.slice(0, 5)} compact onRefresh={fetchData} />
                      </div>
                    </div>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold">Recent payments</h3>
                        <button onClick={() => setActiveTab("transactions")} className="text-xs font-medium text-primary hover:underline">View all</button>
                      </div>
                      <div className="divide-y divide-border/40 overflow-hidden rounded-2xl border border-border/50 bg-background">
                        {transactions.slice(0, 6).map((t) => {
                          const p = profiles.find((x) => x.id === t.user_id);
                          return (
                            <div key={t.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                              <div className="min-w-0">
                                <p className="truncate font-medium">{p?.full_name || p?.email || "Unknown user"}</p>
                                <p className="truncate text-xs text-muted-foreground">{t.description || t.type}</p>
                              </div>
                              <div className="shrink-0 text-right">
                                <p className="font-semibold tabular-nums">₦{Number(t.amount || 0).toLocaleString()}</p>
                                <p className="text-[10px] text-muted-foreground">{new Date(t.created_at).toLocaleDateString()}</p>
                              </div>
                            </div>
                          );
                        })}
                        {transactions.length === 0 && <p className="px-4 py-10 text-center text-sm text-muted-foreground">No payments yet</p>}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "users" && <AdminUserTable profiles={profiles} onRefresh={fetchData} />}
              {activeTab === "events" && <AdminEventList events={events} orders={orders} profiles={profiles} onRefresh={fetchData} />}
              {activeTab === "challenges" && <AdminChallengeList onRefresh={fetchData} />}
              {activeTab === "transactions" && <AdminTransactionList transactions={transactions} profiles={profiles} />}
              {activeTab === "partners" && <AdminPartnerList />}
              {activeTab === "artist-fees" && <AdminArtistFeeSettings />}
              {activeTab === "approvals" && <AdminChallengeApprovals />}
              {activeTab === "submissions" && <AdminAllSubmissions profiles={profiles} />}

              {activeTab === "audit-logs" && (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">Sensitive actions performed by administrators.</p>
                  {auditLogs.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-border/60 py-12 text-center text-sm text-muted-foreground">
                      <Activity className="mx-auto mb-3 h-8 w-8 opacity-20" />
                      No administrative activity logged yet.
                    </div>
                  ) : (
                    auditLogs.map((log) => (
                      <div key={log.id} className="flex items-start gap-4 rounded-2xl border border-border/50 bg-background p-4">
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                          <Activity className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold">{String(log.action_type || "action").replace(/_/g, " ")}</p>
                            <span className="whitespace-nowrap text-xs text-muted-foreground">{new Date(log.created_at).toLocaleString()}</span>
                          </div>
                          {log.description && <p className="mt-1 text-sm text-muted-foreground">{log.description}</p>}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default AdminDashboard;