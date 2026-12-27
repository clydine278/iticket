import { useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  DollarSign, Search, Download, Ticket, Mic2, Trophy, Sparkles, ArrowDownLeft, AlertTriangle, ChevronLeft, ChevronRight,
} from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import type { AdminProfile } from "@/pages/admin/AdminDashboard";

interface Props {
  transactions: any[];
  profiles: AdminProfile[];
}

const TYPE_META: Record<string, { label: string; icon: typeof Ticket; tone: string }> = {
  ticket_purchase: { label: "Tickets", icon: Ticket, tone: "bg-primary/10 text-primary" },
  booking_payment: { label: "Booking", icon: Mic2, tone: "bg-sky-500/10 text-sky-600" },
  challenge_entry: { label: "Challenge", icon: Trophy, tone: "bg-emerald-500/10 text-emerald-600" },
  artist_fee: { label: "Entertainer fee", icon: Sparkles, tone: "bg-violet-500/10 text-violet-600" },
};
const metaFor = (t: string) => TYPE_META[t] || { label: t?.replace(/_/g, " ") || "Other", icon: ArrowDownLeft, tone: "bg-muted text-muted-foreground" };

const STATUS_TONE: Record<string, string> = {
  completed: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  success: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  paid: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  pending: "bg-amber-500/15 text-amber-600",
  amount_mismatch: "bg-destructive/10 text-destructive",
  needs_refund: "bg-destructive/10 text-destructive",
  failed: "bg-destructive/10 text-destructive",
};

const naira = (n: number) => `₦${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const PAGE = 15;

export function AdminTransactionList({ transactions, profiles }: Props) {
  const [search, setSearch] = useState("");
  const [type, setType] = useState("all");
  const [page, setPage] = useState(0);
  const [problems, setProblems] = useState<any[]>([]);

  // Payments that need attention (paid the wrong amount, or sold out after paying).
  useEffect(() => {
    supabase
      .from("payment_intents" as any)
      .select("*")
      .in("status", ["amount_mismatch", "needs_refund"])
      .order("created_at", { ascending: false })
      .then(({ data }) => setProblems((data as any[]) || []));
  }, []);

  const profileById = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);

  // The ledger records booking payments twice (payer and entertainer). Count revenue once, from the payer side.
  const isPayerRow = (t: any) => {
    if (t.type !== "booking_payment") return true;
    return !String(t.description || "").startsWith("Booking paid");
  };

  const completed = transactions.filter((t) => ["completed", "success", "paid"].includes(t.status));
  const revenueRows = completed.filter(isPayerRow);
  const totals = {
    all: revenueRows.reduce((s, t) => s + Number(t.amount || 0), 0),
    ticket_purchase: revenueRows.filter((t) => t.type === "ticket_purchase").reduce((s, t) => s + Number(t.amount || 0), 0),
    booking_payment: revenueRows.filter((t) => t.type === "booking_payment").reduce((s, t) => s + Number(t.amount || 0), 0),
    other: revenueRows.filter((t) => !["ticket_purchase", "booking_payment"].includes(t.type)).reduce((s, t) => s + Number(t.amount || 0), 0),
  };
  const last30 = revenueRows
    .filter((t) => new Date(t.created_at) > new Date(Date.now() - 30 * 864e5))
    .reduce((s, t) => s + Number(t.amount || 0), 0);

  const types = useMemo(() => Array.from(new Set(transactions.map((t) => t.type))).filter(Boolean), [transactions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (type !== "all" && t.type !== type) return false;
      if (!q) return true;
      const p = profileById.get(t.user_id);
      return [t.description, t.type, p?.full_name, p?.email, t.id].some((v) => String(v || "").toLowerCase().includes(q));
    });
  }, [transactions, type, search, profileById]);

  useEffect(() => setPage(0), [search, type]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const rows = filtered.slice(page * PAGE, page * PAGE + PAGE);

  const exportCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const header = ["Date", "Customer", "Email", "Type", "Description", "Amount", "Status", "ID"];
    const lines = filtered.map((t) => {
      const p = profileById.get(t.user_id);
      return [format(new Date(t.created_at), "yyyy-MM-dd HH:mm"), p?.full_name, p?.email, t.type, t.description, t.amount, t.status, t.id]
        .map(esc).join(",");
    });
    const blob = new Blob([[header.join(","), ...lines].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `iticket-transactions-${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const summary = [
    { label: "Total revenue", value: naira(totals.all), sub: `${revenueRows.length} payments` },
    { label: "Last 30 days", value: naira(last30), sub: "All payment types" },
    { label: "Ticket sales", value: naira(totals.ticket_purchase), sub: "Paid tickets" },
    { label: "Bookings & fees", value: naira(totals.booking_payment + totals.other), sub: "Bookings, challenges, fees" },
  ];

  return (
    <div className="space-y-5">
      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {summary.map((s) => (
          <div key={s.label} className="rounded-2xl border border-border/50 bg-background p-4">
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className="mt-1 truncate font-display text-lg font-bold sm:text-2xl">{s.value}</p>
            <p className="text-[11px] text-muted-foreground">{s.sub}</p>
          </div>
        ))}
      </div>

      {problems.length > 0 && (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-destructive">
            <AlertTriangle className="h-4 w-4" /> {problems.length} payment{problems.length > 1 ? "s" : ""} need attention
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            The customer paid, but no tickets were issued (wrong amount, or tickets sold out). Refund them from your Paystack dashboard.
          </p>
          <div className="mt-3 space-y-1.5">
            {problems.slice(0, 5).map((p) => {
              const u = profileById.get(p.user_id);
              return (
                <div key={p.reference} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-background px-3 py-2 text-xs">
                  <span className="font-mono">{p.reference}</span>
                  <span className="text-muted-foreground">{u?.full_name || u?.email || "Unknown"}</span>
                  <span>Paid {naira(p.paid_amount)} · expected {naira(p.amount)}</span>
                  <span className={cn("rounded-full px-2 py-0.5 font-medium", STATUS_TONE[p.status])}>{p.status.replace(/_/g, " ")}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex gap-1 overflow-x-auto rounded-xl bg-muted/50 p-1">
          {["all", ...types].map((t) => (
            <button
              key={t}
              onClick={() => setType(t)}
              className={cn(
                "shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                type === t ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t === "all" ? "All" : metaFor(t).label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <div className="relative flex-1 md:w-64">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, email, description…" className="h-9 pl-9" />
          </div>
          <Button variant="outline" size="sm" className="h-9 gap-1.5" onClick={exportCsv} disabled={filtered.length === 0}>
            <Download className="h-4 w-4" /> <span className="hidden sm:inline">Export</span>
          </Button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border/60 py-16 text-center">
          <DollarSign className="mx-auto mb-3 h-10 w-10 text-muted-foreground/30" />
          <p className="text-sm font-medium text-muted-foreground">{transactions.length === 0 ? "No transactions yet" : "No transactions match your search"}</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border/50 bg-background">
          {/* Desktop table */}
          <table className="hidden w-full text-sm md:table">
            <thead>
              <tr className="border-b border-border/50 bg-muted/40 text-left text-xs text-muted-foreground">
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Description</th>
                <th className="px-4 py-3 text-right font-medium">Amount</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {rows.map((t) => {
                const p = profileById.get(t.user_id);
                const m = metaFor(t.type);
                return (
                  <tr key={t.id} className="transition-colors hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <p className="max-w-[180px] truncate font-medium">{p?.full_name || "Unknown user"}</p>
                      <p className="max-w-[180px] truncate text-[11px] text-muted-foreground">{p?.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium", m.tone)}>
                        <m.icon className="h-3 w-3" /> {m.label}
                      </span>
                    </td>
                    <td className="max-w-[260px] truncate px-4 py-3 text-muted-foreground">{t.description || "—"}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{naira(t.amount)}</td>
                    <td className="px-4 py-3">
                      <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium capitalize", STATUS_TONE[t.status] || "bg-muted text-muted-foreground")}>
                        {t.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">{format(new Date(t.created_at), "MMM d, yyyy · h:mm a")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Mobile list */}
          <div className="divide-y divide-border/40 md:hidden">
            {rows.map((t) => {
              const p = profileById.get(t.user_id);
              const m = metaFor(t.type);
              return (
                <div key={t.id} className="flex items-center gap-3 p-3">
                  <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", m.tone)}>
                    <m.icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{p?.full_name || p?.email || "Unknown user"}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{t.description || m.label}</p>
                    <p className="text-[10px] text-muted-foreground">{format(new Date(t.created_at), "MMM d · h:mm a")}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold tabular-nums">{naira(t.amount)}</p>
                    <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-medium capitalize", STATUS_TONE[t.status] || "bg-muted text-muted-foreground")}>{t.status}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between border-t border-border/50 px-4 py-2.5 text-xs text-muted-foreground">
            <span>
              {page * PAGE + 1}–{Math.min(filtered.length, page * PAGE + PAGE)} of {filtered.length}
            </span>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon" className="h-7 w-7" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="px-1">Page {page + 1} of {pages}</span>
              <Button variant="ghost" size="icon" className="h-7 w-7" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
