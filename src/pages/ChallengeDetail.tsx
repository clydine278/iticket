import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { differenceInCalendarDays, format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import DashboardLayout from "@/layouts/DashboardLayout";
import EventBanner from "@/components/EventBanner";
import { Button } from "@/components/ui/button";
import { cn, formatPrize } from "@/lib/utils";
import { toast } from "sonner";
import {
  Trophy, Users, CalendarDays, Music, ExternalLink, ArrowRight, Share2, Timer, ListChecks, Video, Upload, Award,
  ArrowLeft, Flag,
} from "lucide-react";

const ChallengeDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const [challenge, setChallenge] = useState<any>(null);
  const [creator, setCreator] = useState<any>(null);
  const [entryCount, setEntryCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    (async () => {
      const { data } = await supabase.from("challenges").select("*").eq("id", id).maybeSingle();
      setChallenge(data);
      if (data) {
        const [{ data: c }, { count }] = await Promise.all([
          supabase.from("profiles").select("id, full_name, stage_name, avatar_url, account_type").eq("id", data.creator_id).maybeSingle(),
          supabase.from("challenge_entries").select("id", { count: "exact", head: true }).eq("challenge_id", data.id),
        ]);
        setCreator(c);
        setEntryCount(count ?? data.participants_count ?? 0);
      }
      setLoading(false);
    })();
  }, [id]);

  const wrap = (children: React.ReactNode) =>
    user ? <DashboardLayout>{children}</DashboardLayout> : (
      <div className="flex min-h-screen flex-col bg-background">
        <Navbar />
        <main className="container flex-1 py-6 sm:py-8">{children}</main>
        <Footer />
      </div>
    );

  if (authLoading || loading) {
    return wrap(
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="h-72 animate-pulse rounded-3xl bg-muted/50" />
        <div className="h-48 animate-pulse rounded-3xl bg-muted/50" />
      </div>,
    );
  }

  if (!challenge) {
    return wrap(
      <div className="mx-auto max-w-md rounded-3xl border border-border/60 bg-card px-6 py-14 text-center">
        <Trophy className="mx-auto mb-4 h-10 w-10 text-muted-foreground/40" />
        <h1 className="font-display text-xl font-bold">Challenge not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">It may have been removed.</p>
        <Button asChild className="mt-6 rounded-full"><Link to={user ? "/dashboard/browse-challenges" : "/challenges"}>See all challenges</Link></Button>
      </div>,
    );
  }

  const now = new Date();
  const start = challenge.start_date ? new Date(challenge.start_date) : null;
  const end = challenge.end_date ? new Date(challenge.end_date) : null;
  const notStarted = !!start && start > now;
  const ended = !!end && end < now;
  const daysLeft = end ? differenceInCalendarDays(end, now) : null;
  const prize = formatPrize(challenge.prize);
  const creatorName = creator?.stage_name || creator?.full_name;
  const isOwner = user?.id === challenge.creator_id;

  // Progress through the challenge window
  const pct = start && end ? Math.min(100, Math.max(0, ((+now - +start) / (+end - +start)) * 100)) : null;

  const join = () => {
    if (!user) { navigate("/login", { state: { redirectTo: `/dashboard/browse-challenges?q=${encodeURIComponent(challenge.title)}` } }); return; }
    navigate(`/dashboard/browse-challenges?q=${encodeURIComponent(challenge.title)}`);
  };

  const share = async () => {
    const url = `${window.location.origin}/challenge/${challenge.id}`;
    try {
      if (navigator.share) await navigator.share({ title: challenge.title, text: `Join the ${challenge.title} challenge on iticket`, url });
      else { await navigator.clipboard.writeText(url); toast.success("Link copied"); }
    } catch { /* cancelled */ }
  };

  return wrap(
    <div className="mx-auto max-w-5xl space-y-6 pb-10">
      <button onClick={() => (window.history.length > 1 ? navigate(-1) : navigate(user ? "/dashboard/browse-challenges" : "/challenges"))}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back
      </button>

      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-border/60 bg-card">
        <div className="relative">
          <EventBanner src={challenge.banner_url} alt={challenge.title} className="aspect-[16/7] w-full sm:aspect-[16/6]" />
          <div className="absolute inset-0 bg-gradient-to-t from-card via-card/40 to-transparent" />
          <div className="absolute left-4 top-4 flex gap-2">
            <span className={cn("rounded-full px-3 py-1 text-xs font-semibold backdrop-blur",
              ended ? "bg-background/80 text-muted-foreground" : notStarted ? "bg-sky-500/90 text-white" : "bg-emerald-500/90 text-white")}>
              {ended ? "Ended" : notStarted ? "Starting soon" : "Live now"}
            </span>
          </div>
        </div>
        <div className="relative -mt-16 px-5 pb-6 sm:-mt-20 sm:px-8">
          <motion.h1 initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="font-display text-3xl font-bold leading-tight sm:text-4xl">
            {challenge.title}
          </motion.h1>
          {creatorName && (
            <div className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
              {creator?.avatar_url ? <img src={creator.avatar_url} alt="" className="h-7 w-7 rounded-full object-cover" /> :
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">{creatorName.slice(0, 1)}</div>}
              by{" "}
              {creator?.account_type === "artist" ? (
                <Link to={user ? `/dashboard/artist/${creator.id}` : `/artist/${creator.id}`} className="font-semibold text-foreground hover:text-primary">{creatorName}</Link>
              ) : <span className="font-semibold text-foreground">{creatorName}</span>}
            </div>
          )}

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { icon: Trophy, label: "Prize", value: prize || "Bragging rights", tone: "text-amber-500" },
              { icon: Users, label: "Entries", value: entryCount.toLocaleString(), tone: "text-sky-500" },
              { icon: Timer, label: ended ? "Ended" : notStarted ? "Starts" : "Time left",
                value: ended ? (end ? format(end, "d MMM") : "—") : notStarted ? format(start!, "d MMM") : daysLeft === null ? "Open" : daysLeft <= 0 ? "Last day" : `${daysLeft} day${daysLeft === 1 ? "" : "s"}`, tone: "text-rose-500" },
              { icon: Music, label: "Song", value: challenge.song_title || "Any", tone: "text-violet-500" },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl border border-border/60 bg-background/60 p-3 backdrop-blur">
                <s.icon className={cn("mb-1.5 h-4 w-4", s.tone)} />
                <p className="truncate font-display text-base font-bold">{s.value}</p>
                <p className="text-[11px] text-muted-foreground">{s.label}</p>
              </div>
            ))}
          </div>

          {pct !== null && !notStarted && (
            <div className="mt-4">
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8 }} className={cn("h-full rounded-full", ended ? "bg-muted-foreground" : "bg-primary")} />
              </div>
              <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
                <span>{format(start!, "d MMM")}</span><span>{format(end!, "d MMM yyyy")}</span>
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-2">
            {isOwner ? (
              <Button asChild className="h-11 gap-2 rounded-xl px-6"><Link to={`/dashboard/submissions?challenge=${challenge.id}`}>Review entries <ArrowRight className="h-4 w-4" /></Link></Button>
            ) : (
              <Button onClick={join} disabled={ended} className="h-11 gap-2 rounded-xl px-6 font-semibold">
                {ended ? "Challenge ended" : notStarted ? "Get ready" : user ? "Join challenge" : "Sign in to join"} {!ended && <ArrowRight className="h-4 w-4" />}
              </Button>
            )}
            <Button variant="outline" onClick={share} className="h-11 gap-2 rounded-xl"><Share2 className="h-4 w-4" /> Share</Button>
            {challenge.song_url && (
              <Button asChild variant="outline" className="h-11 gap-2 rounded-xl">
                <a href={challenge.song_url} target="_blank" rel="noopener noreferrer"><Music className="h-4 w-4" /> Listen <ExternalLink className="h-3.5 w-3.5" /></a>
              </Button>
            )}
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <section className="rounded-3xl border border-border/60 bg-card p-5 sm:p-6">
            <h2 className="font-display text-lg font-bold">About</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-7 text-muted-foreground">{challenge.description || "Show off your talent to this song for a chance to win."}</p>
          </section>

          {challenge.rules && (
            <section className="rounded-3xl border border-border/60 bg-card p-5 sm:p-6">
              <h2 className="flex items-center gap-2 font-display text-lg font-bold"><ListChecks className="h-5 w-5 text-primary" /> Rules</h2>
              <ul className="mt-3 space-y-2">
                {challenge.rules.split(/\n+/).map((r: string) => r.replace(/^[-•*\d.)\s]+/, "").trim()).filter(Boolean).map((r: string, i: number) => (
                  <li key={i} className="flex gap-3 text-sm text-muted-foreground">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">{i + 1}</span>
                    <span className="leading-6">{r}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
          <div className="rounded-3xl border border-border/60 bg-card p-5">
            <h2 className="font-display text-base font-bold">How to enter</h2>
            <div className="mt-4 space-y-4">
              {[
                { icon: Video, title: "Record your video", text: challenge.song_title ? `Use "${challenge.song_title}".` : "Follow the rules above." },
                { icon: Upload, title: "Post and submit the link", text: "Post it on TikTok, Instagram or YouTube, then paste the link here." },
                { icon: Award, title: "Winner announced", text: end ? `Results after ${format(end, "d MMM")}.` : "The creator picks the winner." },
              ].map((s, i) => (
                <div key={s.title} className="flex gap-3">
                  <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <s.icon className="h-4 w-4" />
                    {i < 2 && <span className="absolute left-1/2 top-8 h-4 w-px -translate-x-1/2 bg-border" />}
                  </div>
                  <div>
                    <p className="text-sm font-medium">{s.title}</p>
                    <p className="text-xs text-muted-foreground">{s.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          {(start || end) && (
            <div className="rounded-3xl border border-border/60 bg-card p-5 text-sm">
              <h2 className="mb-3 flex items-center gap-2 font-display text-base font-bold"><CalendarDays className="h-4 w-4 text-primary" /> Dates</h2>
              {start && <p className="flex justify-between py-1"><span className="text-muted-foreground">Opens</span><span className="font-medium">{format(start, "d MMM yyyy, h:mm a")}</span></p>}
              {end && <p className="flex justify-between py-1"><span className="text-muted-foreground">Closes</span><span className="font-medium">{format(end, "d MMM yyyy, h:mm a")}</span></p>}
            </div>
          )}
          <p className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground"><Flag className="h-3 w-3" /> See something wrong? <Link to="/support" className="underline">Report it</Link></p>
        </aside>
      </div>
    </div>,
  );
};

export default ChallengeDetail;
