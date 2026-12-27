import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { format, isToday, isTomorrow } from "date-fns";
import { motion } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import DashboardLayout from "@/layouts/DashboardLayout";
import EventBanner from "@/components/EventBanner";
import { shareEvent } from "@/components/EventCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { deleteEventCascade } from "@/lib/eventDelete";
import { cn } from "@/lib/utils";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  CalendarPlus, MapPin, Clock, Plus, Pencil, Trash2, MoreHorizontal, ExternalLink, Share2,
  Ticket, Wallet, CalendarDays, Search, Sparkles, ImagePlus, Rocket,
} from "lucide-react";

type TicketType = { id: string; name: string; price: number; quantity: number; sold: number | null };
type EventRow = {
  id: string; title: string; date: string; end_date: string | null; venue: string | null; city: string | null;
  status: string; banner_url: string | null; capacity: number | null; ticket_types: TicketType[] | null;
};

type Filter = "all" | "upcoming" | "draft" | "ended";

const naira = (n: number) => `₦${Math.round(n).toLocaleString()}`;

const statusOf = (e: EventRow): "live" | "draft" | "ended" => {
  const end = new Date(e.end_date || e.date);
  if (end < new Date()) return "ended";
  return e.status === "published" ? "live" : "draft";
};

const STATUS_STYLE = {
  live: { label: "Live", cls: "bg-emerald-500/15 text-emerald-500 ring-emerald-500/30", dot: "bg-emerald-500" },
  draft: { label: "Draft", cls: "bg-amber-500/15 text-amber-500 ring-amber-500/30", dot: "bg-amber-500" },
  ended: { label: "Ended", cls: "bg-muted text-muted-foreground ring-border", dot: "bg-muted-foreground" },
} as const;

const dayLabel = (d: Date) => (isToday(d) ? "Today" : isTomorrow(d) ? "Tomorrow" : format(d, "EEE, d MMM yyyy"));

const MyEvents = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [events, setEvents] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [toDelete, setToDelete] = useState<EventRow | null>(null);

  const fetchEvents = async () => {
    if (!user) return;
    const { data } = await supabase
      .from("events")
      .select("*, ticket_types(id, name, price, quantity, sold)")
      .eq("organizer_id", user.id)
      .order("date", { ascending: true });
    setEvents((data || []) as EventRow[]);
    setLoading(false);
  };

  useEffect(() => { fetchEvents(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [user]);

  const handleDelete = async (event: EventRow) => {
    try {
      await deleteEventCascade(event.id, supabase as any);
      toast({ title: "Event deleted", description: `"${event.title}" has been removed.` });
      fetchEvents();
    } catch (error: any) {
      toast({ title: "Couldn't delete", description: error.message || "Failed to delete event", variant: "destructive" });
    }
  };

  const sold = (e: EventRow) => (e.ticket_types || []).reduce((s, t) => s + (t.sold || 0), 0);
  const capacity = (e: EventRow) => (e.ticket_types || []).reduce((s, t) => s + (t.quantity || 0), 0) || e.capacity || 0;
  const revenue = (e: EventRow) => (e.ticket_types || []).reduce((s, t) => s + (t.sold || 0) * Number(t.price || 0), 0);

  const counts = useMemo(() => ({
    all: events.length,
    upcoming: events.filter((e) => statusOf(e) === "live").length,
    draft: events.filter((e) => statusOf(e) === "draft").length,
    ended: events.filter((e) => statusOf(e) === "ended").length,
  }), [events]);

  const totals = useMemo(() => ({
    sold: events.reduce((s, e) => s + sold(e), 0),
    revenue: events.reduce((s, e) => s + revenue(e), 0),
  }), [events]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events
      .filter((e) => {
        const s = statusOf(e);
        if (filter === "upcoming" && s !== "live") return false;
        if (filter === "draft" && s !== "draft") return false;
        if (filter === "ended" && s !== "ended") return false;
        return !q || `${e.title} ${e.venue || ""} ${e.city || ""}`.toLowerCase().includes(q);
      })
      // upcoming first (soonest), ended last (most recent first)
      .sort((a, b) => {
        const ea = statusOf(a) === "ended", eb = statusOf(b) === "ended";
        if (ea !== eb) return ea ? 1 : -1;
        return ea ? +new Date(b.date) - +new Date(a.date) : +new Date(a.date) - +new Date(b.date);
      });
  }, [events, filter, search]);

  const stats = [
    { label: "Events", value: events.length, icon: CalendarDays, tone: "bg-orange-500/10 text-orange-500" },
    { label: "Live now", value: counts.upcoming, icon: Sparkles, tone: "bg-emerald-500/10 text-emerald-500" },
    { label: "Tickets sold", value: totals.sold.toLocaleString(), icon: Ticket, tone: "bg-sky-500/10 text-sky-500" },
    { label: "Revenue", value: naira(totals.revenue), icon: Wallet, tone: "bg-violet-500/10 text-violet-500" },
  ];

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold sm:text-3xl">My Events</h1>
            <p className="mt-1 text-sm text-muted-foreground">Manage your events and keep an eye on ticket sales.</p>
          </div>
          <Button asChild className="h-11 gap-2 rounded-xl px-5">
            <Link to="/dashboard/create-event"><Plus className="h-4 w-4" /> Create event</Link>
          </Button>
        </div>

        {loading ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-muted/50" />)}
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-80 animate-pulse rounded-2xl bg-muted/50" />)}
            </div>
          </div>
        ) : events.length === 0 ? (
          /* Empty state */
          <div className="overflow-hidden rounded-3xl border border-border/60 bg-card">
            <div className="relative px-6 py-12 text-center sm:px-12">
              <div className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-48 w-[28rem] rounded-full bg-primary/20 blur-3xl" />
              <div className="relative mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/20">
                <CalendarPlus className="h-7 w-7" />
              </div>
              <h2 className="relative font-display text-xl font-bold sm:text-2xl">Host your first event</h2>
              <p className="relative mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                Set it up in a few minutes. Sell tickets online and check guests in with a QR scan at the door.
              </p>
              <Button asChild size="lg" className="relative mt-6 h-12 gap-2 rounded-xl px-6">
                <Link to="/dashboard/create-event"><Plus className="h-4 w-4" /> Create event</Link>
              </Button>
            </div>
            <div className="grid border-t border-border/60 sm:grid-cols-3">
              {[
                { icon: ImagePlus, title: "Add a banner", text: "A great flyer sells tickets. 1920 × 1080 works best." },
                { icon: Ticket, title: "Set ticket types", text: "Regular, VIP, table: free or paid, you choose." },
                { icon: Rocket, title: "Publish & share", text: "Share the link. Sales show up here in real time." },
              ].map((s, i) => (
                <div key={s.title} className={cn("flex gap-3 p-5", i > 0 && "border-t border-border/60 sm:border-l sm:border-t-0")}>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground"><s.icon className="h-4 w-4" /></div>
                  <div>
                    <p className="text-sm font-semibold">{s.title}</p>
                    <p className="text-xs text-muted-foreground">{s.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* Stats */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {stats.map((s) => (
                <div key={s.label} className="rounded-2xl border border-border/60 bg-card p-4">
                  <div className={cn("mb-3 flex h-9 w-9 items-center justify-center rounded-xl", s.tone)}><s.icon className="h-[18px] w-[18px]" /></div>
                  <p className="font-display text-xl font-bold sm:text-2xl">{s.value}</p>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                </div>
              ))}
            </div>

            {/* Filters */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex gap-1 overflow-x-auto rounded-xl bg-muted/50 p-1">
                {([["all", "All"], ["upcoming", "Live"], ["draft", "Drafts"], ["ended", "Ended"]] as const).map(([k, label]) => (
                  <button
                    key={k}
                    onClick={() => setFilter(k)}
                    className={cn(
                      "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                      filter === k ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                    <span className={cn("rounded-full px-1.5 text-[10px]", filter === k ? "bg-primary/10 text-primary" : "bg-muted")}>{counts[k]}</span>
                  </button>
                ))}
              </div>
              <div className="relative sm:w-64">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search your events" className="h-10 rounded-xl pl-9" />
              </div>
            </div>

            {visible.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-border/60 py-12 text-center text-sm text-muted-foreground">No events here.</p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {visible.map((event, i) => {
                  const st = STATUS_STYLE[statusOf(event)];
                  const s = sold(event), cap = capacity(event), pct = cap > 0 ? Math.min(100, (s / cap) * 100) : 0;
                  const d = new Date(event.date);
                  const ended = statusOf(event) === "ended";
                  return (
                    <motion.div
                      key={event.id}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(i, 8) * 0.04 }}
                      className={cn(
                        "group flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-card transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lg",
                        ended && "opacity-80",
                      )}
                    >
                      <div className="relative">
                        <EventBanner src={event.banner_url} alt={event.title} className="aspect-[16/9] w-full" />
                        <span className={cn("absolute left-3 top-3 z-[2] inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 backdrop-blur", st.cls)}>
                          <span className={cn("h-1.5 w-1.5 rounded-full", st.dot)} /> {st.label}
                        </span>
                        <div className="absolute right-3 top-3 z-[2]">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button className="flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur transition-colors hover:bg-black/70" aria-label="Event actions">
                                <MoreHorizontal className="h-4 w-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                              <DropdownMenuItem onClick={() => navigate(`/dashboard/edit-event/${event.id}`)}><Pencil className="mr-2 h-4 w-4" /> Edit event</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => window.open(`/event/${event.id}`, "_blank")}><ExternalLink className="mr-2 h-4 w-4" /> View public page</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => shareEvent(event as any)}><Share2 className="mr-2 h-4 w-4" /> Share link</DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onClick={() => setToDelete(event)} className="text-destructive focus:text-destructive"><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>

                      <div className="flex flex-1 flex-col p-4">
                        <h3 className="line-clamp-1 font-display text-base font-bold">{event.title}</h3>
                        <div className="mt-1.5 space-y-1 text-xs text-muted-foreground">
                          <p className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5 shrink-0" />{dayLabel(d)} · {format(d, "h:mm a")}</p>
                          {(event.venue || event.city) && (
                            <p className="flex items-center gap-1.5 truncate"><MapPin className="h-3.5 w-3.5 shrink-0" />{[event.venue, event.city].filter(Boolean).join(", ")}</p>
                          )}
                        </div>

                        <div className="mt-4 space-y-2">
                          <div className="flex items-baseline justify-between text-xs">
                            <span className="text-muted-foreground"><b className="text-sm text-foreground">{s}</b> / {cap} sold</span>
                            <span className="font-semibold">{naira(revenue(event))}</span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                            <div className="h-full rounded-full bg-gradient-to-r from-orange-400 to-primary transition-all" style={{ width: `${pct}%` }} />
                          </div>
                        </div>

                        <div className="mt-4 flex gap-2 border-t border-border/60 pt-3">
                          <Button size="sm" variant="secondary" className="h-9 flex-1 gap-1.5 rounded-lg" onClick={() => navigate(`/dashboard/edit-event/${event.id}`)}>
                            <Pencil className="h-3.5 w-3.5" /> Edit
                          </Button>
                          <Button size="sm" variant="ghost" className="h-9 flex-1 gap-1.5 rounded-lg" onClick={() => shareEvent(event as any)}>
                            <Share2 className="h-3.5 w-3.5" /> Share
                          </Button>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this event?</AlertDialogTitle>
            <AlertDialogDescription>
              "{toDelete?.title}" and all its ticket types will be removed for good. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => toDelete && handleDelete(toDelete)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete event
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
};

export default MyEvents;
