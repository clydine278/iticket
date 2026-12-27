import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { format, formatDistanceToNowStrict, isToday, isTomorrow } from "date-fns";
import { motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import DashboardLayout from "@/layouts/DashboardLayout";
import EventBanner from "@/components/EventBanner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  Ticket, Calendar, MapPin, CheckCircle2, Download, Clock, ChevronRight, ChevronLeft, ArrowLeft,
  Sun, Compass, Copy, QrCode, ExternalLink,
} from "lucide-react";

type Order = {
  id: string;
  ticket_code: string | null;
  total_amount: number;
  used_at: string | null;
  status: string | null;
  created_at: string | null;
  events: { id: string; title: string; date: string; end_date: string | null; venue: string | null; city: string | null; banner_url: string | null } | null;
  ticket_types: { name: string } | null;
};

type State = "valid" | "used" | "ended";
type Tab = "upcoming" | "past";

const stateOf = (o: Order): State => {
  if (o.used_at) return "used";
  const end = o.events?.end_date || o.events?.date;
  if (end && new Date(end) < new Date()) return "ended";
  return "valid";
};

const STATE = {
  valid: { label: "Valid", cls: "bg-emerald-500/15 text-emerald-500", hex: "#059669" },
  used: { label: "Checked in", cls: "bg-sky-500/15 text-sky-500", hex: "#0284c7" },
  ended: { label: "Ended", cls: "bg-muted text-muted-foreground", hex: "#6b7280" },
} as const;

const whenLabel = (d: Date) => {
  if (isToday(d)) return "Today";
  if (isTomorrow(d)) return "Tomorrow";
  if (d > new Date()) return `In ${formatDistanceToNowStrict(d)}`;
  return format(d, "d MMM yyyy");
};

const naira = (n: number) => (Number(n) > 0 ? `₦${Number(n).toLocaleString()}` : "Free");

const MyTickets = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("upcoming");
  const ticketRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);

  const selectedId = searchParams.get("ticket");

  useEffect(() => {
    if (!user) { setLoading(false); return; }
    (async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("*, events(*), ticket_types(*)")
        .eq("user_id", user.id)
        .eq("status", "confirmed")
        .order("created_at", { ascending: false });
      if (error) console.error("Error fetching orders:", error);
      setOrders((data || []) as Order[]);
      setLoading(false);
    })();
  }, [user]);

  // Group tickets by event so several tickets for one event sit together.
  const groups = useMemo(() => {
    const map = new Map<string, Order[]>();
    orders.forEach((o) => {
      const key = o.events?.id || o.id;
      map.set(key, [...(map.get(key) || []), o]);
    });
    return [...map.values()].map((list) => ({
      event: list[0].events,
      orders: list,
      // Upcoming until the event is over (even if already checked in).
      upcoming: !list[0].events || new Date(list[0].events.end_date || list[0].events.date) >= new Date(),
    }));
  }, [orders]);

  const upcoming = groups
    .filter((g) => g.upcoming)
    .sort((a, b) => +new Date(a.event?.date || 0) - +new Date(b.event?.date || 0));
  const past = groups
    .filter((g) => !g.upcoming)
    .sort((a, b) => +new Date(b.event?.date || 0) - +new Date(a.event?.date || 0));
  const shown = tab === "upcoming" ? upcoming : past;

  const selected = orders.find((o) => o.id === selectedId) || null;
  const siblings = selected ? orders.filter((o) => (o.events?.id || o.id) === (selected.events?.id || selected.id)) : [];
  const index = selected ? siblings.findIndex((o) => o.id === selected.id) : -1;

  const open = (id: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (id) next.set("ticket", id); else next.delete("ticket");
    setSearchParams(next);
    window.scrollTo({ top: 0 });
  };

  const verifyUrl = (o: Order) => `${window.location.origin}/verify-ticket?code=${o.ticket_code}`;

  const downloadTicket = useCallback(async () => {
    if (!ticketRef.current || !selected) return;
    setDownloading(true);
    try {
      const { default: html2canvas } = await import("html2canvas");
      const clone = ticketRef.current.cloneNode(true) as HTMLElement;
      Object.assign(clone.style, { position: "fixed", left: "-9999px", top: "0", width: "420px", zIndex: "-1" });
      document.body.appendChild(clone);
      const canvas = await html2canvas(clone, { backgroundColor: null, scale: 3, useCORS: true, logging: false, width: 420, windowWidth: 420 });
      document.body.removeChild(clone);
      const link = document.createElement("a");
      link.download = `iticket-${selected.ticket_code || "ticket"}.png`;
      link.href = canvas.toDataURL("image/png", 1);
      link.click();
    } catch (err) {
      console.error("Download failed", err);
      toast.error("Couldn't create the image. Try a screenshot instead.");
    }
    setDownloading(false);
  }, [selected]);

  const holder = (user?.user_metadata?.full_name as string) || user?.email || "";

  // ---------------- Single ticket ----------------
  if (selected) {
    const o = selected;
    const st = stateOf(o);
    const d = o.events?.date ? new Date(o.events.date) : null;
    const label = { fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase" as const, color: "#9ca3af", marginBottom: 4 };
    const value = { fontSize: 14, fontWeight: 600, color: "#111827" };

    return (
      <DashboardLayout>
        <div className="mx-auto max-w-4xl">
          <button onClick={() => open(null)} className="mb-5 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> My tickets
          </button>

          <div className="grid items-start gap-6 lg:grid-cols-[420px_minmax(0,1fr)]">
            {/* The ticket (inline styles so the PNG download looks identical) */}
            <div className="mx-auto w-full max-w-[420px]">
              <div
                ref={ticketRef}
                style={{
                  borderRadius: 24, overflow: "hidden", backgroundColor: "#ffffff", color: "#111827",
                  fontFamily: "Inter, system-ui, -apple-system, sans-serif", width: "100%",
                  boxShadow: "0 20px 50px -12px rgba(0,0,0,0.45)",
                }}
              >
                {/* Banner */}
                <div style={{ position: "relative", height: 190, overflow: "hidden", background: "linear-gradient(135deg,#FF8A3D,#FF6A00 50%,#C2410C)" }}>
                  {o.events?.banner_url && (
                    <img
                      src={o.events.banner_url}
                      alt=""
                      onError={(e) => { e.currentTarget.style.display = "none"; }}
                      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  )}
                  <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to top, rgba(10,10,10,0.92) 0%, rgba(10,10,10,0.35) 55%, rgba(10,10,10,0.15) 100%)" }} />
                  <div style={{ position: "absolute", top: 14, left: 16, right: 16, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <img src="/brand/iticket-logo-dark-bg.png" alt="iticket" style={{ height: 22, width: "auto" }} />
                    <span style={{ backgroundColor: STATE[st].hex, color: "#fff", fontSize: 11, fontWeight: 700, padding: "4px 10px", borderRadius: 999 }}>
                      {STATE[st].label}
                    </span>
                  </div>
                  <div style={{ position: "absolute", bottom: 16, left: 18, right: 18 }}>
                    <p style={{ fontWeight: 800, color: "#fff", fontSize: 20, lineHeight: 1.25, margin: 0 }}>{o.events?.title || "Event"}</p>
                    {(o.events?.venue || o.events?.city) && (
                      <p style={{ color: "rgba(255,255,255,0.8)", fontSize: 12, marginTop: 6, display: "flex", alignItems: "center", gap: 5 }}>
                        <MapPin style={{ width: 13, height: 13 }} /> {[o.events?.venue, o.events?.city].filter(Boolean).join(", ")}
                      </p>
                    )}
                  </div>
                </div>

                {/* Details */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, padding: "20px 22px 18px" }}>
                  <div><p style={label}>Date</p><p style={value}>{d ? format(d, "EEE, d MMM yyyy") : "TBA"}</p></div>
                  <div><p style={label}>Time</p><p style={value}>{d ? format(d, "h:mm a") : "TBA"}</p></div>
                  <div><p style={label}>Ticket</p><p style={value}>{o.ticket_types?.name || "General"}</p></div>
                  <div><p style={label}>Price</p><p style={value}>{naira(o.total_amount)}</p></div>
                  {holder && <div style={{ gridColumn: "1 / -1" }}><p style={label}>Ticket holder</p><p style={value}>{holder}</p></div>}
                </div>

                {/* Perforation */}
                <div style={{ position: "relative", height: 24 }}>
                  <div style={{ position: "absolute", left: -12, top: 0, width: 24, height: 24, borderRadius: "50%", backgroundColor: "hsl(var(--background))" }} />
                  <div style={{ position: "absolute", right: -12, top: 0, width: 24, height: 24, borderRadius: "50%", backgroundColor: "hsl(var(--background))" }} />
                  <div style={{ position: "absolute", left: 22, right: 22, top: 11, borderTop: "2px dashed #e5e7eb" }} />
                </div>

                {/* QR / state */}
                <div style={{ padding: "14px 22px 26px", display: "flex", flexDirection: "column", alignItems: "center" }}>
                  {st === "valid" ? (
                    <>
                      <div style={{ padding: 14, borderRadius: 18, border: "1px solid #f1f1f1", backgroundColor: "#fff" }}>
                        <QRCodeSVG value={verifyUrl(o)} size={176} level="H" />
                      </div>
                      <p style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 17, fontWeight: 700, letterSpacing: "0.18em", marginTop: 14, color: "#111827" }}>
                        {o.ticket_code || "—"}
                      </p>
                      <p style={{ fontSize: 11, color: "#9ca3af", marginTop: 4 }}>Show this QR code at the entrance</p>
                    </>
                  ) : st === "used" ? (
                    <>
                      <div style={{ width: 84, height: 84, borderRadius: "50%", backgroundColor: "#e0f2fe", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <CheckCircle2 style={{ width: 46, height: 46, color: "#0284c7" }} />
                      </div>
                      <p style={{ fontWeight: 800, fontSize: 18, marginTop: 12, color: "#0369a1" }}>Checked in</p>
                      <p style={{ fontSize: 12, color: "#6b7280", marginTop: 4, textAlign: "center" }}>
                        Admitted {o.used_at ? format(new Date(o.used_at), "d MMM yyyy 'at' h:mm a") : ""}. Enjoy the event!
                      </p>
                      <p style={{ fontFamily: "ui-monospace, monospace", fontSize: 12, letterSpacing: "0.14em", marginTop: 10, color: "#9ca3af" }}>{o.ticket_code}</p>
                    </>
                  ) : (
                    <>
                      <div style={{ width: 84, height: 84, borderRadius: "50%", backgroundColor: "#f3f4f6", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <Clock style={{ width: 40, height: 40, color: "#9ca3af" }} />
                      </div>
                      <p style={{ fontWeight: 700, fontSize: 16, marginTop: 12, color: "#4b5563" }}>This event has ended</p>
                      <p style={{ fontSize: 12, color: "#9ca3af", marginTop: 4 }}>The ticket can no longer be used.</p>
                    </>
                  )}
                </div>
              </div>

              {siblings.length > 1 && (
                <div className="mt-4 flex items-center justify-between">
                  <Button variant="ghost" size="sm" disabled={index <= 0} onClick={() => open(siblings[index - 1].id)} className="gap-1">
                    <ChevronLeft className="h-4 w-4" /> Previous
                  </Button>
                  <span className="text-xs text-muted-foreground">Ticket {index + 1} of {siblings.length}</span>
                  <Button variant="ghost" size="sm" disabled={index >= siblings.length - 1} onClick={() => open(siblings[index + 1].id)} className="gap-1">
                    Next <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>

            {/* Side panel */}
            <div className="space-y-4">
              {st === "valid" && (
                <div className="rounded-2xl border border-border/60 bg-card p-5">
                  <p className="font-display text-base font-bold">At the door</p>
                  <ul className="mt-3 space-y-3 text-sm text-muted-foreground">
                    <li className="flex gap-3"><Sun className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> Turn your screen brightness up so the QR scans fast.</li>
                    <li className="flex gap-3"><QrCode className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> Each QR code admits one person, once.</li>
                    <li className="flex gap-3"><Download className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> Save it as an image in case you lose signal at the venue.</li>
                  </ul>
                </div>
              )}
              <div className="grid gap-2">
                {st === "valid" && (
                  <Button onClick={downloadTicket} disabled={downloading} className="h-11 gap-2 rounded-xl">
                    <Download className="h-4 w-4" /> {downloading ? "Creating image…" : "Save ticket as image"}
                  </Button>
                )}
                {o.ticket_code && (
                  <Button
                    variant="outline"
                    className="h-11 gap-2 rounded-xl"
                    onClick={() => navigator.clipboard.writeText(o.ticket_code!).then(() => toast.success("Ticket code copied"))}
                  >
                    <Copy className="h-4 w-4" /> Copy ticket code
                  </Button>
                )}
                {o.events?.id && (
                  <Button asChild variant="ghost" className="h-11 gap-2 rounded-xl">
                    <Link to={`/dashboard/event/${o.events.id}`}><ExternalLink className="h-4 w-4" /> View event page</Link>
                  </Button>
                )}
              </div>
              <p className="px-1 text-xs text-muted-foreground">
                Bought {o.created_at ? format(new Date(o.created_at), "d MMM yyyy, h:mm a") : ""}. Problem with this ticket?{" "}
                <Link to="/support" className="text-primary hover:underline">Get help</Link>
              </p>
            </div>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  // ---------------- List ----------------
  return (
    <DashboardLayout>
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold sm:text-3xl">My Tickets</h1>
            <p className="mt-1 text-sm text-muted-foreground">Tap a ticket to show its QR code at the door.</p>
          </div>
          {orders.length > 0 && (
            <div className="flex gap-1 rounded-xl bg-muted/50 p-1">
              {([["upcoming", "Upcoming", upcoming.length], ["past", "Past", past.length]] as const).map(([k, l, n]) => (
                <button
                  key={k}
                  onClick={() => setTab(k)}
                  className={cn("flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                    tab === k ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
                >
                  {l} <span className={cn("rounded-full px-1.5 text-[10px]", tab === k ? "bg-primary/10 text-primary" : "bg-muted")}>{n}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {loading ? (
          <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-32 animate-pulse rounded-2xl bg-muted/50" />)}</div>
        ) : orders.length === 0 ? (
          <div className="relative overflow-hidden rounded-3xl border border-border/60 bg-card px-6 py-14 text-center">
            <div className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-48 w-[26rem] rounded-full bg-primary/20 blur-3xl" />
            <div className="relative mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/20">
              <Ticket className="h-7 w-7" />
            </div>
            <h2 className="relative font-display text-xl font-bold">No tickets yet</h2>
            <p className="relative mx-auto mt-2 max-w-sm text-sm text-muted-foreground">When you get tickets, they show up here with a QR code for the door.</p>
            <Button asChild className="relative mt-6 h-11 gap-2 rounded-xl px-5">
              <Link to="/dashboard/browse-events"><Compass className="h-4 w-4" /> Find events</Link>
            </Button>
          </div>
        ) : shown.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border/60 py-12 text-center text-sm text-muted-foreground">
            {tab === "upcoming" ? "No upcoming tickets." : "No past tickets yet."}
          </p>
        ) : (
          <div className="space-y-4">
            {shown.map((g, i) => {
              const d = g.event?.date ? new Date(g.event.date) : null;
              const first = g.orders[0];
              const validCount = g.orders.filter((o) => stateOf(o) === "valid").length;
              const usedCount = g.orders.filter((o) => stateOf(o) === "used").length;
              const st: State = validCount ? "valid" : usedCount ? "used" : "ended";
              return (
                <motion.div key={g.event?.id || first.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 6) * 0.04 }}>
                  <div className={cn("group flex overflow-hidden rounded-2xl border border-border/60 bg-card transition-all hover:border-primary/30 hover:shadow-lg", tab === "past" && "opacity-80")}>
                    {/* Event side */}
                    <button onClick={() => open(first.id)} className="flex min-w-0 flex-1 text-left">
                      <EventBanner src={g.event?.banner_url} alt="" className="hidden w-40 shrink-0 sm:block" />
                      <div className="min-w-0 flex-1 p-4">
                        <div className="flex items-center gap-2">
                          <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold", STATE[st].cls)}>{STATE[st].label}</span>
                          {d && tab === "upcoming" && <span className="text-[11px] font-semibold text-primary">{whenLabel(d)}</span>}
                        </div>
                        <h3 className="mt-1.5 line-clamp-1 font-display text-base font-bold">{g.event?.title || "Event"}</h3>
                        <div className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                          {d && <p className="flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5" />{format(d, "EEE, d MMM yyyy · h:mm a")}</p>}
                          {g.event?.venue && <p className="flex items-center gap-1.5 truncate"><MapPin className="h-3.5 w-3.5 shrink-0" />{g.event.venue}</p>}
                        </div>
                      </div>
                    </button>
                    {/* Stub side */}
                    <button
                      onClick={() => open(first.id)}
                      className="relative flex w-28 shrink-0 flex-col items-center justify-center gap-1 border-l-2 border-dashed border-border/70 bg-muted/30 px-3 text-center transition-colors group-hover:bg-primary/5 sm:w-32"
                    >
                      <span className="absolute -left-[9px] -top-2 h-4 w-4 rounded-full bg-background" />
                      <span className="absolute -bottom-2 -left-[9px] h-4 w-4 rounded-full bg-background" />
                      <QrCode className={cn("h-7 w-7", st === "valid" ? "text-primary" : "text-muted-foreground/50")} />
                      <span className="font-display text-lg font-bold leading-none">×{g.orders.length}</span>
                      <span className="text-[10px] text-muted-foreground">{g.orders.length === 1 ? "ticket" : "tickets"}</span>
                    </button>
                  </div>
                  {g.orders.length > 1 && (
                    <div className="mt-2 flex flex-wrap gap-1.5 pl-1">
                      {g.orders.map((o, n) => (
                        <button
                          key={o.id}
                          onClick={() => open(o.id)}
                          className="inline-flex items-center gap-1 rounded-full border border-border/60 px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                        >
                          #{n + 1} {o.ticket_types?.name || "Ticket"}
                          {stateOf(o) === "used" && <CheckCircle2 className="h-3 w-3 text-sky-500" />}
                        </button>
                      ))}
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default MyTickets;
