import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import DashboardLayout from "@/layouts/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useR2Upload } from "@/hooks/use-r2-upload";
import { nigerianStates } from "@/lib/nigerianStates";
import { countries } from "@/lib/countries";
import { cn } from "@/lib/utils";
import {
  User, Mail, Phone, MapPin, Globe, Briefcase, Sparkles, Camera, Landmark, Instagram, Facebook, Twitter,
  Youtube, Music2, PlayCircle, X, Plus, Loader2, Save, Eye, Images, Mic2, AtSign, Undo2,
} from "lucide-react";

const ARTIST_CATEGORIES = ["Singer", "Rapper", "DJ", "Producer", "Dancer", "Comedian", "MC/Host", "Band", "Drummer", "Keyboardist",
  "Guitarist", "Bassist", "Saxophonist", "Trumpeter", "Violinist", "Spoken Word", "Poet", "Model", "Other"];

const SOCIALS = [
  { key: "instagram", label: "Instagram", icon: Instagram, placeholder: "@yourhandle" },
  { key: "tiktok", label: "TikTok", icon: Music2, placeholder: "@yourhandle" },
  { key: "twitter", label: "X / Twitter", icon: Twitter, placeholder: "@yourhandle" },
  { key: "facebook", label: "Facebook", icon: Facebook, placeholder: "facebook.com/yourpage" },
  { key: "youtube", label: "YouTube", icon: Youtube, placeholder: "youtube.com/@channel" },
  { key: "website", label: "Website", icon: Globe, placeholder: "yoursite.com" },
];

const MAX_GALLERY = 6;
const MAX_VIDEOS = 3;

const ProfileSettings = () => {
  const { user } = useAuth();
  const { upload, uploading, progress } = useR2Upload();
  const [profile, setProfile] = useState<any>(null);
  const [saved, setSaved] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadSlot, setUploadSlot] = useState<string | null>(null);
  const [serviceDraft, setServiceDraft] = useState("");
  const avatarInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("*").eq("id", user.id).single().then(({ data }) => {
      setProfile(data);
      setSaved(JSON.stringify(data));
      setLoading(false);
    });
  }, [user]);

  const dirty = useMemo(() => !!profile && JSON.stringify(profile) !== saved, [profile, saved]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const update = (field: string, value: any) => setProfile((p: any) => ({ ...p, [field]: value }));
  const updateSocial = (key: string, value: string) => setProfile((p: any) => ({ ...p, social_links: { ...(p.social_links || {}), [key]: value } }));

  const accountType = profile?.account_type || "personal";
  const isArtist = accountType === "artist";
  const gallery: string[] = (profile?.gallery_images || []).filter(Boolean);
  const videos: string[] = profile?.video_urls?.length ? profile.video_urls : [""];
  const services: string[] = profile?.services || [];

  const handleSave = async () => {
    if (!user || !profile) return;
    setSaving(true);
    const clean = (v: any) => (typeof v === "string" ? v.trim() || null : v ?? null);
    const updates: Record<string, any> = {
      full_name: clean(profile.full_name),
      username: clean(profile.username),
      phone: clean(profile.phone),
      city: clean(profile.city),
      country: clean(profile.country),
      bio: clean(profile.bio),
      avatar_url: clean(profile.avatar_url),
      bank_name: clean(profile.bank_name),
      bank_account_name: clean(profile.bank_account_name),
      bank_account_number: clean(profile.bank_account_number),
      social_links: Object.fromEntries(Object.entries(profile.social_links || {}).filter(([, v]) => String(v || "").trim())),
      updated_at: new Date().toISOString(),
    };
    if (isArtist) {
      updates.stage_name = clean(profile.stage_name);
      updates.booking_price = clean(profile.booking_price);
      updates.artist_category = clean(profile.artist_category);
      updates.gallery_images = gallery;
      updates.video_urls = (profile.video_urls || []).map((v: string) => v.trim()).filter(Boolean);
    }
    if (isArtist || accountType === "organizer") updates.services = services.length ? services : null;

    const { error } = await supabase.from("profiles").update(updates as any).eq("id", user.id);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    const next = { ...profile, ...updates };
    setProfile(next);
    setSaved(JSON.stringify(next));
    toast.success("Profile saved");
  };

  const uploadImage = async (file: File, folder: string, slot: string) => {
    setUploadSlot(slot);
    try {
      return await upload(file, { folder, maxSizeMB: 5, acceptedTypes: ["image/"] });
    } catch (err: any) {
      toast.error(err.message);
      return null;
    } finally {
      setUploadSlot(null);
    }
  };

  const onAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const url = await uploadImage(file, "avatars", "avatar");
    if (url) update("avatar_url", url);
  };

  const onGallery = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, MAX_GALLERY - gallery.length);
    e.target.value = "";
    for (const file of files) {
      const url = await uploadImage(file, "gallery", "gallery");
      if (url) setProfile((p: any) => ({ ...p, gallery_images: [...(p.gallery_images || []).filter(Boolean), url] }));
    }
  };

  const addService = () => {
    const parts = serviceDraft.split(",").map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return;
    update("services", [...new Set([...services, ...parts])]);
    setServiceDraft("");
  };

  if (loading || !profile) {
    return (
      <DashboardLayout>
        <div className="mx-auto max-w-5xl space-y-4">
          <div className="h-40 animate-pulse rounded-3xl bg-muted/50" />
          <div className="h-72 animate-pulse rounded-3xl bg-muted/50" />
        </div>
      </DashboardLayout>
    );
  }

  const initials = (profile.stage_name || profile.full_name || profile.username || "U").slice(0, 2).toUpperCase();
  const sections = [
    { id: "basics", label: "Basics", icon: User },
    { id: "location", label: "Location", icon: MapPin },
    ...(isArtist ? [
      { id: "performer", label: "Performer", icon: Mic2 },
      { id: "gallery", label: "Gallery", icon: Images },
      { id: "videos", label: "Videos", icon: PlayCircle },
      { id: "socials", label: "Socials", icon: AtSign },
    ] : []),
    ...(accountType === "organizer" ? [{ id: "organizer", label: "Organizer", icon: Briefcase }] : []),
    { id: "payout", label: "Payout", icon: Landmark },
  ];

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-5xl pb-28">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold sm:text-3xl">Profile settings</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {isArtist ? "This is what organizers see when they look you up." : "Your details on iticket."}
            </p>
          </div>
          {isArtist && (
            <Button asChild variant="outline" className="gap-2 rounded-xl">
              <Link to={`/dashboard/artist/${user?.id}`}><Eye className="h-4 w-4" /> View public profile</Link>
            </Button>
          )}
        </div>

        {/* Identity card */}
        <div className="relative mb-6 overflow-hidden rounded-3xl border border-border/60 bg-card">
          <div className="h-24 bg-gradient-to-r from-primary/30 via-violet-500/20 to-sky-500/10 sm:h-28" />
          <div className="flex flex-col gap-4 px-5 pb-5 sm:flex-row sm:items-end">
            <button type="button" onClick={() => avatarInput.current?.click()} disabled={uploading}
              className="group relative -mt-12 h-24 w-24 shrink-0 overflow-hidden rounded-3xl bg-muted ring-4 ring-card sm:h-28 sm:w-28">
              {profile.avatar_url ? <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" /> :
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary to-orange-600 font-display text-2xl font-bold text-white">{initials}</div>}
              <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-white opacity-0 transition-opacity group-hover:opacity-100">
                {uploadSlot === "avatar" ? <Loader2 className="h-6 w-6 animate-spin" /> : <Camera className="h-6 w-6" />}
              </div>
              {uploadSlot === "avatar" && <div className="absolute inset-x-2 bottom-2"><Progress value={progress} className="h-1" /></div>}
            </button>
            <input ref={avatarInput} type="file" accept="image/*" className="hidden" onChange={onAvatar} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-xl font-bold">{(isArtist && profile.stage_name) || profile.full_name || "Your name"}</p>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 font-semibold capitalize text-primary">
                  {isArtist ? <Sparkles className="h-3 w-3" /> : accountType === "organizer" ? <Briefcase className="h-3 w-3" /> : <User className="h-3 w-3" />}
                  {isArtist ? "Entertainer" : accountType}
                </span>
                {profile.email && <span className="flex items-center gap-1"><Mail className="h-3 w-3" />{profile.email}</span>}
              </div>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => avatarInput.current?.click()} disabled={uploading} className="gap-1.5 rounded-full">
              <Camera className="h-3.5 w-3.5" /> {profile.avatar_url ? "Change photo" : "Add photo"}
            </Button>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[200px_minmax(0,1fr)]">
          {/* Section nav */}
          <nav className="hidden lg:block">
            <div className="sticky top-4 space-y-1">
              {sections.map((s) => (
                <a key={s.id} href={`#${s.id}`} className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground">
                  <s.icon className="h-4 w-4" /> {s.label}
                </a>
              ))}
            </div>
          </nav>

          <div className="space-y-6">
            <Section id="basics" icon={User} title="Basics">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Full name" value={profile.full_name} onChange={(v) => update("full_name", v)} />
                <Field label="Username" value={profile.username} onChange={(v) => update("username", v.replace(/\s/g, "").toLowerCase())} prefix="@" />
                <Field label="Email" value={profile.email} disabled hint="Contact support to change your email." />
                <Field label="Phone" value={profile.phone} onChange={(v) => update("phone", v)} placeholder="+234…" icon={Phone} />
              </div>
              <div className="mt-4">
                <label className="mb-1.5 flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span>{isArtist ? "Bio" : "About you"}</span>
                  <span>{(profile.bio || "").length}/600</span>
                </label>
                <Textarea value={profile.bio || ""} maxLength={600} onChange={(e) => update("bio", e.target.value)} className="min-h-[120px] text-sm"
                  placeholder={isArtist ? "Your sound, your experience, notable shows… Organizers read this first." : "A little about yourself"} />
              </div>
            </Section>

            <Section id="location" icon={MapPin} title="Location">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-muted-foreground">State</label>
                  <Select value={profile.city || ""} onValueChange={(v) => update("city", v)}>
                    <SelectTrigger className="h-11"><SelectValue placeholder="Select state" /></SelectTrigger>
                    <SelectContent className="max-h-64">{nigerianStates.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Country</label>
                  <Select value={profile.country || ""} onValueChange={(v) => update("country", v)}>
                    <SelectTrigger className="h-11"><SelectValue placeholder="Select country" /></SelectTrigger>
                    <SelectContent className="max-h-64">{countries.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
            </Section>

            {isArtist && (
              <>
                <Section id="performer" icon={Mic2} title="Performer details">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Stage name" value={profile.stage_name} onChange={(v) => update("stage_name", v)} placeholder="The name fans know" />
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Category</label>
                      <Select value={profile.artist_category || ""} onValueChange={(v) => update("artist_category", v)}>
                        <SelectTrigger className="h-11"><SelectValue placeholder="What do you do?" /></SelectTrigger>
                        <SelectContent className="max-h-64">{ARTIST_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <Field label="Starting price (₦)" value={profile.booking_price} inputMode="numeric"
                      onChange={(v) => update("booking_price", v.replace(/[^\d]/g, ""))} placeholder="e.g. 150000"
                      hint={profile.booking_price ? `Shows as "From ₦${Number(profile.booking_price).toLocaleString()}"` : "Leave empty to show \"Price on request\"."} />
                  </div>
                  <div className="mt-4">
                    <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Services</label>
                    <div className="flex flex-wrap gap-2 rounded-xl border border-input bg-background p-2">
                      {services.map((s) => (
                        <span key={s} className="inline-flex items-center gap-1 rounded-full bg-primary/10 py-1 pl-3 pr-1.5 text-xs font-medium text-primary">
                          {s}
                          <button type="button" onClick={() => update("services", services.filter((x) => x !== s))} className="rounded-full p-0.5 hover:bg-primary/20" aria-label={`Remove ${s}`}><X className="h-3 w-3" /></button>
                        </span>
                      ))}
                      <input value={serviceDraft} onChange={(e) => setServiceDraft(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addService(); } }}
                        onBlur={addService}
                        placeholder={services.length ? "Add another…" : "e.g. Live band, DJ set, MC — press Enter"}
                        className="min-w-[160px] flex-1 bg-transparent px-1 py-1 text-sm outline-none placeholder:text-muted-foreground" />
                    </div>
                  </div>
                </Section>

                <Section id="gallery" icon={Images} title="Gallery" aside={`${gallery.length}/${MAX_GALLERY}`}>
                  <div className="grid grid-cols-3 gap-2 sm:gap-3">
                    {gallery.map((src, i) => (
                      <div key={src + i} className="group relative aspect-square overflow-hidden rounded-2xl bg-muted">
                        <img src={src} alt="" className="h-full w-full object-cover" />
                        {i === 0 && <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">Cover</span>}
                        <button type="button" onClick={() => update("gallery_images", gallery.filter((_, j) => j !== i))}
                          className="absolute right-2 top-2 rounded-full bg-black/60 p-1.5 text-white opacity-100 transition-opacity hover:bg-destructive sm:opacity-0 sm:group-hover:opacity-100" aria-label="Remove photo">
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                    {gallery.length < MAX_GALLERY && (
                      <button type="button" onClick={() => galleryInput.current?.click()} disabled={uploading}
                        className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-border/70 text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary">
                        {uploadSlot === "gallery" ? <><Loader2 className="h-6 w-6 animate-spin" /><span className="text-[11px]">{progress}%</span></> : <><Plus className="h-6 w-6" /><span className="text-[11px] font-medium">Add photos</span></>}
                      </button>
                    )}
                  </div>
                  <input ref={galleryInput} type="file" accept="image/*" multiple className="hidden" onChange={onGallery} />
                  <p className="mt-3 text-xs text-muted-foreground">Clear, well-lit shots of you performing work best. Up to 5 MB each.</p>
                </Section>

                <Section id="videos" icon={PlayCircle} title="Performance videos">
                  <div className="space-y-2">
                    {videos.map((v, i) => (
                      <div key={i} className="flex gap-2">
                        <Input value={v} onChange={(e) => { const next = [...videos]; next[i] = e.target.value; update("video_urls", next); }}
                          placeholder="YouTube, TikTok or Instagram link" className="h-11" />
                        {(videos.length > 1 || v) && (
                          <Button type="button" variant="ghost" size="icon" className="h-11 w-11 shrink-0" onClick={() => update("video_urls", videos.filter((_, j) => j !== i))} aria-label="Remove video">
                            <X className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                  {videos.length < MAX_VIDEOS && (
                    <Button type="button" variant="outline" size="sm" onClick={() => update("video_urls", [...videos, ""])} className="mt-3 gap-1.5 rounded-full">
                      <Plus className="h-3.5 w-3.5" /> Add video
                    </Button>
                  )}
                  <p className="mt-3 text-xs text-muted-foreground">YouTube links play right on your profile.</p>
                </Section>

                <Section id="socials" icon={AtSign} title="Social links">
                  <div className="grid gap-3 sm:grid-cols-2">
                    {SOCIALS.map((s) => (
                      <div key={s.key} className="relative">
                        <s.icon className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input value={(profile.social_links || {})[s.key] || ""} onChange={(e) => updateSocial(s.key, e.target.value)}
                          placeholder={`${s.label}: ${s.placeholder}`} className="h-11 pl-10" />
                      </div>
                    ))}
                  </div>
                </Section>
              </>
            )}

            {accountType === "organizer" && (
              <Section id="organizer" icon={Briefcase} title="Organizer details">
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Kinds of events you run</label>
                <Input value={services.join(", ")} onChange={(e) => update("services", e.target.value.split(",").map((s) => s.trim()).filter(Boolean))}
                  placeholder="Concerts, weddings, corporate events" className="h-11" />
              </Section>
            )}

            <Section id="payout" icon={Landmark} title="Payout account" aside="Private">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Bank" value={profile.bank_name} onChange={(v) => update("bank_name", v)} placeholder="e.g. GTBank" />
                <Field label="Account number" value={profile.bank_account_number} inputMode="numeric" onChange={(v) => update("bank_account_number", v.replace(/\D/g, "").slice(0, 10))} placeholder="10 digits" />
                <div className="sm:col-span-2">
                  <Field label="Account name" value={profile.bank_account_name} onChange={(v) => update("bank_account_name", v)} placeholder="As it appears at your bank" />
                </div>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">Used to pay you out. Only you and iticket admins can see this.</p>
            </Section>
          </div>
        </div>
      </div>

      {/* Save bar */}
      <AnimatePresence>
        {dirty && (
          <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }}
            className="fixed inset-x-0 bottom-4 z-40 mx-auto flex w-[calc(100%-2rem)] max-w-xl items-center gap-3 rounded-2xl border border-border/60 bg-card/95 p-3 pl-4 shadow-2xl backdrop-blur lg:pl-4">
            <span className="flex-1 text-sm font-medium">You have unsaved changes</span>
            <Button variant="ghost" size="sm" onClick={() => setProfile(JSON.parse(saved))} className="gap-1.5"><Undo2 className="h-3.5 w-3.5" /> Undo</Button>
            <Button size="sm" onClick={handleSave} disabled={saving || uploading} className="gap-1.5 rounded-xl px-4">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </DashboardLayout>
  );
};

function Section({ id, icon: Icon, title, aside, children }: { id: string; icon: typeof User; title: string; aside?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 rounded-3xl border border-border/60 bg-card p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-display text-base font-bold"><Icon className="h-4 w-4 text-primary" /> {title}</h2>
        {aside && <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function Field({ label, value, onChange, disabled, placeholder, hint, prefix, icon: Icon, inputMode }: {
  label: string; value: string | null | undefined; onChange?: (v: string) => void; disabled?: boolean; placeholder?: string;
  hint?: string; prefix?: string; icon?: typeof User; inputMode?: "numeric" | "text";
}) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-medium text-muted-foreground">{label}</label>
      <div className="relative">
        {prefix && <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{prefix}</span>}
        {Icon && !prefix && <Icon className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />}
        <Input value={value || ""} onChange={onChange ? (e) => onChange(e.target.value) : undefined} disabled={disabled}
          placeholder={placeholder} inputMode={inputMode} className={cn("h-11", (prefix || Icon) && "pl-9")} />
      </div>
      {hint && <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

export default ProfileSettings;
