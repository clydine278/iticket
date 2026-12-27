import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import DashboardLayout from "@/layouts/DashboardLayout";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import QrScanner from "@/components/QrScanner";
import EventBanner from "@/components/EventBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import {
  CheckCircle2, XCircle, Loader2, ScanLine, Keyboard, Calendar, MapPin, ShieldCheck,
  AlertTriangle, Clock, Lock, RotateCcw, UserCheck, Ticket, Search, ChevronRight, CheckCheck,
} from "lucide-react";

type TicketData = {
  order: { id?: string; ticket_code: string; quantity: number; used_at: string | null };
  event: { title: string; date: string; end_date: string | null; venue: string; banner_url: string | null } | null;
  ticketType: { name: string };
  holder: { full_name: string; email: string; avatar_url: string | null } | null;
};

type VerifyStatus = "idle" | "loading" | "valid" | "used" | "invalid" | "expired";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;

/** Pull a ticket code out of a scanned QR (a verify URL or a bare code). */
const extractCode = (raw: string) => {
  const m = raw.toUpperCase().match(/TKT-[A-Z0-9]{6,16}/);
  return m ? m[0] : raw.trim().toUpperCase();
};

const buzz = (pattern: number | number[]) => {
  try { navigator.vibrate?.(pattern); } catch { /* not supported */ }
};

let audioCtx: AudioContext | null = null;
/** Short beep: rising two-tone for good, low buzz for bad. */
const beep = (good: boolean) => {
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    audioCtx = audioCtx || new Ctx();
    const ctx = audioCtx;
    const notes = good ? [880, 1320] : [220, 180];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = good ? "sine" : "square";
      osc.frequency.value = freq;
      const t = ctx.currentTime + i * 0.12;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(good ? 0.25 : 0.12, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.12);
    });
  } catch { /* audio blocked */ }
};

type Flash = { id: number; tone: string; icon: typeof CheckCircle2; title: string };

type GuestTicket = {
  id: string; ticket_code: string | null; used_at: string | null; created_at: string | null;
  events: { title: string; date: string } | null; ticket_types: { name: string } | null;
};
type Guest = { id: string; full_name: string | null; email: string | null; avatar_url: string | null; tickets: GuestTicket[] };

const VerifyTicket = () => {
  const { user, loading: authLoading } = useAuth();
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState<"scan" | "type" | "find">(searchParams.get("code") ? "type" : "scan");
  const [code, setCode] = useState(searchParams.get("code") || "");
  const [status, setStatus] = useState<VerifyStatus>("idle");
  const [ticketData, setTicketData] = useState<TicketData | null>(null);
  const [markingUsed, setMarkingUsed] = useState(false);
  const [isStaff, setIsStaff] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isMod, setIsMod] = useState(false);
  const [access, setAccess] = useState<{ canManage: boolean; canAdmit: boolean; tooEarly: boolean; opensAt: string | null; role: string | null }>(
    { canManage: false, canAdmit: false, tooEarly: false, opensAt: null, role: null });
  const [flash, setFlash] = useState<Flash | null>(null);
  const flashTimer = useRef<number>();
  const [guestQuery, setGuestQuery] = useState("");
  const [guests, setGuests] = useState<Guest[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [rolesChecked, setRolesChecked] = useState(false);
  const [justAdmitted, setJustAdmitted] = useState(false);
  const [admittedCount, setAdmittedCount] = useState(0);

  useEffect(() => {
    if (authLoading) return;
    if (!user) { setIsStaff(false); setRolesChecked(true); return; }
    supabase.from("user_roles").select("role").eq("user_id", user.id).then(({ data }) => {
      const roles = (data || []).map((r: { role: string }) => r.role);
      // Organizers scan their own events; admins and moderators scan any event.
      setIsStaff(roles.includes("admin") || roles.includes("moderator") || user.user_metadata?.account_type === "organizer");
      setIsAdmin(roles.includes("admin"));
      setIsMod(roles.includes("moderator"));
      setRolesChecked(true);
    });
  }, [user, authLoading]);

  const showFlash = useCallback((f: Omit<Flash, "id">, good: boolean) => {
    window.clearTimeout(flashTimer.current);
    setFlash({ ...f, id: Date.now() });
    beep(good);
    flashTimer.current = window.setTimeout(() => setFlash(null), 1300);
  }, []);
  useEffect(() => () => window.clearTimeout(flashTimer.current), []);

  const verifyTicket = useCallback(async (raw: string) => {
    const ticketCode = extractCode(raw);
    if (!ticketCode) return;
    setCode(ticketCode);
    setStatus("loading");
    setTicketData(null);
    setJustAdmitted(false);
    setAccess({ canManage: false, canAdmit: false, tooEarly: false, opensAt: null, role: null });

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
      const res = await fetch(`${SUPABASE_URL}/functions/v1/verify-ticket`, {
        method: "POST",
        headers,
        body: JSON.stringify({ code: ticketCode }),
      });
      const data = await res.json();

      if (data.status === "invalid" || !res.ok) {
        setStatus("invalid"); buzz([80, 60, 80]);
        showFlash({ tone: "bg-red-600", icon: XCircle, title: "Invalid ticket" }, false);
        return;
      }
      if (data.status === "expired") {
        setTicketData({ order: { ticket_code: ticketCode, quantity: 1, used_at: null }, event: data.event, ticketType: { name: "" }, holder: null });
        setStatus("expired");
        buzz([80, 60, 80]);
        showFlash({ tone: "bg-zinc-700", icon: Clock, title: "Event has ended" }, false);
        return;
      }
      setTicketData({ order: data.order, event: data.event, ticketType: data.ticketType, holder: data.holder });
      if ("can_manage" in data) {
        setAccess({ canManage: !!data.can_manage, canAdmit: !!data.can_admit, tooEarly: !!data.too_early, opensAt: data.opens_at || null, role: data.role || null });
      } else {
        // Older server version without per-event rules: admins and moderators may admit.
        const staff = isAdmin || isMod;
        setAccess({ canManage: staff, canAdmit: staff, tooEarly: false, opensAt: null, role: isAdmin ? "admin" : isMod ? "moderator" : null });
      }
      setStatus(data.status === "used" ? "used" : "valid");
      buzz(data.status === "used" ? [80, 60, 80] : 60);
      if (data.status === "used") showFlash({ tone: "bg-amber-500", icon: AlertTriangle, title: "Already used" }, false);
      else showFlash({ tone: "bg-emerald-600", icon: CheckCircle2, title: "Valid ticket" }, true);
    } catch {
      setStatus("invalid");
      showFlash({ tone: "bg-red-600", icon: XCircle, title: "Could not check" }, false);
    }
  }, [showFlash, isAdmin, isMod]);

  // Auto-check a code that came in the link (from the ticket QR).
  useEffect(() => {
    const c = searchParams.get("code");
    if (c && rolesChecked) verifyTicket(c);
  }, [rolesChecked, searchParams, verifyTicket]);

  const markAsUsed = async () => {
    if (!ticketData) return;
    setMarkingUsed(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      const res = await fetch(`${SUPABASE_URL}/functions/v1/verify-ticket`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ code: ticketData.order.ticket_code, action: "mark_used" }),
      });
      const result = await res.json();
      if (result.status === "too_early") {
        buzz([80, 60, 80]);
        showFlash({ tone: "bg-sky-600", icon: Clock, title: "Doors not open yet" }, false);
        return;
      }
      if (result.status === "not_your_event" || res.status === 403) {
        buzz([80, 60, 80]);
        showFlash({ tone: "bg-red-600", icon: Lock, title: "Not your event" }, false);
        return;
      }
      if (result.status === "used" || result.status === "already_used") {
        const admitted = result.status === "used";
        setJustAdmitted(admitted);
        if (admitted) {
          setAdmittedCount((n) => n + 1); buzz(150);
          showFlash({ tone: "bg-emerald-600", icon: UserCheck, title: "Admitted" }, true);
          setGuests((prev) => prev?.map((g) => ({ ...g, tickets: g.tickets.map((t) => (t.ticket_code === ticketData.order.ticket_code ? { ...t, used_at: result.used_at } : t)) })) ?? prev);
        } else {
          buzz([80, 60, 80]);
          showFlash({ tone: "bg-amber-500", icon: AlertTriangle, title: "Already used" }, false);
        }
        setStatus("used");
        setTicketData((prev) => (prev ? { ...prev, order: { ...prev.order, used_at: result.used_at } } : prev));
      }
    } finally {
      setMarkingUsed(false);
    }
  };

  // Never leave a non-admin on the guest search.
  useEffect(() => {
    if (rolesChecked && !isAdmin && mode === "find") setMode("scan");
  }, [rolesChecked, isAdmin, mode]);

  // Admin only: find a guest by name or email when they have no QR or code.
  useEffect(() => {
    if (!isAdmin || mode !== "find") return;
    const q = guestQuery.replace(/[%,()*\\]/g, " ").trim();
    if (q.length < 2) { setGuests(null); return; }
    setSearching(true);
    const t = window.setTimeout(async () => {
      const { data: people } = await supabase
        .from("profiles")
        .select("id, full_name, email, avatar_url")
        .or(`full_name.ilike.%${q}%,email.ilike.%${q}%,username.ilike.%${q}%`)
        .limit(15);
      const ids = (people || []).map((p) => p.id);
      let orders: (GuestTicket & { user_id: string })[] = [];
      if (ids.length) {
        const { data } = await supabase
          .from("orders")
          .select("id, user_id, ticket_code, used_at, created_at, events(title, date), ticket_types(name)")
          .in("user_id", ids)
          .eq("status", "confirmed")
          .order("created_at", { ascending: false });
        orders = (data || []) as any;
      }
      setGuests(
        (people || [])
          .map((p) => ({ ...p, tickets: orders.filter((o) => o.user_id === p.id) }))
          .sort((a, b) => b.tickets.length - a.tickets.length),
      );
      setSearching(false);
    }, 350);
    return () => window.clearTimeout(t);
  }, [guestQuery, isAdmin, mode]);

  const reset = () => {
    setStatus("idle");
    setTicketData(null);
    setJustAdmitted(false);
    setCode("");
  };

  const onScan = useCallback((text: string) => verifyTicket(text), [verifyTicket]);

  const initials = (ticketData?.holder?.full_name || "?")
    .split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);

  const banner = (() => {
    if (status === "valid") return {
      tone: "bg-emerald-600", icon: CheckCircle2, title: "Valid ticket",
      sub: access.canAdmit ? "Check the name, then admit."
        : access.canManage && access.tooEarly && access.opensAt ? `Check-in opens ${format(new Date(access.opensAt), "EEE d MMM, h:mm a")}.`
        : "This ticket is valid for entry.",
    };
    if (status === "used" && justAdmitted) return { tone: "bg-emerald-600", icon: UserCheck, title: "Admitted. Let them in", sub: "Checked in just now." };
    if (status === "used") return { tone: "bg-amber-500", icon: AlertTriangle, title: "Already used", sub: "Do not admit again." };
    if (status === "expired") return { tone: "bg-zinc-600", icon: Clock, title: "Event has ended", sub: "This ticket is no longer valid." };
    if (status === "invalid") return { tone: "bg-destructive", icon: XCircle, title: "Invalid ticket", sub: "Code not found or not confirmed." };
    return null;
  })();

  const body = (
    <div className="mx-auto w-full max-w-5xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold sm:text-2xl">Ticket check-in</h1>
            <p className="text-xs text-muted-foreground sm:text-sm">
              {isStaff ? "Scan a ticket QR code or type the code to admit guests." : "Check whether a ticket is valid."}
            </p>
          </div>
        </div>
        {isStaff && (
          <div className="flex items-center gap-2 rounded-xl border border-border/60 bg-muted/30 px-3 py-2 text-xs">
            <UserCheck className="h-4 w-4 text-emerald-600" />
            <span><b className="font-display text-base">{admittedCount}</b> admitted this session</span>
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <div className="space-y-4">
          <div className="flex gap-1 rounded-xl bg-muted/50 p-1">
            {([["scan", ScanLine, "Scan QR"], ["type", Keyboard, "Type code"], ...(isAdmin ? [["find", Search, "Find guest"]] : [])] as [typeof mode, typeof Search, string][]).map(([m, Icon, label]) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={cn(
                  "flex flex-1 items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition-colors",
                  mode === m ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="h-4 w-4" /> {label}
              </button>
            ))}
          </div>

          {mode === "scan" ? (
            <>
              <QrScanner onResult={onScan} paused={status !== "idle" && status !== "loading"} />
              <p className="text-center text-xs text-muted-foreground">Point the camera at the QR code on the ticket.</p>
            </>
          ) : mode === "find" && isAdmin ? (
            <div className="space-y-3 rounded-2xl border border-border/60 bg-card p-4">
              <div className="flex items-center justify-between">
                <label htmlFor="guest" className="text-sm font-medium">Find a guest</label>
              </div>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="guest"
                  autoFocus
                  placeholder="Name or email"
                  value={guestQuery}
                  onChange={(e) => setGuestQuery(e.target.value)}
                  className="h-12 pl-9 text-base"
                  autoComplete="off"
                />
                {searching && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
              </div>
              <p className="text-xs text-muted-foreground">For guests without their QR or code. Check their ID before admitting.</p>

              {guests && guests.length === 0 && !searching && (
                <p className="rounded-xl bg-muted/40 py-6 text-center text-sm text-muted-foreground">No one matches “{guestQuery}”.</p>
              )}

              {guests && guests.length > 0 && (
                <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                  {guests.map((g) => (
                    <div key={g.id} className="rounded-xl border border-border/60 p-3">
                      <div className="flex items-center gap-3">
                        {g.avatar_url ? (
                          <img src={g.avatar_url} alt="" className="h-9 w-9 rounded-full object-cover" />
                        ) : (
                          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                            {(g.full_name || g.email || "?").slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">{g.full_name || "No name"}</p>
                          <p className="truncate text-xs text-muted-foreground">{g.email}</p>
                        </div>
                        <span className="text-[11px] text-muted-foreground">{g.tickets.length} ticket{g.tickets.length === 1 ? "" : "s"}</span>
                      </div>
                      {g.tickets.length > 0 && (
                        <div className="mt-2 space-y-1.5">
                          {g.tickets.map((t) => (
                            <button
                              key={t.id}
                              onClick={() => t.ticket_code && verifyTicket(t.ticket_code)}
                              disabled={!t.ticket_code}
                              className="flex w-full items-center gap-3 rounded-lg bg-muted/40 px-3 py-2 text-left transition-colors hover:bg-primary/10"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-medium">{t.events?.title || "Event"}</p>
                                <p className="truncate text-[11px] text-muted-foreground">
                                  {t.ticket_types?.name || "Ticket"} · <span className="font-mono">{t.ticket_code}</span>
                                </p>
                              </div>
                              {t.used_at ? (
                                <span className="flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-600"><CheckCheck className="h-3 w-3" />Used</span>
                              ) : (
                                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-600">Valid</span>
                              )}
                              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <form
              onSubmit={(e) => { e.preventDefault(); verifyTicket(code); }}
              className="space-y-3 rounded-2xl border border-border/60 bg-card p-4"
            >
              <label htmlFor="code" className="text-sm font-medium">Ticket code</label>
              <Input
                id="code"
                autoFocus
                placeholder="TKT-XXXXXXXX"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className="h-12 font-mono text-base tracking-widest"
                autoComplete="off"
                spellCheck={false}
              />
              <Button type="submit" className="h-11 w-full gap-2" disabled={!code.trim() || status === "loading"}>
                {status === "loading" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                Check ticket
              </Button>
              <p className="text-xs text-muted-foreground">The code is printed under the QR code, e.g. TKT-7K2M9QXP.</p>
            </form>
          )}
        </div>

        <div className="min-h-[320px]">
          {status === "idle" && (
            <div className="flex h-full min-h-[320px] flex-col items-center justify-center rounded-2xl border border-dashed border-border/60 p-8 text-center">
              <Ticket className="mb-3 h-10 w-10 text-muted-foreground/30" />
              <p className="font-medium">Waiting for a ticket</p>
              <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                {mode === "scan" ? "Scan a QR code and the result shows up here." : mode === "find" ? "Search for a guest, then tap one of their tickets." : "Enter a code and the result shows up here."}
              </p>
            </div>
          )}

          {status === "loading" && (
            <div className="flex h-full min-h-[320px] flex-col items-center justify-center rounded-2xl border border-border/60">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="mt-3 text-sm text-muted-foreground">Checking {code}…</p>
            </div>
          )}

          {banner && (
            <motion.div
              key={`${status}-${code}-${justAdmitted}`}
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 320, damping: 24 }}
              className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm"
            >
              <div className={cn("flex items-center gap-3 px-5 py-4 text-white", banner.tone)}>
                <motion.span initial={{ scale: 0.4, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 400, damping: 14, delay: 0.05 }}>
                  <banner.icon className="h-8 w-8 shrink-0" />
                </motion.span>
                <div>
                  <p className="font-display text-lg font-bold leading-tight">{banner.title}</p>
                  <p className="text-xs text-white/85">{banner.sub}</p>
                </div>
              </div>

              <div className="space-y-4 p-5">
                {ticketData?.event && (
                  <div className="flex gap-4">
                    <EventBanner src={ticketData.event.banner_url} alt="" className="h-20 w-28 shrink-0 rounded-xl" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{ticketData.event.title}</p>
                      <div className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                        {ticketData.event.date && (
                          <p className="flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5" />{format(new Date(ticketData.event.date), "EEE, d MMM yyyy · h:mm a")}</p>
                        )}
                        {ticketData.event.venue && <p className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" />{ticketData.event.venue}</p>}
                      </div>
                    </div>
                  </div>
                )}

                {ticketData && status !== "expired" && (
                  <div className="grid grid-cols-2 gap-3 rounded-xl bg-muted/40 p-3 text-sm sm:grid-cols-3">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Ticket</p>
                      <p className="font-medium">{ticketData.ticketType?.name || "General"}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Code</p>
                      <p className="font-mono font-medium">{ticketData.order.ticket_code}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Check-in</p>
                      <p className="font-medium">
                        {ticketData.order.used_at ? format(new Date(ticketData.order.used_at), "d MMM, h:mm a") : "Not yet"}
                      </p>
                    </div>
                  </div>
                )}

                {ticketData?.holder && (
                  <div className="flex items-center gap-3 rounded-xl border border-border/60 p-3">
                    {ticketData.holder.avatar_url ? (
                      <img src={ticketData.holder.avatar_url} alt="" className="h-12 w-12 rounded-full object-cover" />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 font-bold text-primary">{initials}</div>
                    )}
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Ticket holder</p>
                      <p className="truncate font-semibold">{ticketData.holder.full_name || "Unknown"}</p>
                      <p className="truncate text-xs text-muted-foreground">{ticketData.holder.email}</p>
                    </div>
                  </div>
                )}

                {status === "valid" && access.canAdmit && (
                  <Button onClick={markAsUsed} disabled={markingUsed} size="lg" className="h-14 w-full gap-2 bg-emerald-600 text-base font-semibold text-white hover:bg-emerald-700">
                    {markingUsed ? <Loader2 className="h-5 w-5 animate-spin" /> : <UserCheck className="h-5 w-5" />}
                    Admit guest
                  </Button>
                )}

                {status === "valid" && !access.canAdmit && (
                  <p className="flex items-center justify-center gap-2 rounded-xl bg-muted/40 px-3 py-3 text-center text-xs text-muted-foreground">
                    {access.canManage && access.tooEarly ? <Clock className="h-3.5 w-3.5 shrink-0" /> : <Lock className="h-3.5 w-3.5 shrink-0" />}
                    {access.canManage && access.tooEarly
                      ? "Doors aren't open yet. You can admit guests from 6 hours before the start."
                      : isStaff ? "This ticket is for an event you don't run. Only its organizer or iticket staff can admit." : "Only the event's organizer can check this ticket in."}
                  </p>
                )}

                <Button variant="outline" onClick={reset} className="h-11 w-full gap-2">
                  <RotateCcw className="h-4 w-4" /> {mode === "scan" ? "Scan next ticket" : mode === "find" ? "Back to search" : "Check another code"}
                </Button>
              </div>
            </motion.div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {flash && (
          <motion.div
            key={flash.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setFlash(null)}
            className={cn("fixed inset-0 z-[100] flex cursor-pointer flex-col items-center justify-center text-white", flash.tone)}
            role="status"
            aria-live="assertive"
          >
            <motion.div
              initial={{ scale: 0.3, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 380, damping: 16 }}
              className="relative flex h-36 w-36 items-center justify-center rounded-full bg-white/20"
            >
              <motion.span
                className="absolute inset-0 rounded-full border-4 border-white/60"
                initial={{ scale: 1, opacity: 0.8 }}
                animate={{ scale: 1.8, opacity: 0 }}
                transition={{ duration: 0.9, ease: "easeOut" }}
              />
              <flash.icon className="h-20 w-20" strokeWidth={2.2} />
            </motion.div>
            <motion.p
              initial={{ y: 12, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.1 }}
              className="mt-6 font-display text-3xl font-bold sm:text-4xl"
            >
              {flash.title}
            </motion.p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  if (authLoading) {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  // Signed in: full dashboard (sidebar + top bar). Public visitors: site navbar + footer.
  if (user) return <DashboardLayout>{body}</DashboardLayout>;

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Navbar />
      <main className="container flex-1 py-8">{body}</main>
      <Footer />
    </div>
  );
};

export default VerifyTicket;
