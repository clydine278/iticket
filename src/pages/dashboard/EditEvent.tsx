import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { format } from "date-fns";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import DashboardLayout from "@/layouts/DashboardLayout";
import ImageUpload from "@/components/ImageUpload";
import EventCard, { shareEvent } from "@/components/EventCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { deleteEventCascade } from "@/lib/eventDelete";
import { nigerianStates } from "@/lib/nigerianStates";
import { cn } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";
import {
  ArrowLeft, Plus, Trash2, Image as ImageIcon, FileText, MapPin, Ticket, Eye, Loader2, Save, Copy, Lock, Share2,
  ScanLine, Radio, PenLine, AlertTriangle, ExternalLink,
} from "lucide-react";

interface TicketTier { id?: string; name: string; price: string; quantity: string; description: string; sold: number }

const CATEGORIES = ["concert", "party", "festival", "conference", "comedy", "sports", "workshop", "religious"];
const toLocal = (iso?: string | null) => (iso ? format(new Date(iso), "yyyy-MM-dd'T'HH:mm") : "");

const Section = ({ n, icon: Icon, title, hint, children }: { n: number; icon: typeof FileText; title: string; hint: string; children: React.ReactNode }) => (
  <section className="rounded-2xl border border-border/60 bg-card p-5 sm:p-6">
    <div className="mb-5 flex items-start gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-sm font-bold text-primary">{n}</span>
      <div>
        <h2 className="flex items-center gap-2 font-display text-base font-semibold"><Icon className="h-4 w-4 text-muted-foreground" /> {title}</h2>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
    </div>
    <div className="space-y-4">{children}</div>
  </section>
);
const FieldError = ({ msg }: { msg?: string }) => (msg ? <p className="text-xs text-destructive">{msg}</p> : null);

const EditEvent = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [fetching, setFetching] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [original, setOriginal] = useState("");
  const [customCategory, setCustomCategory] = useState("");
  const [form, setForm] = useState({ title: "", description: "", venue: "", city: "", date: "", end_date: "", category: "concert", banner_url: "", status: "draft" });
  const [tickets, setTickets] = useState<TicketTier[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [checkedIn, setCheckedIn] = useState(0);
  const [revenue, setRevenue] = useState(0);

  useEffect(() => {
    if (!id || !user) return;
    (async () => {
      const { data } = await supabase.from("events").select("*, ticket_types(*)").eq("id", id).maybeSingle();
      if (!data) { toast({ title: "Event not found", variant: "destructive" }); navigate("/dashboard/events"); return; }
      const isCustom = data.category && !CATEGORIES.includes(data.category);
      const f = {
        title: data.title || "", description: data.description || "", venue: data.venue || "", city: data.city || "",
        date: toLocal(data.date), end_date: toLocal(data.end_date), category: isCustom ? "custom" : data.category || "concert",
        banner_url: data.banner_url || "", status: data.status || "draft",
      };
      const t = (data.ticket_types || [])
        .sort((a: any, b: any) => Number(a.price) - Number(b.price))
        .map((x: any) => ({ id: x.id, name: x.name, price: String(x.price ?? ""), quantity: String(x.quantity ?? ""), description: x.description || "", sold: x.sold || 0 }));
      setForm(f);
      if (isCustom) setCustomCategory(data.category);
      setTickets(t);
      setOriginal(JSON.stringify({ f, t, c: isCustom ? data.category : "" }));
      const { data: orders } = await supabase.from("orders").select("total_amount, used_at").eq("event_id", id).eq("status", "confirmed");
      setCheckedIn((orders || []).filter((o) => o.used_at).length);
      setRevenue((orders || []).reduce((s, o) => s + Number(o.total_amount || 0), 0));
      setFetching(false);
    })();
  }, [id, user]);

  const update = (k: keyof typeof form, v: string) => setForm((p) => ({ ...p, [k]: v }));
  const updateTicket = (i: number, k: keyof TicketTier, v: string) => setTickets((t) => t.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const addTicket = () => setTickets((t) => [...t, { name: "", price: "", quantity: "50", description: "", sold: 0 }]);
  const duplicateTicket = (i: number) => setTickets((t) => [...t.slice(0, i + 1), { ...t[i], id: undefined, sold: 0, name: `${t[i].name} (copy)` }, ...t.slice(i + 1)]);
  const removeTicket = (i: number) => {
    const t = tickets[i];
    if (t.sold > 0) return;
    if (t.id) setRemoved((r) => [...r, t.id!]);
    setTickets((all) => all.filter((_, j) => j !== i));
  };

  const category = form.category === "custom" ? customCategory.trim().toLowerCase() : form.category;
  const valid = tickets.filter((t) => t.name.trim());
  const totalQty = valid.reduce((s, t) => s + (parseInt(t.quantity) || 0), 0);
  const totalSold = tickets.reduce((s, t) => s + t.sold, 0);
  const dirty = !!original && JSON.stringify({ f: form, t: tickets, c: form.category === "custom" ? customCategory : "" }) !== original || removed.length > 0;
  const ended = form.end_date ? new Date(form.end_date) < new Date() : form.date ? new Date(form.date).getTime() + 12 * 36e5 < Date.now() : false;

  const errors = useMemo(() => {
    const e: Record<string, string> = {};
    if (!form.title.trim()) e.title = "Give your event a name";
    if (!form.venue.trim()) e.venue = "Where is it happening?";
    if (!form.city.trim()) e.city = "Choose a state or city";
    if (!form.date) e.date = "Pick a start date and time";
    if (form.end_date && form.date && new Date(form.end_date) <= new Date(form.date)) e.end_date = "End must be after the start";
    if (form.category === "custom" && !customCategory.trim()) e.category = "Type your category";
    if (valid.length === 0) e.tickets = "Keep at least one ticket type";
    tickets.forEach((t, i) => {
      if (!t.name.trim()) return;
      if ((parseFloat(t.price) || 0) < 0) e[`price${i}`] = "Price can't be negative";
      const q = parseInt(t.quantity) || 0;
      if (q < Math.max(1, t.sold)) e[`qty${i}`] = t.sold > 0 ? `At least ${t.sold} (already sold)` : "At least 1";
    });
    return e;
  }, [form, customCategory, tickets, valid.length]);
  const show = (k: string) => (submitted ? errors[k] : undefined);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const save = async (statusOverride?: "draft" | "published") => {
    setSubmitted(true);
    if (!id) return;
    if (Object.keys(errors).length) {
      toast({ title: "Please fix the highlighted fields", variant: "destructive" });
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const status = statusOverride || form.status;
    setSaving(true);
    try {
      const { data: updated, error } = await supabase.from("events").update({
        title: form.title.trim(), description: form.description.trim() || null, venue: form.venue.trim(), city: form.city.trim(),
        date: new Date(form.date).toISOString(), end_date: form.end_date ? new Date(form.end_date).toISOString() : null,
        capacity: totalQty, category, banner_url: form.banner_url || null, status,
      }).eq("id", id).select("id");
      if (error) throw error;
      if (!updated?.length) throw new Error("You can only edit your own events.");

      for (const tid of removed) {
        const { error: dErr } = await supabase.from("ticket_types").delete().eq("id", tid);
        if (dErr) throw dErr;
      }
      for (const t of valid) {
        const row = { name: t.name.trim(), price: parseFloat(t.price) || 0, quantity: parseInt(t.quantity) || 0, description: t.description.trim() || null };
        const { error: tErr } = t.id
          ? await supabase.from("ticket_types").update(row).eq("id", t.id)
          : await supabase.from("ticket_types").insert({ ...row, event_id: id });
        if (tErr) throw tErr;
      }
      toast({ title: statusOverride === "published" ? "Event published 🎉" : statusOverride === "draft" ? "Moved to drafts" : "Changes saved" });
      setOriginal("");
      navigate("/dashboard/events");
    } catch (err: any) {
      toast({ title: "Could not save", description: err.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const doDelete = async () => {
    if (!id) return;
    setDeleting(true);
    try {
      await deleteEventCascade(id, supabase as any);
      toast({ title: "Event deleted" });
      setOriginal("");
      navigate("/dashboard/events");
    } catch (err: any) {
      toast({ title: "Could not delete", description: err.message, variant: "destructive" });
      setDeleting(false);
    }
  };

  if (fetching) {
    return (
      <DashboardLayout>
        <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-5">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-56 animate-pulse rounded-2xl bg-muted/50" />)}</div>
          <div className="hidden h-80 animate-pulse rounded-2xl bg-muted/50 lg:block" />
        </div>
      </DashboardLayout>
    );
  }

  const preview = {
    id: id!, title: form.title || "Your event title", date: form.date ? new Date(form.date).toISOString() : new Date().toISOString(),
    venue: form.venue || "Venue", city: form.city || null, category: category || null, banner_url: form.banner_url || null,
    ticket_types: valid.map((t) => ({ price: parseFloat(t.price) || 0, quantity: parseInt(t.quantity) || 0, sold: t.sold })),
  };
  const isLive = form.status === "published";

  return (
    <DashboardLayout>
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-6xl pb-28 lg:pb-12">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <Link to="/dashboard/events" className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="h-3.5 w-3.5" /> My events</Link>
            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Edit event</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold",
                ended ? "bg-muted text-muted-foreground" : isLive ? "bg-emerald-500/15 text-emerald-500" : "bg-amber-500/15 text-amber-500")}>
                {ended ? "Ended" : isLive ? <><Radio className="h-3 w-3" /> Live</> : <><PenLine className="h-3 w-3" /> Draft</>}
              </span>
              {dirty && <span className="rounded-full bg-primary/10 px-2.5 py-1 font-semibold text-primary">Unsaved changes</span>}
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" className="gap-1.5 rounded-xl" onClick={() => shareEvent({ id: id!, title: form.title })}><Share2 className="h-3.5 w-3.5" /> Share</Button>
            <Button asChild variant="outline" size="sm" className="gap-1.5 rounded-xl"><Link to={`/dashboard/event/${id}`}><ExternalLink className="h-3.5 w-3.5" /> View</Link></Button>
            <Button asChild size="sm" className="gap-1.5 rounded-xl"><Link to="/verify-ticket"><ScanLine className="h-3.5 w-3.5" /> Check in</Link></Button>
          </div>
        </div>

        {/* Sales snapshot */}
        <div className="mb-6 grid grid-cols-3 gap-3">
          {[
            { label: "Sold", value: `${totalSold.toLocaleString()} / ${totalQty.toLocaleString()}` },
            { label: "Revenue", value: `₦${revenue.toLocaleString()}` },
            { label: "Checked in", value: checkedIn.toLocaleString() },
          ].map((s) => (
            <div key={s.label} className="rounded-2xl border border-border/60 bg-card p-4">
              <p className="truncate font-display text-lg font-bold sm:text-xl">{s.value}</p>
              <p className="text-xs text-muted-foreground">{s.label}</p>
            </div>
          ))}
        </div>

        {totalSold > 0 && (
          <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <p className="text-muted-foreground"><span className="font-medium text-foreground">{totalSold} people already have tickets.</span> If you change the date or venue, let them know. Ticket types with sales can't be removed.</p>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <form onSubmit={(e) => { e.preventDefault(); save(); }} className="space-y-5">
            <Section n={1} icon={ImageIcon} title="Banner" hint="The whole image is always shown, never cropped.">
              <ImageUpload value={form.banner_url} onChange={(url) => update("banner_url", url)} folder="event-banners" placeholder="Click to upload your event banner" recommendedSize={{ width: 1920, height: 1080 }} fit="contain" />
            </Section>

            <Section n={2} icon={FileText} title="The basics" hint="Name, type and what people can expect.">
              <div className="space-y-2">
                <Label htmlFor="title">Event name *</Label>
                <Input id="title" value={form.title} onChange={(e) => update("title", e.target.value)} maxLength={90} className={cn("h-11", show("title") && "border-destructive")} />
                <FieldError msg={show("title")} />
              </div>
              <div className="space-y-2">
                <Label>Category</Label>
                <div className="flex flex-wrap gap-2">
                  {[...CATEGORIES, "custom"].map((c) => (
                    <button key={c} type="button" onClick={() => update("category", c)}
                      className={cn("rounded-full border px-3.5 py-1.5 text-xs font-medium capitalize transition-colors",
                        form.category === c ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground")}>
                      {c === "custom" ? "+ Other" : c}
                    </button>
                  ))}
                </div>
                {form.category === "custom" && (
                  <Input value={customCategory} onChange={(e) => setCustomCategory(e.target.value)} placeholder="e.g. Fashion show" maxLength={30} className={cn("mt-2 h-10 max-w-xs", show("category") && "border-destructive")} />
                )}
                <FieldError msg={show("category")} />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between"><Label htmlFor="desc">Description</Label><span className="text-[11px] text-muted-foreground">{form.description.length}/2000</span></div>
                <Textarea id="desc" value={form.description} onChange={(e) => update("description", e.target.value.slice(0, 2000))} rows={5} placeholder="Line-up, dress code, age limit, what's included…" />
              </div>
            </Section>

            <Section n={3} icon={MapPin} title="When & where" hint="Times are in your local time.">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="venue">Venue *</Label>
                  <Input id="venue" value={form.venue} onChange={(e) => update("venue", e.target.value)} className={cn("h-11", show("venue") && "border-destructive")} />
                  <FieldError msg={show("venue")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="city">State / city *</Label>
                  <Input id="city" list="ng-states-edit" value={form.city} onChange={(e) => update("city", e.target.value)} className={cn("h-11", show("city") && "border-destructive")} />
                  <datalist id="ng-states-edit">{nigerianStates.map((s) => <option key={s} value={s} />)}</datalist>
                  <FieldError msg={show("city")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="start">Starts *</Label>
                  <Input id="start" type="datetime-local" value={form.date} onChange={(e) => update("date", e.target.value)} className={cn("h-11", show("date") && "border-destructive")} />
                  <FieldError msg={show("date")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="end">Ends <span className="font-normal text-muted-foreground">(optional)</span></Label>
                  <Input id="end" type="datetime-local" value={form.end_date} min={form.date || undefined} onChange={(e) => update("end_date", e.target.value)} className={cn("h-11", show("end_date") && "border-destructive")} />
                  <FieldError msg={show("end_date")} />
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground">Check-in opens 6 hours before the start and closes at the end time (or 12 hours after the start if you leave it empty).</p>
            </Section>

            <Section n={4} icon={Ticket} title="Tickets" hint="Leave the price empty or 0 for a free ticket.">
              {tickets.map((t, i) => {
                const price = parseFloat(t.price) || 0;
                const qty = parseInt(t.quantity) || 0;
                return (
                  <div key={t.id || `new-${i}`} className="rounded-xl border border-border/60 bg-muted/20 p-4">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-muted-foreground">Ticket {i + 1}</span>
                        <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold", price === 0 ? "bg-emerald-500/15 text-emerald-600" : "bg-primary/10 text-primary")}>
                          {price === 0 ? "FREE" : `₦${price.toLocaleString()}`}
                        </span>
                        {t.sold > 0 && <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-500">{t.sold} sold</span>}
                        {!t.id && <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">New</span>}
                      </div>
                      <div className="flex items-center gap-1">
                        <Button type="button" variant="ghost" size="icon" className="h-8 w-8" title="Duplicate" onClick={() => duplicateTicket(i)}><Copy className="h-3.5 w-3.5" /></Button>
                        {t.sold > 0 ? (
                          <span className="flex h-8 w-8 items-center justify-center text-muted-foreground" title="Has sales, can't be removed"><Lock className="h-3.5 w-3.5" /></span>
                        ) : tickets.length > 1 && (
                          <Button type="button" variant="ghost" size="icon" className="h-8 w-8" title="Remove" onClick={() => removeTicket(i)}><Trash2 className="h-3.5 w-3.5 text-destructive" /></Button>
                        )}
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-[1fr_140px_120px]">
                      <div className="space-y-1.5"><Label className="text-xs">Name</Label><Input value={t.name} onChange={(e) => updateTicket(i, "name", e.target.value)} placeholder="e.g. VIP" /></div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Price (₦)</Label>
                        <Input type="number" min={0} inputMode="numeric" value={t.price} onChange={(e) => updateTicket(i, "price", e.target.value)} placeholder="0 = free" />
                        <FieldError msg={show(`price${i}`)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Quantity</Label>
                        <Input type="number" min={Math.max(1, t.sold)} inputMode="numeric" value={t.quantity} onChange={(e) => updateTicket(i, "quantity", e.target.value)} />
                        <FieldError msg={show(`qty${i}`)} />
                      </div>
                    </div>
                    {t.sold > 0 && qty > 0 && (
                      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (t.sold / qty) * 100)}%` }} /></div>
                    )}
                    <Input className="mt-3" placeholder="What's included? (optional)" value={t.description} onChange={(e) => updateTicket(i, "description", e.target.value)} />
                  </div>
                );
              })}
              <FieldError msg={show("tickets")} />
              <Button type="button" variant="outline" onClick={addTicket} className="w-full gap-2 border-dashed"><Plus className="h-4 w-4" /> Add another ticket type</Button>
            </Section>

            <section className="rounded-2xl border border-destructive/30 p-5">
              <h2 className="font-display text-base font-semibold text-destructive">Delete event</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {totalSold > 0 ? `This also deletes ${totalSold} sold ticket${totalSold === 1 ? "" : "s"}. Ticket holders won't be refunded automatically.` : "Removes the event and its ticket types for good."}
              </p>
              <Button type="button" variant="outline" size="sm" onClick={() => setConfirmDelete(true)} className="mt-3 gap-1.5 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive">
                <Trash2 className="h-3.5 w-3.5" /> Delete this event
              </Button>
            </section>
          </form>

          <aside className="hidden lg:block">
            <div className="sticky top-20 space-y-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground"><Eye className="h-3.5 w-3.5" /> Preview</p>
              <div className="pointer-events-none"><EventCard event={preview} /></div>
              <div className="space-y-2">
                <Button size="lg" className="w-full gap-2" disabled={saving || !dirty} onClick={() => save()}>
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {dirty ? "Save changes" : "No changes"}
                </Button>
                {isLive ? (
                  <Button size="lg" variant="outline" className="w-full gap-2" disabled={saving} onClick={() => save("draft")}><PenLine className="h-4 w-4" /> Unpublish (move to drafts)</Button>
                ) : (
                  <Button size="lg" variant="outline" className="w-full gap-2 border-primary/40 text-primary hover:text-primary" disabled={saving} onClick={() => save("published")}><Radio className="h-4 w-4" /> Save & publish</Button>
                )}
              </div>
            </div>
          </aside>
        </div>
      </motion.div>

      {/* Mobile action bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border/60 bg-background/95 p-3 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-xl gap-2">
          {isLive ? (
            <Button variant="outline" className="flex-1" disabled={saving} onClick={() => save("draft")}>Unpublish</Button>
          ) : (
            <Button variant="outline" className="flex-1" disabled={saving} onClick={() => save("published")}>Publish</Button>
          )}
          <Button className="flex-[2] gap-1.5" disabled={saving || !dirty} onClick={() => save()}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save changes
          </Button>
        </div>
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{form.title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              {totalSold > 0 ? `${totalSold} people have tickets for this event. Their tickets stop working and they are not refunded automatically.` : "This can't be undone."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); doDelete(); }} disabled={deleting} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {deleting ? "Deleting…" : "Delete event"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
};

export default EditEvent;
