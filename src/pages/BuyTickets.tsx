import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Search, X, CalendarDays, Ticket, ArrowRight, Megaphone, ArrowUpDown } from "lucide-react";
import { motion } from "framer-motion";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import EventCard from "@/components/EventCard";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";

const fadeUp = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35 } },
};

type When = "all" | "week" | "weekend" | "month";
type Sort = "soonest" | "cheapest";

const WHEN: { id: When; label: string }[] = [
  { id: "all", label: "Any date" },
  { id: "week", label: "Next 7 days" },
  { id: "weekend", label: "This weekend" },
  { id: "month", label: "Next 30 days" },
];

const minPrice = (e: any) => {
  const prices = (e.ticket_types || []).map((t: any) => Number(t.price)).filter((p: number) => Number.isFinite(p));
  return prices.length ? Math.min(...prices) : 0;
};

const inWindow = (date: Date, when: When) => {
  const now = new Date();
  if (when === "all") return true;
  if (when === "week") return date <= new Date(now.getTime() + 7 * 864e5);
  if (when === "month") return date <= new Date(now.getTime() + 30 * 864e5);
  // weekend: coming Friday 00:00 to Sunday 23:59
  const day = now.getDay(); // 0 Sun
  const fri = new Date(now);
  fri.setHours(0, 0, 0, 0);
  fri.setDate(now.getDate() + (day === 0 ? -2 : day === 6 ? -1 : 5 - day));
  const sunEnd = new Date(fri);
  sunEnd.setDate(fri.getDate() + 2);
  sunEnd.setHours(23, 59, 59, 999);
  return date >= fri && date <= sunEnd;
};

const BuyTickets = () => {
  const { user } = useAuth();
  const [events, setEvents] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [when, setWhen] = useState<When>("all");
  const [sort, setSort] = useState<Sort>("soonest");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchEvents = async () => {
      const { data } = await supabase
        .from("events")
        .select("id, title, description, date, end_date, venue, city, category, banner_url, ticket_types(price, quantity, sold)")
        .eq("status", "published")
        .gte("date", new Date().toISOString())
        .order("date", { ascending: true });
      setEvents(data || []);
      setLoading(false);
    };
    fetchEvents();
  }, []);

  const categories = useMemo(
    () => Array.from(new Set(events.map((e) => (e.category || "").toLowerCase()).filter(Boolean))).sort(),
    [events],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = events.filter((e) => {
      if (category !== "all" && (e.category || "").toLowerCase() !== category) return false;
      if (!inWindow(new Date(e.date), when)) return false;
      if (!q) return true;
      return [e.title, e.venue, e.city, e.description].some((v) => String(v || "").toLowerCase().includes(q));
    });
    if (sort === "cheapest") list.sort((a, b) => minPrice(a) - minPrice(b));
    return list;
  }, [events, search, category, when, sort]);

  const filtersActive = !!search || category !== "all" || when !== "all";
  const clear = () => { setSearch(""); setCategory("all"); setWhen("all"); };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Navbar />

      {/* Header band */}
      <section className="relative overflow-hidden bg-hero text-hero-foreground">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-primary/20 blur-[110px]" />
        <div className="container relative py-10 md:py-14">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">Buy tickets</p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight md:text-4xl">What are you doing this weekend?</h1>
          <p className="mt-2 max-w-xl text-sm text-white/60">
            Browse upcoming events, pay securely with Paystack and get your QR ticket instantly.
          </p>

          <div className="relative mt-6 max-w-2xl">
            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search events, venues or cities…"
              className="h-12 w-full rounded-2xl border border-white/10 bg-background pl-11 pr-10 text-sm text-foreground shadow-lg outline-none transition focus:ring-4 focus:ring-primary/25"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-muted text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </section>

      <main className="container flex-1 py-8">
        {/* Filters */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {["all", ...categories].map((c) => (
              <button
                key={c}
                onClick={() => setCategory(c)}
                className={cn(
                  "shrink-0 rounded-full border px-4 py-1.5 text-xs font-medium capitalize transition-colors",
                  category === c
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground",
                )}
              >
                {c === "all" ? "All events" : c}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-full border border-border bg-muted/40 p-1">
              <CalendarDays className="ml-2 h-3.5 w-3.5 text-muted-foreground" />
              {WHEN.map((w) => (
                <button
                  key={w.id}
                  onClick={() => setWhen(w.id)}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                    when === w.id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {w.label}
                </button>
              ))}
            </div>
            <button
              onClick={() => setSort((s) => (s === "soonest" ? "cheapest" : "soonest"))}
              className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              {sort === "soonest" ? "Soonest first" : "Cheapest first"}
            </button>
          </div>
        </div>

        <div className="mb-5 mt-4 flex items-center justify-between text-xs text-muted-foreground">
          <span>{loading ? "Loading…" : `${filtered.length} event${filtered.length === 1 ? "" : "s"}`}</span>
          {filtersActive && <button onClick={clear} className="font-medium text-primary hover:underline">Clear filters</button>}
        </div>

        {loading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="overflow-hidden rounded-2xl border border-border/50">
                <Skeleton className="aspect-[16/9] rounded-none" />
                <div className="space-y-2 p-4">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border py-16 text-center">
            <Ticket className="mx-auto mb-3 h-12 w-12 text-muted-foreground/30" />
            <h3 className="font-semibold">No events found</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {filtersActive ? "Try another search or clear the filters." : "New events are added all the time. Check back soon."}
            </p>
            {filtersActive && (
              <Button size="sm" className="mt-4 rounded-full" onClick={clear}>Clear filters</Button>
            )}
          </div>
        ) : (
          <motion.div
            initial="hidden"
            animate="show"
            variants={{ show: { transition: { staggerChildren: 0.05 } } }}
            className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
          >
            {filtered.map((event) => (
              <motion.div key={event.id} variants={fadeUp} className="h-full">
                <EventCard event={event} className="h-full" />
              </motion.div>
            ))}

            {/* Organizer prompt fills the row nicely when there are few events */}
            {!filtersActive && filtered.length < 4 && (
              <motion.div variants={fadeUp} className="h-full">
                <Link
                  to={user ? "/dashboard/create-event" : "/create-account"}
                  className="group flex h-full min-h-[280px] flex-col justify-between rounded-2xl border border-dashed border-primary/40 bg-primary/5 p-6 transition-colors hover:bg-primary/10"
                >
                  <Megaphone className="h-8 w-8 text-primary" />
                  <div>
                    <h3 className="font-display text-lg font-bold">Hosting an event?</h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Sell tickets online, get paid with Paystack and check guests in with QR codes.
                    </p>
                    <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">
                      {user ? "Create an event" : "Get started free"}
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </span>
                  </div>
                </Link>
              </motion.div>
            )}
          </motion.div>
        )}
      </main>

      <Footer />
    </div>
  );
};

export default BuyTickets;
