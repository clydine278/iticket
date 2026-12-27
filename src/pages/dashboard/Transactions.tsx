import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { format, isToday, isYesterday } from "date-fns";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import DashboardLayout from "@/layouts/DashboardLayout";
import EventBanner from "@/components/EventBanner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  Receipt, ArrowUpRight, ArrowDownLeft, ChevronRight, Search, Copy, Check, Ticket,
  Trophy, Mic2, CreditCard, Landmark, CalendarDays, MapPin, LifeBuoy, Wallet,
} from "lucide-react";

type Txn = {
  id: string;
  user_id: string;
  amount: number;
  type: string;
  description: string | null;
  reference_id: string | null;
  status: string | null;
  created_at: string | null;
};

type Intent = {
  reference: string;
  kind: string;
  event_id: string | null;
  target_id: string | null;
  amount: number;
  channel: string | null;
  paid_at: string | null;
};

type Related = {
  events: Record<string, { id: string; title: string; date: string; venue: string | null; banner_url: string | null }>;
  challenges: Record<string, { id: string; title: string; banner_url: string | null }>;
  bookings: Record<string, { id: string; event_name: string | null; event_date: string | null; status: string | null }>;
};

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const METHOD_RE = /bank|card|debit|credit|visa|master|verve|ussd|transfer|\*{2,}|mobile|qr|free|apple|google/i;

const naira = (n: number) => `₦${Number(n || 0).toLocaleString()}`;

/** Split "Tickets for X (verve debit ****0300)" into a title and a payment method. */
const splitDescription = (d: string | null) => {
  const text = (d || "").trim();
  const m = text.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  if (m && METHOD_RE.test(m[2])) return { title: m[1], method: m[2] };
  return { title: text, method: null as string | null };
};

const kindOf = (t: Txn) => {
  const d = (t.description || "").toLowerCase();
  if (t.type === "ticket_purchase" || d.startsWith("tickets for")) return "tickets";
  if (t.type === "challenge_entry" || d.includes("challenge")) return "challenge";
  if (t.type === "booking_payment" || d.startsWith("booking")) return "booking";
  if (t.type === "artist_fee" || d.includes("registration fee") || d.includes("artist fee")) return "fee";
  return "other";
};

const isMoneyIn = (t: Txn, me?: string) => {
  if (t.type === "credit" || t.type === "earning" || t.type === "payout") return true;
  // Artist side of a booking payment
  if (kindOf(t) === "booking" && (t.description || "").startsWith("Booking paid") && t.user_id === me) return true;
  return false;
};

const KIND_META = {
  tickets: { label: "Ticket purchase", icon: Ticket },
  challenge: { label: "Challenge entry", icon: Trophy },
  booking: { label: "Artist booking", icon: Mic2 },
  fee: { label: "Entertainer fee", icon: Wallet },
  other: { label: "Payment", icon: Receipt },
} as const;

const dayLabel = (iso: string | null) => {
  if (!iso) return "Unknown date";
  const d = new Date(iso);
  if (isToday(d)) return "Today";
  if (isYesterday(d)) return "Yesterday";
  return format(d, "EEEE, d MMMM yyyy");
};

const CopyValue = ({ value }: { value: string }) => {
  const [done, setDone] = useState(false);
  return (
    <button
      onClick={() => {
        navigator.clipboard.writeText(value).then(() => {
          setDone(true);
          toast.success("Copied");
          setTimeout(() => setDone(false), 1500);
        });
      }}
      className="inline-flex max-w-full items-center gap-1.5 font-mono text-xs hover:text-primary"
      title="Copy"
    >
      <span className="truncate">{value}</span>
      {done ? <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" /> : <Copy className="h-3.5 w-3.5 shrink-0 opacity-60" />}
    </button>
  );
};

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex items-start justify-between gap-4 py-3">
    <span className="shrink-0 text-xs text-muted-foreground">{label}</span>
    <span className="min-w-0 text-right text-sm font-medium">{children}</span>
  </div>
);

const Transactions = () => {
  const { user } = useAuth();
  const accountType = user?.user_metadata?.account_type || "personal";
  const [transactions, setTransactions] = useState<Txn[]>([]);
  const [intents, setIntents] = useState<Intent[]>([]);
  const [related, setRelated] = useState<Related>({ events: {}, challenges: {}, bookings: {} });
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "out" | "in">("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Txn | null>(null);
  const [ticketCount, setTicketCount] = useState<number | null>(null);

  useEffect(() => {
    if (!user) return;

    const fetchTransactions = async () => {
      try {
        let all: Txn[] = [];
        const { data: own } = await supabase
          .from("transactions").select("*").eq("user_id", user.id).order("created_at", { ascending: false });
        all = (own || []) as Txn[];

        if (accountType === "organizer") {
          const { data: bookings } = await supabase
            .from("bookings").select("artist_id").eq("organizer_id", user.id).eq("status", "paid");
          if (bookings && bookings.length > 0) {
            const artistIds = [...new Set(bookings.map((b) => b.artist_id))];
            const { data: artistTxns } = await supabase
              .from("transactions").select("*").in("user_id", artistIds).order("created_at", { ascending: false });
            all.push(...((artistTxns || []) as Txn[]));
            all.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
          }
        }
        setTransactions(all);

        // Look up the events / challenges / bookings these payments belong to.
        const ids = new Set<string>();
        all.forEach((t) => {
          if (t.reference_id && /^[0-9a-f-]{36}$/i.test(t.reference_id)) ids.add(t.reference_id);
          (t.description || "").match(UUID_RE)?.forEach((u) => ids.add(u.toLowerCase()));
        });
        const idList = [...ids];
        const db = supabase as any; // payment_intents isn't in the generated types yet
        const [ev, ch, bk, pi] = await Promise.all([
          idList.length ? supabase.from("events").select("id, title, date, venue, banner_url").in("id", idList) : { data: [] },
          idList.length ? supabase.from("challenges").select("id, title, banner_url").in("id", idList) : { data: [] },
          idList.length ? supabase.from("bookings").select("id, event_name, event_date, status").in("id", idList) : { data: [] },
          db.from("payment_intents").select("reference, kind, event_id, target_id, amount, channel, paid_at").eq("user_id", user.id).eq("status", "paid"),
        ]);
        const byId = <T extends { id: string }>(rows: T[] | null) =>
          Object.fromEntries((rows || []).map((r) => [r.id, r])) as Record<string, T>;
        setRelated({ events: byId(ev.data as any), challenges: byId(ch.data as any), bookings: byId(bk.data as any) });
        setIntents((pi?.data || []) as Intent[]);
      } catch (err) {
        console.error("Error fetching transactions:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchTransactions();
  }, [user, accountType]);

  /** Swap raw IDs in the description for readable names. */
  const prettyTitle = (t: Txn) => {
    const { title } = splitDescription(t.description);
    const named = title.replace(UUID_RE, (u) => {
      const id = u.toLowerCase();
      return related.challenges[id]?.title || related.events[id]?.title || related.bookings[id]?.event_name || "";
    });
    return named.replace(/[:\s]+$/, "").trim() || KIND_META[kindOf(t)].label;
  };

  const linkedId = (t: Txn) => {
    if (t.reference_id && /^[0-9a-f-]{36}$/i.test(t.reference_id)) return t.reference_id.toLowerCase();
    return (t.description || "").match(UUID_RE)?.[0]?.toLowerCase() || null;
  };

  const intentFor = (t: Txn) => {
    const id = linkedId(t);
    const at = new Date(t.created_at || 0).getTime();
    return intents.find((p) => {
      if (Number(p.amount) !== Number(t.amount)) return false;
      if (id && p.event_id !== id && p.target_id !== id) return false;
      return Math.abs(new Date(p.paid_at || 0).getTime() - at) < 10 * 60 * 1000;
    });
  };

  // When a ticket purchase is opened, count the tickets held for that event.
  useEffect(() => {
    setTicketCount(null);
    if (!selected || !user || kindOf(selected) !== "tickets") return;
    const id = linkedId(selected);
    if (!id || !related.events[id]) return;
    supabase
      .from("orders").select("id", { count: "exact", head: true })
      .eq("user_id", user.id).eq("event_id", id).eq("status", "confirmed")
      .then(({ count }) => setTicketCount(count ?? null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, user, related]);

  const totals = useMemo(() => {
    let out = 0, inn = 0;
    transactions.forEach((t) => (isMoneyIn(t, user?.id) ? (inn += Number(t.amount)) : (out += Number(t.amount))));
    return { out, inn };
  }, [transactions, user?.id]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      const incoming = isMoneyIn(t, user?.id);
      if (filter === "in" && !incoming) return false;
      if (filter === "out" && incoming) return false;
      if (!q) return true;
      return `${prettyTitle(t)} ${t.description || ""} ${t.amount}`.toLowerCase().includes(q);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactions, filter, search, related, user?.id]);

  const groups = useMemo(() => {
    const map = new Map<string, Txn[]>();
    visible.forEach((t) => {
      const key = dayLabel(t.created_at);
      map.set(key, [...(map.get(key) || []), t]);
    });
    return [...map.entries()];
  }, [visible]);

  // ---------- detail sheet ----------
  const renderDetails = (t: Txn) => {
    const incoming = isMoneyIn(t, user?.id);
    const kind = kindOf(t);
    const meta = KIND_META[kind];
    const { method } = splitDescription(t.description);
    const intent = intentFor(t);
    const id = linkedId(t);
    const event = id ? related.events[id] : undefined;
    const challenge = id ? related.challenges[id] : undefined;
    const booking = id ? related.bookings[id] : undefined;
    const paidWith = method || intent?.channel || null;
    const status = (t.status || "completed").toLowerCase();
    const statusTone =
      status === "completed" || status === "success" || status === "paid"
        ? "bg-emerald-500/10 text-emerald-600"
        : status === "pending" ? "bg-amber-500/10 text-amber-600" : "bg-destructive/10 text-destructive";

    return (
      <div className="flex h-full flex-col">
        <SheetHeader className="space-y-0 border-b border-border/60 px-6 pb-6 pt-8 text-center sm:text-center">
          <div className={cn(
            "mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl",
            incoming ? "bg-emerald-500/10 text-emerald-600" : "bg-primary/10 text-primary",
          )}>
            <meta.icon className="h-6 w-6" />
          </div>
          <SheetDescription className="text-xs">{meta.label}</SheetDescription>
          <SheetTitle className={cn("font-display text-3xl font-extrabold", incoming ? "text-emerald-600" : "text-foreground")}>
            {incoming ? "+" : "-"}{naira(t.amount)}
          </SheetTitle>
          <p className="mx-auto mt-1 max-w-[280px] text-sm text-muted-foreground">{prettyTitle(t)}</p>
          <span className={cn("mx-auto mt-3 inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize", statusTone)}>
            {status}
          </span>
        </SheetHeader>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
          {event && (
            <Link to={`/dashboard/event/${event.id}`} className="flex gap-3 rounded-xl border border-border/60 p-3 transition-colors hover:bg-muted/40">
              <EventBanner src={event.banner_url} alt="" className="h-16 w-24 shrink-0 rounded-lg" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{event.title}</p>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <CalendarDays className="h-3.5 w-3.5" />{format(new Date(event.date), "EEE, d MMM yyyy · h:mm a")}
                </p>
                {event.venue && <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><MapPin className="h-3.5 w-3.5" />{event.venue}</p>}
              </div>
            </Link>
          )}
          {challenge && (
            <Link to={`/challenge/${challenge.id}`} className="flex items-center gap-3 rounded-xl border border-border/60 p-3 transition-colors hover:bg-muted/40">
              <EventBanner src={challenge.banner_url} alt="" className="h-14 w-20 shrink-0 rounded-lg" />
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Challenge</p>
                <p className="truncate text-sm font-semibold">{challenge.title}</p>
              </div>
            </Link>
          )}
          {booking && (
            <Link to="/dashboard/bookings" className="flex items-center gap-3 rounded-xl border border-border/60 p-3 transition-colors hover:bg-muted/40">
              <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-muted"><Mic2 className="h-5 w-5 text-muted-foreground" /></div>
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Booking</p>
                <p className="truncate text-sm font-semibold">{booking.event_name || "Artist booking"}</p>
                {booking.event_date && <p className="text-xs text-muted-foreground">{format(new Date(booking.event_date), "d MMM yyyy")}</p>}
              </div>
            </Link>
          )}

          <div className="divide-y divide-border/60 rounded-xl border border-border/60 px-4">
            <Row label="Date">{t.created_at ? format(new Date(t.created_at), "d MMM yyyy, h:mm a") : "—"}</Row>
            <Row label="Type">{meta.label}</Row>
            <Row label="Direction">{incoming ? "Money in" : "Money out"}</Row>
            {paidWith && (
              <Row label="Paid with">
                <span className="inline-flex items-center gap-1.5 capitalize">
                  {/bank|transfer/i.test(paidWith) ? <Landmark className="h-3.5 w-3.5" /> : <CreditCard className="h-3.5 w-3.5" />}
                  {paidWith}
                </span>
              </Row>
            )}
            {kind === "tickets" && ticketCount !== null && <Row label="Tickets for this event">{ticketCount}</Row>}
            {intent && <Row label="Payment reference"><CopyValue value={intent.reference} /></Row>}
            {!intent && t.reference_id && !/^[0-9a-f-]{36}$/i.test(t.reference_id) && (
              <Row label="Payment reference"><CopyValue value={t.reference_id} /></Row>
            )}
            <Row label="Transaction ID"><CopyValue value={t.id} /></Row>
            {t.user_id !== user?.id && <Row label="Recorded for">Your booked artist</Row>}
          </div>

          <div className="grid gap-2">
            {kind === "tickets" && (
              <Button asChild className="h-11 gap-2"><Link to="/dashboard/tickets"><Ticket className="h-4 w-4" /> View my tickets</Link></Button>
            )}
            {kind === "challenge" && (
              <Button asChild className="h-11 gap-2"><Link to="/dashboard/browse-challenges"><Trophy className="h-4 w-4" /> Go to challenges</Link></Button>
            )}
            <Button asChild variant="outline" className="h-11 gap-2">
              <Link to="/support"><LifeBuoy className="h-4 w-4" /> Problem with this payment?</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-3xl">
        <div className="mb-6">
          <h1 className="font-display text-2xl font-bold">Transactions</h1>
          <p className="text-sm text-muted-foreground">Tap any payment to see its full details.</p>
        </div>

        {!loading && transactions.length > 0 && (
          <>
            <div className="mb-5 grid grid-cols-3 gap-3">
              <div className="rounded-2xl border border-border/60 bg-card p-4">
                <p className="text-[11px] text-muted-foreground">Total spent</p>
                <p className="mt-1 font-display text-lg font-bold sm:text-xl">{naira(totals.out)}</p>
              </div>
              <div className="rounded-2xl border border-border/60 bg-card p-4">
                <p className="text-[11px] text-muted-foreground">Received</p>
                <p className="mt-1 font-display text-lg font-bold text-emerald-600 sm:text-xl">{naira(totals.inn)}</p>
              </div>
              <div className="rounded-2xl border border-border/60 bg-card p-4">
                <p className="text-[11px] text-muted-foreground">Payments</p>
                <p className="mt-1 font-display text-lg font-bold sm:text-xl">{transactions.length}</p>
              </div>
            </div>

            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex gap-1 rounded-xl bg-muted/50 p-1">
                {([["all", "All"], ["out", "Money out"], ["in", "Money in"]] as const).map(([k, label]) => (
                  <button
                    key={k}
                    onClick={() => setFilter(k)}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                      filter === k ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search payments" className="h-10 pl-9" />
              </div>
            </div>
          </>
        )}

        {loading ? (
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-[68px] animate-pulse rounded-xl bg-muted/50" />)}
          </div>
        ) : transactions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border/60 p-10 text-center">
            <Receipt className="mx-auto mb-3 h-12 w-12 text-muted-foreground/30" />
            <p className="mb-1 text-sm font-medium">No transactions yet</p>
            <p className="text-xs text-muted-foreground">Your payments will show up here.</p>
          </div>
        ) : visible.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">No payments match your search.</p>
        ) : (
          <div className="space-y-6">
            {groups.map(([day, items]) => (
              <section key={day}>
                <h2 className="mb-2 px-1 text-xs font-semibold text-muted-foreground">{day}</h2>
                <div className="overflow-hidden rounded-2xl border border-border/60 bg-card">
                  {items.map((t, i) => {
                    const incoming = isMoneyIn(t, user?.id);
                    const meta = KIND_META[kindOf(t)];
                    const { method } = splitDescription(t.description);
                    return (
                      <button
                        key={t.id}
                        onClick={() => setSelected(t)}
                        className={cn(
                          "group flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none",
                          i > 0 && "border-t border-border/50",
                        )}
                      >
                        <div className={cn(
                          "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                          incoming ? "bg-emerald-500/10 text-emerald-600" : "bg-primary/10 text-primary",
                        )}>
                          <meta.icon className="h-[18px] w-[18px]" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{prettyTitle(t)}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {t.created_at ? format(new Date(t.created_at), "h:mm a") : ""}
                            {method ? ` · ${method}` : ` · ${meta.label}`}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className={cn("inline-flex items-center gap-0.5 text-sm font-semibold", incoming ? "text-emerald-600" : "text-foreground")}>
                            {incoming ? <ArrowDownLeft className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />}
                            {naira(t.amount)}
                          </span>
                          <ChevronRight className="h-4 w-4 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      <Sheet open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent side="right" className="w-full p-0 sm:max-w-md">
          {selected && renderDetails(selected)}
        </SheetContent>
      </Sheet>
    </DashboardLayout>
  );
};

export default Transactions;
