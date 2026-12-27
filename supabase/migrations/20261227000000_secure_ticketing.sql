-- =====================================================================
-- Secure ticket purchase, delivery and verification
-- =====================================================================
-- What this does:
--   1. Users can no longer insert orders themselves (no more free
--      "confirmed" tickets). Only the server creates tickets.
--   2. Prices are decided by the server. Every Paystack payment is first
--      recorded in payment_intents with the amount the server calculated,
--      and tickets are only issued if Paystack confirms that exact amount.
--   3. Free tickets go through claim_free_tickets(), which checks that every
--      selected ticket type really costs 0 and that stock is available.
--   4. increment_sold can no longer be called by the public.
--   5. Ticket issuing is atomic and idempotent (webhook + callback can both
--      run; tickets are only created once, and never oversold).
--   6. Users can no longer insert fake rows into transactions.
-- Safe to run more than once.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Lock down orders
-- ---------------------------------------------------------------------
-- Remove every INSERT policy on orders (whatever it was called).
DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'orders' AND cmd = 'INSERT'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.orders', p.policyname);
  END LOOP;
END
$$;

-- Ticket codes must be unique (already true on most installs).
CREATE UNIQUE INDEX IF NOT EXISTS orders_ticket_code_key_idx
  ON public.orders (ticket_code) WHERE ticket_code IS NOT NULL;

-- ---------------------------------------------------------------------
-- 2. Lock down transactions (only the server records payments)
-- ---------------------------------------------------------------------
DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'transactions' AND cmd = 'INSERT'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.transactions', p.policyname);
  END LOOP;
END
$$;

-- ---------------------------------------------------------------------
-- 3. increment_sold: server only
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.increment_sold(_ticket_type_id uuid, _qty integer)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE ticket_types
  SET sold = COALESCE(sold, 0) + _qty
  WHERE id = _ticket_type_id;
$$;

REVOKE ALL ON FUNCTION public.increment_sold(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_sold(uuid, integer) TO service_role;

-- ---------------------------------------------------------------------
-- 4. Payment intents (server-side record of what a payment is for)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_intents (
  reference   text PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('tickets', 'artist_fee', 'booking_payment', 'challenge_entry')),
  event_id    uuid REFERENCES public.events(id) ON DELETE SET NULL,
  target_id   uuid,              -- booking id / challenge id for those kinds
  items       jsonb NOT NULL DEFAULT '[]'::jsonb,  -- [{ticket_type_id, quantity, unit_price}]
  amount      numeric NOT NULL CHECK (amount >= 0), -- naira, decided by the server
  status      text NOT NULL DEFAULT 'pending'
              CHECK (status IN ('pending', 'paid', 'amount_mismatch', 'needs_refund')),
  paid_amount numeric,
  channel     text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  paid_at     timestamptz
);

CREATE INDEX IF NOT EXISTS payment_intents_user_idx ON public.payment_intents (user_id, created_at DESC);

ALTER TABLE public.payment_intents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own payment intents" ON public.payment_intents;
CREATE POLICY "Users can view own payment intents"
  ON public.payment_intents FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins can view all payment intents" ON public.payment_intents;
CREATE POLICY "Admins can view all payment intents"
  ON public.payment_intents FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));
-- No INSERT/UPDATE/DELETE policies: only the service role writes here.

-- ---------------------------------------------------------------------
-- 5. Random ticket code helper (TKT- + 10 chars, ~50 bits of randomness)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.generate_ticket_code()
RETURNS text
LANGUAGE plpgsql
VOLATILE
SET search_path = public
AS $$
DECLARE
  chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea;
  code  text;
  i     int;
BEGIN
  LOOP
    bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    code := 'TKT-';
    FOR i IN 0..9 LOOP
      code := code || substr(chars, (get_byte(bytes, i) % 32) + 1, 1);
    END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.orders WHERE ticket_code = code);
  END LOOP;
  RETURN code;
END
$$;

REVOKE ALL ON FUNCTION public.generate_ticket_code() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.generate_ticket_code() TO service_role;

-- ---------------------------------------------------------------------
-- 6. Issue tickets for a list of items (internal helper)
--    Locks each ticket type, checks stock, inserts one order per ticket.
--    Returns false (and inserts nothing) if any item is out of stock.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.issue_tickets_internal(
  _user_id uuid, _event_id uuid, _items jsonb,
  _payment_method text, _payment_reference text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  item  jsonb;
  tt    record;
  qty   int;
  i     int;
BEGIN
  -- First pass: lock rows and check stock for every item.
  FOR item IN SELECT * FROM jsonb_array_elements(_items) LOOP
    qty := (item->>'quantity')::int;
    SELECT * INTO tt FROM ticket_types
      WHERE id = (item->>'ticket_type_id')::uuid AND event_id = _event_id
      FOR UPDATE;
    IF NOT FOUND OR qty < 1 OR tt.quantity - COALESCE(tt.sold, 0) < qty THEN
      RETURN false;
    END IF;
  END LOOP;

  -- Second pass: create tickets and update stock.
  FOR item IN SELECT * FROM jsonb_array_elements(_items) LOOP
    qty := (item->>'quantity')::int;
    FOR i IN 1..qty LOOP
      INSERT INTO orders (user_id, event_id, ticket_type_id, quantity, total_amount,
                          status, payment_method, payment_reference, qr_code, ticket_code)
      VALUES (_user_id, _event_id, (item->>'ticket_type_id')::uuid, 1,
              COALESCE((item->>'unit_price')::numeric, 0),
              'confirmed', _payment_method, _payment_reference,
              gen_random_uuid()::text, generate_ticket_code());
    END LOOP;
    UPDATE ticket_types SET sold = COALESCE(sold, 0) + qty
      WHERE id = (item->>'ticket_type_id')::uuid;
  END LOOP;

  RETURN true;
END
$$;

REVOKE ALL ON FUNCTION public.issue_tickets_internal(uuid, uuid, jsonb, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.issue_tickets_internal(uuid, uuid, jsonb, text, text) TO service_role;

-- ---------------------------------------------------------------------
-- 7. Free tickets (called from the browser)
--    _items: [{"ticket_type_id": "...", "quantity": 2}, ...]
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_free_tickets(_event_id uuid, _items jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid      uuid := auth.uid();
  ev       record;
  item     jsonb;
  tt       record;
  qty      int;
  total_q  int := 0;
  clean    jsonb := '[]'::jsonb;
  ok       boolean;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'You must be signed in';
  END IF;

  SELECT * INTO ev FROM events WHERE id = _event_id;
  IF NOT FOUND OR COALESCE(ev.status, '') <> 'published' THEN
    RAISE EXCEPTION 'Event is not available';
  END IF;
  IF COALESCE(ev.end_date, ev.date) < now() THEN
    RAISE EXCEPTION 'This event has ended';
  END IF;

  IF jsonb_typeof(_items) <> 'array' OR jsonb_array_length(_items) = 0 THEN
    RAISE EXCEPTION 'Select at least one ticket';
  END IF;

  FOR item IN SELECT * FROM jsonb_array_elements(_items) LOOP
    qty := (item->>'quantity')::int;
    IF qty IS NULL OR qty < 1 OR qty > 10 THEN
      RAISE EXCEPTION 'Invalid ticket quantity';
    END IF;
    SELECT * INTO tt FROM ticket_types
      WHERE id = (item->>'ticket_type_id')::uuid AND event_id = _event_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Ticket type not found';
    END IF;
    IF tt.price <> 0 THEN
      RAISE EXCEPTION 'This ticket is not free';
    END IF;
    total_q := total_q + qty;
    clean := clean || jsonb_build_array(jsonb_build_object(
      'ticket_type_id', tt.id, 'quantity', qty, 'unit_price', 0));
  END LOOP;

  IF total_q > 10 THEN
    RAISE EXCEPTION 'You can claim at most 10 free tickets at a time';
  END IF;

  ok := issue_tickets_internal(uid, _event_id, clean, 'free_claim',
                               'FREE-' || replace(gen_random_uuid()::text, '-', ''));
  IF NOT ok THEN
    RAISE EXCEPTION 'Not enough tickets left';
  END IF;

  RETURN total_q;
END
$$;

REVOKE ALL ON FUNCTION public.claim_free_tickets(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_free_tickets(uuid, jsonb) TO authenticated;

-- ---------------------------------------------------------------------
-- 8. Fulfil a Paystack payment (called by the server only, from both the
--    webhook and the payment callback). Idempotent: safe to call twice.
--    _amount_kobo is the amount Paystack says was actually paid.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fulfill_payment(
  _reference text, _amount_kobo bigint, _currency text, _channel text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  pi     record;
  ev     record;
  ok     boolean;
  descr  text;
BEGIN
  SELECT * INTO pi FROM payment_intents WHERE reference = _reference FOR UPDATE;
  IF NOT FOUND THEN
    RETURN 'unknown_reference';
  END IF;
  IF pi.status <> 'pending' THEN
    RETURN pi.status;           -- already handled
  END IF;

  -- Amount and currency must match exactly what the server asked for.
  IF upper(COALESCE(_currency, '')) <> 'NGN' OR _amount_kobo <> round(pi.amount * 100) THEN
    UPDATE payment_intents
      SET status = 'amount_mismatch', paid_amount = _amount_kobo / 100.0,
          channel = _channel, paid_at = now()
      WHERE reference = _reference;
    RETURN 'amount_mismatch';
  END IF;

  IF pi.kind = 'tickets' THEN
    ok := issue_tickets_internal(pi.user_id, pi.event_id, pi.items,
                                 'paystack_' || COALESCE(_channel, 'card'), pi.reference);
    IF NOT ok THEN
      -- Paid, but sold out in the meantime: flag for a refund.
      UPDATE payment_intents
        SET status = 'needs_refund', paid_amount = pi.amount, channel = _channel, paid_at = now()
        WHERE reference = _reference;
      RETURN 'needs_refund';
    END IF;
    SELECT title INTO ev FROM events WHERE id = pi.event_id;
    descr := 'Tickets for ' || COALESCE(ev.title, 'event');
    INSERT INTO transactions (user_id, amount, type, description, reference_id, status)
      VALUES (pi.user_id, pi.amount, 'ticket_purchase', descr, pi.event_id, 'completed');

  ELSIF pi.kind = 'artist_fee' THEN
    UPDATE profiles SET artist_fee_paid = true WHERE id = pi.user_id;
    INSERT INTO transactions (user_id, amount, type, description, reference_id, status)
      VALUES (pi.user_id, pi.amount, 'artist_fee', 'Entertainer registration fee', NULL, 'completed');

  ELSIF pi.kind = 'booking_payment' THEN
    UPDATE bookings
      SET status = 'paid', payment_status = 'paid', payment_reference = pi.reference, updated_at = now()
      WHERE id = pi.target_id;
    INSERT INTO transactions (user_id, amount, type, description, reference_id, status)
      SELECT pi.user_id, pi.amount, 'booking_payment',
             'Booking payment' || COALESCE(' for ' || b.event_name, ''), b.id, 'completed'
      FROM bookings b WHERE b.id = pi.target_id;
    -- Record the earning for the artist too.
    INSERT INTO transactions (user_id, amount, type, description, reference_id, status)
      SELECT b.artist_id, pi.amount, 'booking_payment',
             'Booking paid' || COALESCE(' for ' || b.event_name, ''), b.id, 'completed'
      FROM bookings b WHERE b.id = pi.target_id;

  ELSIF pi.kind = 'challenge_entry' THEN
    INSERT INTO transactions (user_id, amount, type, description, reference_id, status)
      VALUES (pi.user_id, pi.amount, 'challenge_entry', 'Challenge entry fee', pi.target_id, 'completed');
  END IF;

  UPDATE payment_intents
    SET status = 'paid', paid_amount = pi.amount, channel = _channel, paid_at = now()
    WHERE reference = _reference;
  RETURN 'paid';
END
$$;

REVOKE ALL ON FUNCTION public.fulfill_payment(text, bigint, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fulfill_payment(text, bigint, text, text) TO service_role;

-- ---------------------------------------------------------------------
-- 9. Redeem (check in) a ticket atomically. Server only.
--    Only succeeds once, even if two scanners hit it at the same moment.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.redeem_ticket(_ticket_code text)
RETURNS TABLE (id uuid, used_at timestamptz)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE orders o
  SET used_at = now()
  WHERE o.ticket_code = upper(trim(_ticket_code))
    AND o.used_at IS NULL
    AND o.status = 'confirmed'
  RETURNING o.id, o.used_at;
$$;

REVOKE ALL ON FUNCTION public.redeem_ticket(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_ticket(text) TO service_role;

-- ---------------------------------------------------------------------
-- 10. Admin panel: admins can edit / publish / unpublish any event and
--     its ticket types (needed for the new Events actions).
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "Admins can update any event" ON public.events;
CREATE POLICY "Admins can update any event"
  ON public.events FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "Admins can manage any ticket types" ON public.ticket_types;
CREATE POLICY "Admins can manage any ticket types"
  ON public.ticket_types FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

-- Admins can read every transaction (Transactions tab).
DROP POLICY IF EXISTS "Admins can view all transactions" ON public.transactions;
CREATE POLICY "Admins can view all transactions"
  ON public.transactions FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));
