import { useEffect, useState, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import { motion, AnimatePresence } from "framer-motion";
import DashboardLayout from "@/layouts/DashboardLayout";
import { supabase } from "@/integrations/supabase/client";
import { verifyPayment } from "@/lib/payments";
import { useAuth } from "@/contexts/AuthContext";
import EventBanner from "@/components/EventBanner";
import { formatPrize, cn } from "@/lib/utils";
import { differenceInCalendarDays, format } from "date-fns";
import { toast } from "@/hooks/use-toast";
import {
  Trophy, Music, Users, Search, Upload, CreditCard,
  Loader2, Clock, CheckCircle2, ArrowRight, ExternalLink,
} from "lucide-react";

interface Challenge {
  id: string;
  title: string;
  description: string | null;
  banner_url: string | null;
  song_title: string | null;
  song_url?: string | null;
  rules?: string | null;
  status: string;
  created_at: string;
  creator_id?: string;
  challenge_entries: { id: string; status: string; video_url: string | null; user_id?: string }[];
  entry_fee: number;
  prize_pool: number;
  prize?: string | number | null;
  end_date?: string | null;
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.08, delayChildren: 0.1 } },
};

const cardVariants = {
  hidden: { opacity: 0, y: 30, scale: 0.95 },
  visible: { opacity: 1, y: 0, scale: 1, transition: { type: "spring" as const, stiffness: 200, damping: 20 } },
};

const BrowseChallenges = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [userPayments, setUserPayments] = useState<Set<string>>(new Set());
  const [userEntries, setUserEntries] = useState<Map<string, { status: string; video_url: string | null }>>(new Map());
  const [globalEntryFee, setGlobalEntryFee] = useState<number>(0);
  const [search, setSearch] = useState(() => searchParams.get("q") || "");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [videoUrl, setVideoUrl] = useState("");
  const [selectedChallenge, setSelectedChallenge] = useState<Challenge | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [tab, setTab] = useState<"all" | "joined">("all");

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const { data: feeData } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "challenge_entry_fee")
        .maybeSingle();
      const fee = feeData ? Number(feeData.value) : 0;
      setGlobalEntryFee(fee);

      const { data: challs, error } = await supabase
        .from("challenges")
        .select(`
          id, title, description, banner_url, song_title, song_url, rules, status, created_at, creator_id, prize, end_date,
          challenge_entries(id, status, video_url, user_id)
        `)
        .eq("status", "active")
        .order("created_at", { ascending: false });

      if (error) throw error;

      const mapped = (challs || []).map((c: any) => {
        const entries = c.challenge_entries || [];
        return {
          ...c,
          entry_fee: fee,
          prize_pool: fee > 0 ? entries.length * fee * 0.8 : 50000,
          challenge_entries: entries,
        } as Challenge;
      });
      setChallenges(mapped);

      if (user) {
        const { data: userEntriesData } = await supabase
          .from("challenge_entries")
          .select("challenge_id, status, video_url")
          .eq("user_id", user.id);

        // Paid entry fees (recorded by the server) also unlock the upload step.
        const { data: paidIntents } = await supabase
          .from("payment_intents" as any)
          .select("target_id")
          .eq("user_id", user.id)
          .eq("kind", "challenge_entry")
          .eq("status", "paid");
        setUserPayments(new Set([
          ...(userEntriesData || []).map((e: any) => e.challenge_id),
          ...((paidIntents as any[]) || []).map((p) => p.target_id),
        ]));
        const entriesMap = new Map();
        (userEntriesData || []).forEach((e: any) => entriesMap.set(e.challenge_id, { status: e.status, video_url: e.video_url }));
        setUserEntries(entriesMap);
      }
    } catch (err) {
      console.error("Fetch error:", err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Verify Paystack callback
  useEffect(() => {
    const reference = searchParams.get("reference") || searchParams.get("trxref");
    if (!reference || !user) return;

    const verify = async () => {
      setProcessingPayment(true);
      toast({ title: "Verifying payment...", description: "Please wait while we confirm your transaction." });
      try {
        let found = false;
        try {
          await verifyPayment(reference);
          found = true;
        } catch (e: any) {
          console.error("Payment verification:", e?.message);
        }
        if (found) {
          toast({ title: "Payment Successful! 🎉", description: "You can now upload your video." });
        } else {
          toast({ title: "Processing", description: "Your payment is taking a moment. Please refresh shortly." });
        }
        await fetchData();
        setSearchParams({});
      } finally {
        setProcessingPayment(false);
      }
    };
    verify();
  }, [searchParams, user, fetchData, setSearchParams]);

  const handlePayment = async (challenge: Challenge) => {
    if (!user) {
      toast({ title: "Please login first", variant: "destructive" });
      return;
    }
    setSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/paystack?action=initialize`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session?.access_token}`,
          },
          body: JSON.stringify({
            email: user.email,
            amount: globalEntryFee,
            callback_url: `${window.location.origin}/dashboard/browse-challenges`,
            metadata: { user_id: user.id, challenge_id: challenge.id, type: "challenge_entry" },
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Payment initialization failed");
      window.location.href = data.authorization_url;
    } catch (err: any) {
      toast({ title: "Payment Error", description: err.message, variant: "destructive" });
      setSubmitting(false);
    }
  };

  const handleParticipate = async () => {
    if (!user || !selectedChallenge) return;
    const hasPaid = userPayments.has(selectedChallenge.id);
    if (globalEntryFee > 0 && !hasPaid) {
      toast({ title: "Payment required", description: "Please pay the entry fee first", variant: "destructive" });
      return;
    }
    setSubmitting(true);
    try {
      const { error } = await supabase.from("challenge_entries").insert({
        challenge_id: selectedChallenge.id,
        user_id: user.id,
        video_url: videoUrl.trim() || null,
        status: "pending_approval",
      });
      if (error) throw error;
      toast({ title: "Entry Submitted! 🚀", description: "Your submission is pending admin approval." });
      setVideoUrl("");
      setDialogOpen(false);
      setSelectedChallenge(null);
      fetchData();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = challenges.filter((c) => {
    if (tab === "joined" && !userEntries.has(c.id)) return false;
    const q = search.toLowerCase();
    return c.title?.toLowerCase().includes(q) || c.description?.toLowerCase().includes(q);
  });

  const deadline = (c: Challenge) => {
    if (!c.end_date) return null;
    const d = differenceInCalendarDays(new Date(c.end_date), new Date());
    if (d < 0) return { text: "Closed", urgent: true };
    if (d === 0) return { text: "Ends today", urgent: true };
    if (d <= 3) return { text: `${d} day${d > 1 ? "s" : ""} left`, urgent: true };
    return { text: `Ends ${format(new Date(c.end_date), "d MMM")}`, urgent: false };
  };

  const openSubmit = (c: Challenge) => { setSelectedChallenge(c); setDialogOpen(true); };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-6xl space-y-6 pb-12">
        {/* Header */}
        <section className="relative overflow-hidden rounded-3xl border border-border/50 bg-gradient-to-br from-emerald-500/10 via-background to-primary/10 p-5 sm:p-8">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-primary/15 blur-3xl" />
          <div className="relative grid gap-5 md:grid-cols-[1fr_auto] md:items-end">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                <Trophy className="h-3.5 w-3.5" /> Challenges
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">Show your talent. Win prizes.</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {globalEntryFee === 0 ? "Free to enter." : `Entry fee ₦${globalEntryFee.toLocaleString()}.`} Post your video, submit the link, and the judges pick the winner.
              </p>
            </div>
            <div className="flex gap-3 text-center">
              <div className="rounded-2xl border border-border/50 bg-background/70 px-4 py-2.5 backdrop-blur">
                <p className="font-display text-xl font-bold">{challenges.length}</p>
                <p className="text-[11px] text-muted-foreground">Live</p>
              </div>
              <div className="rounded-2xl border border-border/50 bg-background/70 px-4 py-2.5 backdrop-blur">
                <p className="font-display text-xl font-bold">{userEntries.size}</p>
                <p className="text-[11px] text-muted-foreground">You joined</p>
              </div>
            </div>
          </div>

          <div className="relative mt-5 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1 sm:max-w-md">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search challenges…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-11 rounded-xl bg-background/90 pl-10"
              />
            </div>
            <div className="flex gap-1 self-start rounded-xl border border-border/50 bg-background/70 p-1">
              {(["all", "joined"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={cn(
                    "rounded-lg px-4 py-2 text-xs font-medium transition-colors",
                    tab === t ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t === "all" ? "All challenges" : "Joined"}
                </button>
              ))}
            </div>
          </div>
        </section>

        {loading || processingPayment ? (
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="mt-3 text-sm text-muted-foreground">{processingPayment ? "Confirming your payment…" : "Loading challenges…"}</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border/60 py-20 text-center">
            <Trophy className="mx-auto mb-3 h-12 w-12 text-muted-foreground/30" />
            <h3 className="font-semibold">{tab === "joined" ? "You haven't joined any challenge yet" : "No challenges found"}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{tab === "joined" ? "Pick one from All challenges to get started." : "Try a different search."}</p>
          </div>
        ) : (
          <motion.div variants={containerVariants} initial="hidden" animate="visible" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            <AnimatePresence mode="popLayout">
              {filtered.map((challenge) => {
                const userStatus = userEntries.get(challenge.id);
                const isFree = globalEntryFee === 0;
                const hasPaid = userPayments.has(challenge.id) || isFree;
                const prize = formatPrize(challenge.prize as any);
                const dl = deadline(challenge);
                const closed = dl?.text === "Closed";

                let state: "pay" | "upload" | "pending" | "joined" | "rejected" = "pay";
                if (userStatus) {
                  state = userStatus.status === "pending_approval" ? "pending"
                    : userStatus.status === "approved" || userStatus.status === "winner" ? "joined"
                    : userStatus.status === "rejected" ? "rejected" : "joined";
                } else if (hasPaid) state = "upload";

                return (
                  <motion.div key={challenge.id} variants={cardVariants} layout className="h-full">
                    <div className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border/50 bg-card transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-xl">
                      <div className="relative">
                        <EventBanner src={challenge.banner_url} alt={challenge.title} className="aspect-[4/3] w-full" />
                        {prize && (
                          <span className="absolute left-3 top-3 z-[2] inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-xs font-bold text-primary-foreground shadow-lg">
                            <Trophy className="h-3 w-3" /> {prize}
                          </span>
                        )}
                        {userStatus && (
                          <span className={cn(
                            "absolute right-3 top-3 z-[2] inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-white shadow-lg",
                            state === "pending" ? "bg-amber-500" : state === "rejected" ? "bg-destructive" : "bg-emerald-600",
                          )}>
                            {state === "pending" ? <Clock className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                            {state === "pending" ? "In review" : state === "rejected" ? "Not approved" : "Entered"}
                          </span>
                        )}
                        {!userStatus && hasPaid && !isFree && (
                          <span className="absolute right-3 top-3 z-[2] inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow-lg">
                            <CheckCircle2 className="h-3 w-3" /> Paid
                          </span>
                        )}
                      </div>

                      <div className="flex flex-1 flex-col p-4">
                        <h3 className="line-clamp-1 font-display font-semibold transition-colors group-hover:text-primary">{challenge.title}</h3>
                        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                          {challenge.description || "Join this challenge to showcase your talent!"}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" />{challenge.challenge_entries?.length || 0} entries</span>
                          {challenge.song_title && <span className="flex items-center gap-1 truncate"><Music className="h-3.5 w-3.5" />{challenge.song_title}</span>}
                          {dl && <span className={cn("flex items-center gap-1", dl.urgent && "font-medium text-destructive")}><Clock className="h-3.5 w-3.5" />{dl.text}</span>}
                        </div>

                        <div className="mt-auto pt-4">
                          {state === "joined" ? (
                            <Button variant="outline" className="h-10 w-full border-emerald-500/30 bg-emerald-500/5 text-emerald-600" disabled>
                              <CheckCircle2 className="mr-2 h-4 w-4" /> You're in
                            </Button>
                          ) : state === "pending" ? (
                            <Button variant="outline" className="h-10 w-full border-amber-500/30 bg-amber-500/5 text-amber-600" disabled>
                              <Clock className="mr-2 h-4 w-4" /> Entry in review
                            </Button>
                          ) : state === "rejected" ? (
                            <Button variant="outline" className="h-10 w-full" disabled>Entry not approved</Button>
                          ) : closed ? (
                            <Button variant="outline" className="h-10 w-full" disabled>Challenge closed</Button>
                          ) : state === "upload" ? (
                            <Button className="h-10 w-full gap-2" onClick={() => openSubmit(challenge)}>
                              <Upload className="h-4 w-4" /> Submit your video
                            </Button>
                          ) : (
                            <Button className="h-10 w-full gap-2" onClick={() => handlePayment(challenge)} disabled={submitting}>
                              <CreditCard className="h-4 w-4" /> Join for ₦{globalEntryFee.toLocaleString()}
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </motion.div>
        )}
      </div>

      {/* Submit entry */}
      <Dialog open={dialogOpen && !!selectedChallenge} onOpenChange={(open) => { setDialogOpen(open); if (!open) { setSelectedChallenge(null); setVideoUrl(""); } }}>
        <DialogContent className="sm:max-w-md">
          {selectedChallenge && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2"><Upload className="h-5 w-5 text-primary" /> Submit your entry</DialogTitle>
                <DialogDescription>Paste the link to your video for <span className="font-semibold">{selectedChallenge.title}</span>.</DialogDescription>
              </DialogHeader>
              <div className="space-y-4 pt-2">
                {(selectedChallenge.rules || selectedChallenge.description) && (
                  <div className="max-h-40 overflow-auto rounded-xl bg-muted p-3 text-xs text-muted-foreground">
                    <p className="mb-1 font-medium text-foreground">Rules</p>
                    <p className="whitespace-pre-line leading-relaxed">{selectedChallenge.rules || selectedChallenge.description}</p>
                  </div>
                )}
                {selectedChallenge.song_title && (
                  <div className="rounded-xl bg-muted p-3 text-xs">
                    <p className="mb-1 font-medium text-foreground">Song</p>
                    <p className="text-muted-foreground">{selectedChallenge.song_title}</p>
                    {selectedChallenge.song_url && (
                      <a href={selectedChallenge.song_url} target="_blank" rel="noopener noreferrer" className="mt-1 flex items-center gap-1 text-primary hover:underline">
                        <ExternalLink className="h-3 w-3" /> Listen to the song
                      </a>
                    )}
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="video-url">Video link</Label>
                  <Input id="video-url" placeholder="https://www.tiktok.com/@you/video/…" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} />
                  <p className="text-xs text-muted-foreground">TikTok, Instagram or YouTube. Make sure the video is public.</p>
                </div>
                <div className="flex gap-3">
                  <Button variant="outline" className="flex-1" onClick={() => { setDialogOpen(false); setSelectedChallenge(null); }}>Cancel</Button>
                  <Button className="flex-1" onClick={handleParticipate} disabled={submitting || !/^https?:\/\/\S+$/.test(videoUrl.trim())}>
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <>Submit <ArrowRight className="ml-2 h-4 w-4" /></>}
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
};

export default BrowseChallenges;
