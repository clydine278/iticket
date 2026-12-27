import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { formatDistanceToNow } from "date-fns";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import DashboardLayout from "@/layouts/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  Trophy, Sparkles, CheckCircle2, XCircle, Clock, Loader2, PlayCircle, ExternalLink, Search, Inbox, Eye, Heart,
  ChevronLeft, ChevronRight, Video,
} from "lucide-react";

const STATUS: Record<string, { label: string; tone: string; icon: typeof Trophy }> = {
  pending: { label: "New", tone: "bg-amber-500/15 text-amber-500", icon: Clock },
  in_review: { label: "Shortlisted", tone: "bg-sky-500/15 text-sky-500", icon: Sparkles },
  approved: { label: "Approved", tone: "bg-emerald-500/15 text-emerald-500", icon: CheckCircle2 },
  winner: { label: "Winner", tone: "bg-amber-500 text-white", icon: Trophy },
  rejected: { label: "Rejected", tone: "bg-destructive/15 text-destructive", icon: XCircle },
};
const st = (s?: string | null) => STATUS[s || "pending"] || STATUS.pending;

const youtubeId = (url: string) => url?.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/))([\w-]{11})/)?.[1] || null;
const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return "link"; } };

const ChallengeSubmissions = () => {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const accountType = user?.user_metadata?.account_type || "personal";
  const isCreator = accountType === "artist" || accountType === "organizer";

  const [entries, setEntries] = useState<any[]>([]);
  const [people, setPeople] = useState<Record<string, any>>({});
  const [challenges, setChallenges] = useState<{ id: string; title: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusTab, setStatusTab] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const challengeFilter = params.get("challenge") || "all";

  useEffect(() => {
    if (!user) return;
    (async () => {
      let list: any[] = [];
      if (isCreator) {
        const { data: mine } = await supabase.from("challenges").select("id, title").eq("creator_id", user.id).order("created_at", { ascending: false });
        setChallenges(mine || []);
        if (mine?.length) {
          const { data } = await supabase.from("challenge_entries").select("*, challenges(title, banner_url)")
            .in("challenge_id", mine.map((c) => c.id)).order("created_at", { ascending: false });
          list = data || [];
        }
      } else {
        const { data } = await supabase.from("challenge_entries").select("*, challenges(title, banner_url)").eq("user_id", user.id).order("created_at", { ascending: false });
        list = data || [];
      }
      setEntries(list);
      const ids = [...new Set(list.map((e) => e.user_id))];
      if (ids.length) {
        const { data } = await supabase.from("profiles").select("id, full_name, username, avatar_url").in("id", ids);
        setPeople(Object.fromEntries((data || []).map((p) => [p.id, p])));
      }
      setLoading(false);
    })();
  }, [user, isCreator]);

  const scoped = challengeFilter === "all" ? entries : entries.filter((e) => e.challenge_id === challengeFilter);
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: scoped.length };
    scoped.forEach((e) => { const k = e.status || "pending"; c[k] = (c[k] || 0) + 1; });
    return c;
  }, [scoped]);
  const shown = scoped.filter((e) => {
    if (statusTab !== "all" && (e.status || "pending") !== statusTab) return false;
    if (search.trim()) {
      const p = people[e.user_id];
      const hay = `${p?.full_name || ""} ${p?.username || ""} ${e.challenges?.title || ""}`.toLowerCase();
      if (!hay.includes(search.trim().toLowerCase())) return false;
    }
    return true;
  });

  const openIndex = shown.findIndex((e) => e.id === openId);
  const open = openIndex >= 0 ? shown[openIndex] : null;
  useEffect(() => { setRejectNote(open?.rejection_message || ""); }, [openId]);

  const setStatus = async (status: string) => {
    if (!open) return;
    setBusy(status);
    try {
      if (status === "winner") {
        const prev = entries.find((e) => e.challenge_id === open.challenge_id && e.status === "winner" && e.id !== open.id);
        if (prev) {
          const { data, error } = await supabase.from("challenge_entries").update({ status: "approved" }).eq("id", prev.id).select("id");
          if (error || !data?.length) throw new Error(error?.message || "Couldn't replace the previous winner.");
          setEntries((list) => list.map((e) => (e.id === prev.id ? { ...e, status: "approved" } : e)));
        }
      }
      const patch: { status: string; rejection_message?: string | null } = { status };
      if (status === "rejected") patch.rejection_message = rejectNote.trim() || null;
      const { data, error } = await supabase.from("challenge_entries").update(patch).eq("id", open.id).select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("The database blocked this change. Run the latest SQL update in Supabase.");
      setEntries((list) => list.map((e) => (e.id === open.id ? { ...e, ...patch } : e)));
      toast.success(status === "winner" ? "Winner crowned 🏆" : `Marked as ${st(status).label.toLowerCase()}`);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  const go = (d: number) => { const n = shown[openIndex + d]; if (n) setOpenId(n.id); };

  const nameOf = (uid: string) => people[uid]?.full_name || (people[uid]?.username ? `@${people[uid].username}` : "Fan");

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-6xl space-y-6 pb-12">
        <div>
          <h1 className="font-display text-2xl font-bold sm:text-3xl">{isCreator ? "Submissions" : "My entries"}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{isCreator ? "Watch entries, shortlist the best and crown a winner." : "Every video you've sent in, and where it stands."}</p>
        </div>

        {isCreator && challenges.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Select value={challengeFilter} onValueChange={(v) => setParams(v === "all" ? {} : { challenge: v })}>
              <SelectTrigger className="h-10 w-full rounded-xl sm:w-64"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All challenges</SelectItem>
                {challenges.map((c) => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}
              </SelectContent>
            </Select>
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name" className="h-10 rounded-xl pl-9" />
            </div>
          </div>
        )}

        {!loading && scoped.length > 0 && (
          <div className="flex gap-1 overflow-x-auto rounded-xl bg-muted/50 p-1 sm:w-fit">
            {["all", "pending", "in_review", "approved", "winner", "rejected"].map((k) => (
              <button key={k} onClick={() => setStatusTab(k)}
                className={cn("flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors", statusTab === k ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
                {k === "all" ? "All" : st(k).label}
                <span className={cn("rounded-full px-1.5 text-[10px]", statusTab === k ? "bg-primary/10 text-primary" : "bg-muted")}>{counts[k] || 0}</span>
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="aspect-[4/5] animate-pulse rounded-2xl bg-muted/50" />)}</div>
        ) : isCreator && challenges.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border/60 px-6 py-14 text-center">
            <Trophy className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
            <p className="font-medium">No challenges yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Create a challenge to start receiving entries.</p>
            <Button asChild className="mt-4 rounded-full"><Link to="/dashboard/create-challenge">Create challenge</Link></Button>
          </div>
        ) : shown.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border/60 px-6 py-14 text-center">
            <Inbox className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
            <p className="font-medium">{entries.length ? "Nothing matches" : isCreator ? "No entries yet" : "You haven't entered a challenge yet"}</p>
            {!isCreator && <Button asChild className="mt-4 rounded-full"><Link to="/dashboard/browse-challenges">Browse challenges</Link></Button>}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 sm:gap-4">
            {shown.map((e, i) => {
              const s = st(e.status);
              const yt = youtubeId(e.video_url);
              const p = people[e.user_id];
              return (
                <motion.button key={e.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.03 }}
                  onClick={() => (isCreator ? setOpenId(e.id) : window.open(e.video_url, "_blank", "noopener"))}
                  className={cn("group overflow-hidden rounded-2xl border bg-card text-left transition-all hover:-translate-y-0.5 hover:shadow-lg", e.status === "winner" ? "border-amber-500/60" : "border-border/60")}>
                  <div className="relative aspect-[4/3] bg-muted">
                    {yt ? <img src={`https://i.ytimg.com/vi/${yt}/hqdefault.jpg`} alt="" className="h-full w-full object-cover" loading="lazy" />
                      : e.challenges?.banner_url ? <img src={e.challenges.banner_url} alt="" className="h-full w-full object-cover opacity-60" loading="lazy" />
                      : <div className="h-full w-full bg-gradient-to-br from-primary/20 to-violet-500/10" />}
                    <div className="absolute inset-0 flex items-center justify-center bg-black/20 transition-colors group-hover:bg-black/35">
                      <PlayCircle className="h-10 w-10 text-white drop-shadow" />
                    </div>
                    <span className={cn("absolute left-2 top-2 flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold", s.tone, !s.tone.startsWith("bg-amber-500 ") && "bg-background/90")}>
                      <s.icon className="h-3 w-3" /> {s.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 p-3">
                    {p?.avatar_url ? <img src={p.avatar_url} alt="" className="h-8 w-8 rounded-full object-cover" /> :
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">{nameOf(e.user_id).replace("@", "").slice(0, 1).toUpperCase()}</div>}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{isCreator ? nameOf(e.user_id) : e.challenges?.title}</p>
                      <p className="truncate text-[11px] text-muted-foreground">{isCreator && challengeFilter === "all" ? e.challenges?.title : formatDistanceToNow(new Date(e.created_at), { addSuffix: true })}</p>
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        )}
      </div>

      {/* Review */}
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent className="max-h-[94vh] max-w-3xl overflow-y-auto p-0">
          {open && (() => {
            const yt = youtubeId(open.video_url);
            const s = st(open.status);
            return (
              <>
                <div className="aspect-video w-full bg-black">
                  {yt ? (
                    <iframe key={yt} src={`https://www.youtube-nocookie.com/embed/${yt}?autoplay=1`} title="Entry" className="h-full w-full" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
                  ) : (
                    <a href={open.video_url} target="_blank" rel="noopener noreferrer" className="flex h-full w-full flex-col items-center justify-center gap-3 text-white">
                      <PlayCircle className="h-14 w-14" />
                      <span className="flex items-center gap-1.5 text-sm">Watch on {hostOf(open.video_url)} <ExternalLink className="h-4 w-4" /></span>
                    </a>
                  )}
                </div>
                <div className="space-y-5 p-5">
                  <DialogHeader className="space-y-1 text-left">
                    <div className="flex items-center justify-between gap-3">
                      <DialogTitle className="truncate">{nameOf(open.user_id)}</DialogTitle>
                      <span className={cn("flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold", s.tone)}><s.icon className="h-3 w-3" /> {s.label}</span>
                    </div>
                    <DialogDescription className="flex flex-wrap gap-x-4 gap-y-1">
                      <span>{open.challenges?.title}</span>
                      <span>{formatDistanceToNow(new Date(open.created_at), { addSuffix: true })}</span>
                      <span className="flex items-center gap-1"><Eye className="h-3 w-3" />{open.views || 0}</span>
                      <span className="flex items-center gap-1"><Heart className="h-3 w-3" />{open.likes || 0}</span>
                    </DialogDescription>
                  </DialogHeader>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {[
                      { k: "winner", label: "Crown winner", icon: Trophy, cls: "hover:border-amber-500 hover:bg-amber-500/10", on: "border-amber-500 bg-amber-500/15 text-amber-500" },
                      { k: "in_review", label: "Shortlist", icon: Sparkles, cls: "hover:border-sky-500 hover:bg-sky-500/10", on: "border-sky-500 bg-sky-500/15 text-sky-500" },
                      { k: "approved", label: "Approve", icon: CheckCircle2, cls: "hover:border-emerald-500 hover:bg-emerald-500/10", on: "border-emerald-500 bg-emerald-500/15 text-emerald-500" },
                      { k: "rejected", label: "Reject", icon: XCircle, cls: "hover:border-destructive hover:bg-destructive/10", on: "border-destructive bg-destructive/15 text-destructive" },
                    ].map((a) => (
                      <button key={a.k} onClick={() => setStatus(a.k)} disabled={!!busy}
                        className={cn("flex flex-col items-center gap-1.5 rounded-2xl border border-border/60 p-3 text-xs font-semibold transition-colors", open.status === a.k ? a.on : a.cls)}>
                        {busy === a.k ? <Loader2 className="h-5 w-5 animate-spin" /> : <a.icon className="h-5 w-5" />} {a.label}
                      </button>
                    ))}
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Note if you reject (optional, the fan sees it)</label>
                    <Textarea value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} rows={2} placeholder="e.g. Great energy! The video was cut short though." />
                  </div>

                  <div className="flex items-center justify-between border-t border-border/60 pt-4">
                    <Button variant="ghost" size="sm" onClick={() => go(-1)} disabled={openIndex <= 0} className="gap-1"><ChevronLeft className="h-4 w-4" /> Previous</Button>
                    <span className="text-xs text-muted-foreground">{openIndex + 1} of {shown.length}</span>
                    <Button variant="ghost" size="sm" onClick={() => go(1)} disabled={openIndex >= shown.length - 1} className="gap-1">Next <ChevronRight className="h-4 w-4" /></Button>
                  </div>
                  <a href={open.video_url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                    <Video className="h-3.5 w-3.5" /> Open original video <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
};

export default ChallengeSubmissions;
