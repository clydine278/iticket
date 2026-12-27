import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { motion } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import DashboardLayout from "@/layouts/DashboardLayout";
import EventBanner from "@/components/EventBanner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { ShoppingBag, Ticket, Mic2, ChevronRight, Compass, Copy, Wallet, Receipt, CalendarDays } from "lucide-react";

type OrderRow = {
  id: string; created_at: string | null; total_amount: number; quantity: number; status: string | null;
  payment_method: string | null; payment_reference: string | null; used_at: string | null;
  events: { id: string; title: string; date: string; venue: string | null; banner_url: string | null } | null;
  ticket_types: { name: string } | null;
};
type Purchase = { key: string; event: OrderRow["events"]; orders: OrderRow[]; total: number; at: string | null; ref: string | null; method: string | null };

const naira = (n: number) => (n > 0 ? `₦${Math.round(n).toLocaleString()}` : "Free");

const OrderHistory = () => {
  const { user } = useAuth();
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [accountType, setAccountType] = useState("personal");
  const [tab, setTab] = useState<"tickets" | "bookings">("tickets");

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: profile } = await supabase.from("profiles").select("account_type").eq("id", user.id).single();
      const type = profile?.account_type || "personal";
      setAccountType(type);
      const { data } = await supabase
        .from("orders")
        .select("*, events(id, title, date, venue, banner_url), ticket_types(name)")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });
      setOrders((data || []) as OrderRow[]);
      if (type === "organizer") {
        const { data: b } = await supabase.from("bookings").select("*").eq("organizer_id", user.id).order("created_at", { ascending: false });
        setBookings(b || []);
      }
      setLoading(false);
    })();
  }, [user]);

  // Each ticket is its own row; group the ones bought together into one purchase.
  const purchases = useMemo<Purchase[]>(() => {
    const map = new Map<string, OrderRow[]>();
    orders.forEach((o) => {
      const minute = (o.created_at || "").slice(0, 16);
      const key = o.payment_reference ? `${o.payment_reference}` : `${o.events?.id}-${minute}`;
      map.set(key, [...(map.get(key) || []), o]);
    });
    return [...map.entries()].map(([key, list]) => ({
      key,
      event: list[0].events,
      orders: list,
      total: list.reduce((s, o) => s + Number(o.total_amount || 0), 0),
      at: list[0].created_at,
      ref: list[0].payment_reference,
      method: list[0].payment_method,
    }));
  }, [orders]);

  const spent = purchases.reduce((s, p) => s + p.total, 0) + bookings.filter((b) => b.status === "paid").reduce((s, b) => s + Number(b.offered_price || 0), 0);
  const isOrganizer = accountType === "organizer";

  const typeSummary = (list: OrderRow[]) => {
    const c: Record<string, number> = {};
    list.forEach((o) => { const n = o.ticket_types?.name || "Ticket"; c[n] = (c[n] || 0) + (o.quantity || 1); });
    return Object.entries(c).map(([n, q]) => `${q} × ${n}`).join(", ");
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold sm:text-3xl">Orders</h1>
          <p className="mt-1 text-sm text-muted-foreground">Everything you've bought on iticket, with receipts.</p>
        </div>

        {loading ? (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-muted/50" />)}</div>
            {Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-muted/50" />)}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Total spent", value: naira(spent), icon: Wallet, tone: "bg-violet-500/10 text-violet-500" },
                { label: "Orders", value: purchases.length + bookings.length, icon: Receipt, tone: "bg-orange-500/10 text-orange-500" },
                { label: "Tickets", value: orders.reduce((s, o) => s + (o.quantity || 1), 0), icon: Ticket, tone: "bg-sky-500/10 text-sky-500" },
              ].map((s) => (
                <div key={s.label} className="rounded-2xl border border-border/60 bg-card p-4">
                  <div className={cn("mb-3 flex h-9 w-9 items-center justify-center rounded-xl", s.tone)}><s.icon className="h-[18px] w-[18px]" /></div>
                  <p className="truncate font-display text-lg font-bold sm:text-2xl">{s.value}</p>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                </div>
              ))}
            </div>

            {isOrganizer && (
              <div className="flex w-fit gap-1 rounded-xl bg-muted/50 p-1">
                {([["tickets", "Tickets", purchases.length], ["bookings", "Entertainer bookings", bookings.length]] as const).map(([k, l, n]) => (
                  <button
                    key={k}
                    onClick={() => setTab(k)}
                    className={cn("flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                      tab === k ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
                  >
                    {l} <span className={cn("rounded-full px-1.5 text-[10px]", tab === k ? "bg-primary/10 text-primary" : "bg-muted")}>{n}</span>
                  </button>
                ))}
              </div>
            )}

            {tab === "tickets" || !isOrganizer ? (
              purchases.length === 0 ? (
                <div className="relative overflow-hidden rounded-3xl border border-border/60 bg-card px-6 py-14 text-center">
                  <div className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-48 w-[26rem] rounded-full bg-primary/20 blur-3xl" />
                  <div className="relative mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/20"><ShoppingBag className="h-7 w-7" /></div>
                  <h2 className="relative font-display text-xl font-bold">No orders yet</h2>
                  <p className="relative mx-auto mt-2 max-w-sm text-sm text-muted-foreground">Tickets you buy show up here with their receipt.</p>
                  <Button asChild className="relative mt-6 h-11 gap-2 rounded-xl px-5"><Link to="/dashboard/browse-events"><Compass className="h-4 w-4" /> Find events</Link></Button>
                </div>
              ) : (
                <div className="space-y-3">
                  {purchases.map((p, i) => {
                    const confirmed = p.orders.every((o) => o.status === "confirmed");
                    return (
                      <motion.div key={p.key} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.03 }}
                        className="overflow-hidden rounded-2xl border border-border/60 bg-card transition-colors hover:border-primary/30">
                        <div className="flex gap-4 p-4">
                          <EventBanner src={p.event?.banner_url} alt="" className="h-20 w-28 shrink-0 rounded-xl sm:w-32" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="truncate font-display text-base font-bold">{p.event?.title || "Event"}</p>
                                <p className="mt-0.5 text-xs text-muted-foreground">{typeSummary(p.orders)}</p>
                              </div>
                              <div className="shrink-0 text-right">
                                <p className="font-display text-lg font-bold">{naira(p.total)}</p>
                                <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold", confirmed ? "bg-emerald-500/15 text-emerald-500" : "bg-amber-500/15 text-amber-500")}>
                                  {confirmed ? "Paid" : "Pending"}
                                </span>
                              </div>
                            </div>
                            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                              {p.at && <span className="flex items-center gap-1"><CalendarDays className="h-3 w-3" />Bought {format(new Date(p.at), "d MMM yyyy, h:mm a")}</span>}
                              {p.method && <span className="capitalize">{p.method}</span>}
                              {p.ref && (
                                <button onClick={() => navigator.clipboard.writeText(p.ref!).then(() => toast.success("Reference copied"))} className="inline-flex items-center gap-1 font-mono hover:text-foreground">
                                  {p.ref} <Copy className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                        <Link to={`/dashboard/tickets?ticket=${p.orders[0].id}`} className="flex items-center justify-between border-t border-border/60 bg-muted/20 px-4 py-2.5 text-xs font-medium text-primary transition-colors hover:bg-primary/5">
                          <span className="flex items-center gap-1.5"><Ticket className="h-3.5 w-3.5" /> View {p.orders.length === 1 ? "ticket" : `${p.orders.length} tickets`}</span>
                          <ChevronRight className="h-4 w-4" />
                        </Link>
                      </motion.div>
                    );
                  })}
                </div>
              )
            ) : bookings.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-border/60 px-6 py-14 text-center">
                <Mic2 className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
                <p className="font-medium">No entertainer bookings yet</p>
                <Button asChild variant="outline" className="mt-4 rounded-full"><Link to="/dashboard/hire-artist">Find entertainers</Link></Button>
              </div>
            ) : (
              <div className="space-y-3">
                {bookings.map((b) => {
                  const paid = b.status === "paid" || b.payment_status === "paid";
                  return (
                    <Link key={b.id} to="/dashboard/bookings" className="flex items-center gap-4 rounded-2xl border border-border/60 bg-card p-4 transition-colors hover:border-primary/30">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-500"><Mic2 className="h-5 w-5" /></div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{b.event_name || "Booking"}</p>
                        <p className="text-xs text-muted-foreground">{b.created_at && format(new Date(b.created_at), "d MMM yyyy")}{b.venue ? ` · ${b.venue}` : ""}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-display font-bold">₦{Number(b.offered_price || 0).toLocaleString()}</p>
                        <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize",
                          paid ? "bg-emerald-500/15 text-emerald-500" : b.status === "declined" ? "bg-destructive/15 text-destructive" : "bg-amber-500/15 text-amber-500")}>
                          {paid ? "Paid" : b.status}
                        </span>
                      </div>
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </Link>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  );
};

export default OrderHistory;
