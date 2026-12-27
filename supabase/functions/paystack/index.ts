import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Paystack payments.
//  ?action=initialize  -> the SERVER works out the price, records a payment
//                         intent, and starts a Paystack transaction.
//  ?action=verify      -> checks the payment with Paystack and issues the
//                         tickets (same logic as the webhook, runs only once).
//
// The browser never decides the amount. Whatever "amount" it sends is ignored.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const MAX_TICKETS_PER_ORDER = 20;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const newReference = (prefix: string) =>
  `${prefix}-${crypto.randomUUID().replace(/-/g, "").slice(0, 20).toUpperCase()}`;

// deno-lint-ignore no-explicit-any
type Admin = any;

async function getSettingNumber(admin: Admin, keys: string[], fallback: number) {
  const { data } = await admin.from("app_settings").select("key, value").in("key", keys);
  for (const k of keys) {
    const row = (data || []).find((r: { key: string }) => r.key === k);
    const n = Number(row?.value);
    if (row && Number.isFinite(n) && n >= 0) return n;
  }
  return fallback;
}

// Works out what the user is paying for, using only database values.
async function buildIntent(admin: Admin, userId: string, body: Record<string, unknown>) {
  const meta = (body.metadata || {}) as Record<string, unknown>;
  const type = String(body.type || meta.type || "tickets");

  if (type === "artist_fee") {
    const amount = await getSettingNumber(admin, ["artist_fee_amount", "artist_fee"], 1000);
    if (amount <= 0) throw new HttpError(400, "No registration fee is required");
    return { kind: "artist_fee", amount, event_id: null, target_id: null, items: [], label: "Entertainer registration fee" };
  }

  if (type === "booking_payment") {
    const bookingId = String(body.booking_id || meta.booking_id || "");
    const { data: booking } = await admin.from("bookings").select("*").eq("id", bookingId).maybeSingle();
    if (!booking || booking.organizer_id !== userId) throw new HttpError(404, "Booking not found");
    if (booking.status !== "accepted") throw new HttpError(400, "This booking is not awaiting payment");
    if (booking.payment_status === "paid") throw new HttpError(400, "This booking is already paid");
    const amount = Number(booking.offered_price);
    if (!Number.isFinite(amount) || amount <= 0) throw new HttpError(400, "Booking has no price");
    return { kind: "booking_payment", amount, event_id: null, target_id: booking.id, items: [], label: `Booking: ${booking.event_name || "event"}` };
  }

  if (type === "challenge_entry") {
    const challengeId = String(body.challenge_id || meta.challenge_id || "");
    const { data: challenge } = await admin.from("challenges").select("id, title").eq("id", challengeId).maybeSingle();
    if (!challenge) throw new HttpError(404, "Challenge not found");
    const amount = await getSettingNumber(admin, ["challenge_entry_fee"], 0);
    if (amount <= 0) throw new HttpError(400, "This challenge is free to enter");
    return { kind: "challenge_entry", amount, event_id: null, target_id: challenge.id, items: [], label: `Challenge: ${challenge.title}` };
  }

  // ---- Tickets ----
  const eventId = String(body.event_id || meta.event_id || "");
  const requested = (body.tickets || meta.tickets || []) as Array<{ ticket_type_id: string; quantity: number }>;
  if (!eventId || !Array.isArray(requested) || requested.length === 0) {
    throw new HttpError(400, "Select at least one ticket");
  }

  const { data: event } = await admin.from("events").select("id, title, status, date, end_date").eq("id", eventId).maybeSingle();
  if (!event || event.status !== "published") throw new HttpError(404, "Event is not available");
  if (new Date(event.end_date || event.date) < new Date()) throw new HttpError(400, "This event has ended");

  const ids = requested.map((t) => t.ticket_type_id);
  const { data: types } = await admin.from("ticket_types").select("*").eq("event_id", eventId).in("id", ids);

  let amount = 0;
  let totalQty = 0;
  const items: Array<{ ticket_type_id: string; quantity: number; unit_price: number }> = [];
  const seen = new Set<string>();
  for (const r of requested) {
    const qty = Number(r.quantity);
    if (!Number.isInteger(qty) || qty < 1) throw new HttpError(400, "Invalid ticket quantity");
    if (seen.has(r.ticket_type_id)) throw new HttpError(400, "Duplicate ticket type");
    seen.add(r.ticket_type_id);
    const tt = (types || []).find((t: { id: string }) => t.id === r.ticket_type_id);
    if (!tt) throw new HttpError(400, "Ticket type not found for this event");
    const available = Number(tt.quantity) - Number(tt.sold || 0);
    if (qty > available) throw new HttpError(400, `Only ${Math.max(available, 0)} "${tt.name}" tickets left`);
    const price = Number(tt.price);
    amount += price * qty;
    totalQty += qty;
    items.push({ ticket_type_id: tt.id, quantity: qty, unit_price: price });
  }
  if (totalQty > MAX_TICKETS_PER_ORDER) throw new HttpError(400, `Maximum ${MAX_TICKETS_PER_ORDER} tickets per order`);
  if (amount <= 0) throw new HttpError(400, "These tickets are free. Use 'Get Ticket' instead.");

  return { kind: "tickets", amount, event_id: eventId, target_id: null, items, label: `Tickets for ${event.title}` };
}

// Only send users back to our own site.
function safeCallback(raw: unknown, req: Request) {
  const allowed = (Deno.env.get("ALLOWED_ORIGINS") || "").split(",").map((s) => s.trim()).filter(Boolean);
  const origin = req.headers.get("origin");
  try {
    const u = new URL(String(raw));
    if (allowed.length === 0 || allowed.includes(u.origin)) return u.toString();
  } catch { /* fall through */ }
  return origin ? `${origin}/dashboard/payment-callback` : undefined;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const PAYSTACK_SECRET = Deno.env.get("PAYSTACK_SECRET_KEY");
  if (!PAYSTACK_SECRET) return json({ error: "Paystack not configured" }, 500);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

  const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await userClient.auth.getUser(authHeader.replace("Bearer ", ""));
  if (userErr || !userData?.user) return json({ error: "Unauthorized" }, 401);
  const user = userData.user;

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const action = new URL(req.url).searchParams.get("action");

  try {
    const body = await req.json().catch(() => ({}));

    if (action === "initialize") {
      if (!user.email) throw new HttpError(400, "Your account has no email address");
      const intent = await buildIntent(admin, user.id, body);
      const reference = newReference(intent.kind === "tickets" ? "TIX" : intent.kind.toUpperCase().slice(0, 4));

      const { error: insErr } = await admin.from("payment_intents").insert({
        reference,
        user_id: user.id,
        kind: intent.kind,
        event_id: intent.event_id,
        target_id: intent.target_id,
        items: intent.items,
        amount: intent.amount,
      });
      if (insErr) throw new Error(`Could not record payment: ${insErr.message}`);

      const paystackRes = await fetch("https://api.paystack.co/transaction/initialize", {
        method: "POST",
        headers: { Authorization: `Bearer ${PAYSTACK_SECRET}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          email: user.email,
          amount: Math.round(intent.amount * 100), // kobo, computed by the server
          currency: "NGN",
          reference,
          callback_url: safeCallback(body.callback_url, req),
          // Informational only. The webhook never trusts these values.
          metadata: { type: intent.kind, user_id: user.id, description: intent.label },
        }),
      });
      const paystackData = await paystackRes.json();
      if (!paystackData.status) throw new HttpError(400, paystackData.message || "Paystack error");

      return json({ ...paystackData.data, amount: intent.amount, reference });
    }

    if (action === "verify") {
      const reference = String(body.reference || "");
      if (!reference) throw new HttpError(400, "reference is required");

      const { data: intent } = await admin.from("payment_intents").select("*").eq("reference", reference).maybeSingle();
      if (!intent || intent.user_id !== user.id) throw new HttpError(404, "Payment not found");

      if (intent.status === "pending") {
        const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
          headers: { Authorization: `Bearer ${PAYSTACK_SECRET}` },
        });
        const data = await res.json();
        if (!data.status || data.data?.status !== "success") {
          return json({ error: "Payment not successful", status: data.data?.status || "unknown" }, 400);
        }
        const { data: result, error } = await admin.rpc("fulfill_payment", {
          _reference: reference,
          _amount_kobo: data.data.amount,
          _currency: data.data.currency,
          _channel: data.data.channel,
        });
        if (error) throw new Error(error.message);
        intent.status = result;
      }

      if (intent.status === "paid") return json({ success: true, kind: intent.kind });
      if (intent.status === "needs_refund") {
        return json({ error: "Tickets sold out before your payment completed. You will be refunded.", status: intent.status }, 409);
      }
      return json({ error: "Payment amount did not match. Please contact support.", status: intent.status }, 400);
    }

    return json({ error: "Invalid action" }, 400);
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    console.error("paystack function error:", err);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
});
