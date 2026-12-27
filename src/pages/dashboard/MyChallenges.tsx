import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { differenceInCalendarDays, format } from "date-fns";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import DashboardLayout from "@/layouts/DashboardLayout";
import EventBanner from "@/components/EventBanner";
import ImageUpload from "@/components/ImageUpload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  Trophy, Plus, Music, Users, Pencil, Trash2, Save, ExternalLink, CheckCircle2, Clock, Sparkles, XCircle,
  PartyPopper, Compass, Inbox, Timer, Loader2, Flame, Video,
} from "lucide-react";

const ENTRY_STATUS: Record<string, { label: string; tone: string; icon: typeof Trophy }> = {
  winner: { label: "Winner", tone: "bg-amber-500 text-white", icon: Trophy },
  in_review: { label: "Shortlisted", tone: "bg-sky-500/15 text-sky-500", icon: Sparkles },
  approved: { label: "Approved", tone: "bg-emerald-500/15 text-emerald-500", icon: CheckCircle2 },
  rejected: { label: "Not selected", tone: "bg-destructive/15 text-destructive", icon: XCircle },
  pending: { label: "Submitted", tone: "bg-muted text-muted-foreground", icon: Clock },
};
const entryStatus = (s?: string | null) => ENTRY_STATUS[s || "pending"] || ENTRY_STATUS.pending;

const phaseOf = (c: any) => {
  const now = new Date();
  if (c.start_date && new Date(c.start_date) > now) return { key: "soon", label: "Starts soon", tone: "bg-sky-500/15 text-sky-500" };
  if (c.end_date && new Date(c.end_date) < now) return { key: "ended", label: "Ended", tone: "bg-muted text-muted-foreground" };
  return { key: "live", label: "Live", tone: "bg-emerald-500/15 text-emerald-500" };
};

const emptyForm = { title: "", description: "", rules: "", prize: "", song_title: "", song_url: "", banner_url: "", start_date: "", end_date: "" };

const MyChallenges = () => {
  const { user } = useAuth();
  const accountType = user?.user_metadata?.account_type || "personal";
  const isCreator = accountType === "artist" || accountType === "organizer";

  const [challenges, setChallenges] = useState<any[]>([]);
  const [entries, setEntries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"all" | "live" | "soon" | "ended">("all");

  const [editing, setEditing] = useState<any | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [notifyQueue, setNotifyQueue] = useState<any[]>([]);

  const fetchData = async () => {
    if (!user) return;
    if (isCreator) {
      const { data } = await supabase.from("challenges").select("*, challenge_entries(id, status)").eq("creator_id", user.id).order("created_at", { ascending: false });
      setChallenges(data || []);
    } else {
      const { data } = await supabase.from("challenge_entries")
        .select("*, challenges(id, title, prize, status, end_date, banner_url, song_title)")
        .eq("user_id", user.id).order("created_at", { ascending: false });
      setEntries(data || []);
      setNotifyQueue((data || []).filter((e: any) => (e.status === "winner" || e.status === "rejected") && !e.notified));
    }
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [user, isCreator]);

  const current = notifyQueue[0];
  const acknowledge = async () => {
    if (!current) return;
    setNotifyQueue((q) => q.slice(1));
    await (supabase.rpc as any)("mark_entry_notified", { p_entry_id: current.id });
  };

  const openEdit = (c: any) => {
    const local = (iso?: string | null) => (iso ? format(new Date(iso), "yyyy-MM-dd'T'HH:mm") : "");
    setForm({
      title: c.title || "", description: c.description || "", rules: c.rules || "", prize: c.prize || "",
      song_title: c.song_title || "", song_url: c.song_url || "", banner_url: c.banner_url || "",
      start_date: local(c.start_date), end_date: local(c.end_date),
    });
    setEditing(c);
  };
  const set = (k: keyof typeof emptyForm, v: string) => setForm((p) => ({ ...p, [k]: v }));

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (form.start_date && form.end_date && new Date(form.end_date) <= new Date(form.start_date)) {
      toast.error("The end date must be after the start date"); return;
    }
    setSaving(true);
    const { error } = await supabase.from("challenges").update({
      title: form.title.trim(), description: form.description || null, rules: form.rules || null, prize: form.prize || null,
      song_title: form.song_title || null, song_url: form.song_url || null, banner_url: form.banner_url || null,
      start_date: form.start_date ? new Date(form.start_date).toISOString() : null,
      end_date: form.end_date ? new Date(form.end_date).toISOString() : null,
    }).eq("id", editing.id);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Challenge updated");
    setEditing(null);
    fetchData();
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    await supabase.from("challenge_entries").delete().eq("challenge_id", toDelete.id);
    const { error } = await supabase.from("challenges").delete().eq("id", toDelete.id);
    setDeleting(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Challenge deleted");
    setToDelete(null);
    setEditing(null);
    setChallenges((prev) => prev.filter((c) => c.id !== toDelete.id));
  };

  const counts = useMemo(() => {
    const c = { all: challenges.length, live: 0, soon: 0, ended: 0 } as Record<string, number>;
    challenges.forEach((x) => { c[phaseOf(x).key]++; });
    return c;
  }, [challenges]);
  const shown = tab === "all" ? challenges : challenges.filter((c) => phaseOf(c).key === tab);
  const totalEntries = challenges.reduce((s, c) => s + (c.challenge_entries?.length || 0), 0);
  const toReview = challenges.reduce((s, c) => s + (c.challenge_entries || []).filter((e: any) => !e.status || e.status === "pending").length, 0);

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-5xl space-y-6 pb-12">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold sm:text-3xl">{isCreator ? "My challenges" : "Challenges I joined"}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{isCreator ? "Run challenges, review entries and crown a winner." : "Track your entries and results."}</p>
          </div>
          {isCreator ? (
            <Button asChild className="gap-2 rounded-xl"><Link to="/dashboard/create-challenge"><Plus className="h-4 w-4" /> New challenge</Link></Button>
          ) : (
            <Button asChild variant="outline" className="gap-2 rounded-xl"><Link to="/dashboard/browse-challenges"><Compass className="h-4 w-4" /> Find challenges</Link></Button>
          )}
        </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-64 animate-pulse rounded-3xl bg-muted/50" />)}</div>
        ) : isCreator ? (
          <>
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Challenges", value: challenges.length, icon: Trophy, tone: "bg-amber-500/10 text-amber-500" },
                { label: "Entries", value: totalEntries, icon: Users, tone: "bg-sky-500/10 text-sky-500" },
                { label: "To review", value: toReview, icon: Inbox, tone: "bg-primary/10 text-primary" },
              ].map((s) => (
                <div key={s.label} className="rounded-2xl border border-border/60 bg-card p-4">
                  <div className={cn("mb-3 flex h-9 w-9 items-center justify-center rounded-xl", s.tone)}><s.icon className="h-[18px] w-[18px]" /></div>
                  <p className="font-display text-xl font-bold sm:text-2xl">{s.value}</p>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                </div>
              ))}
            </div>

            {challenges.length === 0 ? (
              <div className="relative overflow-hidden rounded-3xl border border-border/60 bg-card px-6 py-14 text-center">
                <div className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-48 w-[26rem] rounded-full bg-amber-500/20 blur-3xl" />
                <div className="relative mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-500 ring-1 ring-amber-500/20"><Trophy className="h-7 w-7" /></div>
                <h2 className="relative font-display text-xl font-bold">Launch your first challenge</h2>
                <p className="relative mx-auto mt-2 max-w-sm text-sm text-muted-foreground">Pick a song, set a prize, and let fans send in their best videos.</p>
                <Button asChild className="relative mt-6 h-11 gap-2 rounded-xl px-5"><Link to="/dashboard/create-challenge"><Plus className="h-4 w-4" /> Create challenge</Link></Button>
              </div>
            ) : (
              <>
                <div className="flex w-fit gap-1 overflow-x-auto rounded-xl bg-muted/50 p-1">
                  {(["all", "live", "soon", "ended"] as const).map((k) => (
                    <button key={k} onClick={() => setTab(k)}
                      className={cn("flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors", tab === k ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
                      {{ all: "All", live: "Live", soon: "Upcoming", ended: "Ended" }[k]}
                      <span className={cn("rounded-full px-1.5 text-[10px]", tab === k ? "bg-primary/10 text-primary" : "bg-muted")}>{counts[k]}</span>
                    </button>
                  ))}
                </div>

                {shown.length === 0 ? (
                  <p className="rounded-3xl border border-dashed border-border/60 py-12 text-center text-sm text-muted-foreground">Nothing here.</p>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {shown.map((c, i) => {
                      const phase = phaseOf(c);
                      const n = c.challenge_entries?.length || 0;
                      const pending = (c.challenge_entries || []).filter((e: any) => !e.status || e.status === "pending").length;
                      const hasWinner = (c.challenge_entries || []).some((e: any) => e.status === "winner");
                      const daysLeft = c.end_date ? differenceInCalendarDays(new Date(c.end_date), new Date()) : null;
                      return (
                        <motion.div key={c.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.04 }}
                          className="group flex flex-col overflow-hidden rounded-3xl border border-border/60 bg-card transition-colors hover:border-primary/30">
                          <div className="relative">
                            <EventBanner src={c.banner_url} alt={c.title} className="aspect-[16/8] w-full" />
                            <div className="absolute inset-x-3 top-3 flex justify-between">
                              <span className={cn("rounded-full px-2.5 py-1 text-[10px] font-semibold backdrop-blur", phase.tone, "bg-background/80")}>{phase.label}</span>
                              {hasWinner && <span className="flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-1 text-[10px] font-semibold text-white"><Trophy className="h-3 w-3" /> Winner picked</span>}
                            </div>
                          </div>
                          <div className="flex flex-1 flex-col p-4">
                            <p className="truncate font-display text-lg font-bold">{c.title}</p>
                            <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                              {c.song_title && <span className="flex items-center gap-1"><Music className="h-3 w-3" />{c.song_title}</span>}
                              {phase.key === "live" && daysLeft !== null && <span className="flex items-center gap-1"><Timer className="h-3 w-3" />{daysLeft <= 0 ? "Ends today" : `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`}</span>}
                              {c.prize && <span className="flex items-center gap-1 font-medium text-amber-500"><Trophy className="h-3 w-3" />{c.prize}</span>}
                            </div>
                            <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-muted/40 p-3 text-center">
                              <div><p className="font-display text-lg font-bold">{n}</p><p className="text-[11px] text-muted-foreground">Entries</p></div>
                              <div><p className={cn("font-display text-lg font-bold", pending > 0 && "text-primary")}>{pending}</p><p className="text-[11px] text-muted-foreground">To review</p></div>
                            </div>
                            <div className="mt-4 flex gap-2">
                              <Button asChild size="sm" className="flex-1 gap-1.5 rounded-xl"><Link to={`/dashboard/submissions?challenge=${c.id}`}><Inbox className="h-3.5 w-3.5" /> Review entries</Link></Button>
                              <Button size="sm" variant="outline" className="rounded-xl" onClick={() => openEdit(c)} aria-label="Edit"><Pencil className="h-3.5 w-3.5" /></Button>
                              <Button size="sm" variant="outline" className="rounded-xl text-destructive hover:text-destructive" onClick={() => setToDelete(c)} aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></Button>
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </>
        ) : entries.length === 0 ? (
          <div className="relative overflow-hidden rounded-3xl border border-border/60 bg-card px-6 py-14 text-center">
            <div className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-48 w-[26rem] rounded-full bg-primary/20 blur-3xl" />
            <div className="relative mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/20"><Flame className="h-7 w-7" /></div>
            <h2 className="relative font-display text-xl font-bold">You haven't joined a challenge yet</h2>
            <p className="relative mx-auto mt-2 max-w-sm text-sm text-muted-foreground">Record a video to an artist's song and you could win their prize.</p>
            <Button asChild className="relative mt-6 h-11 gap-2 rounded-xl px-5"><Link to="/dashboard/browse-challenges"><Compass className="h-4 w-4" /> Browse challenges</Link></Button>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {entries.map((e, i) => {
              const st = entryStatus(e.status);
              return (
                <motion.div key={e.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.04 }}
                  className={cn("overflow-hidden rounded-3xl border bg-card", e.status === "winner" ? "border-amber-500/50" : "border-border/60")}>
                  <div className="relative">
                    <EventBanner src={e.challenges?.banner_url} alt="" className={cn("aspect-[16/7] w-full", e.status === "rejected" && "grayscale")} />
                    <span className={cn("absolute right-3 top-3 flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold backdrop-blur", st.tone, !st.tone.includes("bg-amber-500 ") && "bg-background/85")}>
                      <st.icon className="h-3 w-3" /> {st.label}
                    </span>
                  </div>
                  <div className="p-4">
                    <p className="truncate font-display text-base font-bold">{e.challenges?.title || "Challenge"}</p>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span>Entered {format(new Date(e.created_at), "d MMM yyyy")}</span>
                      {e.challenges?.prize && <span className="flex items-center gap-1 font-medium text-amber-500"><Trophy className="h-3 w-3" />{e.challenges.prize}</span>}
                    </div>
                    {e.status === "rejected" && e.rejection_message && (
                      <p className="mt-3 rounded-xl bg-muted/50 p-3 text-xs text-muted-foreground">“{e.rejection_message}”</p>
                    )}
                    <div className="mt-4 flex gap-2">
                      {e.video_url && (
                        <Button asChild size="sm" variant="outline" className="flex-1 gap-1.5 rounded-xl">
                          <a href={e.video_url} target="_blank" rel="noopener noreferrer"><Video className="h-3.5 w-3.5" /> My video</a>
                        </Button>
                      )}
                      {e.challenges?.id && (
                        <Button asChild size="sm" variant="ghost" className="gap-1.5 rounded-xl">
                          <Link to={`/challenge/${e.challenges.id}`}><ExternalLink className="h-3.5 w-3.5" /> Challenge</Link>
                        </Button>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* Result popup for entrants */}
      <Dialog open={!!current} onOpenChange={(o) => !o && acknowledge()}>
        <DialogContent className={cn("sm:max-w-md", current?.status === "winner" && "border-amber-500/50 bg-gradient-to-b from-amber-500/10 to-background")}>
          <DialogHeader className="items-center pt-4 text-center">
            {current?.status === "winner" ? (
              <>
                <motion.div initial={{ scale: 0.4, rotate: -15 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 300, damping: 12 }}
                  className="mb-2 flex h-20 w-20 items-center justify-center rounded-full bg-amber-500/20"><PartyPopper className="h-10 w-10 text-amber-500" /></motion.div>
                <DialogTitle className="font-display text-2xl text-amber-500">You won!</DialogTitle>
                <DialogDescription className="mt-2 text-base text-foreground">
                  You're the winner of <strong>{current?.challenges?.title}</strong>. Message support on WhatsApp (08146686952) to claim your prize.
                </DialogDescription>
              </>
            ) : (
              <>
                <div className="mb-2 flex h-16 w-16 items-center justify-center rounded-full bg-muted"><XCircle className="h-8 w-8 text-muted-foreground" /></div>
                <DialogTitle className="font-display text-xl">Not this time</DialogTitle>
                <DialogDescription className="mt-2 text-base">
                  Your entry for <strong>{current?.challenges?.title}</strong> wasn't selected. Keep creating and try the next one!
                  {current?.rejection_message && <span className="mt-3 block rounded-xl bg-muted/60 p-3 text-sm">“{current.rejection_message}”</span>}
                </DialogDescription>
              </>
            )}
          </DialogHeader>
          <DialogFooter className="mt-4 sm:justify-center">
            <Button onClick={acknowledge} className={cn("w-full sm:w-auto sm:min-w-[140px]", current?.status === "winner" && "bg-amber-500 text-white hover:bg-amber-600")}>
              {current?.status === "winner" ? "Awesome!" : "Got it"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit */}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Pencil className="h-5 w-5 text-primary" /> Edit challenge</DialogTitle>
            <DialogDescription>Changes show on the challenge page straight away.</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveEdit} className="space-y-4">
            <div className="space-y-1.5"><Label>Title *</Label><Input value={form.title} onChange={(e) => set("title", e.target.value)} required /></div>
            <div className="space-y-1.5"><Label>Banner</Label><div className="overflow-hidden rounded-xl"><ImageUpload value={form.banner_url} onChange={(url) => set("banner_url", url)} folder="challenge-banners" /></div></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5"><Label>Song title</Label><Input value={form.song_title} onChange={(e) => set("song_title", e.target.value)} /></div>
              <div className="space-y-1.5"><Label>Song link</Label><Input value={form.song_url} onChange={(e) => set("song_url", e.target.value)} placeholder="https://…" /></div>
              <div className="space-y-1.5 sm:col-span-2"><Label>Prize</Label><Input value={form.prize} onChange={(e) => set("prize", e.target.value)} placeholder="e.g. ₦100,000 + a feature" /></div>
              <div className="space-y-1.5"><Label>Starts</Label><Input type="datetime-local" value={form.start_date} onChange={(e) => set("start_date", e.target.value)} /></div>
              <div className="space-y-1.5"><Label>Ends</Label><Input type="datetime-local" value={form.end_date} onChange={(e) => set("end_date", e.target.value)} /></div>
            </div>
            <div className="space-y-1.5"><Label>Description</Label><Textarea value={form.description} onChange={(e) => set("description", e.target.value)} rows={3} /></div>
            <div className="space-y-1.5"><Label>Rules</Label><Textarea value={form.rules} onChange={(e) => set("rules", e.target.value)} rows={3} /></div>
            <div className="flex flex-col-reverse justify-between gap-2 border-t border-border/60 pt-4 sm:flex-row">
              <Button type="button" variant="ghost" className="gap-2 text-destructive hover:text-destructive" onClick={() => setToDelete(editing)}><Trash2 className="h-4 w-4" /> Delete</Button>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
                <Button type="submit" disabled={saving} className="gap-2">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save</Button>
              </div>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{toDelete?.title}”?</AlertDialogTitle>
            <AlertDialogDescription>This removes the challenge and all {toDelete?.challenge_entries?.length || 0} entries. It can't be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); confirmDelete(); }} disabled={deleting} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {deleting ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
};

export default MyChallenges;
