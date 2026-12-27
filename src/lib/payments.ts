import { supabase } from "@/integrations/supabase/client";

const FUNCTIONS_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`;

async function callPaystack(action: "initialize" | "verify", body: Record<string, unknown>) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Please sign in again");
  const res = await fetch(`${FUNCTIONS_URL}/paystack?action=${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Payment request failed");
  return data;
}

/** Starts a ticket payment. The server works out the price. */
export async function startTicketPayment(
  eventId: string,
  tickets: { ticket_type_id: string; quantity: number }[],
) {
  const data = await callPaystack("initialize", {
    type: "tickets",
    event_id: eventId,
    tickets,
    callback_url: `${window.location.origin}/dashboard/payment-callback`,
  });
  window.location.href = data.authorization_url;
}

/** Confirms a Paystack payment on the server and issues what was bought. */
export async function verifyPayment(reference: string, retries = 3): Promise<{ success: true; kind: string }> {
  let lastError: Error = new Error("Verification failed");
  for (let i = 0; i <= retries; i++) {
    try {
      return await callPaystack("verify", { reference });
    } catch (e) {
      lastError = e as Error;
      // Paystack can take a moment to mark the payment successful.
      if (i < retries) await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw lastError;
}

/** Pays for an accepted entertainer booking. The server reads the agreed price from the booking. */
export async function startBookingPayment(bookingId: string) {
  const data = await callPaystack("initialize", {
    type: "booking_payment",
    booking_id: bookingId,
    callback_url: `${window.location.origin}/dashboard/bookings`,
  });
  window.location.href = data.authorization_url;
}
