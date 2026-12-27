import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { format, formatDistanceToNowStrict } from "date-fns";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { startBookingPayment, verifyPayment } from "@/lib/payments";
import { useAuth } from "@/contexts/AuthContext";
import DashboardLayout from "@/layouts/DashboardLayout";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  Calendar, MapPin, Check, X, Loader2, CreditCard, CheckCircle2, Mic2, Inbox, MessageSquareQuote,
  ShieldCheck, Clock, XCircle, Search,
} from "lucide-react";

type Person = { id?: string; full_name?: string | null; stage_name?: string | null; email?: string | null; avatar_url?: string | null };
type Booking = {
  id: string; artist_id: string; organizer_id: string; event_name: string | null; event_date: string | null;
  venue: string | null; offered_price: number | null; message: string | null; status: string | null;
  payment_status: string | null; created_at: string | null; organizer: Person; artist: Person;
  [k: string]: unknown;
};
type Tab = "all" | "action" | "confirmed" | "closed";

const naira = (n: number | null) => (n ? `₦${Number(n).toLocaleString()}` : "—");
const personName = (p: Person) => p.stage_name || p.full_name || p.email || "Unknown";

const STEPS = ["Requested", "Accepted", "Paid"] as const;
const stepIndex = (s: string | null) => (s === "paid" ? 2 : s === "accepted" ? 1 : 0);

const STATUS = {
  pending: { label: "Waiting for reply", cls: "bg-amber-500/15 text-amber-500", icon: Clock },
  accepted: { label: "Accepted · awaiting payment", cls: "bg-sky-500/15 text-sky-500", icon: CreditCard },
  paid: { label: "Confirmed & paid", cls: "bg-emerald-500/15 text-emerald-500", icon: CheckCircle2 },
  declined: { label: "Declined", cls: "bg-destructive/15 text-destructive", icon: XCircle },
} as const;
const statusOf = (s: string | null) => STATUS[(s as keyof typeof STATUS) || "pending"] || STATUS.pending;

const MyBookings = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accountType, setAccountType] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [tab, setTab] = useState<Tab>("all");

  const isArtist = accountType === "artist";

  useEffect(() => {
    if (!user) { setLoading(false); return; }
    supabase.from("profiles").select("account_type").eq("id", user.id).single()
      .then(({ data }) => setAccountType(data?.account_type || "personal"));
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchBookings = useCallback(async () => {
    if (!user || !accountType) return;
    setLoading(true);
    setError(null);
    try {
      const col = accountType === "artist" ? "artist_id" : "organizer_id";
      const { data: rows, error: e } = await supabase.from("bookings").select("*").eq(col, user.id).order("created_at", { ascending: false });
      if (e) throw e;
      const ids = [...new Set((rows || []).flatMap((b) => [b.artist_id, b.organizer_id]))];
      const { data: people } = ids.length
        ? await supabase.from("profiles").select("id, full_name, stage_name, email, avatar_url").in("id", ids)
        : { data: [] as Person[] };
      const byId = Object.fromEntries((people || []).map((p) => [p.id, p]));
      setBookings((rows || []).map((b) => ({ ...b, organizer: byId[b.organizer_id] || {}, artist: byId[b.artist_id] || {} })) as Booking[]);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [user?.id, accountType]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { fetchBookings(); }, [fetchBookings]);

  // Back from Paystack: confirm the payment.
  useEffect(() => {
    const reference = searchParams.get("reference") || searchParams.get("trxref");
    if (!reference) return;
    (async () => {
      setVerifying(true);
      try {
        await verifyPayment(reference);
        toast({ title: "Payment successful 🎉", description: "The booking is confirmed and the entertainer has been notified." });
      } catch (err: any) {
        toast({ title: "Payment not confirmed yet", description: err?.message || "Refresh in a moment.", variant: "destructive" });
      } finally {
        setSearchParams({});
        setVerifying(false);
        fetchBookings();
      }
    })();
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  const respond = async (id: string, status: "accepted" | "declined") => {
    setProcessingId(id);
    try {
      const { error: e } = await supabase.from("bookings").update({ status, updated_at: new Date().toISOString() }).eq("id", id);
      if (e) throw e;
      toast({ title: status === "accepted" ? "Booking accepted" : "Booking declined", description: status === "accepted" ? "The organizer can now pay to confirm." : "The organizer has been told." });
      fetchBookings();
    } catch (err: any) {
      toast({ title: "Something went wrong", description: err.message, variant: "destructive" });
    } finally {
      setProcessingId(null);
    }
  };

  const pay = async (b: Booking) => {
    setProcessingId(b.id);
    try {
      await startBookingPayment(b.id);
    } catch (err: any) {
      toast({ title: "Couldn't start payment", description: err.message, variant: "destructive" });
      setProcessingId(null);
    }
  };

  const needsAction = (b: Booking) => (isArtist ? b.status === "pending" : b.status === "accepted");
  const counts = useMemo(() => ({
    all: bookings.length,
    action: bookings.filter(needsAction).length,
    confirmed: bookings.filter((b) => b.status === "paid").length,
    closed: bookings.filter((b) => b.status === "declined").length,
  }), [bookings, isArtist]); // eslint-disable-line react-hooks/exhaustive-deps

  const visible = bookings.filter((b) =>
    tab === "all" ? true : tab === "action" ? needsAction(b) : tab === "confirmed" ? b.status === "paid" : b.status === "declined");

  const earned = bookings.filter((b) => b.status === "paid").reduce((s, b) => s + Number(b.offered_price || 0), 0);

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-4xl space-y-6 pb-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold sm:text-3xl">{isArtist ? "Booking requests" : "My bookings"}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {isArtist ? "Accept the gigs you want. You get paid once the organizer pays here." : "Track the entertainers you've asked to perform at your events."}
            </p>
          </div>
          {!isArtist && (
            <Button asChild className="h-11 gap-2 rounded-xl px-5">
              <Link to="/dashboard/hire-artist"><Search className="h-4 w-4" /> Find entertainers</Link>
            </Button>
          )}
        </div>

        {/* How it works */}
        <div className="grid grid-cols-3 gap-2 rounded-2xl border border-border/60 bg-card p-3 text-center sm:gap-4 sm:p-4">
          {[
            { icon: Inbox, t: isArtist ? "Organizer asks" : "You send a request" },
            { icon: Check, t: isArtist ? "You accept" : "Entertainer accepts" },
            { icon: ShieldCheck, t: isArtist ? "They pay, you're booked" : "You pay securely" },
          ].map((s, i) => (
            <div key={s.t} className="flex flex-col items-center gap-1.5 sm:flex-row sm:justify-center sm:gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">{i + 1}</span>
              <span className="text-[11px] font-medium text-muted-foreground sm:text-xs">{s.t}</span>
            </div>
          ))}
        </div>

        {bookings.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1 overflow-x-auto rounded-xl bg-muted/50 p-1">
              {([["all", "All"], ["action", isArtist ? "To reply" : "To pay"], ["confirmed", "Confirmed"], ["closed", "Declined"]] as const).map(([k, l]) => (
                <button
                  key={k}
                  onClick={() => setTab(k)}
                  className={cn("flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                    tab === k ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
                >
                  {l}
                  <span className={cn("rounded-full px-1.5 text-[10px]", k === "action" && counts.action ? "bg-primary text-primary-foreground" : tab === k ? "bg-primary/10 text-primary" : "bg-muted")}>{counts[k]}</span>
                </button>
              ))}
            </div>
            {isArtist && earned > 0 && (
              <p className="text-xs text-muted-foreground">Booked so far: <b className="text-sm text-foreground">{naira(earned)}</b></p>
            )}
          </div>
        )}

        {error && <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">{error}</div>}

        {loading || verifying ? (
          verifying ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-border/60 py-16 text-muted-foreground">
              <Loader2 className="mb-3 h-7 w-7 animate-spin text-primary" /> Confirming your payment…
            </div>
          ) : (
            <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-44 animate-pulse rounded-2xl bg-muted/50" />)}</div>
          )
        ) : bookings.length === 0 ? (
          <div className="relative overflow-hidden rounded-3xl border border-border/60 bg-card px-6 py-14 text-center">
            <div className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-48 w-[26rem] rounded-full bg-primary/20 blur-3xl" />
            <div className="relative mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/20">
              <Mic2 className="h-7 w-7" />
            </div>
            <h2 className="relative font-display text-xl font-bold">{isArtist ? "No requests yet" : "No bookings yet"}</h2>
            <p className="relative mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
              {isArtist
                ? "Make your profile stand out with photos, videos and a price so organizers can find you."
                : "Find a singer, DJ or comedian for your event and send them a booking request."}
            </p>
            <Button asChild className="relative mt-6 h-11 gap-2 rounded-xl px-5">
              <Link to={isArtist ? "/dashboard/profile" : "/dashboard/hire-artist"}>
                {isArtist ? "Polish my profile" : <><Search className="h-4 w-4" /> Find entertainers</>}
              </Link>
            </Button>
          </div>
        ) : visible.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border/60 py-12 text-center text-sm text-muted-foreground">Nothing here right now.</p>
        ) : (
          <div className="space-y-4">
            {visible.map((b, i) => {
              const other = isArtist ? b.organizer : b.artist;
              const st = statusOf(b.status);
              const declined = b.status === "declined";
              const step = stepIndex(b.status);
              const busy = processingId === b.id;
              return (
                <motion.div
                  key={b.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(i, 6) * 0.04 }}
                  className={cn("overflow-hidden rounded-2xl border bg-card", needsAction(b) ? "border-primary/40 shadow-[0_0_0_1px_hsl(var(--primary)/0.15)]" : "border-border/60", declined && "opacity-75")}
                >
                  <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start">
                    {/* Person */}
                    <Link to={isArtist ? "#" : `/dashboard/artist/${b.artist_id}`} className="flex items-center gap-3 sm:w-48 sm:shrink-0 sm:flex-col sm:items-start" onClick={(e) => isArtist && e.preventDefault()}>
                      {other.avatar_url ? (
                        <img src={other.avatar_url} alt="" className="h-12 w-12 rounded-full object-cover ring-2 ring-border sm:h-14 sm:w-14" />
                      ) : (
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 font-bold text-primary sm:h-14 sm:w-14">{personName(other).slice(0, 1).toUpperCase()}</div>
                      )}
                      <div className="min-w-0">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{isArtist ? "Organizer" : "Entertainer"}</p>
                        <p className="truncate text-sm font-semibold">{personName(other)}</p>
                      </div>
                    </Link>

                    {/* Details */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h3 className="font-display text-lg font-bold leading-tight">{b.event_name || "Untitled event"}</h3>
                        <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold", st.cls)}>
                          <st.icon className="h-3.5 w-3.5" /> {st.label}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        {b.event_date && <span className="flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5" />{format(new Date(b.event_date), "EEE, d MMM yyyy")}</span>}
                        {b.venue && <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" />{b.venue}</span>}
                        {b.created_at && <span>Sent {formatDistanceToNowStrict(new Date(b.created_at))} ago</span>}
                      </div>

                      {b.message && (
                        <div className="mt-3 flex gap-2 rounded-xl bg-muted/40 p-3 text-sm">
                          <MessageSquareQuote className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                          <p className="text-muted-foreground">{b.message}</p>
                        </div>
                      )}

                      {/* Progress */}
                      {!declined && (
                        <div className="mt-4 flex items-center gap-2">
                          {STEPS.map((s, n) => (
                            <div key={s} className="flex flex-1 items-center gap-2">
                              <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
                                n <= step ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                                {n < step || step === 2 ? <Check className="h-3 w-3" /> : n + 1}
                              </span>
                              <span className={cn("text-[11px]", n <= step ? "font-medium text-foreground" : "text-muted-foreground")}>{s}</span>
                              {n < STEPS.length - 1 && <span className={cn("h-px flex-1", n < step ? "bg-primary" : "bg-border")} />}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 bg-muted/20 px-5 py-3">
                    <p className="text-xs text-muted-foreground">Offer <b className="ml-1 font-display text-lg text-foreground">{naira(b.offered_price)}</b></p>

                    {isArtist && b.status === "pending" && (
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => respond(b.id, "declined")} disabled={busy} className="h-9 gap-1 rounded-lg border-destructive/30 text-destructive hover:bg-destructive/10">
                          <X className="h-4 w-4" /> Decline
                        </Button>
                        <Button size="sm" onClick={() => respond(b.id, "accepted")} disabled={busy} className="h-9 gap-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700">
                          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Accept
                        </Button>
                      </div>
                    )}
                    {isArtist && b.status === "accepted" && <p className="text-xs text-sky-500">Waiting for the organizer to pay</p>}
                    {!isArtist && b.status === "pending" && <p className="text-xs text-amber-500">Waiting for the entertainer to reply</p>}
                    {!isArtist && b.status === "accepted" && (
                      <Button onClick={() => pay(b)} disabled={busy} className="h-10 gap-2 rounded-lg">
                        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />} Pay {naira(b.offered_price)}
                      </Button>
                    )}
                    {b.status === "paid" && <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-500"><ShieldCheck className="h-4 w-4" /> Paid through iticket</p>}
                    {declined && <p className="text-xs text-muted-foreground">{isArtist ? "You declined this request" : "Try another entertainer"}</p>}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default MyBookings;
