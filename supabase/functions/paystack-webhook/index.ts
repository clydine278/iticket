import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createHmac, timingSafeEqual } from "node:crypto";

// Paystack webhook.
// Set this URL in Paystack Dashboard -> Settings -> API Keys & Webhooks:
//   https://<project-ref>.supabase.co/functions/v1/paystack-webhook
// Deploy with JWT verification OFF (Paystack does not send a Supabase token):
//   supabase functions deploy paystack-webhook --no-verify-jwt
//
// Security:
//  - Rejects any request without a valid x-paystack-signature (HMAC SHA-512).
//  - Never trusts metadata. It looks up the payment intent the server created
//    and only issues tickets if the amount paid matches exactly.
//  - Idempotent: Paystack retries and the browser callback can both arrive;
//    tickets are only issued once.

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const PAYSTACK_SECRET = Deno.env.get("PAYSTACK_SECRET_KEY");
  if (!PAYSTACK_SECRET) return new Response("Not configured", { status: 500 });

  const body = await req.text();
  const signature = req.headers.get("x-paystack-signature") || "";
  const expected = createHmac("sha512", PAYSTACK_SECRET).update(body).digest("hex");

  const sigBuf = new TextEncoder().encode(signature);
  const expBuf = new TextEncoder().encode(expected);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return new Response("Invalid signature", { status: 401 });
  }

  let event: { event?: string; data?: Record<string, unknown> };
  try {
    event = JSON.parse(body);
  } catch {
    return new Response("Bad payload", { status: 400 });
  }

  if (event.event !== "charge.success" || !event.data) {
    return new Response("Ignored", { status: 200 });
  }

  const data = event.data as {
    reference: string;
    amount: number;
    currency: string;
    channel?: string;
    status?: string;
  };
  if (data.status && data.status !== "success") return new Response("Ignored", { status: 200 });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const { data: result, error } = await admin.rpc("fulfill_payment", {
    _reference: data.reference,
    _amount_kobo: data.amount,
    _currency: data.currency,
    _channel: data.channel || "card",
  });

  if (error) {
    console.error("fulfill_payment failed:", data.reference, error.message);
    // 500 makes Paystack retry later.
    return new Response("Error", { status: 500 });
  }

  console.log(`charge.success ${data.reference}: ${result}`);
  return new Response("OK", { status: 200 });
});
