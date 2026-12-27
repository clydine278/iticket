-- iticket: full database setup for a NEW Supabase project.
-- Paste this whole file into SQL Editor and press Run once.
-- Built from supabase/migrations/* in order.


-- ===================== 20260323111901_947f4bc4-6eac-44de-b463-65f3d32aa363.sql =====================
-- Profiles table
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text,
  username text UNIQUE,
  stage_name text,
  email text,
  phone text,
  city text,
  country text,
  avatar_url text,
  bio text,
  account_type text NOT NULL DEFAULT 'personal',
  booking_price text,
  services text[],
  social_links jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view all profiles" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);
CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "Public can view profiles" ON public.profiles FOR SELECT TO anon USING (true);

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, username, stage_name, email, account_type)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    COALESCE(NEW.raw_user_meta_data->>'username', ''),
    COALESCE(NEW.raw_user_meta_data->>'stage_name', ''),
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'account_type', 'personal')
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Events table
CREATE TABLE public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organizer_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  title text NOT NULL,
  description text,
  venue text,
  city text,
  date timestamptz NOT NULL,
  end_date timestamptz,
  banner_url text,
  category text DEFAULT 'concert',
  status text DEFAULT 'draft',
  capacity integer DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view published events" ON public.events FOR SELECT USING (status = 'published' OR (auth.uid() = organizer_id));
CREATE POLICY "Organizers can insert events" ON public.events FOR INSERT TO authenticated WITH CHECK (auth.uid() = organizer_id);
CREATE POLICY "Organizers can update own events" ON public.events FOR UPDATE TO authenticated USING (auth.uid() = organizer_id);
CREATE POLICY "Organizers can delete own events" ON public.events FOR DELETE TO authenticated USING (auth.uid() = organizer_id);

-- Ticket types per event
CREATE TABLE public.ticket_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid REFERENCES public.events(id) ON DELETE CASCADE NOT NULL,
  name text NOT NULL,
  description text,
  price numeric NOT NULL DEFAULT 0,
  quantity integer NOT NULL DEFAULT 0,
  sold integer DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.ticket_types ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view ticket types" ON public.ticket_types FOR SELECT USING (true);
CREATE POLICY "Event organizers can manage ticket types" ON public.ticket_types FOR INSERT TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM public.events WHERE events.id = ticket_types.event_id AND events.organizer_id = auth.uid())
);
CREATE POLICY "Event organizers can update ticket types" ON public.ticket_types FOR UPDATE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.events WHERE events.id = ticket_types.event_id AND events.organizer_id = auth.uid())
);
CREATE POLICY "Event organizers can delete ticket types" ON public.ticket_types FOR DELETE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.events WHERE events.id = ticket_types.event_id AND events.organizer_id = auth.uid())
);

-- Orders
CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  event_id uuid REFERENCES public.events(id) ON DELETE CASCADE NOT NULL,
  ticket_type_id uuid REFERENCES public.ticket_types(id) ON DELETE CASCADE NOT NULL,
  quantity integer NOT NULL DEFAULT 1,
  total_amount numeric NOT NULL DEFAULT 0,
  status text DEFAULT 'pending',
  payment_method text,
  payment_reference text,
  qr_code text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own orders" ON public.orders FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can create orders" ON public.orders FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Organizers can view event orders" ON public.orders FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.events WHERE events.id = orders.event_id AND events.organizer_id = auth.uid())
);

-- Bookings
CREATE TABLE public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  artist_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  organizer_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  event_id uuid REFERENCES public.events(id) ON DELETE SET NULL,
  event_name text,
  event_date timestamptz,
  venue text,
  message text,
  offered_price numeric,
  status text DEFAULT 'pending',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Artists can view own bookings" ON public.bookings FOR SELECT TO authenticated USING (auth.uid() = artist_id);
CREATE POLICY "Organizers can view own bookings" ON public.bookings FOR SELECT TO authenticated USING (auth.uid() = organizer_id);
CREATE POLICY "Organizers can create bookings" ON public.bookings FOR INSERT TO authenticated WITH CHECK (auth.uid() = organizer_id);
CREATE POLICY "Artists can update booking status" ON public.bookings FOR UPDATE TO authenticated USING (auth.uid() = artist_id);

-- Challenges
CREATE TABLE public.challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  title text NOT NULL,
  description text,
  rules text,
  prize text,
  song_title text,
  song_url text,
  banner_url text,
  start_date timestamptz,
  end_date timestamptz,
  status text DEFAULT 'active',
  participants_count integer DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.challenges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view challenges" ON public.challenges FOR SELECT USING (true);
CREATE POLICY "Creators can insert challenges" ON public.challenges FOR INSERT TO authenticated WITH CHECK (auth.uid() = creator_id);
CREATE POLICY "Creators can update challenges" ON public.challenges FOR UPDATE TO authenticated USING (auth.uid() = creator_id);

-- Challenge entries
CREATE TABLE public.challenge_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id uuid REFERENCES public.challenges(id) ON DELETE CASCADE NOT NULL,
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  video_url text,
  likes integer DEFAULT 0,
  views integer DEFAULT 0,
  rank integer,
  status text DEFAULT 'submitted',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.challenge_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view entries" ON public.challenge_entries FOR SELECT USING (true);
CREATE POLICY "Users can submit entries" ON public.challenge_entries FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

-- Transactions
CREATE TABLE public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  type text NOT NULL,
  amount numeric NOT NULL,
  description text,
  reference_id uuid,
  status text DEFAULT 'completed',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own transactions" ON public.transactions FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "System can insert transactions" ON public.transactions FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

-- User roles for admin
CREATE TYPE public.app_role AS ENUM ('admin', 'moderator', 'user');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL DEFAULT 'user',
  UNIQUE (user_id, role)
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  )
$$;

CREATE POLICY "Users can view own roles" ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins can manage all roles" ON public.user_roles FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
ALTER PUBLICATION supabase_realtime ADD TABLE public.bookings;
ALTER PUBLICATION supabase_realtime ADD TABLE public.events;

-- ===================== 20260323112219_3f2ab592-20f1-45a9-a820-21c6f348395e.sql =====================
-- Allow admins to view all orders and profiles
CREATE POLICY "Admins can view all orders" ON public.orders FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can view all profiles" ON public.profiles FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- ===================== 20260323181938_2057da04-0b8d-4510-ba06-8a634cea8c3d.sql =====================

CREATE OR REPLACE FUNCTION public.auto_assign_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.email = 'jvictory225@gmail.com' THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'admin')
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_profile_created_assign_admin
  AFTER INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_assign_admin();


-- ===================== 20260324114544_ba05d64e-f6b5-4ddc-9c70-9cf38aeb1980.sql =====================
-- Add status column to profiles for ban/suspend
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active';

-- Allow admins to update any profile (for ban/suspend)
CREATE POLICY "Admins can update all profiles"
ON public.profiles FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Allow admins to delete profiles
CREATE POLICY "Admins can delete profiles"
ON public.profiles FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- ===================== 20260324114554_a846bb6a-1bc3-494c-9e73-d8e21771f611.sql =====================
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (id, full_name, username, stage_name, email, account_type, phone, city, country)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    COALESCE(NEW.raw_user_meta_data->>'username', ''),
    COALESCE(NEW.raw_user_meta_data->>'stage_name', ''),
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'account_type', 'personal'),
    COALESCE(NEW.raw_user_meta_data->>'phone', NULL),
    COALESCE(NEW.raw_user_meta_data->>'city', NULL),
    COALESCE(NEW.raw_user_meta_data->>'country', NULL)
  );
  RETURN NEW;
END;
$function$;

-- ===================== 20260324120844_9fbaf62d-f923-4a91-a85d-d2052f49dfce.sql =====================
-- Allow admins to delete any event
CREATE POLICY "Admins can delete any event"
ON public.events FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Allow admins to view all events (including drafts)
CREATE POLICY "Admins can view all events"
ON public.events FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- ===================== 20260324131042_ef418adc-288f-4b7c-99f9-1c012fc6d6f5.sql =====================

CREATE TABLE public.partners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  logo_url text,
  website_url text,
  created_at timestamp with time zone DEFAULT now()
);

ALTER TABLE public.partners ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view partners" ON public.partners FOR SELECT TO public USING (true);
CREATE POLICY "Admins can insert partners" ON public.partners FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update partners" ON public.partners FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete partners" ON public.partners FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));


-- ===================== 20260327184142_ea606be9-0940-47c6-a317-46e5ed143b17.sql =====================
ALTER TABLE public.orders 
ADD COLUMN ticket_code TEXT UNIQUE,
ADD COLUMN used_at TIMESTAMP WITH TIME ZONE DEFAULT NULL;

-- Allow moderators and admins to update orders (for marking tickets as used)
CREATE POLICY "Moderators can view orders for verification"
ON public.orders FOR SELECT TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'moderator'::app_role)
);

CREATE POLICY "Moderators can update orders for verification"
ON public.orders FOR UPDATE TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'moderator'::app_role)
);

-- ===================== 20260327185225_445be15d-ac74-4a51-b55b-a032919bd70d.sql =====================
CREATE UNIQUE INDEX orders_payment_reference_ticket_uidx ON public.orders(payment_reference, ticket_type_id) WHERE payment_reference IS NOT NULL;

-- ===================== 20260327193043_d23261f7-9ec8-46ef-8e93-9a1ed6be566c.sql =====================
CREATE POLICY "Admins can delete orders"
ON public.orders FOR DELETE
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- ===================== 20260329004227_590a501e-c0ee-4522-9c66-8962786ecb7e.sql =====================
DROP INDEX IF EXISTS public.orders_payment_reference_ticket_uidx;

-- ===================== 20260330112342_d8c6d5f2-35f0-45d0-ace6-fe2e0f0302a5.sql =====================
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

-- ===================== 20260331181016_4d562255-1a91-425e-9019-68d5de1cfc04.sql =====================

-- Add video_urls and artist_fee_paid columns to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS video_urls text[] DEFAULT '{}';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS artist_fee_paid boolean NOT NULL DEFAULT false;

-- Create app_settings table for admin-configurable settings
CREATE TABLE public.app_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text UNIQUE NOT NULL,
  value text NOT NULL,
  updated_at timestamp with time zone DEFAULT now()
);

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- Anyone can read settings
CREATE POLICY "Anyone can view settings" ON public.app_settings FOR SELECT TO public USING (true);

-- Only admins can manage settings
CREATE POLICY "Admins can manage settings" ON public.app_settings FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));

-- Insert default artist fee
INSERT INTO public.app_settings (key, value) VALUES ('artist_fee_amount', '1000');


-- ===================== 20260406170537_b1d35fe8-d719-440b-8cdc-5b7ba9da2517.sql =====================
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS artist_category text DEFAULT NULL;

-- ===================== 20260409125554_a981061b-e16c-4067-b54b-c60423494c37.sql =====================

-- Add bank account fields to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bank_name text DEFAULT NULL;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bank_account_name text DEFAULT NULL;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bank_account_number text DEFAULT NULL;

-- Add payment tracking to bookings
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS payment_status text DEFAULT 'unpaid';
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS payment_reference text DEFAULT NULL;

-- Add rejection message to challenge entries
ALTER TABLE public.challenge_entries ADD COLUMN IF NOT EXISTS rejection_message text DEFAULT NULL;


-- ===================== 20260427053100_eafcd790-b213-4ff7-b828-6ac109df70a7.sql =====================
-- Allow creators to delete their own challenges, and admins to delete any challenge
CREATE POLICY "Creators can delete own challenges"
ON public.challenges
FOR DELETE
TO authenticated
USING (auth.uid() = creator_id);

CREATE POLICY "Admins can delete any challenge"
ON public.challenges
FOR DELETE
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- Also allow cascading cleanup of related challenge_entries
CREATE POLICY "Creators can delete entries of own challenges"
ON public.challenge_entries
FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.challenges c
    WHERE c.id = challenge_entries.challenge_id
      AND c.creator_id = auth.uid()
  )
);

CREATE POLICY "Admins can delete any challenge entry"
ON public.challenge_entries
FOR DELETE
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- ===================== 20260903000000_staff_can_delete_any_event.sql =====================
-- Repair the event schema when the original schema migration was only partially applied.
CREATE TABLE IF NOT EXISTS public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organizer_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  title text NOT NULL,
  description text,
  venue text,
  city text,
  date timestamptz NOT NULL,
  end_date timestamptz,
  banner_url text,
  category text DEFAULT 'concert',
  status text DEFAULT 'draft',
  capacity integer DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ticket_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid REFERENCES public.events(id) ON DELETE CASCADE NOT NULL,
  name text NOT NULL,
  description text,
  price numeric NOT NULL DEFAULT 0,
  quantity integer NOT NULL DEFAULT 0,
  sold integer DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  event_id uuid REFERENCES public.events(id) ON DELETE CASCADE NOT NULL,
  ticket_type_id uuid REFERENCES public.ticket_types(id) ON DELETE CASCADE NOT NULL,
  quantity integer NOT NULL DEFAULT 1,
  total_amount numeric NOT NULL DEFAULT 0,
  status text DEFAULT 'pending',
  payment_method text,
  payment_reference text,
  qr_code text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typnamespace = 'public'::regnamespace AND typname = 'app_role') THEN
    CREATE TYPE public.app_role AS ENUM ('admin', 'moderator', 'user');
  END IF;
END
$$;

ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'moderator';

CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role public.app_role NOT NULL DEFAULT 'user',
  UNIQUE (user_id, role)
);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  )
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'events' AND policyname = 'Staff can view any event') THEN
    CREATE POLICY "Staff can view any event" ON public.events FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role::text IN ('admin', 'moderator')));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'events' AND policyname = 'Staff can delete any event') THEN
    CREATE POLICY "Staff can delete any event" ON public.events FOR DELETE TO authenticated
    USING (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role::text IN ('admin', 'moderator')));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'ticket_types' AND policyname = 'Staff can delete event ticket types') THEN
    CREATE POLICY "Staff can delete event ticket types" ON public.ticket_types FOR DELETE TO authenticated
    USING (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role::text IN ('admin', 'moderator')));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orders' AND policyname = 'Staff can delete event orders') THEN
    CREATE POLICY "Staff can delete event orders" ON public.orders FOR DELETE TO authenticated
    USING (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role::text IN ('admin', 'moderator')));
  END IF;
END
$$;

-- ===================== 20261227000000_secure_ticketing.sql =====================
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


-- ===================== 20261227100000_protect_profile_fields.sql =====================
-- Users can edit their own profile, but must not be able to change their own
-- account type, entertainer-fee flag or suspension status. Only admins (or the
-- server, e.g. the admin-actions / paystack edge functions) may change those.
-- Changes from anyone else are quietly reverted so normal "save profile" forms
-- keep working.

CREATE OR REPLACE FUNCTION public.protect_profile_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- auth.uid() is NULL for the service role / SQL editor: allow.
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN
    NEW.account_type    := OLD.account_type;
    NEW.artist_fee_paid := OLD.artist_fee_paid;
    NEW.status          := OLD.status;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profile_fields ON public.profiles;
CREATE TRIGGER protect_profile_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_fields();

-- Let admins update any profile (account type changes from the admin panel).
DROP POLICY IF EXISTS "Admins can update all profiles" ON public.profiles;
CREATE POLICY "Admins can update all profiles" ON public.profiles
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));


-- ===================== 20261227200000_match_live_schema.sql =====================
-- Bring the schema in line with the old live database. Lovable added these
-- columns there without a migration file, and the app uses them.
ALTER TABLE public.profiles          ADD COLUMN IF NOT EXISTS gallery_images text[] DEFAULT '{}';
ALTER TABLE public.profiles          ADD COLUMN IF NOT EXISTS artist_fee numeric;
ALTER TABLE public.challenges        ADD COLUMN IF NOT EXISTS entry_fee numeric DEFAULT 0;
ALTER TABLE public.challenge_entries ADD COLUMN IF NOT EXISTS notified boolean DEFAULT false;

-- The live database never enforced unique usernames (several users share one,
-- and blank usernames are common), so don't enforce it here either.
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_username_key;

-- Make the API notice the new columns straight away.
NOTIFY pgrst, 'reload schema';
