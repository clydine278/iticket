import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Ticket verification.
//  - Anyone (e.g. the ticket holder) can check whether a code is valid, but
//    only sees the event and ticket type, never the holder's name or email.
//  - The event's own organizer and iticket staff (admin / moderator) also see
//    the holder's name and a masked email, and can check the ticket in
//    ("mark_used"). Other organizers can't admit guests to events they don't own.
//  - Check-in only works inside the door window (6h before start until the end).
//    Admins can override the early limit.
//  - Check-in is atomic: if two devices scan the same ticket at once, only one
//    succeeds; the other gets "already used".

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const CODE_RE = /^TKT-[A-Z0-9]{6,16}$/;

function maskEmail(email?: string | null) {
  if (!email || !email.includes("@")) return null;
  const [name, domain] = email.split("@");
  const visible = name.slice(0, 2);
  return `${visible}${"*".repeat(Math.max(name.length - 2, 3))}@${domain}`;
}

// Door window: check-in opens a few hours before the start and closes when the
// event ends (or 12 hours after the start when no end time is set).
const OPENS_BEFORE_MS = 6 * 60 * 60 * 1000;
const DEFAULT_LENGTH_MS = 12 * 60 * 60 * 1000;

type Caller = { id: string; isAdmin: boolean; isModerator: boolean } | null;

// deno-lint-ignore no-explicit-any
async function getCaller(req: Request, admin: any): Promise<Caller> {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;
  const { data, error } = await admin.auth.getUser(authHeader.replace("Bearer ", ""));
  if (error || !data?.user) return null;
  const { data: roles } = await admin.from("user_roles").select("role").eq("user_id", data.user.id);
  const r = (roles || []).map((x: { role: string }) => x.role);
  return { id: data.user.id, isAdmin: r.includes("admin"), isModerator: r.includes("moderator") };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const { code, action } = await req.json().catch(() => ({}));
    const ticketCode = typeof code === "string" ? code.trim().toUpperCase() : "";
    if (!CODE_RE.test(ticketCode)) return json({ status: "invalid", message: "Ticket not found" });

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const caller = await getCaller(req, admin);

    const { data: order } = await admin
      .from("orders")
      .select("id, user_id, ticket_code, quantity, status, used_at, events(id, organizer_id, title, date, end_date, venue, banner_url), ticket_types(name)")
      .eq("ticket_code", ticketCode)
      .maybeSingle();

    if (!order || order.status !== "confirmed") {
      if (action === "mark_used" && !caller) return json({ error: "Sign in to check tickets in" }, 401);
      return json({ status: "invalid", message: "Ticket not found" });
    }

    const ev = order.events as {
      id: string; organizer_id: string; title: string; date: string; end_date: string | null; venue: string; banner_url: string | null;
    } | null;
    const event = ev ? { title: ev.title, date: ev.date, end_date: ev.end_date, venue: ev.venue, banner_url: ev.banner_url } : null;

    // Who may see the guest and admit them for THIS event.
    const isOwner = !!caller && !!ev && ev.organizer_id === caller.id;
    const isStaff = !!caller && (caller.isAdmin || caller.isModerator);
    const canManage = isStaff || isOwner;
    const role = caller?.isAdmin ? "admin" : caller?.isModerator ? "moderator" : isOwner ? "organizer" : null;

    const now = Date.now();
    const start = ev ? new Date(ev.date).getTime() : now;
    const end = ev?.end_date ? new Date(ev.end_date).getTime() : start + DEFAULT_LENGTH_MS;
    const opensAt = start - OPENS_BEFORE_MS;
    const ended = now > end;
    const tooEarly = now < opensAt;

    if (ended) return json({ status: "expired", event, role });

    let holder = null;
    if (canManage) {
      const { data: p } = await admin.from("profiles").select("full_name, email, avatar_url").eq("id", order.user_id).maybeSingle();
      if (p) holder = { full_name: p.full_name, email: maskEmail(p.email), avatar_url: p.avatar_url };
    }

    // Admins may override the door window; everyone else waits for doors to open.
    const canAdmit = canManage && (!tooEarly || !!caller?.isAdmin);

    if (action === "mark_used") {
      if (!caller) return json({ error: "Sign in to check tickets in" }, 401);
      if (!canManage) return json({ status: "not_your_event", error: "Only this event's organizer or iticket staff can check this ticket in." }, 403);
      if (!canAdmit) return json({ status: "too_early", opens_at: new Date(opensAt).toISOString(), event }, 409);

      const { data: redeemed, error } = await admin.rpc("redeem_ticket", { _ticket_code: ticketCode });
      if (error) {
        console.error("redeem_ticket error:", error.message);
        return json({ error: "Failed to update" }, 500);
      }
      const row = Array.isArray(redeemed) ? redeemed[0] : redeemed;
      if (!row) {
        // Someone else checked it in first.
        const { data: latest } = await admin.from("orders").select("used_at").eq("id", order.id).maybeSingle();
        return json({ status: "already_used", used_at: latest?.used_at ?? order.used_at, holder });
      }
      return json({ status: "used", used_at: row.used_at, holder });
    }

    return json({
      status: order.used_at ? "used" : "valid",
      order: {
        id: canManage ? order.id : undefined,
        ticket_code: order.ticket_code,
        quantity: order.quantity,
        used_at: order.used_at,
      },
      event,
      ticketType: { name: (order.ticket_types as { name: string } | null)?.name ?? "" },
      holder,
      role,
      can_manage: canManage,
      can_admit: canAdmit,
      too_early: tooEarly,
      opens_at: new Date(opensAt).toISOString(),
    });
  } catch (e) {
    console.error("verify-ticket error:", e);
    return json({ error: "Internal error" }, 500);
  }
});
