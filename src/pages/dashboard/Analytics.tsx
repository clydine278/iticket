import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { eachDayOfInterval, eachMonthOfInterval, format, startOfDay, startOfMonth, subDays, subMonths } from "date-fns";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import DashboardLayout from "@/layouts/DashboardLayout";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Wallet, Ticket, UserCheck, Receipt, Inbox, CheckCircle2, Trophy, BarChart3, Table2, CalendarPlus } from "lucide-react";

type Range = 7 | 30 | 90;
const naira = (n: number) => `₦${Math.round(n).toLocaleString()}`;
const short = (n: number) => (n >= 1e6 ? `₦${(n / 1e6).toFixed(1)}m` : n >= 1e3 ? `₦${Math.round(n / 1e3)}k` : `₦${n}`);

/** Single-series bar chart in the brand color, with hover tooltip and a table view. */
function TrendChart({ data, valueLabel, money }: { data: { label: string; value: number }[]; valueLabel: string; money?: boolean }) {
  const [table, setTable] = useState(false);
  const fmt = (v: number) => (money ? naira(v) : v.toLocaleString());
  return (
    <div>
      <div className="mb-2 flex justify-end">
        <button onClick={() => setTable((t) => !t)} className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground">
          {table ? <BarChart3 className="h-3.5 w-3.5" /> : <Table2 className="h-3.5 w-3.5" />} {table ? "Chart" : "Table"}
        </button>
      </div>
      {table ? (
        <div className="max-h-64 overflow-y-auto rounded-xl border border-border/60">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-muted/80 text-xs text-muted-foreground backdrop-blur"><tr><th className="px-3 py-2 text-left font-medium">Date</th><th className="px-3 py-2 text-right font-medium">{valueLabel}</th></tr></thead>
            <tbody>{data.map((d) => <tr key={d.label} className="border-t border-border/40"><td className="px-3 py-1.5">{d.label}</td><td className="px-3 py-1.5 text-right tabular-nums">{fmt(d.value)}</td></tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div className="h-64" role="img" aria-label={`${valueLabel} over time`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barCategoryGap={2}>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeOpacity={0.6} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} interval="preserveStartEnd" minTickGap={24} />
              <YAxis tickLine={false} axisLine={false} width={money ? 48 : 32} allowDecimals={false}
                tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickFormatter={(v) => (money ? short(v) : String(v))} />
              <Tooltip
                cursor={{ fill: "hsl(var(--muted))", opacity: 0.5 }}
                content={({ active, payload, label }) => active && payload?.length ? (
                  <div className="rounded-xl border border-border/60 bg-popover px-3 py-2 text-xs shadow-lg">
                    <p className="text-muted-foreground">{label}</p>
                    <p className="mt-0.5 font-semibold text-foreground">{fmt(Number(payload[0].value))} <span className="font-normal text-muted-foreground">{valueLabel.toLowerCase()}</span></p>
                  </div>
                ) : null}
              />
              <Bar dataKey="value" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

/** Ranked list with a thin bar per row: values in text tokens, bar carries magnitude. */
function RankList({ rows, money }: { rows: { label: string; value: number; sub?: string }[]; money?: boolean }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate font-medium">{r.label}</span>
            <span className="shrink-0 tabular-nums">{money ? naira(r.value) : r.value.toLocaleString()}{r.sub && <span className="ml-1 text-xs text-muted-foreground">{r.sub}</span>}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${(r.value / max) * 100}%` }} /></div>
        </div>
      ))}
    </div>
  );
}

const Stat = ({ icon: Icon, label, value, sub, tone }: { icon: typeof Wallet; label: string; value: string | number; sub?: string; tone: string }) => (
  <div className="rounded-2xl border border-border/60 bg-card p-4">
    <div className={cn("mb-3 flex h-9 w-9 items-center justify-center rounded-xl", tone)}><Icon className="h-[18px] w-[18px]" /></div>
    <p className="truncate font-display text-xl font-bold sm:text-2xl">{value}</p>
    <p className="text-xs text-muted-foreground">{label}{sub && <span className="ml-1">· {sub}</span>}</p>
  </div>
);

const Panel = ({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) => (
  <section className={cn("rounded-3xl border border-border/60 bg-card p-5", className)}>
    <h2 className="mb-4 font-display text-base font-bold">{title}</h2>
    {children}
  </section>
);

const Analytics = () => {
  const { user } = useAuth();
  const accountType: string = user?.user_metadata?.account_type || "personal";
  const isArtist = accountType === "artist";
  const [range, setRange] = useState<Range>(30);
  const [loading, setLoading] = useState(true);
  const [events, setEvents] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [challenges, setChallenges] = useState<any[]>([]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [ev, bk, ch] = await Promise.all([
        isArtist ? Promise.resolve({ data: [] as any[] }) : supabase.from("events").select("id, title, date").eq("organizer_id", user.id),
        supabase.from("bookings").select("*").eq(isArtist ? "artist_id" : "organizer_id", user.id),
        supabase.from("challenges").select("id, title, status, challenge_entries(id, status)").eq("creator_id", user.id),
      ]);
      const evts = ev.data || [];
      setEvents(evts);
      setBookings(bk.data || []);
      setChallenges(ch.data || []);
      if (evts.length) {
        const { data } = await supabase.from("orders").select("id, event_id, total_amount, quantity, used_at, created_at, ticket_types(name)")
          .in("event_id", evts.map((e) => e.id)).eq("status", "confirmed");
        setOrders(data || []);
      }
      setLoading(false);
    })();
  }, [user, isArtist]);

  const since = startOfDay(subDays(new Date(), range - 1));
  const inRange = orders.filter((o) => o.created_at && new Date(o.created_at) >= since);

  const daily = useMemo(() => {
    const days = eachDayOfInterval({ start: since, end: new Date() });
    const map = new Map(days.map((d) => [format(d, "yyyy-MM-dd"), 0]));
    inRange.forEach((o) => { const k = o.created_at.slice(0, 10); if (map.has(k)) map.set(k, map.get(k)! + Number(o.total_amount || 0)); });
    return days.map((d) => ({ label: format(d, "d MMM"), value: map.get(format(d, "yyyy-MM-dd")) || 0 }));
  }, [orders, range]);

  const byEvent = useMemo(() => events.map((e) => {
    const os = inRange.filter((o) => o.event_id === e.id);
    return { label: e.title, value: os.reduce((s, o) => s + Number(o.total_amount || 0), 0), sub: `${os.length} sold` };
  }).filter((r) => r.value > 0 || r.sub !== "0 sold").sort((a, b) => b.value - a.value).slice(0, 6), [events, orders, range]);

  const byType = useMemo(() => {
    const m: Record<string, number> = {};
    inRange.forEach((o) => { const n = o.ticket_types?.name || "Ticket"; m[n] = (m[n] || 0) + (o.quantity || 1); });
    return Object.entries(m).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  }, [orders, range]);

  const monthly = useMemo(() => {
    const months = eachMonthOfInterval({ start: startOfMonth(subMonths(new Date(), 5)), end: new Date() });
    return months.map((m) => ({
      label: format(m, "MMM"),
      value: bookings.filter((b) => b.created_at && format(new Date(b.created_at), "yyyy-MM") === format(m, "yyyy-MM")).length,
    }));
  }, [bookings]);

  if (loading) {
    return (
      <DashboardLayout>
        <div className="mx-auto max-w-6xl space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-muted/50" />)}</div>
          <div className="h-80 animate-pulse rounded-3xl bg-muted/50" />
        </div>
      </DashboardLayout>
    );
  }

  const revenue = inRange.reduce((s, o) => s + Number(o.total_amount || 0), 0);
  const tickets = inRange.reduce((s, o) => s + (o.quantity || 1), 0);
  const checkedIn = inRange.filter((o) => o.used_at).length;
  const avg = inRange.length ? revenue / inRange.length : 0;

  const paid = bookings.filter((b) => b.payment_status === "paid" || b.status === "paid");
  const accepted = bookings.filter((b) => b.status === "accepted" || b.status === "paid" || b.payment_status === "paid");
  const declined = bookings.filter((b) => b.status === "declined");
  const pending = bookings.filter((b) => b.status === "pending");
  const replied = accepted.length + declined.length;
  const entries = challenges.reduce((s, c) => s + (c.challenge_entries?.length || 0), 0);

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-6xl space-y-6 pb-12">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold sm:text-3xl">Analytics</h1>
            <p className="mt-1 text-sm text-muted-foreground">{isArtist ? "How your bookings and challenges are doing." : "Sales and check-ins across your events."}</p>
          </div>
          {!isArtist && (
            <div className="flex gap-1 rounded-xl bg-muted/50 p-1">
              {([7, 30, 90] as Range[]).map((r) => (
                <button key={r} onClick={() => setRange(r)} className={cn("rounded-lg px-3 py-1.5 text-xs font-medium transition-colors", range === r ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
                  {r} days
                </button>
              ))}
            </div>
          )}
        </div>

        {isArtist ? (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat icon={Wallet} label="Earned" value={naira(paid.reduce((s, b) => s + Number(b.offered_price || 0), 0))} tone="bg-emerald-500/10 text-emerald-500" />
              <Stat icon={Inbox} label="Requests" value={bookings.length} tone="bg-sky-500/10 text-sky-500" />
              <Stat icon={CheckCircle2} label="Accept rate" value={replied ? `${Math.round((accepted.length / replied) * 100)}%` : "—"} tone="bg-violet-500/10 text-violet-500" />
              <Stat icon={Trophy} label="Challenge entries" value={entries} tone="bg-amber-500/10 text-amber-500" />
            </div>
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
              <Panel title="Booking requests, last 6 months"><TrendChart data={monthly} valueLabel="Requests" /></Panel>
              <Panel title="Where requests stand">
                {bookings.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">No requests yet.</p> : (
                  <RankList rows={[
                    { label: "Paid", value: paid.length },
                    { label: "Accepted, awaiting payment", value: accepted.length - paid.length },
                    { label: "Waiting for your reply", value: pending.length },
                    { label: "Declined", value: declined.length },
                  ]} />
                )}
              </Panel>
            </div>
          </>
        ) : events.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border/60 px-6 py-14 text-center">
            <BarChart3 className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
            <p className="font-medium">No data yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Create an event and your sales will show up here.</p>
            <Button asChild className="mt-4 gap-2 rounded-full"><Link to="/dashboard/create-event"><CalendarPlus className="h-4 w-4" /> Create event</Link></Button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat icon={Wallet} label="Revenue" value={naira(revenue)} tone="bg-emerald-500/10 text-emerald-500" />
              <Stat icon={Ticket} label="Tickets sold" value={tickets.toLocaleString()} tone="bg-violet-500/10 text-violet-500" />
              <Stat icon={UserCheck} label="Checked in" value={inRange.length ? `${Math.round((checkedIn / inRange.length) * 100)}%` : "—"} sub={`${checkedIn} guests`} tone="bg-sky-500/10 text-sky-500" />
              <Stat icon={Receipt} label="Average ticket" value={naira(avg)} tone="bg-primary/10 text-primary" />
            </div>
            <Panel title={`Revenue per day, last ${range} days`}><TrendChart data={daily} valueLabel="Revenue" money /></Panel>
            <div className="grid gap-6 lg:grid-cols-2">
              <Panel title="Top events">
                {byEvent.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No sales in this period.</p> : <RankList rows={byEvent} money />}
              </Panel>
              <Panel title="Ticket types sold">
                {byType.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No sales in this period.</p> : <RankList rows={byType} />}
              </Panel>
            </div>
          </>
        )}

        {challenges.length > 0 && (
          <Panel title="Challenges">
            <RankList rows={challenges.map((c) => ({ label: c.title, value: c.challenge_entries?.length || 0, sub: "entries" })).sort((a, b) => b.value - a.value).slice(0, 6)} />
          </Panel>
        )}
      </div>
    </DashboardLayout>
  );
};

export default Analytics;
