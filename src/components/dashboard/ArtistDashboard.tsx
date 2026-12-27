import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { format } from "date-fns";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import EventCard from "@/components/EventCard";
import { cn } from "@/lib/utils";
import {
  Wallet, Inbox, CheckCircle2, Hourglass, XCircle, CalendarDays, MapPin, ArrowRight, Mic2, Eye,
  Check, Circle, Sparkles, Ticket, Loader2, Share2,
} from "lucide-react";

const ArtistDashboard = () => {
  const { user } = useAuth();
  const [bookings, setBookings] = useState<any[]>([]);
  const [organizers, setOrganizers] = useState<Record<string, any>>({});
  const [profile, setProfile] = useState<any>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState<string | null>(null);

  const fetchData = async () => {
    if (!user) return;
    const [bk, pr, ev] = await Promise.all([
      supabase.from("bookings").select("*").eq("artist_id", user.id).order("created_at", { ascending: false }),
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase.from("events").select("id, title, date, venue, city, category, banner_url, ticket_types(price, quantity, sold)")
        .eq("status", "published").gte("date", new Date().toISOString()).order("date", { ascending: true }).limit(4),
    ]);
    const list = bk.data || [];
    setBookings(list);
    setProfile(pr.data);
    setEvents(ev.data || []);
    const ids = [...new Set(list.map((b) => b.organizer_id))];
    if (ids.length) {
      const { data } = await supabase.from("profiles").select("id, full_name, avatar_url").in("id", ids);
      setOrganizers(Object.fromEntries((data || []).map((p) => [p.id, p])));
    }
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [user]);

  const respond = async (id: string, status: "accepted" | "declined") => {
    setActing(id + status);
    const { error } = await supabase.from("bookings").update({ status }).eq("id", id);
    setActing(null);
    if (error) { toast.error(error.message); return; }
    toast.success(status === "accepted" ? "Accepted. The organizer can now pay." : "Request declined");
    setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, status } : b)));
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-36 animate-pulse rounded-3xl bg-muted/50" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-muted/50" />)}</div>
      </div>
    );
  }

  const isPaid = (b: any) => b.payment_status === "paid" || b.status === "paid";
  const earned = bookings.filter(isPaid).reduce((s, b) => s + Number(b.offered_price || 0), 0);
  const pending = bookings.filter((b) => b.status === "pending");
  const confirmed = bookings.filter((b) => b.status === "accepted" || isPaid(b));
  const upcomingGigs = confirmed.filter((b) => b.event_date && new Date(b.event_date) >= new Date())
    .sort((a, b) => +new Date(a.event_date) - +new Date(b.event_date));

  const checklist = profile ? [
    { label: "Profile photo", done: !!profile.avatar_url },
    { label: "Stage name", done: !!profile.stage_name },
    { label: "Bio", done: (profile.bio || "").length >= 30 },
    { label: "Booking price", done: !!profile.booking_price },
    { label: "Location", done: !!profile.city },
    { label: "3+ gallery photos", done: (profile.gallery_images || []).filter(Boolean).length >= 3 },
    { label: "A performance video", done: (profile.video_urls || []).filter(Boolean).length > 0 },
    { label: "A social link", done: Object.values(profile.social_links || {}).some((v) => !!v) },
  ] : [];
  const strength = checklist.length ? Math.round((checklist.filter((c) => c.done).length / checklist.length) * 100) : 0;

  const shareProfile = async () => {
    const url = `${window.location.origin}/artist/${user?.id}`;
    try {
      if (navigator.share) await navigator.share({ title: "Book me on iticket", url });
      else { await navigator.clipboard.writeText(url); toast.success("Profile link copied"); }
    } catch { /* cancelled */ }
  };

  const stats = [
    { label: "Earned", value: `₦${earned.toLocaleString()}`, icon: Wallet, tone: "bg-emerald-500/10 text-emerald-500" },
    { label: "Requests", value: bookings.length, icon: Inbox, tone: "bg-sky-500/10 text-sky-500" },
    { label: "To reply", value: pending.length, icon: Hourglass, tone: "bg-amber-500/10 text-amber-500" },
    { label: "Confirmed", value: confirmed.length, icon: CheckCircle2, tone: "bg-violet-500/10 text-violet-500" },
  ];

  return (
    <div className="space-y-6">
      {/* Profile strength */}
      <div className="relative overflow-hidden rounded-3xl border border-border/60 bg-card p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-primary/20 blur-3xl" />
        <div className="relative flex flex-col gap-5 md:flex-row md:items-center">
          <div className="flex items-center gap-4">
            <div className="relative h-20 w-20 shrink-0">
              <svg viewBox="0 0 36 36" className="h-20 w-20 -rotate-90">
                <circle cx="18" cy="18" r="15.9" fill="none" className="stroke-muted" strokeWidth="3" />
                <circle cx="18" cy="18" r="15.9" fill="none" className="stroke-primary transition-all" strokeWidth="3" strokeLinecap="round"
                  strokeDasharray={`${strength} 100`} />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center font-display text-lg font-bold">{strength}%</span>
            </div>
            <div>
              <p className="font-display text-lg font-bold">{strength === 100 ? "Your profile is complete" : "Profile strength"}</p>
              <p className="text-sm text-muted-foreground">
                {strength === 100 ? "Organizers can see everything they need to book you." : "Complete profiles get more booking requests."}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button asChild size="sm" className="h-8 gap-1.5 rounded-full"><Link to="/dashboard/profile"><Sparkles className="h-3.5 w-3.5" /> Edit profile</Link></Button>
                <Button asChild size="sm" variant="outline" className="h-8 gap-1.5 rounded-full"><Link to={`/dashboard/artist/${user?.id}`}><Eye className="h-3.5 w-3.5" /> Preview</Link></Button>
                <Button size="sm" variant="outline" onClick={shareProfile} className="h-8 gap-1.5 rounded-full"><Share2 className="h-3.5 w-3.5" /> Share</Button>
              </div>
            </div>
          </div>
          {strength < 100 && (
            <div className="grid flex-1 grid-cols-2 gap-x-4 gap-y-1.5 md:ml-auto md:max-w-md">
              {checklist.map((c) => (
                <span key={c.label} className={cn("flex items-center gap-1.5 text-xs", c.done ? "text-muted-foreground line-through" : "text-foreground")}>
                  {c.done ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Circle className="h-3.5 w-3.5 text-muted-foreground" />} {c.label}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s, i) => (
          <motion.div key={s.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
            className="rounded-2xl border border-border/60 bg-card p-4">
            <div className={cn("mb-3 flex h-9 w-9 items-center justify-center rounded-xl", s.tone)}><s.icon className="h-[18px] w-[18px]" /></div>
            <p className="truncate font-display text-xl font-bold sm:text-2xl">{s.value}</p>
            <p className="text-xs text-muted-foreground">{s.label}</p>
          </motion.div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* Requests */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold">Booking requests</h2>
            <Link to="/dashboard/bookings" className="flex items-center gap-1 text-xs font-medium text-primary hover:underline">View all <ArrowRight className="h-3 w-3" /></Link>
          </div>
          {bookings.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-border/60 px-6 py-12 text-center">
              <Mic2 className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
              <p className="font-medium">No requests yet</p>
              <p className="mx-auto mt-1 max-w-xs text-sm text-muted-foreground">Share your profile link and finish your profile so organizers can find you.</p>
              <Button variant="outline" onClick={shareProfile} className="mt-4 gap-2 rounded-full"><Share2 className="h-4 w-4" /> Share my profile</Button>
            </div>
          ) : (
            <div className="space-y-3">
              {bookings.slice(0, 5).map((b) => {
                const org = organizers[b.organizer_id];
                const paid = isPaid(b);
                return (
                  <div key={b.id} className="overflow-hidden rounded-2xl border border-border/60 bg-card">
                    <div className="flex items-start gap-3 p-4">
                      {org?.avatar_url ? <img src={org.avatar_url} alt="" className="h-11 w-11 rounded-xl object-cover" /> :
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-sm font-bold text-primary">{(org?.full_name || "O").slice(0, 1)}</div>}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-semibold">{b.event_name || "Event"}</p>
                            <p className="truncate text-xs text-muted-foreground">from {org?.full_name || "an organizer"}</p>
                          </div>
                          <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize",
                            paid ? "bg-emerald-500/15 text-emerald-500" : b.status === "accepted" ? "bg-sky-500/15 text-sky-500"
                              : b.status === "declined" ? "bg-destructive/15 text-destructive" : "bg-amber-500/15 text-amber-500")}>
                            {paid ? "Paid" : b.status === "accepted" ? "Awaiting payment" : b.status}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                          <span className="flex items-center gap-1"><CalendarDays className="h-3 w-3" />{b.event_date ? format(new Date(b.event_date), "d MMM yyyy") : "Date TBD"}</span>
                          {b.venue && <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{b.venue}</span>}
                          {b.offered_price != null && <span className="font-semibold text-foreground">₦{Number(b.offered_price).toLocaleString()}</span>}
                        </div>
                      </div>
                    </div>
                    {b.status === "pending" && (
                      <div className="grid grid-cols-2 border-t border-border/60">
                        <button onClick={() => respond(b.id, "declined")} disabled={!!acting}
                          className="flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/5">
                          {acting === b.id + "declined" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <XCircle className="h-3.5 w-3.5" />} Decline
                        </button>
                        <button onClick={() => respond(b.id, "accepted")} disabled={!!acting}
                          className="flex items-center justify-center gap-1.5 border-l border-border/60 py-2.5 text-xs font-semibold text-emerald-600 transition-colors hover:bg-emerald-500/5">
                          {acting === b.id + "accepted" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />} Accept
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Upcoming gigs */}
        <aside>
          <h2 className="mb-3 font-display text-lg font-semibold">Upcoming gigs</h2>
          <div className="rounded-3xl border border-border/60 bg-card p-4">
            {upcomingGigs.length === 0 ? (
              <div className="py-8 text-center">
                <CalendarDays className="mx-auto mb-2 h-8 w-8 text-muted-foreground/40" />
                <p className="text-sm text-muted-foreground">Accepted bookings with a date show up here.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {upcomingGigs.slice(0, 5).map((b) => {
                  const d = new Date(b.event_date);
                  return (
                    <div key={b.id} className="flex items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <span className="text-[10px] font-semibold uppercase">{format(d, "MMM")}</span>
                        <span className="font-display text-lg font-bold leading-none">{format(d, "d")}</span>
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{b.event_name}</p>
                        <p className="truncate text-xs text-muted-foreground">{b.venue || format(d, "EEEE")}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Events */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold">Events happening soon</h2>
          <Link to="/dashboard/browse-events" className="flex items-center gap-1 text-xs font-medium text-primary hover:underline">Browse all <ArrowRight className="h-3 w-3" /></Link>
        </div>
        {events.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border/60 py-10 text-center">
            <Ticket className="mx-auto mb-2 h-8 w-8 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">No upcoming events</p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {events.map((e) => <EventCard key={e.id} event={e} />)}
          </div>
        )}
      </section>
    </div>
  );
};

export default ArtistDashboard;
