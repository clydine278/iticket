import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Ticket, Users, Calendar, Award, Sparkles, Search, ArrowRight, LayoutDashboard,
  ShieldCheck, QrCode, Zap, MapPin, Star,
} from "lucide-react";
import { motion } from "framer-motion";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { format } from "date-fns";
import { formatPrize } from "@/lib/utils";
import EventCard from "@/components/EventCard";
import EventBanner from "@/components/EventBanner";

const features = [
  {
    icon: Ticket,
    title: "Tickets in seconds",
    desc: "Browse events, pay securely with Paystack and get a QR ticket instantly.",
    cta: "Explore events",
    link: "/buy-tickets",
    tone: "from-primary/20 to-orange-500/5 text-primary",
  },
  {
    icon: Search,
    title: "Book entertainers",
    desc: "Organizers find DJs, MCs, artists and more, compare prices and book directly.",
    cta: "Find talent",
    link: "/book-artist",
    tone: "from-sky-500/20 to-sky-500/5 text-sky-500",
  },
  {
    icon: Sparkles,
    title: "Win challenges",
    desc: "Show off your skills, compete with others and win cash prizes or tickets.",
    cta: "Join a challenge",
    link: "/challenges",
    tone: "from-emerald-500/20 to-emerald-500/5 text-emerald-500",
  },
];

const steps = [
  { icon: Search, title: "Find an event", text: "Search by name, city or category." },
  { icon: ShieldCheck, title: "Pay securely", text: "Card, transfer or USSD via Paystack." },
  { icon: QrCode, title: "Show your QR", text: "Scan in at the gate. That's it." },
];

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5 } },
};
const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.1 } } };

const Index = () => {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const [events, setEvents] = useState<any[]>([]);
  const [artists, setArtists] = useState<any[]>([]);
  const [challenges, setChallenges] = useState<any[]>([]);
  const [counts, setCounts] = useState({ events: 0, artists: 0, challenges: 0 });

  useEffect(() => {
    const fetchAll = async () => {
      const nowIso = new Date().toISOString();
      const [evRes, arRes, chRes, evCount, arCount, chCount] = await Promise.all([
        supabase
          .from("events")
          .select("id, title, date, venue, city, category, banner_url, ticket_types(price, quantity, sold)")
          .eq("status", "published")
          .gte("date", nowIso)
          .order("date", { ascending: true })
          .limit(6),
        supabase.from("profiles").select("*").eq("account_type", "artist").eq("artist_fee_paid", true).limit(8),
        supabase.from("challenges").select("*").eq("status", "active").order("created_at", { ascending: false }).limit(3),
        supabase.from("events").select("id", { count: "exact", head: true }).eq("status", "published").gte("date", nowIso),
        supabase.from("profiles").select("id", { count: "exact", head: true }).eq("account_type", "artist").eq("artist_fee_paid", true),
        supabase.from("challenges").select("id", { count: "exact", head: true }).eq("status", "active"),
      ]);
      setEvents(evRes.data || []);
      setArtists(arRes.data || []);
      setChallenges(chRes.data || []);
      setCounts({
        events: evCount.count ?? (evRes.data || []).length,
        artists: arCount.count ?? (arRes.data || []).length,
        challenges: chCount.count ?? (chRes.data || []).length,
      });
    };
    fetchAll();
  }, []);

  const statItems = [
    { icon: Calendar, value: counts.events, label: "Upcoming events" },
    { icon: Users, value: counts.artists, label: "Entertainers" },
    { icon: Award, value: counts.challenges, label: "Live challenges" },
  ];

  const featured = events[0];
  const firstName =
    (user?.user_metadata?.full_name || user?.user_metadata?.username || user?.email?.split("@")[0] || "").split(" ")[0];

  const handleArtistClick = (artistId: string) => {
    if (!artistId) return;
    navigate(user ? `/dashboard/artist/${artistId}` : `/artist/${artistId}`);
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      {/* ============ HERO ============ */}
      <section className="relative overflow-hidden bg-hero text-hero-foreground">
        {/* background glow */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -left-32 -top-32 h-[28rem] w-[28rem] rounded-full bg-primary/20 blur-[120px]" />
          <div className="absolute -bottom-40 right-0 h-[26rem] w-[26rem] rounded-full bg-orange-500/20 blur-[120px]" />
        </div>

        <div className="container relative z-10 grid items-center gap-10 py-16 md:py-24 lg:grid-cols-2">
          <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            {featured && (
              <Link
                to={`/event/${featured.id}`}
                className="group mb-5 inline-flex max-w-full items-center gap-2 text-xs text-white/60 transition-colors hover:text-white"
              >
                <span className="font-semibold uppercase tracking-wider text-primary">Next up</span>
                <span className="truncate">
                  {featured.title} · {format(new Date(featured.date), "MMM d")}
                </span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </Link>
            )}

            <h1 className=" font-display text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
              Your night out,{" "}
              <span className="bg-gradient-to-r from-primary via-orange-400 to-amber-300 bg-clip-text text-transparent">
                all in one place.
              </span>
            </h1>
            <p className="mt-4 max-w-lg text-sm text-white/65 sm:text-base">
              Discover the hottest events, book top entertainers and join music challenges with secure payments and instant QR tickets.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              {user && !authLoading ? (
                <>
                  <Link to="/dashboard">
                    <Button size="lg" className="h-12 gap-2 rounded-full px-6 text-sm font-semibold shadow-lg shadow-primary/30">
                      <LayoutDashboard className="h-4 w-4" /> Go to your dashboard
                    </Button>
                  </Link>
                  <Link to="/buy-tickets">
                    <Button size="lg" variant="outline" className="h-12 rounded-full border-white/20 bg-white/5 px-6 text-sm text-white hover:bg-white/10 hover:text-white">
                      Browse events
                    </Button>
                  </Link>
                </>
              ) : (
                <>
                  <Link to="/buy-tickets">
                    <Button size="lg" className="h-12 gap-2 rounded-full px-6 text-sm font-semibold shadow-lg shadow-primary/30">
                      Get tickets <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                  <Link to="/create-account">
                    <Button size="lg" variant="outline" className="h-12 rounded-full border-white/20 bg-white/5 px-6 text-sm text-white hover:bg-white/10 hover:text-white">
                      Create free account
                    </Button>
                  </Link>
                </>
              )}
            </div>
            {user && firstName && (
              <p className="mt-3 text-xs text-white/50">Welcome back, {firstName} 👋</p>
            )}

            {/* stats */}
            <div className="mt-10 grid max-w-md grid-cols-3 gap-4 border-t border-white/10 pt-6">
              {statItems.map((s) => (
                <div key={s.label}>
                  <p className="font-display text-2xl font-bold sm:text-3xl">{s.value}</p>
                  <p className="text-[11px] text-white/55 sm:text-xs">{s.label}</p>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Featured event preview */}
          <motion.div
            initial={{ opacity: 0, y: 40, rotate: 2 }}
            animate={{ opacity: 1, y: 0, rotate: 0 }}
            transition={{ duration: 0.7, delay: 0.15 }}
            className="relative mx-auto hidden w-full max-w-md lg:block"
          >
            <div className="absolute -inset-4 rounded-[2rem] bg-gradient-to-br from-primary/40 to-orange-500/10 blur-2xl" />
            {featured ? (
              <Link
                to={`/event/${featured.id}`}
                className="relative block overflow-hidden rounded-3xl border border-white/10 bg-white/5 shadow-2xl backdrop-blur"
              >
                <EventBanner src={featured.banner_url} alt={featured.title} className="aspect-[16/10] w-full" />
                <div className="space-y-2 p-5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                    <Star className="h-3 w-3" /> Featured
                  </span>
                  <h3 className="font-display text-lg font-bold">{featured.title}</h3>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/60">
                    <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5" />{format(new Date(featured.date), "EEE, MMM d")}</span>
                    {featured.venue && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{featured.venue}</span>}
                  </div>
                </div>
              </Link>
            ) : (
              <div className="relative flex aspect-[4/3] flex-col items-center justify-center gap-3 rounded-3xl border border-white/10 bg-white/5 backdrop-blur">
                <Ticket className="h-12 w-12 text-primary" />
                <p className="text-sm text-white/60">New events are coming soon</p>
              </div>
            )}
          </motion.div>
        </div>
      </section>

      {/* ============ FEATURES ============ */}
      <section className="container py-16 md:py-20">
        <div className="mx-auto mb-10 max-w-xl text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">Everything you need</p>
          <h2 className="mt-2 font-display text-2xl font-bold sm:text-3xl">One app for the whole experience</h2>
        </div>
        <motion.div initial="hidden" whileInView="show" viewport={{ once: true }} variants={stagger} className="grid gap-5 md:grid-cols-3">
          {features.map((f) => (
            <motion.div key={f.title} variants={fadeUp}>
              <Link
                to={f.link}
                className="group flex h-full flex-col rounded-3xl border border-border/60 bg-card p-6 transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-xl"
              >
                <div className={`mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${f.tone}`}>
                  <f.icon className="h-6 w-6" />
                </div>
                <h3 className="font-display text-lg font-bold">{f.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
                <span className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-primary">
                  {f.cta} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* ============ EVENTS ============ */}
      {events.length > 0 && (
        <section className="border-y border-border/50 bg-muted/30 py-16 md:py-20">
          <div className="container">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">Happening soon</p>
                <h2 className="mt-2 font-display text-2xl font-bold sm:text-3xl">Upcoming events</h2>
              </div>
              <Link to="/buy-tickets" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
                View all events <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <motion.div initial="hidden" animate="show" variants={stagger} className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {events.map((event) => (
                <motion.div key={event.id} variants={fadeUp} className="h-full">
                  <EventCard event={event} to={`/event/${event.id}`} className="h-full" />
                </motion.div>
              ))}
            </motion.div>
          </div>
        </section>
      )}

      {/* ============ HOW IT WORKS ============ */}
      <section className="container py-16 md:py-20">
        <div className="mx-auto mb-10 max-w-xl text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">How it works</p>
          <h2 className="mt-2 font-display text-2xl font-bold sm:text-3xl">From discovery to the dance floor</h2>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {steps.map((s, i) => (
            <div key={s.title} className="relative rounded-3xl border border-border/60 p-6">
              <span className="absolute right-5 top-4 font-display text-5xl font-bold text-muted-foreground/10">{i + 1}</span>
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <s.icon className="h-5 w-5" />
              </div>
              <h3 className="font-display font-bold">{s.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ============ ENTERTAINERS ============ */}
      {artists.length > 0 && (
        <section className="relative overflow-hidden bg-hero py-16 text-hero-foreground md:py-20">
          <div className="pointer-events-none absolute right-0 top-0 h-80 w-80 rounded-full bg-primary/20 blur-[120px]" />
          <div className="container relative">
            <div className="mb-10 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">For organizers</p>
                <h2 className="mt-2 font-display text-2xl font-bold sm:text-3xl">Hire talented entertainers</h2>
              </div>
              <Link to="/book-artist" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
                See all <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <motion.div initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.05 }} variants={stagger} className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {artists.map((artist) => (
                <motion.div key={artist.id} variants={fadeUp}>
                  <button
                    type="button"
                    onClick={() => handleArtistClick(artist.id)}
                    className="group w-full overflow-hidden rounded-3xl border border-white/10 bg-white/[0.03] text-left transition-all duration-300 hover:-translate-y-1 hover:border-primary/40"
                  >
                    <div className="relative aspect-square overflow-hidden">
                      {artist.avatar_url ? (
                        <img
                          src={artist.avatar_url}
                          alt={artist.stage_name || artist.full_name}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary/30 to-white/5">
                          <span className="font-display text-3xl font-bold text-primary">
                            {(artist.stage_name || artist.full_name || "EN").slice(0, 2).toUpperCase()}
                          </span>
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/80 to-transparent" />
                      <span className="absolute bottom-3 left-3 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-semibold backdrop-blur">
                        {artist.artist_category || artist.services?.[0] || "Entertainer"}
                      </span>
                    </div>
                    <div className="space-y-1 p-4">
                      <h3 className="truncate text-sm font-bold">{artist.stage_name || artist.full_name || "Entertainer"}</h3>
                      <p className="flex items-center gap-1 truncate text-[11px] text-white/50">
                        <MapPin className="h-3 w-3 shrink-0" />
                        {[artist.city, artist.country].filter(Boolean).join(", ") || "Nigeria"}
                      </p>
                      <p className="pt-1 text-sm font-semibold text-primary">
                        {Number(artist.booking_price) > 0 ? `From ₦${Number(artist.booking_price).toLocaleString()}` : "Price on request"}
                      </p>
                    </div>
                  </button>
                </motion.div>
              ))}
            </motion.div>
          </div>
        </section>
      )}

      {/* ============ CHALLENGES ============ */}
      {challenges.length > 0 && (
        <section className="container py-16 md:py-20">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">Compete & win</p>
              <h2 className="mt-2 font-display text-2xl font-bold sm:text-3xl">Live challenges</h2>
            </div>
            <Link to="/challenges" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
              All challenges <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <motion.div initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.05 }} variants={stagger} className="grid gap-5 md:grid-cols-3">
            {challenges.map((ch) => (
              <motion.div key={ch.id} variants={fadeUp}>
                <Link
                  to={`/challenge/${ch.id}`}
                  className="group flex h-full flex-col overflow-hidden rounded-3xl border border-border/60 bg-card transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
                >
                  <div className="relative">
                    <EventBanner src={ch.banner_url} alt={ch.title} className="aspect-[16/9] w-full" />
                    {ch.prize && (
                      <span className="absolute right-3 top-3 z-[2] rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground shadow-lg">
                        {formatPrize(ch.prize)}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <h3 className="font-display font-bold">{ch.title}</h3>
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{ch.description || ""}</p>
                    <div className="mt-auto flex items-center justify-between pt-4 text-xs">
                      <span className="text-muted-foreground">
                        {ch.end_date ? `Ends ${format(new Date(ch.end_date), "d MMM yyyy")}` : `${ch.participants_count || 0} participants`}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-primary">
                        Join now <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                      </span>
                    </div>
                  </div>
                </Link>
              </motion.div>
            ))}
          </motion.div>
        </section>
      )}

      {/* ============ CTA ============ */}
      <section className="container pb-16 md:pb-20">
        <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-primary via-orange-500 to-amber-500 p-8 text-white shadow-2xl shadow-primary/20 sm:p-12">
          <div className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-white/10" />
          <div className="absolute -bottom-16 left-1/3 h-40 w-40 rounded-full bg-white/10" />
          <div className="relative flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div>
              <h2 className="font-display text-2xl font-bold sm:text-3xl">
                {user ? "Ready for your next event?" : "Hosting an event?"}
              </h2>
              <p className="mt-2 max-w-md text-sm text-white/85">
                {user
                  ? "Head to your dashboard to see your tickets, bookings and challenges."
                  : "Create an organizer account, sell tickets online and check guests in with QR codes."}
              </p>
            </div>
            <Link to={user ? "/dashboard" : "/create-account"}>
              <Button size="lg" variant="secondary" className="h-12 gap-2 rounded-full bg-white px-6 font-semibold text-primary hover:bg-white/90">
                {user ? <><LayoutDashboard className="h-4 w-4" /> Open dashboard</> : <><Zap className="h-4 w-4" /> Get started free</>}
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
};

export default Index;
