import { useMemo, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate, Link } from "react-router-dom";
import DashboardLayout from "@/layouts/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import {
  ArrowLeft, Plus, Trash2, Image as ImageIcon, FileText, MapPin, Ticket, Eye, Loader2, Rocket, Save, Copy,
} from "lucide-react";
import { motion } from "framer-motion";
import ImageUpload from "@/components/ImageUpload";
import EventCard from "@/components/EventCard";
import { nigerianStates } from "@/lib/nigerianStates";
import { cn } from "@/lib/utils";

interface TicketTier {
  name: string;
  price: string;
  quantity: string;
  description: string;
}

const CATEGORIES = ["concert", "party", "festival", "conference", "comedy", "sports", "workshop", "religious"];

const Section = ({
  n, icon: Icon, title, hint, children,
}: { n: number; icon: typeof FileText; title: string; hint: string; children: React.ReactNode }) => (
  <section className="rounded-2xl border border-border/60 bg-card p-5 sm:p-6">
    <div className="mb-5 flex items-start gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-sm font-bold text-primary">{n}</span>
      <div>
        <h2 className="flex items-center gap-2 font-display text-base font-semibold">
          <Icon className="h-4 w-4 text-muted-foreground" /> {title}
        </h2>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
    </div>
    <div className="space-y-4">{children}</div>
  </section>
);

const FieldError = ({ msg }: { msg?: string }) => (msg ? <p className="text-xs text-destructive">{msg}</p> : null);

const CreateEvent = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [saving, setSaving] = useState<null | "draft" | "published">(null);
  const [submitted, setSubmitted] = useState(false);
  const [customCategory, setCustomCategory] = useState("");
  const [form, setForm] = useState({
    title: "",
    description: "",
    venue: "",
    city: "",
    date: "",
    end_date: "",
    category: "concert",
    banner_url: "",
  });
  const [tickets, setTickets] = useState<TicketTier[]>([
    { name: "Regular", price: "", quantity: "100", description: "" },
  ]);

  const updateForm = (key: keyof typeof form, value: string) => setForm((p) => ({ ...p, [key]: value }));
  const addTicket = () => setTickets((t) => [...t, { name: "", price: "", quantity: "50", description: "" }]);
  const duplicateTicket = (i: number) => setTickets((t) => [...t.slice(0, i + 1), { ...t[i], name: `${t[i].name} (copy)` }, ...t.slice(i + 1)]);
  const removeTicket = (i: number) => setTickets((t) => t.filter((_, idx) => idx !== i));
  const updateTicket = (i: number, key: keyof TicketTier, value: string) =>
    setTickets((t) => t.map((ticket, idx) => (idx === i ? { ...ticket, [key]: value } : ticket)));

  const category = form.category === "custom" ? customCategory.trim().toLowerCase() : form.category;
  const validTickets = tickets.filter((t) => t.name.trim());
  const totalQty = validTickets.reduce((s, t) => s + (parseInt(t.quantity) || 0), 0);
  const maxRevenue = validTickets.reduce((s, t) => s + (parseFloat(t.price) || 0) * (parseInt(t.quantity) || 0), 0);

  const errors = useMemo(() => {
    const e: Record<string, string> = {};
    if (!form.title.trim()) e.title = "Give your event a name";
    if (!form.venue.trim()) e.venue = "Where is it happening?";
    if (!form.city.trim()) e.city = "Choose a state or city";
    if (!form.date) e.date = "Pick a start date and time";
    else if (new Date(form.date) < new Date()) e.date = "Start time is in the past";
    if (form.end_date && form.date && new Date(form.end_date) <= new Date(form.date)) e.end_date = "End must be after the start";
    if (form.category === "custom" && !customCategory.trim()) e.category = "Type your category";
    if (validTickets.length === 0) e.tickets = "Add at least one ticket type";
    tickets.forEach((t, i) => {
      if (!t.name.trim()) return;
      if ((parseFloat(t.price) || 0) < 0) e[`price${i}`] = "Price can't be negative";
      if ((parseInt(t.quantity) || 0) < 1) e[`qty${i}`] = "At least 1";
    });
    return e;
  }, [form, customCategory, tickets, validTickets.length]);

  const show = (k: string) => (submitted ? errors[k] : undefined);

  const preview = {
    id: "preview",
    title: form.title || "Your event title",
    date: form.date ? new Date(form.date).toISOString() : new Date(Date.now() + 7 * 864e5).toISOString(),
    venue: form.venue || "Venue",
    city: form.city || null,
    category: category || null,
    banner_url: form.banner_url || null,
    ticket_types: validTickets.map((t) => ({ price: parseFloat(t.price) || 0, quantity: parseInt(t.quantity) || 0, sold: 0 })),
  };

  const save = async (status: "draft" | "published") => {
    setSubmitted(true);
    if (!user) return;
    if (Object.keys(errors).length > 0) {
      toast({ title: "Please fix the highlighted fields", variant: "destructive" });
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setSaving(status);
    try {
      const { data: event, error } = await supabase
        .from("events")
        .insert({
          title: form.title.trim(),
          description: form.description.trim() || null,
          venue: form.venue.trim(),
          city: form.city.trim(),
          date: new Date(form.date).toISOString(),
          end_date: form.end_date ? new Date(form.end_date).toISOString() : null,
          capacity: totalQty,
          category,
          banner_url: form.banner_url || null,
          status,
          organizer_id: user.id,
        })
        .select()
        .single();
      if (error) throw error;

      const { error: ticketError } = await supabase.from("ticket_types").insert(
        validTickets.map((t) => ({
          event_id: event.id,
          name: t.name.trim(),
          price: parseFloat(t.price) || 0,
          quantity: parseInt(t.quantity) || 0,
          description: t.description.trim() || null,
        })),
      );
      if (ticketError) throw ticketError;

      toast({
        title: status === "published" ? "Event published! 🎉" : "Draft saved",
        description: status === "published" ? "People can now buy tickets." : "You can publish it from My Events when you're ready.",
      });
      navigate("/dashboard/events");
    } catch (err: any) {
      toast({ title: "Could not save event", description: err.message, variant: "destructive" });
    } finally {
      setSaving(null);
    }
  };

  const actions = (
    <div className="flex flex-col gap-2">
      <Button size="lg" className="w-full gap-2" disabled={!!saving} onClick={() => save("published")}>
        {saving === "published" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}
        Publish event
      </Button>
      <Button size="lg" variant="outline" className="w-full gap-2" disabled={!!saving} onClick={() => save("draft")}>
        {saving === "draft" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        Save as draft
      </Button>
    </div>
  );

  return (
    <DashboardLayout>
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-6xl pb-24 lg:pb-12">
        <div className="mb-6">
          <Link to="/dashboard/events" className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-3.5 w-3.5" /> My events
          </Link>
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Create an event</h1>
          <p className="mt-1 text-sm text-muted-foreground">It takes about 3 minutes. You can save a draft and finish later.</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <form onSubmit={(e) => { e.preventDefault(); save("published"); }} className="space-y-5">
            <Section n={1} icon={ImageIcon} title="Banner" hint="The first thing buyers see. The whole image is always shown, never cropped.">
              <ImageUpload
                value={form.banner_url}
                onChange={(url) => updateForm("banner_url", url)}
                folder="event-banners"
                placeholder="Click to upload your event banner"
                recommendedSize={{ width: 1920, height: 1080 }}
                fit="contain"
              />
            </Section>

            <Section n={2} icon={FileText} title="The basics" hint="Name, type and what people can expect.">
              <div className="space-y-2">
                <Label htmlFor="title">Event name *</Label>
                <Input
                  id="title"
                  value={form.title}
                  onChange={(e) => updateForm("title", e.target.value)}
                  placeholder="e.g. After Matric Party 2027"
                  maxLength={90}
                  className={cn("h-11", show("title") && "border-destructive")}
                />
                <FieldError msg={show("title")} />
              </div>

              <div className="space-y-2">
                <Label>Category</Label>
                <div className="flex flex-wrap gap-2">
                  {[...CATEGORIES, "custom"].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => updateForm("category", c)}
                      className={cn(
                        "rounded-full border px-3.5 py-1.5 text-xs font-medium capitalize transition-colors",
                        form.category === c
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground",
                      )}
                    >
                      {c === "custom" ? "+ Other" : c}
                    </button>
                  ))}
                </div>
                {form.category === "custom" && (
                  <Input
                    autoFocus
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    placeholder="Type a category, e.g. Fashion show"
                    maxLength={30}
                    className={cn("mt-2 h-10 max-w-xs", show("category") && "border-destructive")}
                  />
                )}
                <FieldError msg={show("category")} />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="desc">Description</Label>
                  <span className="text-[11px] text-muted-foreground">{form.description.length}/2000</span>
                </div>
                <Textarea
                  id="desc"
                  value={form.description}
                  onChange={(e) => updateForm("description", e.target.value.slice(0, 2000))}
                  placeholder="Line-up, dress code, age limit, what's included…"
                  rows={5}
                />
              </div>
            </Section>

            <Section n={3} icon={MapPin} title="When & where" hint="Times are in your local time.">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="venue">Venue *</Label>
                  <Input
                    id="venue"
                    value={form.venue}
                    onChange={(e) => updateForm("venue", e.target.value)}
                    placeholder="e.g. Eko Hotel, Victoria Island"
                    className={cn("h-11", show("venue") && "border-destructive")}
                  />
                  <FieldError msg={show("venue")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="city">State / city *</Label>
                  <Input
                    id="city"
                    list="ng-states"
                    value={form.city}
                    onChange={(e) => updateForm("city", e.target.value)}
                    placeholder="Start typing, e.g. Lagos"
                    className={cn("h-11", show("city") && "border-destructive")}
                  />
                  <datalist id="ng-states">
                    {nigerianStates.map((s) => <option key={s} value={s} />)}
                  </datalist>
                  <FieldError msg={show("city")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="start">Starts *</Label>
                  <Input
                    id="start"
                    type="datetime-local"
                    value={form.date}
                    onChange={(e) => updateForm("date", e.target.value)}
                    className={cn("h-11", show("date") && "border-destructive")}
                  />
                  <FieldError msg={show("date")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="end">Ends <span className="font-normal text-muted-foreground">(optional)</span></Label>
                  <Input
                    id="end"
                    type="datetime-local"
                    value={form.end_date}
                    min={form.date || undefined}
                    onChange={(e) => updateForm("end_date", e.target.value)}
                    className={cn("h-11", show("end_date") && "border-destructive")}
                  />
                  <FieldError msg={show("end_date")} />
                </div>
              </div>
            </Section>

            <Section n={4} icon={Ticket} title="Tickets" hint="Leave the price empty or 0 for a free ticket.">
              {tickets.map((ticket, i) => {
                const price = parseFloat(ticket.price) || 0;
                return (
                  <div key={i} className="rounded-xl border border-border/60 bg-muted/20 p-4">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-muted-foreground">Ticket {i + 1}</span>
                        <span className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                          price === 0 ? "bg-emerald-500/15 text-emerald-600" : "bg-primary/10 text-primary",
                        )}>
                          {price === 0 ? "FREE" : `₦${price.toLocaleString()}`}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button type="button" variant="ghost" size="icon" className="h-8 w-8" title="Duplicate" onClick={() => duplicateTicket(i)}>
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                        {tickets.length > 1 && (
                          <Button type="button" variant="ghost" size="icon" className="h-8 w-8" title="Remove" onClick={() => removeTicket(i)}>
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        )}
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-[1fr_140px_120px]">
                      <div className="space-y-1.5">
                        <Label className="text-xs">Name</Label>
                        <Input placeholder="e.g. VIP, Early bird" value={ticket.name} onChange={(e) => updateTicket(i, "name", e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Price (₦)</Label>
                        <Input type="number" min={0} inputMode="numeric" placeholder="0 = free" value={ticket.price} onChange={(e) => updateTicket(i, "price", e.target.value)} />
                        <FieldError msg={show(`price${i}`)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Quantity</Label>
                        <Input type="number" min={1} inputMode="numeric" value={ticket.quantity} onChange={(e) => updateTicket(i, "quantity", e.target.value)} />
                        <FieldError msg={show(`qty${i}`)} />
                      </div>
                    </div>
                    <Input
                      className="mt-3"
                      placeholder="What's included? (optional) e.g. Front row + 1 free drink"
                      value={ticket.description}
                      onChange={(e) => updateTicket(i, "description", e.target.value)}
                    />
                  </div>
                );
              })}
              <FieldError msg={show("tickets")} />
              <Button type="button" variant="outline" onClick={addTicket} className="w-full gap-2 border-dashed">
                <Plus className="h-4 w-4" /> Add another ticket type
              </Button>
            </Section>
          </form>

          {/* Live preview + actions */}
          <aside className="hidden lg:block">
            <div className="sticky top-20 space-y-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Eye className="h-3.5 w-3.5" /> Live preview
              </p>
              <div className="pointer-events-none">
                <EventCard event={preview} />
              </div>
              <div className="space-y-2 rounded-2xl border border-border/60 bg-card p-4 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Ticket types</span><span className="font-medium">{validTickets.length}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Total tickets</span><span className="font-medium">{totalQty.toLocaleString()}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">If all sell out</span><span className="font-semibold text-primary">₦{maxRevenue.toLocaleString()}</span></div>
              </div>
              {actions}
            </div>
          </aside>
        </div>
      </motion.div>

      {/* Mobile action bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border/60 bg-background/95 p-3 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-xl gap-2">
          <Button variant="outline" className="flex-1 gap-1.5" disabled={!!saving} onClick={() => save("draft")}>
            {saving === "draft" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Draft
          </Button>
          <Button className="flex-[2] gap-1.5" disabled={!!saving} onClick={() => save("published")}>
            {saving === "published" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />} Publish event
          </Button>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default CreateEvent;
