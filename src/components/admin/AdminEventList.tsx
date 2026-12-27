import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  CalendarPlus, MapPin, Clock, Trash2, Search, MoreHorizontal, Eye, Pencil, Link2,
  Users, Download, EyeOff, Rocket, Ticket, Loader2, CheckCircle2,
} from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { deleteEventCascade } from "@/lib/eventDelete";
import { toast } from "sonner";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import EventBanner from "@/components/EventBanner";
import type { AdminProfile } from "@/pages/admin/AdminDashboard";

interface Props {
  events: any[];
  orders?: any[];
  profiles?: AdminProfile[];
  onRefresh?: () => void;
}

type Filter = "all" | "published" | "draft" | "ended";

const statusOf = (e: any): Exclude<Filter, "all"> => {
  const end = new Date(e.end_date || e.date);
  if (end < new Date()) return "ended";
  return e.status === "published" ? "published" : "draft";
};

const STATUS_STYLE: Record<string, string> = {
  published: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  draft: "bg-muted text-muted-foreground",
  ended: "bg-destructive/10 text-destructive",
};

const naira = (n: number) => `₦${Math.round(n).toLocaleString()}`;

const csvEscape = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

export function AdminEventList({ events, orders = [], profiles = [], onRefresh }: Props) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [busy, setBusy] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<any | null>(null);
  const [attendeesFor, setAttendeesFor] = useState<any | null>(null);
  const [attQuery, setAttQuery] = useState("");
  const [attFilter, setAttFilter] = useState<"all" | "in" | "out">("all");

  const profileById = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);

  const statsByEvent = useMemo(() => {
    const m = new Map<string, { sold: number; revenue: number; checkedIn: number }>();
    for (const o of orders) {
      if (o.status !== "confirmed") continue;
      const s = m.get(o.event_id) || { sold: 0, revenue: 0, checkedIn: 0 };
      s.sold += Number(o.quantity || 1);
      s.revenue += Number(o.total_amount || 0);
      if (o.used_at) s.checkedIn += 1;
      m.set(o.event_id, s);
    }
    return m;
  }, [orders]);

  const counts = useMemo(() => {
    const c = { all: events.length, published: 0, draft: 0, ended: 0 };
    events.forEach((e) => { c[statusOf(e)]++; });
    return c;
  }, [events]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((e) => {
      if (filter !== "all" && statusOf(e) !== filter) return false;
      if (!q) return true;
      const org = profileById.get(e.organizer_id);
      return [e.title, e.venue, e.city, e.category, org?.full_name, org?.email]
        .some((v) => String(v || "").toLowerCase().includes(q));
    });
  }, [events, filter, search, profileById]);

  const setStatus = async (e: any, status: "published" | "draft") => {
    setBusy(e.id);
    const { error } = await supabase.from("events").update({ status }).eq("id", e.id);
    setBusy(null);
    if (error) return toast.error(error.message);
    toast.success(status === "published" ? "Event published" : "Event unpublished (now a draft)");
    onRefresh?.();
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    setBusy(toDelete.id);
    try {
      await deleteEventCascade(toDelete.id, supabase as any);
      toast.success("Event deleted");
      onRefresh?.();
    } catch (error: any) {
      toast.error(error?.message || "Failed to delete event");
    } finally {
      setBusy(null);
      setToDelete(null);
    }
  };

  const copyLink = async (e: any) => {
    await navigator.clipboard.writeText(`${window.location.origin}/event/${e.id}`);
    toast.success("Event link copied");
  };

  const exportAttendees = (e: any) => {
    const rows = orders.filter((o) => o.event_id === e.id && o.status === "confirmed");
    if (rows.length === 0) return toast.info("No tickets sold for this event yet");
    const typeName = new Map((e.ticket_types || []).map((t: any) => [t.id, t.name]));
    const header = ["Ticket code", "Name", "Email", "Ticket type", "Amount", "Bought", "Checked in"];
    const lines = rows.map((o) => {
      const p = profileById.get(o.user_id);
      return [o.ticket_code, p?.full_name, p?.email, typeName.get(o.ticket_type_id), o.total_amount,
        o.created_at ? format(new Date(o.created_at), "yyyy-MM-dd HH:mm") : "",
        o.used_at ? format(new Date(o.used_at), "yyyy-MM-dd HH:mm") : "No"].map(csvEscape).join(",");
    });
    const blob = new Blob([[header.join(","), ...lines].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${e.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-attendees.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex gap-1 overflow-x-auto rounded-xl bg-muted/50 p-1">
          {(["all", "published", "draft", "ended"] as Filter[]).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors",
                filter === f ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {f}
              <span className="rounded-full bg-muted px-1.5 text-[10px]">{counts[f]}</span>
            </button>
          ))}
        </div>
        <div className="relative w-full lg:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search events or organizers…" className="h-9 pl-9" />
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border/60 py-16 text-center">
          <CalendarPlus className="mx-auto mb-3 h-10 w-10 text-muted-foreground/30" />
          <p className="text-sm font-medium text-muted-foreground">{events.length === 0 ? "No events created yet" : "No events match your filters"}</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((e) => {
            const st = statusOf(e);
            const s = statsByEvent.get(e.id) || { sold: 0, revenue: 0, checkedIn: 0 };
            const capacity = (e.ticket_types || []).reduce((sum: number, t: any) => sum + Number(t.quantity || 0), 0);
            const pct = capacity > 0 ? Math.min(100, Math.round((s.sold / capacity) * 100)) : 0;
            const org = profileById.get(e.organizer_id);
            return (
              <div key={e.id} className="flex flex-col overflow-hidden rounded-2xl border border-border/50 bg-background transition-shadow hover:shadow-md">
                <div className="relative">
                  <EventBanner src={e.banner_url} alt={e.title} className="aspect-[16/9] w-full" />
                  <span className={cn("absolute left-3 top-3 z-[2] rounded-full px-2.5 py-0.5 text-[10px] font-semibold capitalize backdrop-blur", STATUS_STYLE[st])}>
                    {st}
                  </span>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="icon" variant="secondary" className="absolute right-3 top-3 z-[2] h-8 w-8 rounded-full shadow-md" disabled={busy === e.id}>
                        {busy === e.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreHorizontal className="h-4 w-4" />}
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuItem asChild>
                        <Link to={`/event/${e.id}`} target="_blank"><Eye className="mr-2 h-4 w-4" /> View public page</Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link to={`/dashboard/edit-event/${e.id}`}><Pencil className="mr-2 h-4 w-4" /> Edit event</Link>
                      </DropdownMenuItem>
                      {e.status === "published" ? (
                        <DropdownMenuItem onClick={() => setStatus(e, "draft")}><EyeOff className="mr-2 h-4 w-4" /> Unpublish</DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem onClick={() => setStatus(e, "published")}><Rocket className="mr-2 h-4 w-4" /> Publish</DropdownMenuItem>
                      )}
                      <DropdownMenuItem onClick={() => setAttendeesFor(e)}><Users className="mr-2 h-4 w-4" /> View attendees</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => exportAttendees(e)}><Download className="mr-2 h-4 w-4" /> Export attendees (CSV)</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => copyLink(e)}><Link2 className="mr-2 h-4 w-4" /> Copy link</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => setToDelete(e)} className="text-destructive focus:text-destructive">
                        <Trash2 className="mr-2 h-4 w-4" /> Delete event
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                <div className="flex flex-1 flex-col gap-3 p-4">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{e.title}</p>
                    <p className="truncate text-xs text-muted-foreground">by {org?.full_name || org?.email || "Unknown organizer"}</p>
                  </div>
                  <div className="space-y-1 text-xs text-muted-foreground">
                    <p className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5 shrink-0" />{format(new Date(e.date), "EEE, MMM d yyyy · h:mm a")}</p>
                    <p className="flex items-center gap-1.5 truncate"><MapPin className="h-3.5 w-3.5 shrink-0" />{[e.venue, e.city].filter(Boolean).join(", ") || "No venue"}</p>
                  </div>

                  <div className="mt-auto grid grid-cols-3 gap-2 rounded-xl bg-muted/40 p-2.5 text-center">
                    <div>
                      <p className="text-sm font-bold">{s.sold}</p>
                      <p className="text-[10px] text-muted-foreground">Sold</p>
                    </div>
                    <div>
                      <p className="text-sm font-bold">{naira(s.revenue)}</p>
                      <p className="text-[10px] text-muted-foreground">Revenue</p>
                    </div>
                    <div>
                      <p className="text-sm font-bold">{s.checkedIn}</p>
                      <p className="text-[10px] text-muted-foreground">Checked in</p>
                    </div>
                  </div>
                  {capacity > 0 && (
                    <div>
                      <div className="mb-1 flex justify-between text-[10px] text-muted-foreground">
                        <span>{s.sold} / {capacity} tickets</span><span>{pct}%</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Delete confirmation */}
      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete event?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes "{toDelete?.title}" and all its tickets. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Attendees */}
      <Dialog open={!!attendeesFor} onOpenChange={(o) => { if (!o) { setAttendeesFor(null); setAttQuery(""); setAttFilter("all"); } }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Attendees: {attendeesFor?.title}</DialogTitle>
            <DialogDescription>Everyone holding a confirmed ticket for this event.</DialogDescription>
          </DialogHeader>
          {attendeesFor && (() => {
            const all = orders.filter((o) => o.event_id === attendeesFor.id && o.status === "confirmed");
            const typeName = new Map((attendeesFor.ticket_types || []).map((t: any) => [t.id, t.name]));
            if (all.length === 0) {
              return <p className="py-10 text-center text-sm text-muted-foreground"><Ticket className="mx-auto mb-2 h-8 w-8 opacity-30" />No tickets sold yet.</p>;
            }
            const q = attQuery.trim().toLowerCase();
            const inCount = all.filter((o) => o.used_at).length;
            const rows = all.filter((o) => {
              if (attFilter === "in" && !o.used_at) return false;
              if (attFilter === "out" && o.used_at) return false;
              if (!q) return true;
              const p = profileById.get(o.user_id);
              return `${p?.full_name || ""} ${p?.email || ""} ${p?.username || ""} ${o.ticket_code || ""}`.toLowerCase().includes(q);
            });
            return (
              <div className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input autoFocus value={attQuery} onChange={(e) => setAttQuery(e.target.value)} placeholder="Search name, email or ticket code" className="h-10 pl-9" />
                </div>
                <div className="flex gap-1 rounded-lg bg-muted/50 p-1">
                  {([["all", `All ${all.length}`], ["in", `In ${inCount}`], ["out", `Not yet ${all.length - inCount}`]] as const).map(([k, l]) => (
                    <button key={k} onClick={() => setAttFilter(k)}
                      className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium ${attFilter === k ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>{l}</button>
                  ))}
                </div>
              </div>
              {rows.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No one matches “{attQuery}”.</p> : (
              <div className="max-h-[55vh] overflow-auto rounded-xl border border-border/50">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-muted/80 backdrop-blur">
                    <tr className="text-left text-xs text-muted-foreground">
                      <th className="p-2.5 font-medium">Holder</th>
                      <th className="p-2.5 font-medium">Ticket</th>
                      <th className="p-2.5 font-medium">Code</th>
                      <th className="p-2.5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {rows.map((o) => {
                      const p = profileById.get(o.user_id);
                      return (
                        <tr key={o.id}>
                          <td className="p-2.5">
                            <p className="font-medium">{p?.full_name || "Unknown"}</p>
                            <p className="text-[11px] text-muted-foreground">{p?.email}</p>
                          </td>
                          <td className="p-2.5 text-xs">{(typeName.get(o.ticket_type_id) as string) || "—"}</td>
                          <td className="p-2.5 font-mono text-xs">{o.ticket_code}</td>
                          <td className="p-2.5">
                            {o.used_at ? (
                              <span className="inline-flex items-center gap-1 text-xs text-emerald-600"><CheckCircle2 className="h-3.5 w-3.5" /> In</span>
                            ) : (
                              <Link to={`/verify-ticket?code=${encodeURIComponent(o.ticket_code || "")}`} className="text-xs font-medium text-primary hover:underline">Check in</Link>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              )}
              </div>
            );
          })()}
          {attendeesFor && (
            <div className="flex justify-end">
              <Button size="sm" variant="outline" onClick={() => exportAttendees(attendeesFor)} className="gap-1.5">
                <Download className="h-4 w-4" /> Export CSV
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
