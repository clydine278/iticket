import { useEffect, useState } from "react";
import { useParams, Link, Navigate } from "react-router-dom";
import { motion } from "framer-motion";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import EventBanner from "@/components/EventBanner";
import EventCard, { shareEvent } from "@/components/EventCard";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { Calendar, Clock, MapPin, Share2, X, Ticket, ShieldCheck, QrCode, ArrowRight, CalendarX } from "lucide-react";

type TicketType = { id: string; name: string; price: number; quantity: number; sold: number | null; description: string | null };

const EventDetailPage = () => {
  const { id } = useParams();
  const { user, loading: authLoading } = useAuth();
  const [event, setEvent] = useState<any>(null);
  const [similar, setSimilar] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [imageOpen, setImageOpen] = useState(false);

  useEffect(() => {
    if (!id || user) return;
    (async () => {
      const { data } = await supabase.from("events").select("*, ticket_types(*)").eq("id", id).maybeSingle();
      if (data) {
        setEvent(data);
        const { data: more } = await supabase
          .from("events")
          .select("id, title, date, venue, city, category, banner_url, ticket_types(price, quantity, sold)")
          .eq("status", "published")
          .neq("id", id)
          .gte("date", new Date().toISOString())
          .order("date", { ascending: true })
          .limit(4);
        setSimilar(more || []);
      }
      setLoading(false);
    })();
  }, [id, user]);

  // Signed-in people get the in-app event page (with checkout) inside the dashboard.
  if (!authLoading && user && id) return <Navigate to={`/dashboard/event/${id}`} replace />;

  const shell = (children: React.ReactNode) => (
    <div className="flex min-h-screen flex-col bg-background">
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );

  if (authLoading || loading) {
    return shell(
      <div className="container space-y-6 py-8">
        <div className="h-72 animate-pulse rounded-3xl bg-muted/50" />
        <div className="h-40 animate-pulse rounded-3xl bg-muted/50" />
      </div>,
    );
  }

  if (!event) {
    return shell(
      <div className="container py-20">
        <div className="mx-auto max-w-md rounded-3xl border border-border/60 bg-card px-6 py-14 text-center">
          <CalendarX className="mx-auto mb-4 h-10 w-10 text-muted-foreground/40" />
          <h2 className="font-display text-xl font-bold">Event not found</h2>
          <p className="mt-2 text-sm text-muted-foreground">It may have been removed or the link is wrong.</p>
          <Button asChild className="mt-6 rounded-full"><Link to="/buy-tickets">Browse events</Link></Button>
        </div>
      </div>,
    );
  }

  const start = new Date(event.date);
  const end = event.end_date ? new Date(event.end_date) : null;
  const ended = (end || start) < new Date();
  const types: TicketType[] = [...(event.ticket_types || [])].sort((a, b) => Number(a.price) - Number(b.price));
  const left = (t: TicketType) => Math.max(0, (t.quantity || 0) - (t.sold || 0));
  const soldOut = types.length > 0 && types.every((t) => left(t) === 0);
  const paid = types.map((t) => Number(t.price)).filter((p) => p > 0);
  const from = paid.length ? Math.min(...paid) : 0;
  const location = [event.venue, event.city].filter(Boolean).join(", ");
  const buyHref = `/dashboard/event/${event.id}`;

  return shell(
    <>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border/60">
        <div className="absolute inset-0">
          {event.banner_url && <img src={event.banner_url} alt="" className="h-full w-full scale-110 object-cover opacity-30 blur-3xl" />}
          <div className="absolute inset-0 bg-gradient-to-b from-background/40 via-background/80 to-background" />
        </div>
        <div className="container relative grid gap-8 py-8 md:py-12 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-center">
          <motion.button initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} onClick={() => event.banner_url && setImageOpen(true)} className="block text-left">
            <EventBanner src={event.banner_url} alt={event.title} className="aspect-[16/9] w-full rounded-3xl shadow-2xl ring-1 ring-border/60" />
          </motion.button>

          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
            <div className="mb-3 flex flex-wrap gap-2">
              {event.category && <span className="rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold capitalize text-primary">{event.category}</span>}
              {ended ? <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">Ended</span>
                : soldOut ? <span className="rounded-full bg-destructive/15 px-3 py-1 text-xs font-semibold text-destructive">Sold out</span>
                : <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-500">On sale</span>}
            </div>
            <h1 className="font-display text-3xl font-bold leading-tight sm:text-4xl">{event.title}</h1>

            <div className="mt-5 space-y-3">
              {[
                { icon: Calendar, label: format(start, "EEEE, d MMMM yyyy") },
                { icon: Clock, label: `${format(start, "h:mm a")}${end ? ` – ${format(end, "h:mm a")}` : ""}` },
                ...(location ? [{ icon: MapPin, label: location }] : []),
              ].map((r) => (
                <div key={r.label} className="flex items-center gap-3 text-sm">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted/60"><r.icon className="h-4 w-4 text-primary" /></div>
                  <span>{r.label}</span>
                </div>
              ))}
            </div>

            <div className="mt-6 flex items-center gap-4">
              <div>
                <p className="text-xs text-muted-foreground">{paid.length ? "Tickets from" : "Price"}</p>
                <p className="font-display text-2xl font-bold">{from > 0 ? `₦${from.toLocaleString()}` : "Free"}</p>
              </div>
              <div className="ml-auto flex gap-2">
                <Button variant="outline" size="icon" className="h-12 w-12 rounded-xl" onClick={() => shareEvent(event)} aria-label="Share"><Share2 className="h-4 w-4" /></Button>
                <Button asChild disabled={ended || soldOut} className="h-12 gap-2 rounded-xl px-6 font-semibold">
                  <Link to={ended || soldOut ? "#" : buyHref} aria-disabled={ended || soldOut}>
                    <Ticket className="h-4 w-4" /> {ended ? "Event ended" : soldOut ? "Sold out" : "Get tickets"}
                  </Link>
                </Button>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <section className="container grid gap-6 py-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <div className="rounded-3xl border border-border/60 bg-card p-5 sm:p-6">
            <h2 className="font-display text-lg font-bold">About this event</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-7 text-muted-foreground">{event.description || "The organizer hasn't added a description yet."}</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { icon: ShieldCheck, title: "Secure payment", text: "Pay safely with card, transfer or USSD." },
              { icon: QrCode, title: "Instant QR ticket", text: "Your ticket appears in your account right away." },
              { icon: Ticket, title: "Fast entry", text: "Show the QR at the door and walk in." },
            ].map((f) => (
              <div key={f.title} className="rounded-2xl border border-border/60 bg-card p-4">
                <f.icon className="mb-2 h-5 w-5 text-primary" />
                <p className="text-sm font-semibold">{f.title}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{f.text}</p>
              </div>
            ))}
          </div>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-3xl border border-border/60 bg-card p-5">
            <h2 className="font-display text-lg font-bold">Tickets</h2>
            <div className="mt-4 space-y-2">
              {types.length === 0 && <p className="text-sm text-muted-foreground">Tickets aren't available yet.</p>}
              {types.map((t) => {
                const n = left(t);
                return (
                  <div key={t.id} className={cn("flex items-center justify-between gap-3 rounded-2xl border border-border/60 p-3", n === 0 && "opacity-60")}>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{t.name}</p>
                      <p className="text-[11px] text-muted-foreground">{n === 0 ? "Sold out" : n <= 20 ? `Only ${n} left` : t.description || "Available"}</p>
                    </div>
                    <p className="shrink-0 font-display font-bold">{Number(t.price) > 0 ? `₦${Number(t.price).toLocaleString()}` : "Free"}</p>
                  </div>
                );
              })}
            </div>
            {!ended && !soldOut && (
              <Button asChild className="mt-4 h-11 w-full gap-2 rounded-xl">
                <Link to={buyHref}>Continue <ArrowRight className="h-4 w-4" /></Link>
              </Button>
            )}
            <p className="mt-3 text-center text-xs text-muted-foreground">You'll sign in or create a free account to buy.</p>
          </div>
        </aside>
      </section>

      {similar.length > 0 && (
        <section className="container pb-14">
          <div className="mb-4 flex items-end justify-between">
            <h2 className="font-display text-xl font-bold">More events</h2>
            <Link to="/buy-tickets" className="text-sm font-medium text-primary hover:underline">See all</Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {similar.map((ev) => <EventCard key={ev.id} event={ev} to={`/event/${ev.id}`} />)}
          </div>
        </section>
      )}

      <Dialog open={imageOpen} onOpenChange={setImageOpen}>
        <DialogContent className="max-w-4xl border-none bg-transparent p-0 shadow-none [&>button]:hidden">
          <DialogTitle className="sr-only">{event.title}</DialogTitle>
          <div className="relative">
            <img src={event.banner_url} alt={event.title} className="max-h-[85vh] w-full rounded-2xl object-contain" />
            <button onClick={() => setImageOpen(false)} className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-background/80 backdrop-blur"><X className="h-4 w-4" /></button>
          </div>
        </DialogContent>
      </Dialog>
    </>,
  );
};

export default EventDetailPage;
