import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  MapPin, BadgeCheck, Share2, ArrowLeft, Images, PlayCircle, Sparkles, Instagram, Facebook, Twitter,
  Music2, Youtube, Globe, ChevronLeft, ChevronRight, X, Send, Loader2, CalendarDays, Wallet, Mic2,
  MessageSquare, CheckCircle2, CreditCard, ExternalLink, Pencil,
} from "lucide-react";

type Artist = Record<string, any>;

const SOCIALS: { key: string; label: string; icon: typeof Instagram; base: string }[] = [
  { key: "instagram", label: "Instagram", icon: Instagram, base: "https://instagram.com/" },
  { key: "tiktok", label: "TikTok", icon: Music2, base: "https://tiktok.com/@" },
  { key: "twitter", label: "X / Twitter", icon: Twitter, base: "https://x.com/" },
  { key: "facebook", label: "Facebook", icon: Facebook, base: "https://facebook.com/" },
  { key: "youtube", label: "YouTube", icon: Youtube, base: "https://youtube.com/@" },
  { key: "website", label: "Website", icon: Globe, base: "https://" },
];

const toUrl = (value: string, base: string) => {
  const v = value.trim();
  if (/^https?:\/\//i.test(v)) return v;
  if (v.includes(".") && v.includes("/")) return `https://${v.replace(/^\/+/, "")}`;
  return base + v.replace(/^@/, "");
};

const youtubeId = (url: string) => {
  const m = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/))([\w-]{11})/);
  return m ? m[1] : null;
};

const priceOf = (p: unknown) => {
  const n = Number(String(p ?? "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
};

const EVENT_TYPES = [
  ["concert", "Concert"], ["wedding", "Wedding"], ["corporate", "Corporate event"], ["party", "Party"],
  ["festival", "Festival"], ["club", "Club / nightlife"], ["church", "Church / gospel"], ["charity", "Charity"], ["other", "Other"],
] as const;

const emptyForm = { event_name: "", event_type: "", venue: "", event_date: "", offered_price: "", audience: "", deposit: false, message: "" };

export default function ArtistProfileView({ artistId, inDashboard }: { artistId?: string; inDashboard?: boolean }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [artist, setArtist] = useState<Artist | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewerType, setViewerType] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [bookOpen, setBookOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!artistId) { setError("This profile link is incomplete."); setLoading(false); return; }
    (async () => {
      const { data, error: err } = await supabase.from("profiles").select("*").eq("id", artistId).maybeSingle();
      if (err || !data) setError(err?.message || "We couldn't find this entertainer.");
      else setArtist(data);
      setLoading(false);
    })();
  }, [artistId]);

  useEffect(() => {
    if (!user) { setViewerType(null); return; }
    supabase.from("profiles").select("account_type").eq("id", user.id).maybeSingle()
      .then(({ data }) => setViewerType(data?.account_type || "personal"));
  }, [user]);

  const gallery: string[] = useMemo(() => (artist?.gallery_images || []).filter(Boolean), [artist]);
  const videos: string[] = useMemo(() => (artist?.video_urls || []).filter(Boolean), [artist]);
  const services: string[] = artist?.services || [];
  const socials = useMemo(() => {
    const links = (artist?.social_links || {}) as Record<string, string>;
    return SOCIALS.filter((s) => links[s.key]?.trim()).map((s) => ({ ...s, url: toUrl(links[s.key], s.base) }));
  }, [artist]);

  // Lightbox keyboard controls
  useEffect(() => {
    if (lightbox === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setLightbox((i) => (i === null ? i : (i + 1) % gallery.length));
      if (e.key === "ArrowLeft") setLightbox((i) => (i === null ? i : (i - 1 + gallery.length) % gallery.length));
      if (e.key === "Escape") setLightbox(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightbox, gallery.length]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="h-72 animate-pulse rounded-3xl bg-muted/50" />
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="h-64 animate-pulse rounded-3xl bg-muted/50" />
          <div className="h-64 animate-pulse rounded-3xl bg-muted/50" />
        </div>
      </div>
    );
  }

  if (error || !artist) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-border/60 bg-card px-6 py-14 text-center">
        <Mic2 className="mx-auto mb-4 h-10 w-10 text-muted-foreground/40" />
        <h2 className="font-display text-xl font-bold">Entertainer not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">{error}</p>
        <Button asChild className="mt-6 rounded-full"><Link to={inDashboard ? "/dashboard/hire-artist" : "/book-artist"}>Browse entertainers</Link></Button>
      </div>
    );
  }

  const name = artist.stage_name || artist.full_name || "Entertainer";
  const role = artist.artist_category || services[0] || "Entertainer";
  const location = [artist.city, artist.country].filter(Boolean).join(", ");
  const price = priceOf(artist.booking_price);
  const verified = !!artist.artist_fee_paid;
  const isSelf = user?.id === artist.id;
  const canBook = !!user && viewerType === "organizer" && !isSelf;
  const initials = name.split(" ").map((w: string) => w[0]).join("").slice(0, 2).toUpperCase();
  const backTo = inDashboard ? "/dashboard/hire-artist" : "/book-artist";

  const share = async () => {
    const url = `${window.location.origin}/artist/${artist.id}`;
    try {
      if (navigator.share) await navigator.share({ title: `${name} on iticket`, url });
      else { await navigator.clipboard.writeText(url); toast.success("Profile link copied"); }
    } catch { /* cancelled */ }
  };

  const startBooking = () => {
    if (!user) { navigate("/login", { state: { redirectTo: `/dashboard/artist/${artist.id}` } }); return; }
    setSent(false);
    setBookOpen(true);
  };

  const submitBooking = async () => {
    if (!user) return;
    if (!form.event_name.trim()) { toast.error("Add your event name"); return; }
    if (!form.event_type) { toast.error("Pick the type of event"); return; }
    const offer = Number(form.offered_price);
    if (form.offered_price && (!Number.isFinite(offer) || offer < 0)) { toast.error("Enter a valid offer"); return; }

    // Extra details have no columns of their own, so they travel with the message.
    const typeLabel = EVENT_TYPES.find(([v]) => v === form.event_type)?.[1];
    const extras = [
      `Event type: ${typeLabel}`,
      form.audience ? `Expected audience: ${Number(form.audience).toLocaleString()}` : "",
      form.deposit ? "Deposit available: yes" : "",
    ].filter(Boolean).join("\n");
    const message = [form.message.trim(), extras].filter(Boolean).join("\n\n");

    setSending(true);
    const { error: err } = await supabase.from("bookings").insert({
      organizer_id: user.id,
      artist_id: artist.id,
      event_name: form.event_name.trim(),
      venue: form.venue.trim() || null,
      event_date: form.event_date ? new Date(form.event_date).toISOString() : null,
      offered_price: form.offered_price ? offer : null,
      message,
      status: "pending",
    });
    setSending(false);
    if (err) { toast.error(err.message); return; }
    setSent(true);
    setForm(emptyForm);
  };

  const bookCta = (full?: boolean) =>
    isSelf ? (
      <Button asChild variant="outline" className={cn("h-11 gap-2 rounded-xl", full && "w-full")}>
        <Link to="/dashboard/profile"><Pencil className="h-4 w-4" /> Edit my profile</Link>
      </Button>
    ) : canBook || !user ? (
      <Button onClick={startBooking} className={cn("h-11 gap-2 rounded-xl px-6 font-semibold", full && "w-full")}>
        <Send className="h-4 w-4" /> {user ? "Request booking" : "Sign in to book"}
      </Button>
    ) : (
      <p className={cn("rounded-xl border border-border/60 bg-muted/40 px-4 py-2.5 text-center text-xs text-muted-foreground", full && "w-full")}>
        Only organizer accounts can book entertainers.
      </p>
    );

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      <button onClick={() => (window.history.length > 1 ? navigate(-1) : navigate(backTo))} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back
      </button>

      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-border/60 bg-card">
        <div className="absolute inset-0">
          {artist.avatar_url ? (
            <img src={artist.avatar_url} alt="" className="h-full w-full scale-110 object-cover opacity-40 blur-2xl" />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-primary/30 via-violet-500/20 to-transparent" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-card via-card/80 to-card/30" />
        </div>

        <div className="relative flex flex-col gap-6 p-5 sm:p-8 md:flex-row md:items-end">
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
            className="mx-auto w-44 shrink-0 overflow-hidden rounded-3xl bg-muted shadow-2xl ring-4 ring-background/60 sm:w-56 md:mx-0 md:w-64">
            <div className="aspect-[4/5]">
              {artist.avatar_url ? (
                <img src={artist.avatar_url} alt={name} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary/30 to-violet-500/20 font-display text-5xl font-bold text-primary">{initials}</div>
              )}
            </div>
          </motion.div>

          <div className="min-w-0 flex-1 text-center md:text-left">
            <div className="mb-3 flex flex-wrap items-center justify-center gap-2 md:justify-start">
              <span className="rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold capitalize text-primary">{role}</span>
              {verified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-3 py-1 text-xs font-semibold text-sky-500">
                  <BadgeCheck className="h-3.5 w-3.5" /> Verified
                </span>
              )}
            </div>
            <motion.h1 initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="font-display text-3xl font-bold leading-tight sm:text-5xl">
              {name}
            </motion.h1>
            {artist.stage_name && artist.full_name && artist.stage_name !== artist.full_name && (
              <p className="mt-1 text-sm text-muted-foreground">{artist.full_name}</p>
            )}
            <div className="mt-3 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-muted-foreground md:justify-start">
              {location && <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4" />{location}</span>}
              <span className="flex items-center gap-1.5"><Wallet className="h-4 w-4" />{price ? <>From <b className="text-foreground">₦{price.toLocaleString()}</b></> : "Price on request"}</span>
            </div>

            {socials.length > 0 && (
              <div className="mt-4 flex flex-wrap justify-center gap-2 md:justify-start">
                {socials.map((s) => (
                  <a key={s.key} href={s.url} target="_blank" rel="noreferrer" title={s.label}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-border/60 bg-background/60 text-muted-foreground backdrop-blur transition-colors hover:border-primary/40 hover:text-primary">
                    <s.icon className="h-4 w-4" />
                  </a>
                ))}
              </div>
            )}

            <div className="mt-6 flex flex-wrap justify-center gap-2 md:justify-start">
              {bookCta()}
              <Button variant="outline" onClick={share} className="h-11 gap-2 rounded-xl bg-background/60 backdrop-blur">
                <Share2 className="h-4 w-4" /> Share
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Quick stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Starting price", value: price ? `₦${price.toLocaleString()}` : "On request", icon: Wallet, tone: "bg-emerald-500/10 text-emerald-500" },
          { label: "Photos", value: gallery.length, icon: Images, tone: "bg-sky-500/10 text-sky-500" },
          { label: "Videos", value: videos.length, icon: PlayCircle, tone: "bg-rose-500/10 text-rose-500" },
          { label: "Services", value: services.length, icon: Sparkles, tone: "bg-violet-500/10 text-violet-500" },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border border-border/60 bg-card p-4">
            <div className={cn("mb-3 flex h-9 w-9 items-center justify-center rounded-xl", s.tone)}><s.icon className="h-[18px] w-[18px]" /></div>
            <p className="truncate font-display text-lg font-bold sm:text-xl">{s.value}</p>
            <p className="text-xs text-muted-foreground">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          {/* About */}
          <section className="rounded-3xl border border-border/60 bg-card p-5 sm:p-6">
            <h2 className="font-display text-lg font-bold">About</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-7 text-muted-foreground">
              {artist.bio || `${name} hasn't written a bio yet.`}
            </p>
            {services.length > 0 && (
              <>
                <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">What they offer</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {services.map((s) => (
                    <span key={s} className="rounded-full border border-border/60 bg-muted/40 px-3 py-1 text-xs font-medium capitalize">{s}</span>
                  ))}
                </div>
              </>
            )}
          </section>

          {/* Gallery */}
          <section className="rounded-3xl border border-border/60 bg-card p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-display text-lg font-bold"><Images className="h-5 w-5 text-primary" /> Gallery</h2>
              {gallery.length > 0 && <span className="text-xs text-muted-foreground">{gallery.length} photo{gallery.length === 1 ? "" : "s"}</span>}
            </div>
            {gallery.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed border-border/60 py-10 text-center text-sm text-muted-foreground">No photos yet.</p>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
                {gallery.map((src, i) => (
                  <button key={src + i} onClick={() => setLightbox(i)}
                    className={cn("group relative overflow-hidden rounded-2xl bg-muted", i === 0 && gallery.length > 2 ? "col-span-2 row-span-2 aspect-square sm:aspect-auto" : "aspect-square")}>
                    <img src={src} alt={`${name} photo ${i + 1}`} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                    <div className="absolute inset-0 bg-black/0 transition-colors group-hover:bg-black/20" />
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Videos */}
          <section className="rounded-3xl border border-border/60 bg-card p-5 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold"><PlayCircle className="h-5 w-5 text-primary" /> Performances</h2>
            {videos.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed border-border/60 py-10 text-center text-sm text-muted-foreground">No performance videos yet.</p>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {videos.map((url, i) => {
                  const yt = youtubeId(url);
                  return yt ? (
                    <div key={url + i} className="aspect-video overflow-hidden rounded-2xl bg-black">
                      <iframe
                        src={`https://www.youtube-nocookie.com/embed/${yt}`}
                        title={`${name} video ${i + 1}`}
                        className="h-full w-full"
                        loading="lazy"
                        allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    </div>
                  ) : (
                    <a key={url + i} href={url} target="_blank" rel="noreferrer"
                      className="group flex aspect-video flex-col items-center justify-center gap-2 rounded-2xl border border-border/60 bg-gradient-to-br from-rose-500/10 to-primary/10 p-4 text-center transition-colors hover:border-primary/40">
                      <PlayCircle className="h-10 w-10 text-primary transition-transform group-hover:scale-110" />
                      <span className="text-sm font-medium">Watch video {i + 1}</span>
                      <span className="flex max-w-full items-center gap-1 truncate text-[11px] text-muted-foreground">
                        {url.replace(/^https?:\/\/(www\.)?/, "").split("/")[0]} <ExternalLink className="h-3 w-3" />
                      </span>
                    </a>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Booking side card */}
        <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
          <div className="rounded-3xl border border-border/60 bg-card p-5">
            <p className="text-xs text-muted-foreground">Starting price</p>
            <p className="font-display text-3xl font-bold">{price ? `₦${price.toLocaleString()}` : "On request"}</p>
            <p className="mt-1 text-xs text-muted-foreground">Final fee is agreed between you and {name}.</p>
            <div className="mt-4">{bookCta(true)}</div>

            <div className="mt-6 space-y-4">
              {[
                { icon: MessageSquare, title: "Send a request", text: "Share your event details and offer." },
                { icon: CheckCircle2, title: "They accept", text: `${name} reviews it and replies.` },
                { icon: CreditCard, title: "Pay securely", text: "Pay on iticket to confirm the booking." },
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
        </aside>
      </div>

      {/* Lightbox */}
      <Dialog open={lightbox !== null} onOpenChange={(o) => !o && setLightbox(null)}>
        <DialogContent className="max-w-5xl border-none bg-black/95 p-0 sm:rounded-2xl [&>button]:hidden">
          <DialogTitle className="sr-only">{name} gallery</DialogTitle>
          {lightbox !== null && (
            <div className="relative flex items-center justify-center">
              <img src={gallery[lightbox]} alt="" className="max-h-[85vh] w-auto max-w-full rounded-2xl object-contain" />
              <button onClick={() => setLightbox(null)} className="absolute right-3 top-3 rounded-full bg-black/60 p-2 text-white hover:bg-black/80"><X className="h-5 w-5" /></button>
              {gallery.length > 1 && (
                <>
                  <button onClick={() => setLightbox((lightbox - 1 + gallery.length) % gallery.length)} className="absolute left-3 rounded-full bg-black/60 p-2 text-white hover:bg-black/80"><ChevronLeft className="h-6 w-6" /></button>
                  <button onClick={() => setLightbox((lightbox + 1) % gallery.length)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-2 text-white hover:bg-black/80"><ChevronRight className="h-6 w-6" /></button>
                  <span className="absolute bottom-3 rounded-full bg-black/60 px-3 py-1 text-xs text-white">{lightbox + 1} / {gallery.length}</span>
                </>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Booking request */}
      <Dialog open={bookOpen} onOpenChange={setBookOpen}>
        <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto">
          {sent ? (
            <div className="py-6 text-center">
              <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
                <CheckCircle2 className="h-8 w-8" />
              </motion.div>
              <DialogTitle className="font-display text-xl">Request sent</DialogTitle>
              <DialogDescription className="mt-2">{name} will review it. You'll see their reply in Bookings, where you can also pay once they accept.</DialogDescription>
              <div className="mt-6 flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setBookOpen(false)}>Close</Button>
                <Button asChild className="flex-1"><Link to="/dashboard/bookings">View bookings</Link></Button>
              </div>
            </div>
          ) : (
            <>
              <DialogHeader>
                <div className="flex items-center gap-3">
                  {artist.avatar_url ? <img src={artist.avatar_url} alt="" className="h-11 w-11 rounded-xl object-cover" /> :
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 font-bold text-primary">{initials}</div>}
                  <div className="text-left">
                    <DialogTitle>Book {name}</DialogTitle>
                    <DialogDescription>{price ? `Usually from ₦${price.toLocaleString()}` : "Make them an offer"}</DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-4 py-2">
                <div className="space-y-1.5">
                  <Label>Event name *</Label>
                  <Input value={form.event_name} onChange={(e) => setForm({ ...form, event_name: e.target.value })} placeholder="e.g. Summer Vibes Concert" />
                </div>
                <div className="space-y-1.5">
                  <Label>Type of event *</Label>
                  <Select value={form.event_type} onValueChange={(v) => setForm({ ...form, event_type: v })}>
                    <SelectTrigger><SelectValue placeholder="Choose one" /></SelectTrigger>
                    <SelectContent>{EVENT_TYPES.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Venue</Label>
                    <Input value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} placeholder="Venue, city" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" /> Date</Label>
                    <Input type="date" min={new Date().toISOString().slice(0, 10)} value={form.event_date} onChange={(e) => setForm({ ...form, event_date: e.target.value })} />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Your offer (₦)</Label>
                    <Input type="number" min="0" inputMode="numeric" value={form.offered_price} onChange={(e) => setForm({ ...form, offered_price: e.target.value })} placeholder={price ? String(price) : "100000"} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Expected audience</Label>
                    <Input type="number" min="0" inputMode="numeric" value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })} placeholder="e.g. 500" />
                  </div>
                </div>
                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border/60 p-3 text-sm">
                  <Checkbox checked={form.deposit} onCheckedChange={(c) => setForm({ ...form, deposit: c === true })} />
                  I can pay a deposit to secure the date
                </label>
                <div className="space-y-1.5">
                  <Label>Message</Label>
                  <Textarea value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="Set length, sound setup, dress code, anything they should know…" className="min-h-[100px]" />
                </div>
                <Button onClick={submitBooking} disabled={sending} className="h-11 w-full gap-2 rounded-xl">
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Send request
                </Button>
                <p className="text-center text-xs text-muted-foreground">You only pay after {name} accepts.</p>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
