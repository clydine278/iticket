import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { motion } from "framer-motion";
import { Ticket, Trophy, ArrowRight, ArrowUpRight, ChevronRight, Sparkles, Compass, ShoppingBag, TicketCheck, Tickets, CalendarRange } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import EventCard from "@/components/EventCard";

const quickActions = [
  { title: "Browse Events", desc: "Find something to do", icon: Compass, to: "/dashboard/browse-events", tone: "from-orange-500/20 to-orange-500/5 text-orange-500 ring-orange-500/20" },
  { title: "My Tickets", desc: "QR codes for entry", icon: Ticket, to: "/dashboard/tickets", tone: "from-sky-500/20 to-sky-500/5 text-sky-500 ring-sky-500/20" },
  { title: "Challenges", desc: "Compete & win prizes", icon: Trophy, to: "/dashboard/browse-challenges", tone: "from-emerald-500/20 to-emerald-500/5 text-emerald-500 ring-emerald-500/20" },
  { title: "Orders", desc: "Your purchase history", icon: ShoppingBag, to: "/dashboard/orders", tone: "from-violet-500/20 to-violet-500/5 text-violet-500 ring-violet-500/20" },
];

const item = { hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0 } };

const PersonalDashboard = () => {
  const { user } = useAuth();
  const [orders, setOrders] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const nowIso = new Date().toISOString();
      const [ordersRes, eventsRes] = await Promise.all([
        user
          ? supabase.from("orders").select("*, events(title, date, venue)").eq("user_id", user.id).order("created_at", { ascending: false }).limit(20)
          : Promise.resolve({ data: [] as any[] }),
        supabase
          .from("events")
          .select("id, title, date, venue, city, category, banner_url, ticket_types(price, quantity, sold)")
          .eq("status", "published")
          .gte("date", nowIso)
          .order("date", { ascending: true })
          .limit(4),
      ]);
      setOrders(ordersRes.data || []);
      setEvents(eventsRes.data || []);
      setLoading(false);
    };
    load();
  }, [user]);

  const confirmed = orders.filter((o) => o.status === "confirmed");
  const upcomingTickets = confirmed.filter((o) => o.events?.date && new Date(o.events.date) >= new Date() && !o.used_at);
  const nextTicket = [...upcomingTickets].sort((a, b) => +new Date(a.events.date) - +new Date(b.events.date))[0];

  const stats = [
    { label: "Upcoming tickets", value: upcomingTickets.length, icon: TicketCheck, tone: "bg-orange-500/10 text-orange-500" },
    { label: "All tickets", value: confirmed.length, icon: Tickets, tone: "bg-sky-500/10 text-sky-500" },
    { label: "Events this month", value: events.filter((e) => new Date(e.date).getMonth() === new Date().getMonth()).length, icon: CalendarRange, tone: "bg-emerald-500/10 text-emerald-500" },
  ];

  return (
    <div className="space-y-8">
      {/* Next event highlight */}
      {nextTicket && (
        <motion.div variants={item}>
          <Link to="/dashboard/tickets">
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary via-orange-500 to-amber-500 p-5 text-white shadow-lg">
              <div className="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/10" />
              <div className="absolute -bottom-10 right-16 h-24 w-24 rounded-full bg-white/10" />
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/80">
                <Sparkles className="h-3.5 w-3.5" /> Your next event
              </p>
              <h3 className="mt-1 font-display text-lg font-bold sm:text-xl">{nextTicket.events.title}</h3>
              <p className="mt-1 text-xs text-white/85">
                {format(new Date(nextTicket.events.date), "EEEE, MMM d · h:mm a")}
                {nextTicket.events.venue ? ` · ${nextTicket.events.venue}` : ""}
              </p>
              <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold backdrop-blur">
                Show my QR code <ArrowRight className="h-3 w-3" />
              </span>
            </div>
          </Link>
        </motion.div>
      )}

      {/* Stats */}
      <motion.div variants={item} className="grid grid-cols-3 gap-3">
        {stats.map((s) => (
          <Card key={s.label} className="border-border/50">
            <CardContent className="p-3 sm:p-4">
              <div className={`mb-3 flex h-9 w-9 items-center justify-center rounded-xl ${s.tone}`}>
                <s.icon className="h-[18px] w-[18px]" strokeWidth={2} />
              </div>
              <p className="font-display text-xl font-bold sm:text-2xl">{loading ? "–" : s.value}</p>
              <p className="text-[10px] text-muted-foreground sm:text-xs">{s.label}</p>
            </CardContent>
          </Card>
        ))}
      </motion.div>

      {/* Quick actions */}
      <motion.div variants={item} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {quickActions.map((a) => (
          <Link key={a.title} to={a.to}>
            <Card className="group h-full border-border/50 transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md">
              <CardContent className="relative flex items-center gap-3 p-3 sm:flex-col sm:items-start sm:p-4">
                <ArrowUpRight className="absolute right-3 top-3 hidden h-4 w-4 text-muted-foreground/40 transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground sm:block" />
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ring-1 ring-inset transition-transform group-hover:scale-105 ${a.tone}`}>
                  <a.icon className="h-5 w-5" strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-semibold sm:text-sm">{a.title}</h3>
                  <p className="hidden text-[11px] text-muted-foreground sm:block">{a.desc}</p>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </motion.div>

      {/* Upcoming events */}
      <motion.div variants={item}>
        <div className="mb-3 flex items-end justify-between">
          <div>
            <h2 className="font-display text-base font-semibold sm:text-lg">Upcoming Events</h2>
            <p className="text-xs text-muted-foreground">Grab a ticket before they sell out</p>
          </div>
          <Link to="/dashboard/browse-events" className="flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            See all <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {[0, 1].map((i) => <Skeleton key={i} className="aspect-[16/12] rounded-2xl" />)}
          </div>
        ) : events.length === 0 ? (
          <Card className="border-2 border-dashed border-border/60 bg-muted/30">
            <CardContent className="p-6 text-center">
              <CalendarRange className="mx-auto mb-2 h-8 w-8 text-muted-foreground/40" />
              <p className="text-sm text-muted-foreground">No upcoming events right now</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {events.map((event) => <EventCard key={event.id} event={event} />)}
          </div>
        )}
      </motion.div>

      {/* Recent tickets */}
      <motion.div variants={item}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold sm:text-lg">Recent Tickets</h2>
          <span className="rounded-full bg-muted px-2 py-1 text-xs text-muted-foreground">{upcomingTickets.length} upcoming</span>
        </div>
        {orders.length === 0 ? (
          <Card className="border-2 border-dashed border-border/60 bg-muted/30">
            <CardContent className="p-6 text-center sm:p-8">
              <Ticket className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
              <p className="mb-1 text-sm font-medium text-muted-foreground">No tickets yet</p>
              <p className="mb-4 text-xs text-muted-foreground/70">Tickets you buy will appear here</p>
              <Link to="/dashboard/browse-events">
                <Button size="sm" className="rounded-full px-6 text-xs">
                  Browse Events <ArrowRight className="ml-1 h-3 w-3" />
                </Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <Card className="divide-y divide-border/50 overflow-hidden border-border/50">
            {orders.slice(0, 5).map((order) => (
              <Link key={order.id} to="/dashboard/tickets" className="flex items-center gap-3 p-3 transition-colors hover:bg-muted/40">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                  <Ticket className="h-5 w-5 text-primary" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{order.events?.title || "Event"}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {order.events?.date ? format(new Date(order.events.date), "MMM d, yyyy") : ""} ·{" "}
                    {Number(order.total_amount) === 0 ? "Free" : `₦${Number(order.total_amount).toLocaleString()}`}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    order.used_at
                      ? "bg-muted text-muted-foreground"
                      : order.status === "confirmed"
                        ? "bg-emerald-500/15 text-emerald-600"
                        : "bg-muted text-muted-foreground"
                  }`}
                >
                  {order.used_at ? "used" : order.status}
                </span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              </Link>
            ))}
          </Card>
        )}
      </motion.div>
    </div>
  );
};

export default PersonalDashboard;
