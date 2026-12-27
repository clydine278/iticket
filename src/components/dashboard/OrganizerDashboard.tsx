import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { differenceInCalendarDays, format, formatDistanceToNow } from "date-fns";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import EventBanner from "@/components/EventBanner";
import { cn } from "@/lib/utils";
import {
  CalendarPlus, Ticket, Wallet, Radio, ArrowRight, MapPin, CalendarDays, ScanLine, Mic2, BarChart3, Plus,
  Receipt, CreditCard, Clock,
} from "lucide-react";

const OrganizerDashboard = () => {
  const { user } = useAuth();
  const [events, setEvents] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [ev, bk] = await Promise.all([
        supabase.from("events").select("*, ticket_types(id, name, price, quantity, sold)").eq("organizer_id", user.id).order("date", { ascending: true }),
        supabase.from("bookings").select("*").eq("organizer_id", user.id).order("created_at", { ascending: false }),
      ]);
      const evts = ev.data || [];
      setEvents(evts);
      setBookings(bk.data || []);
      if (evts.length) {
        const { data } = await supabase.from("orders").select("id, event_id, total_amount, quantity, status, created_at, ticket_types(name)")
          .in("event_id", evts.map((e) => e.id)).eq("status", "confirmed").order("created_at", { ascending: false });
        setOrders(data || []);
      }
      setLoading(false);
    })();
  }, [user]);

  const now = new Date();
  const endOf = (e: any) => new Date(e.end_date || e.date);
  const sold = (e: any) => (e.ticket_types || []).reduce((s: number, t: any) => s + (t.sold || 0), 0);
  const cap = (e: any) => (e.ticket_types || []).reduce((s: number, t: any) => s + (t.quantity || 0), 0) || e.capacity || 0;
  const revenueOf = (id: string) => orders.filter((o) => o.event_id === id).reduce((s, o) => s + Number(o.total_amount || 0), 0);

  const upcoming = useMemo(() => events.filter((e) => endOf(e) >= now && e.status === "published"), [events]);
  const next = upcoming[0];
  const revenue = orders.reduce((s, o) => s + Number(o.total_amount || 0), 0);
  const ticketsSold = orders.reduce((s, o) => s + (o.quantity || 1), 0);
  const toPay = bookings.filter((b) => b.status === "accepted" && b.payment_status !== "paid");
  const titleOf = (id: string) => events.find((e) => e.id === id)?.title || "Event";

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-muted/50" />)}</div>
        <div className="h-56 animate-pulse rounded-3xl bg-muted/50" />
      </div>
    );
  }

  const stats = [
    { label: "Revenue", value: `₦${revenue.toLocaleString()}`, icon: Wallet, tone: "bg-emerald-500/10 text-emerald-500" },
    { label: "Tickets sold", value: ticketsSold.toLocaleString(), icon: Ticket, tone: "bg-violet-500/10 text-violet-500" },
    { label: "Live events", value: upcoming.length, icon: Radio, tone: "bg-primary/10 text-primary" },
    { label: "Events", value: events.length, icon: CalendarDays, tone: "bg-sky-500/10 text-sky-500" },
  ];

  const actions = [
    { to: "/dashboard/create-event", label: "Create event", icon: Plus, tone: "bg-primary text-primary-foreground" },
    { to: "/verify-ticket", label: "Scan tickets", icon: ScanLine, tone: "bg-emerald-500/10 text-emerald-500" },
    { to: "/dashboard/hire-artist", label: "Hire entertainer", icon: Mic2, tone: "bg-violet-500/10 text-violet-500" },
    { to: "/dashboard/analytics", label: "Analytics", icon: BarChart3, tone: "bg-sky-500/10 text-sky-500" },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s, i) => (
          <motion.div key={s.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-2xl border border-border/60 bg-card p-4">
            <div className={cn("mb-3 flex h-9 w-9 items-center justify-center rounded-xl", s.tone)}><s.icon className="h-[18px] w-[18px]" /></div>
            <p className="truncate font-display text-xl font-bold sm:text-2xl">{s.value}</p>
            <p className="text-xs text-muted-foreground">{s.label}</p>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {actions.map((a) => (
          <Link key={a.to} to={a.to} className="group flex items-center gap-3 rounded-2xl border border-border/60 bg-card p-3 transition-colors hover:border-primary/30">
            <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", a.tone)}><a.icon className="h-5 w-5" /></div>
            <span className="text-sm font-medium">{a.label}</span>
          </Link>
        ))}
      </div>

      {/* Next event */}
      {next ? (() => {
        const s = sold(next), c = cap(next), pct = c ? Math.round((s / c) * 100) : 0;
        const d = differenceInCalendarDays(new Date(next.date), now);
        return (
          <section className="overflow-hidden rounded-3xl border border-border/60 bg-card">
            <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
              <div className="relative">
                <EventBanner src={next.banner_url} alt={next.title} className="aspect-[16/9] h-full w-full md:aspect-auto" />
                <span className="absolute left-3 top-3 rounded-full bg-background/85 px-3 py-1 text-xs font-semibold backdrop-blur">
                  {new Date(next.date) <= now ? "Happening now" : d === 0 ? "Today" : d === 1 ? "Tomorrow" : `In ${d} days`}
                </span>
              </div>
              <div className="flex flex-col p-5 sm:p-6">
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">Next event</p>
                <h2 className="mt-1 font-display text-xl font-bold sm:text-2xl">{next.title}</h2>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  <span className="flex items-center gap-1.5"><CalendarDays className="h-4 w-4" />{format(new Date(next.date), "EEE d MMM, h:mm a")}</span>
                  {next.venue && <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4" />{next.venue}</span>}
                </div>
                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-muted/40 p-3"><p className="font-display text-lg font-bold">{s.toLocaleString()}<span className="text-sm font-normal text-muted-foreground">/{c.toLocaleString()}</span></p><p className="text-[11px] text-muted-foreground">Tickets sold</p></div>
                  <div className="rounded-2xl bg-muted/40 p-3"><p className="font-display text-lg font-bold">₦{revenueOf(next.id).toLocaleString()}</p><p className="text-[11px] text-muted-foreground">Revenue</p></div>
                </div>
                <div className="mt-4">
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8 }} className="h-full rounded-full bg-gradient-to-r from-primary to-orange-400" />
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">{pct}% sold</p>
                </div>
                <div className="mt-auto flex gap-2 pt-5">
                  <Button asChild size="sm" className="gap-1.5 rounded-xl"><Link to="/verify-ticket"><ScanLine className="h-3.5 w-3.5" /> Check in guests</Link></Button>
                  <Button asChild size="sm" variant="outline" className="rounded-xl"><Link to={`/dashboard/edit-event/${next.id}`}>Edit</Link></Button>
                </div>
              </div>
            </div>
          </section>
        );
      })() : (
        <Link to="/dashboard/create-event" className="group relative block overflow-hidden rounded-3xl border border-border/60 bg-card p-6 sm:p-8">
          <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-primary/20 blur-3xl" />
          <div className="relative flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/30"><CalendarPlus className="h-7 w-7" /></div>
            <div className="flex-1">
              <p className="font-display text-lg font-bold">{events.length ? "No upcoming events" : "Create your first event"}</p>
              <p className="text-sm text-muted-foreground">Set up tickets in a few minutes and start selling.</p>
            </div>
            <ArrowRight className="h-5 w-5 text-muted-foreground transition-transform group-hover:translate-x-1" />
          </div>
        </Link>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recent sales */}
        <section className="rounded-3xl border border-border/60 bg-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-base font-bold"><Receipt className="h-4 w-4 text-primary" /> Recent sales</h2>
            <Link to="/dashboard/analytics" className="text-xs font-medium text-primary hover:underline">Analytics</Link>
          </div>
          {orders.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Sales show up here as people buy tickets.</p>
          ) : (
            <div className="space-y-3">
              {orders.slice(0, 6).map((o) => (
                <div key={o.id} className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500"><Ticket className="h-4 w-4" /></div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{o.ticket_types?.name || "Ticket"} · {titleOf(o.event_id)}</p>
                    <p className="text-[11px] text-muted-foreground">{o.created_at && formatDistanceToNow(new Date(o.created_at), { addSuffix: true })}</p>
                  </div>
                  <p className="text-sm font-semibold">{Number(o.total_amount) > 0 ? `₦${Number(o.total_amount).toLocaleString()}` : "Free"}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Events list */}
        <section className="rounded-3xl border border-border/60 bg-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-base font-bold"><CalendarDays className="h-4 w-4 text-primary" /> Your events</h2>
            <Link to="/dashboard/events" className="text-xs font-medium text-primary hover:underline">View all</Link>
          </div>
          {events.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No events yet.</p>
          ) : (
            <div className="space-y-3">
              {[...upcoming, ...events.filter((e) => !upcoming.includes(e)).reverse()].slice(0, 5).map((e) => {
                const s = sold(e), c = cap(e);
                const ended = endOf(e) < now;
                return (
                  <Link key={e.id} to={`/dashboard/edit-event/${e.id}`} className="flex items-center gap-3 rounded-xl p-1 transition-colors hover:bg-muted/40">
                    <EventBanner src={e.banner_url} alt="" className="h-11 w-14 shrink-0 rounded-lg" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{e.title}</p>
                      <div className="mt-1 flex items-center gap-2">
                        <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${c ? (s / c) * 100 : 0}%` }} /></div>
                        <span className="text-[10px] text-muted-foreground">{s}/{c}</span>
                      </div>
                    </div>
                    <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                      ended ? "bg-muted text-muted-foreground" : e.status === "published" ? "bg-emerald-500/15 text-emerald-500" : "bg-amber-500/15 text-amber-500")}>
                      {ended ? "Ended" : e.status === "published" ? "Live" : "Draft"}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Bookings to pay */}
      {toPay.length > 0 && (
        <section className="rounded-3xl border border-primary/30 bg-primary/5 p-5">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary"><CreditCard className="h-5 w-5" /></div>
            <div className="flex-1">
              <p className="font-semibold">{toPay.length} booking{toPay.length === 1 ? "" : "s"} accepted and waiting for payment</p>
              <p className="flex items-center gap-1 text-xs text-muted-foreground"><Clock className="h-3 w-3" /> Pay to lock in the entertainer.</p>
            </div>
            <Button asChild size="sm" className="rounded-xl"><Link to="/dashboard/bookings">Pay now</Link></Button>
          </div>
        </section>
      )}
    </div>
  );
};

export default OrganizerDashboard;
