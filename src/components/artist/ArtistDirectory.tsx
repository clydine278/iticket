import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { Search, MapPin, Mic2, X, BadgeCheck, ArrowUpRight, SlidersHorizontal, Images } from "lucide-react";

const categories = ["All", "Singer", "Comedian", "Dancer", "DJ", "Producer", "Rapper", "Drummer", "MC", "Band"];

const nigerianStates = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River", "Delta",
  "Ebonyi", "Edo", "Ekiti", "Enugu", "FCT", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi",
  "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers", "Sokoto",
  "Taraba", "Yobe", "Zamfara",
];

const priceRanges = [
  { id: "any", label: "Any budget", min: 0, max: Infinity },
  { id: "50", label: "Up to ₦50k", min: 0, max: 50000 },
  { id: "100", label: "₦50k – ₦100k", min: 50000, max: 100000 },
  { id: "200", label: "₦100k – ₦200k", min: 100000, max: 200000 },
  { id: "500", label: "₦200k – ₦500k", min: 200000, max: 500000 },
  { id: "500+", label: "₦500k+", min: 500000, max: Infinity },
];

type Artist = {
  id: string; stage_name: string | null; full_name: string | null; avatar_url: string | null; city: string | null;
  country: string | null; artist_category: string | null; services: string[] | null; booking_price: string | null;
  bio: string | null; gallery_images: string[] | null; video_urls: string[] | null;
};

const priceOf = (a: Artist) => {
  const n = Number(String(a.booking_price ?? "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
};
const nameOf = (a: Artist) => a.stage_name || a.full_name || "Entertainer";
const roleOf = (a: Artist) => a.artist_category || a.services?.[0] || "Entertainer";

export default function ArtistDirectory({ linkBase = "/dashboard/artist" }: { linkBase?: string }) {
  const [artists, setArtists] = useState<Artist[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [state, setState] = useState("all");
  const [price, setPrice] = useState("any");
  const [sort, setSort] = useState<"new" | "low" | "high">("new");

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("account_type", "artist")
        .eq("artist_fee_paid", true)
        .order("created_at", { ascending: false });
      if (error) toast({ title: "Couldn't load entertainers", description: error.message, variant: "destructive" });
      setArtists((data || []) as unknown as Artist[]);
      setLoading(false);
    })();
  }, []);

  const range = priceRanges.find((r) => r.id === price)!;
  const filtersOn = search || category !== "All" || state !== "all" || price !== "any";
  const clear = () => { setSearch(""); setCategory("All"); setState("all"); setPrice("any"); };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = artists.filter((a) => {
      const hay = `${nameOf(a)} ${a.city || ""} ${roleOf(a)} ${(a.services || []).join(" ")}`.toLowerCase();
      if (q && !hay.includes(q)) return false;
      if (category !== "All" && !`${a.artist_category || ""} ${(a.services || []).join(" ")}`.toLowerCase().includes(category.toLowerCase())) return false;
      if (state !== "all" && !`${a.city || ""}`.toLowerCase().includes(state.toLowerCase())) return false;
      if (price !== "any") {
        const p = priceOf(a);
        if (p === null || p < range.min || p > range.max) return false;
      }
      return true;
    });
    if (sort === "low") list.sort((a, b) => (priceOf(a) ?? Infinity) - (priceOf(b) ?? Infinity));
    if (sort === "high") list.sort((a, b) => (priceOf(b) ?? -1) - (priceOf(a) ?? -1));
    return list;
  }, [artists, search, category, state, price, sort, range]);

  return (
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Hero */}
        <div className="relative overflow-hidden rounded-3xl border border-border/60 bg-card p-6 sm:p-8">
          <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-primary/25 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 left-10 h-48 w-48 rounded-full bg-violet-500/15 blur-3xl" />
          <div className="relative">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              <Mic2 className="h-3.5 w-3.5" /> {loading ? "…" : artists.length} verified entertainers
            </span>
            <h1 className="mt-3 font-display text-2xl font-bold sm:text-3xl">Hire an entertainer</h1>
            <p className="mt-1 max-w-lg text-sm text-muted-foreground">
              Singers, DJs, comedians and more for your next event. Send a request, they accept, you pay securely here.
            </p>
            <div className="relative mt-5">
              <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, city or skill…"
                className="h-12 rounded-xl border-border/60 bg-background/60 pl-11 text-sm"
              />
              {search && (
                <button onClick={() => setSearch("")} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:text-foreground" aria-label="Clear search">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Categories */}
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={cn(
                "shrink-0 rounded-full border px-4 py-2 text-xs font-medium transition-colors",
                category === c ? "border-primary bg-primary text-primary-foreground" : "border-border/60 text-muted-foreground hover:border-border hover:text-foreground",
              )}
            >
              {c}
            </button>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <SlidersHorizontal className="mr-1 h-4 w-4 text-muted-foreground" />
          <Select value={state} onValueChange={setState}>
            <SelectTrigger className="h-9 w-auto min-w-[150px] gap-2 rounded-full text-xs">
              <MapPin className="h-3.5 w-3.5 text-muted-foreground" /><SelectValue placeholder="Any state" />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              <SelectItem value="all">Any state</SelectItem>
              {nigerianStates.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={price} onValueChange={setPrice}>
            <SelectTrigger className="h-9 w-auto min-w-[140px] rounded-full text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>{priceRanges.map((r) => <SelectItem key={r.id} value={r.id}>{r.label}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={sort} onValueChange={(v) => setSort(v as typeof sort)}>
            <SelectTrigger className="h-9 w-auto min-w-[140px] rounded-full text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="new">Newest first</SelectItem>
              <SelectItem value="low">Price: low to high</SelectItem>
              <SelectItem value="high">Price: high to low</SelectItem>
            </SelectContent>
          </Select>
          {filtersOn && (
            <button onClick={clear} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground">
              <X className="h-3.5 w-3.5" /> Clear
            </button>
          )}
          <span className="ml-auto text-xs text-muted-foreground">
            {loading ? "" : `${filtered.length} ${filtered.length === 1 ? "entertainer" : "entertainers"}`}
          </span>
        </div>

        {/* Grid */}
        {loading ? (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => <div key={i} className="aspect-[3/4] animate-pulse rounded-2xl bg-muted/50" />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border/60 px-6 py-14 text-center">
            <Mic2 className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
            <p className="font-medium">No entertainers match that</p>
            <p className="mt-1 text-sm text-muted-foreground">Try another category or a wider budget.</p>
            {filtersOn && <Button variant="outline" onClick={clear} className="mt-4 rounded-full">Clear filters</Button>}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {filtered.map((a, i) => {
              const p = priceOf(a);
              const media = (a.gallery_images?.length || 0) + (a.video_urls?.length || 0);
              return (
                <motion.div key={a.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.03 }}>
                  <Link
                    to={`${linkBase}/${a.id}`}
                    className="group relative block aspect-[3/4] overflow-hidden rounded-2xl border border-border/60 bg-muted transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-xl"
                  >
                    {a.avatar_url ? (
                      <img src={a.avatar_url} alt={nameOf(a)} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-primary/30 via-muted to-muted">
                        <span className="font-display text-4xl font-extrabold text-primary/70">{nameOf(a).slice(0, 2).toUpperCase()}</span>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />

                    <div className="absolute left-3 right-3 top-3 flex items-start justify-between">
                      <span className="rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-white backdrop-blur">{roleOf(a)}</span>
                      {media > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-1 text-[10px] text-white backdrop-blur">
                          <Images className="h-3 w-3" /> {media}
                        </span>
                      )}
                    </div>

                    <div className="absolute inset-x-0 bottom-0 p-3.5 text-white">
                      <p className="flex items-center gap-1 truncate font-display text-base font-bold">
                        {nameOf(a)} <BadgeCheck className="h-4 w-4 shrink-0 text-primary" />
                      </p>
                      {(a.city || a.country) && (
                        <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-white/70">
                          <MapPin className="h-3 w-3 shrink-0" /> {[a.city, a.country].filter(Boolean).join(", ")}
                        </p>
                      )}
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <span className="text-xs">
                          {p ? <><span className="text-white/60">From </span><b className="text-sm">₦{p.toLocaleString()}</b></> : <span className="text-white/70">Price on request</span>}
                        </span>
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform group-hover:rotate-45">
                          <ArrowUpRight className="h-4 w-4" />
                        </span>
                      </div>
                    </div>
                  </Link>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
  );
}
