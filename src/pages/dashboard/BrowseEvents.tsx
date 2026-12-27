import { useEffect, useState, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import DashboardLayout from "@/layouts/DashboardLayout";
import { Search, Ticket, Loader2, X, SlidersHorizontal, CalendarDays } from "lucide-react";
import { motion } from "framer-motion";
import EventCard from "@/components/EventCard";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const EVENTS_PER_PAGE = 6;

type When = "upcoming" | "week" | "month";
const WHEN_OPTIONS: { id: When; label: string }[] = [
  { id: "upcoming", label: "All upcoming" },
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
];

const BrowseEvents = () => {
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchingMore, setFetchingMore] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [total, setTotal] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [category, setCategory] = useState<string>("all");
  const [when, setWhen] = useState<When>("upcoming");
  const [categories, setCategories] = useState<string[]>([]);
  const observerTarget = useRef<HTMLDivElement>(null);
  const requestId = useRef(0);

  // Category chips come from published, upcoming events.
  useEffect(() => {
    supabase
      .from("events")
      .select("category")
      .eq("status", "published")
      .gte("date", new Date().toISOString())
      .then(({ data }) => {
        const set = new Set((data || []).map((e: any) => (e.category || "").toLowerCase()).filter(Boolean));
        setCategories(Array.from(set).sort());
      });
  }, []);

  const fetchEvents = useCallback(
    async (pageNumber: number) => {
      const myRequest = ++requestId.current;
      if (pageNumber === 0) setLoading(true);
      else setFetchingMore(true);

      try {
        const from = pageNumber * EVENTS_PER_PAGE;
        const to = from + EVENTS_PER_PAGE - 1;
        const now = new Date();

        let query = supabase
          .from("events")
          .select("id, title, date, venue, city, category, banner_url, ticket_types(price, quantity, sold)", { count: "exact" })
          .eq("status", "published")
          .gte("date", now.toISOString())
          .order("date", { ascending: true })
          .range(from, to);

        if (when !== "upcoming") {
          const end = new Date(now);
          end.setDate(end.getDate() + (when === "week" ? 7 : 31));
          query = query.lte("date", end.toISOString());
        }
        if (category !== "all") query = query.ilike("category", category);
        const term = searchTerm.trim().replace(/[%_,()]/g, " ");
        if (term) query = query.or(`title.ilike.%${term}%,venue.ilike.%${term}%,city.ilike.%${term}%`);

        const { data, error, count } = await query;
        if (error) throw error;
        if (myRequest !== requestId.current) return; // a newer search started

        setEvents((prev) => (pageNumber === 0 ? data || [] : [...prev, ...(data || [])]));
        setTotal(count);
        setHasMore(count !== null ? from + (data?.length || 0) < count : (data?.length || 0) === EVENTS_PER_PAGE);
      } catch (err) {
        console.error("Error fetching events:", err);
      } finally {
        if (myRequest === requestId.current) {
          setLoading(false);
          setFetchingMore(false);
        }
      }
    },
    [searchTerm, category, when],
  );

  // Reload from page 0 when filters change (debounced for typing).
  useEffect(() => {
    setPage(0);
    setHasMore(true);
    const t = setTimeout(() => fetchEvents(0), 350);
    return () => clearTimeout(t);
  }, [fetchEvents]);

  // Infinite scroll
  useEffect(() => {
    const el = observerTarget.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loading && !fetchingMore) {
          const next = page + 1;
          setPage(next);
          fetchEvents(next);
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loading, fetchingMore, page, fetchEvents]);

  const clearFilters = () => {
    setSearchTerm("");
    setCategory("all");
    setWhen("upcoming");
  };
  const filtersActive = searchTerm || category !== "all" || when !== "upcoming";

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-6xl space-y-6 pb-12">
        {/* Hero */}
        <section className="relative overflow-hidden rounded-3xl border border-border/50 bg-gradient-to-br from-primary/15 via-background to-orange-500/10 p-5 sm:p-8">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-primary/15 blur-3xl" />
          <div className="relative space-y-4">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                <CalendarDays className="h-3.5 w-3.5" /> Discover
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">Find your next experience</h1>
              <p className="mt-1 text-sm text-muted-foreground">Concerts, parties, conferences and more. Book in seconds.</p>
            </div>

            <div className="relative max-w-xl">
              <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search by event, venue or city…"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full rounded-2xl border border-border/60 bg-background/90 py-3 pl-11 pr-10 text-sm shadow-sm outline-none backdrop-blur transition-all focus:border-primary focus:ring-4 focus:ring-primary/10"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm("")}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-muted text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Filters */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 scrollbar-none">
            {["all", ...categories].map((c) => (
              <button
                key={c}
                onClick={() => setCategory(c)}
                className={cn(
                  "shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium capitalize transition-colors",
                  category === c
                    ? "border-primary bg-primary text-primary-foreground shadow-sm"
                    : "border-border/60 bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground",
                )}
              >
                {c === "all" ? "All categories" : c}
              </button>
            ))}
          </div>
          <div className="flex shrink-0 items-center gap-1 rounded-full border border-border/60 bg-muted/40 p-1">
            <SlidersHorizontal className="ml-2 h-3.5 w-3.5 text-muted-foreground" />
            {WHEN_OPTIONS.map((w) => (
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
        </div>

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{loading ? "Loading events…" : `${total ?? events.length} event${(total ?? events.length) === 1 ? "" : "s"} found`}</span>
          {filtersActive && (
            <button onClick={clearFilters} className="font-medium text-primary hover:underline">Clear filters</button>
          )}
        </div>

        {/* Results */}
        {loading && page === 0 ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="space-y-3 rounded-2xl border border-border/40 p-0">
                <Skeleton className="aspect-[16/9] rounded-t-2xl rounded-b-none" />
                <div className="space-y-2 px-4 pb-4">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                  <Skeleton className="h-3 w-2/3" />
                </div>
              </div>
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border/60 bg-muted/20 py-20 text-center">
            <Ticket className="mx-auto mb-3 h-12 w-12 text-muted-foreground/30" />
            <h3 className="text-lg font-semibold">No events found</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {filtersActive ? "Try a different search or clear the filters." : "Check back soon for new events."}
            </p>
            {filtersActive && (
              <button onClick={clearFilters} className="mt-4 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground">
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((event, index) => (
              <motion.div
                key={event.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: (index % EVENTS_PER_PAGE) * 0.05 }}
                className="h-full"
              >
                <EventCard event={event} className="h-full" />
              </motion.div>
            ))}
          </div>
        )}

        {/* Fixed-height footer so the page never jumps when the loader shows or hides. */}
        <div ref={observerTarget} className="relative mt-2 h-14 w-full" aria-live="polite">
          <div
            className={cn(
              "pointer-events-none absolute inset-0 flex items-center justify-center gap-2 text-xs text-muted-foreground transition-opacity duration-200",
              fetchingMore ? "opacity-100" : "opacity-0",
            )}
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading more events…
          </div>
          {!hasMore && !fetchingMore && events.length > EVENTS_PER_PAGE && (
            <p className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground">You've seen all events</p>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
};

export default BrowseEvents;
