import { useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useR2Upload } from "@/hooks/use-r2-upload";
import { countries } from "@/lib/countries";
import { nigerianStates } from "@/lib/nigerianStates";
import { cn } from "@/lib/utils";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import concertImg from "@/assets/concert-crowd.jpg";
import {
  Ticket, Mic2, Briefcase, Check, Eye, EyeOff, Camera, X, Loader2, ArrowLeft, ArrowRight, MailCheck,
  Instagram, Music2, Twitter, PlayCircle, ShieldCheck,
} from "lucide-react";

const ACCOUNT_TYPES = [
  { id: "personal", icon: Ticket, title: "Fan", desc: "Buy tickets, join challenges and keep all your tickets in one place." },
  { id: "artist", icon: Mic2, title: "Entertainer", desc: "Get a profile organizers can find and book. Singers, DJs, comedians and more." },
  { id: "organizer", icon: Briefcase, title: "Organizer", desc: "Create events, sell tickets, check guests in and hire entertainers." },
] as const;
type AccountType = (typeof ACCOUNT_TYPES)[number]["id"];

const CATEGORIES = ["Singer", "Rapper", "DJ", "Producer", "Dancer", "Comedian", "MC/Host", "Band", "Drummer", "Keyboardist",
  "Guitarist", "Saxophonist", "Violinist", "Spoken Word", "Poet", "Model", "Other"];
const SERVICES = ["Live performance", "DJ set", "Hosting / MC", "Meet & greet", "Brand promotion", "Studio session"];

const STEPS = ["Account type", "Your details", "Confirm email"];

const pwScore = (pw: string) => {
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  return Math.min(4, s);
};
const PW_LABEL = ["Too short", "Weak", "Okay", "Good", "Strong"];
const PW_TONE = ["bg-destructive", "bg-destructive", "bg-amber-500", "bg-emerald-500", "bg-emerald-500"];

const CreateAccount = () => {
  const navigate = useNavigate();
  const { upload } = useR2Upload();
  const avatarInput = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState(0);
  const [type, setType] = useState<AccountType>("personal");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [agree, setAgree] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [f, setF] = useState({
    fullName: "", username: "", email: "", phone: "", country: "Nigeria", state: "", password: "", password2: "",
    stageName: "", category: "", customCategory: "", price: "", bio: "",
    instagram: "", tiktok: "", twitter: "", video: "",
  });
  const [services, setServices] = useState<string[]>([]);
  const set = (k: keyof typeof f, v: string) => { setF((p) => ({ ...p, [k]: v })); setErrors((e) => ({ ...e, [k]: "" })); };
  const score = useMemo(() => pwScore(f.password), [f.password]);
  const isArtist = type === "artist";
  const isOrganizer = type === "organizer";

  const pickAvatar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) { toast.error("Please choose an image"); return; }
    if (file.size > 5 * 1024 * 1024) { toast.error("Photos must be 5 MB or less"); return; }
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (!f.fullName.trim()) e.fullName = "Enter your name";
    if (f.username && !/^[a-z0-9_.]{3,24}$/i.test(f.username)) e.username = "3–24 letters, numbers, _ or .";
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) e.email = "Enter a valid email";
    if (f.password.length < 8) e.password = "At least 8 characters";
    if (f.password !== f.password2) e.password2 = "Passwords don't match";
    if (isArtist && !f.stageName.trim()) e.stageName = "Your stage name is how organizers find you";
    if (isArtist && !f.category) e.category = "Pick a category";
    if (!agree) e.agree = "Please accept the terms";
    setErrors(e);
    if (Object.keys(e).length) {
      toast.error(Object.values(e)[0]);
      document.getElementById(`f-${Object.keys(e)[0]}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    return !Object.keys(e).length;
  };

  const signUp = async () => {
    if (!validate()) return;
    setLoading(true);
    const socials: Record<string, string> = {};
    if (f.instagram.trim()) socials.instagram = f.instagram.trim();
    if (f.tiktok.trim()) socials.tiktok = f.tiktok.trim();
    if (f.twitter.trim()) socials.twitter = f.twitter.trim();
    const category = f.category === "Other" ? f.customCategory.trim() || "Other" : f.category;

    const { data, error } = await supabase.auth.signUp({
      email: f.email.trim(),
      password: f.password,
      options: {
        emailRedirectTo: `${window.location.origin}/dashboard`,
        data: {
          account_type: type,
          full_name: f.fullName.trim(),
          username: f.username.trim().toLowerCase(),
          stage_name: f.stageName.trim(),
          phone: f.phone.trim(),
          city: f.state,
          country: f.country,
          bio: f.bio.trim(),
          ...(isArtist ? {
            artist_category: category,
            booking_price: f.price.replace(/\D/g, ""),
            services,
            social_links: socials,
            video_urls: f.video.trim() ? [f.video.trim()] : [],
          } : {}),
          ...(isOrganizer ? { services, social_links: socials } : {}),
        },
      },
    });

    if (error) {
      setLoading(false);
      toast.error(/registered|exists/i.test(error.message) ? "That email already has an account. Try signing in." : error.message);
      return;
    }

    // Signed straight in (email confirmation off): add the photo now.
    if (data.session && data.user) {
      if (avatarFile) {
        try {
          const url = await upload(avatarFile, { folder: "avatars", maxSizeMB: 5, acceptedTypes: ["image/"] });
          if (url) await supabase.from("profiles").update({ avatar_url: url }).eq("id", data.user.id);
        } catch { toast.message("Add your photo later from Profile settings."); }
      }
      setLoading(false);
      toast.success("Welcome to iticket!");
      navigate("/dashboard");
      return;
    }

    setLoading(false);
    setStep(2);
  };

  const err = (k: string) => errors[k] && <p className="mt-1 text-[11px] text-destructive">{errors[k]}</p>;
  const field = (k: keyof typeof f, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div id={`f-${k}`}>
      <label className="mb-1.5 block text-xs font-medium text-muted-foreground">{label}</label>
      <Input value={f[k]} onChange={(e) => set(k, e.target.value)} className={cn("h-11", errors[k] && "border-destructive")} {...props} />
      {err(k)}
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Navbar />
      <div className="flex flex-1">
        <div className="flex min-w-0 flex-1 justify-center px-4 py-8 sm:px-8 sm:py-12">
          <div className="w-full max-w-2xl">
            <h1 className="font-display text-2xl font-bold sm:text-3xl">Create your account</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Free, and takes a minute. <Link to="/login" className="font-medium text-primary hover:underline">Already have an account? Sign in</Link>
            </p>

            {/* Stepper */}
            <div className="my-8 flex items-center gap-2">
              {STEPS.map((s, i) => (
                <div key={s} className="flex flex-1 items-center gap-2 last:flex-none">
                  <div className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors",
                    i < step ? "bg-primary text-primary-foreground" : i === step ? "bg-primary/15 text-primary ring-2 ring-primary" : "bg-muted text-muted-foreground")}>
                    {i < step ? <Check className="h-3.5 w-3.5" /> : i + 1}
                  </div>
                  <span className={cn("hidden whitespace-nowrap text-xs font-medium sm:inline", i <= step ? "text-foreground" : "text-muted-foreground")}>{s}</span>
                  {i < STEPS.length - 1 && <div className={cn("h-px flex-1", i < step ? "bg-primary" : "bg-border")} />}
                </div>
              ))}
            </div>

            <AnimatePresence mode="wait">
              {step === 0 && (
                <motion.div key="s0" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 16 }}>
                  <h2 className="mb-4 font-display text-lg font-bold">How will you use iticket?</h2>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {ACCOUNT_TYPES.map((t) => {
                      const on = type === t.id;
                      return (
                        <button key={t.id} onClick={() => setType(t.id)}
                          className={cn("relative rounded-3xl border p-5 text-left transition-all", on ? "border-primary bg-primary/5 shadow-lg shadow-primary/10" : "border-border/60 hover:border-primary/40")}>
                          <div className={cn("mb-4 flex h-11 w-11 items-center justify-center rounded-2xl", on ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                            <t.icon className="h-5 w-5" />
                          </div>
                          <p className="font-display font-bold">{t.title}</p>
                          <p className="mt-1 text-xs leading-5 text-muted-foreground">{t.desc}</p>
                          <span className={cn("absolute right-4 top-4 flex h-5 w-5 items-center justify-center rounded-full border", on ? "border-primary bg-primary text-primary-foreground" : "border-border")}>
                            {on && <Check className="h-3 w-3" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-4 text-xs text-muted-foreground">You can ask support to change this later.</p>
                  <Button onClick={() => setStep(1)} className="mt-8 h-12 w-full gap-2 rounded-xl text-base font-semibold">Continue <ArrowRight className="h-4 w-4" /></Button>
                </motion.div>
              )}

              {step === 1 && (
                <motion.div key="s1" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 16 }} className="space-y-6">
                  {/* Photo + identity */}
                  <div className="flex items-center gap-4">
                    <button type="button" onClick={() => avatarInput.current?.click()} className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-3xl border-2 border-dashed border-border bg-muted/40">
                      {avatarPreview ? <img src={avatarPreview} alt="" className="h-full w-full object-cover" /> :
                        <span className="flex h-full w-full items-center justify-center text-muted-foreground"><Camera className="h-6 w-6" /></span>}
                    </button>
                    <input ref={avatarInput} type="file" accept="image/*" className="hidden" onChange={pickAvatar} />
                    <div>
                      <p className="text-sm font-medium">Profile photo {isArtist ? "" : <span className="text-muted-foreground">(optional)</span>}</p>
                      <p className="text-xs text-muted-foreground">{isArtist ? "A clear photo of you helps organizers book you." : "Shown on your tickets and profile."}</p>
                      {avatarPreview && <button onClick={() => { setAvatarFile(null); setAvatarPreview(""); }} className="mt-1 flex items-center gap-1 text-xs text-destructive"><X className="h-3 w-3" /> Remove</button>}
                    </div>
                  </div>

                  <section className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      {field("fullName", isOrganizer ? "Your full name" : "Full name", { placeholder: "e.g. Ada Okafor", autoComplete: "name" })}
                      {isArtist && field("stageName", "Stage name", { placeholder: "The name fans know" })}
                      {isOrganizer && field("stageName", "Brand or company (optional)", { placeholder: "e.g. Vibes Entertainment" })}
                      {field("username", "Username (optional)", { placeholder: "adaokafor", autoComplete: "username" })}
                      {field("email", "Email", { type: "email", placeholder: "you@example.com", autoComplete: "email" })}
                      {field("phone", "Phone (optional)", { type: "tel", placeholder: "+234…", autoComplete: "tel" })}
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Country</label>
                        <Select value={f.country} onValueChange={(v) => set("country", v)}>
                          <SelectTrigger className="h-11"><SelectValue placeholder="Country" /></SelectTrigger>
                          <SelectContent className="max-h-64">{countries.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      {f.country === "Nigeria" && (
                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-muted-foreground">State</label>
                          <Select value={f.state} onValueChange={(v) => set("state", v)}>
                            <SelectTrigger className="h-11"><SelectValue placeholder="State" /></SelectTrigger>
                            <SelectContent className="max-h-64">{nigerianStates.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                          </Select>
                        </div>
                      )}
                    </div>
                  </section>

                  {(isArtist || isOrganizer) && (
                    <section className="space-y-4 rounded-3xl border border-border/60 bg-card p-5">
                      <h3 className="font-display font-bold">{isArtist ? "Your act" : "Your events"}</h3>
                      {isArtist && (
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div id="f-category">
                            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Category</label>
                            <Select value={f.category} onValueChange={(v) => set("category", v)}>
                              <SelectTrigger className={cn("h-11", errors.category && "border-destructive")}><SelectValue placeholder="What do you do?" /></SelectTrigger>
                              <SelectContent className="max-h-64">{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                            </Select>
                            {err("category")}
                          </div>
                          {f.category === "Other" ? field("customCategory", "Your category", { placeholder: "e.g. Magician" }) :
                            field("price", "Starting price in ₦ (optional)", { inputMode: "numeric", placeholder: "e.g. 150000",
                              onChange: (e) => set("price", e.target.value.replace(/\D/g, "")) })}
                          {f.category === "Other" && field("price", "Starting price in ₦ (optional)", { inputMode: "numeric", placeholder: "e.g. 150000",
                            onChange: (e) => set("price", e.target.value.replace(/\D/g, "")) })}
                        </div>
                      )}
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-muted-foreground">{isArtist ? "What you offer" : "Kinds of events (optional)"}</label>
                        <div className="flex flex-wrap gap-2">
                          {(isArtist ? SERVICES : ["Concerts", "Parties", "Weddings", "Corporate", "Festivals", "Church", "Comedy shows"]).map((s) => {
                            const on = services.includes(s);
                            return (
                              <button key={s} type="button" onClick={() => setServices((p) => (on ? p.filter((x) => x !== s) : [...p, s]))}
                                className={cn("rounded-full border px-3 py-1.5 text-xs font-medium transition-colors", on ? "border-primary bg-primary text-primary-foreground" : "border-border/60 text-muted-foreground hover:border-primary/40")}>
                                {on && <Check className="mr-1 inline h-3 w-3" />}{s}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div>
                        <label className="mb-1.5 flex justify-between text-xs font-medium text-muted-foreground"><span>{isArtist ? "Short bio" : "About you (optional)"}</span><span>{f.bio.length}/600</span></label>
                        <Textarea value={f.bio} maxLength={600} onChange={(e) => set("bio", e.target.value)} rows={3}
                          placeholder={isArtist ? "Your sound, experience and notable shows" : "The kind of events you run"} />
                      </div>
                      <div className="grid gap-3 sm:grid-cols-3">
                        {([["instagram", Instagram, "Instagram @handle"], ["tiktok", Music2, "TikTok @handle"], ["twitter", Twitter, "X @handle"]] as const).map(([k, Icon, ph]) => (
                          <div key={k} className="relative">
                            <Icon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                            <Input value={f[k]} onChange={(e) => set(k, e.target.value)} placeholder={ph} className="h-11 pl-9" />
                          </div>
                        ))}
                      </div>
                      {isArtist && (
                        <div className="relative">
                          <PlayCircle className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                          <Input value={f.video} onChange={(e) => set("video", e.target.value)} placeholder="A performance video link (YouTube, TikTok, Instagram)" className="h-11 pl-9" />
                        </div>
                      )}
                    </section>
                  )}

                  <section className="grid gap-4 sm:grid-cols-2">
                    <div id="f-password">
                      <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Password</label>
                      <div className="relative">
                        <Input type={showPw ? "text" : "password"} value={f.password} onChange={(e) => set("password", e.target.value)} autoComplete="new-password"
                          className={cn("h-11 pr-10", errors.password && "border-destructive")} placeholder="At least 8 characters" />
                        <button type="button" onClick={() => setShowPw((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-label={showPw ? "Hide password" : "Show password"}>
                          {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                      {f.password && (
                        <div className="mt-2 flex items-center gap-2">
                          <div className="flex flex-1 gap-1">{[0, 1, 2, 3].map((i) => <div key={i} className={cn("h-1 flex-1 rounded-full", i < score ? PW_TONE[score] : "bg-muted")} />)}</div>
                          <span className="text-[11px] text-muted-foreground">{PW_LABEL[f.password.length < 8 ? 0 : score]}</span>
                        </div>
                      )}
                      {err("password")}
                    </div>
                    {field("password2", "Confirm password", { type: showPw ? "text" : "password", autoComplete: "new-password" })}
                  </section>

                  <label id="f-agree" className={cn("flex cursor-pointer items-start gap-3 rounded-2xl border p-4 text-sm", errors.agree ? "border-destructive" : "border-border/60")}>
                    <Checkbox checked={agree} onCheckedChange={(c) => { setAgree(c === true); setErrors((e) => ({ ...e, agree: "" })); }} className="mt-0.5" />
                    <span className="text-muted-foreground">I agree to iticket's terms and privacy policy, and I'm at least 13 years old.</span>
                  </label>

                  <div className="flex gap-3">
                    <Button variant="outline" onClick={() => setStep(0)} className="h-12 gap-2 rounded-xl px-5"><ArrowLeft className="h-4 w-4" /> Back</Button>
                    <Button onClick={signUp} disabled={loading} className="h-12 flex-1 gap-2 rounded-xl text-base font-semibold">
                      {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Creating account…</> : "Create account"}
                    </Button>
                  </div>
                  <p className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground"><ShieldCheck className="h-3.5 w-3.5" /> Your details are kept private.</p>
                </motion.div>
              )}

              {step === 2 && (
                <motion.div key="s2" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="rounded-3xl border border-border/60 bg-card px-6 py-12 text-center">
                  <motion.div initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 14 }}
                    className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary"><MailCheck className="h-8 w-8" /></motion.div>
                  <h2 className="font-display text-2xl font-bold">Check your email</h2>
                  <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
                    We sent a link to <span className="font-medium text-foreground">{f.email}</span>. Tap it to confirm your account, then sign in.
                  </p>
                  {avatarFile && <p className="mx-auto mt-3 max-w-sm text-xs text-muted-foreground">You can add your profile photo from Profile settings after you sign in.</p>}
                  <p className="mt-4 text-xs text-muted-foreground">Can't find it? Check spam or promotions.</p>
                  <Button asChild className="mt-6 h-11 rounded-xl px-6"><Link to="/login">Go to sign in</Link></Button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <div className="relative hidden w-[420px] shrink-0 lg:block xl:w-[500px]">
          <img src={concertImg} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
          <div className="absolute inset-x-8 bottom-10 text-white">
            <p className="font-display text-2xl font-bold leading-tight">Every great night out starts with a ticket.</p>
            <p className="mt-2 text-sm text-white/75">Events, entertainers and challenges, all in one place.</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CreateAccount;
