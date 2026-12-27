-- iticket update, 27 Dec 2026. Paste into Supabase > SQL Editor and Run. Safe to run more than once.

-- Challenge entries had no UPDATE policy, so creators could not shortlist,
-- approve, reject or pick a winner, and the "you won" popup could never be
-- marked as seen. Safe to run more than once.

ALTER TABLE public.challenge_entries ADD COLUMN IF NOT EXISTS notified boolean DEFAULT false;
ALTER TABLE public.challenge_entries ADD COLUMN IF NOT EXISTS rejection_message text;

-- Challenge creators (and admins) can update entries on their own challenges.
DROP POLICY IF EXISTS "Creators can update entries of own challenges" ON public.challenge_entries;
CREATE POLICY "Creators can update entries of own challenges"
ON public.challenge_entries
FOR UPDATE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.challenges c WHERE c.id = challenge_entries.challenge_id AND c.creator_id = auth.uid())
  OR public.has_role(auth.uid(), 'admin'::app_role)
)
WITH CHECK (
  EXISTS (SELECT 1 FROM public.challenges c WHERE c.id = challenge_entries.challenge_id AND c.creator_id = auth.uid())
  OR public.has_role(auth.uid(), 'admin'::app_role)
);

-- Entrants may only flip their own "notified" flag, nothing else.
CREATE OR REPLACE FUNCTION public.mark_entry_notified(p_entry_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.challenge_entries
     SET notified = true
   WHERE id = p_entry_id
     AND user_id = auth.uid();
$$;

REVOKE ALL ON FUNCTION public.mark_entry_notified(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.mark_entry_notified(uuid) TO authenticated;

-- A new winner/rejection should pop up again for the entrant.
CREATE OR REPLACE FUNCTION public.reset_entry_notified()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.notified := false;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS reset_entry_notified ON public.challenge_entries;
CREATE TRIGGER reset_entry_notified
  BEFORE UPDATE ON public.challenge_entries
  FOR EACH ROW EXECUTE FUNCTION public.reset_entry_notified();

NOTIFY pgrst, 'reload schema';

-- Sign-up collects bio, category, price, services, socials and videos, but the
-- profile was only filled from name/username/phone/location. When email
-- confirmation is on there is no session yet, so the app can't save the rest
-- itself. Copy them from the sign-up metadata here instead. Safe to re-run.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  m jsonb := COALESCE(NEW.raw_user_meta_data, '{}'::jsonb);
  acct text := CASE WHEN m->>'account_type' IN ('personal', 'artist', 'organizer') THEN m->>'account_type' ELSE 'personal' END;
BEGIN
  INSERT INTO public.profiles (
    id, full_name, username, stage_name, email, account_type, phone, city, country,
    bio, artist_category, booking_price, services, social_links, video_urls
  )
  VALUES (
    NEW.id,
    COALESCE(m->>'full_name', ''),
    COALESCE(m->>'username', ''),
    COALESCE(m->>'stage_name', ''),
    NEW.email,
    acct,
    NULLIF(m->>'phone', ''),
    NULLIF(m->>'city', ''),
    NULLIF(m->>'country', ''),
    NULLIF(left(m->>'bio', 600), ''),
    NULLIF(m->>'artist_category', ''),
    NULLIF(regexp_replace(COALESCE(m->>'booking_price', ''), '[^0-9]', '', 'g'), ''),
    CASE WHEN jsonb_typeof(m->'services') = 'array'
      THEN ARRAY(SELECT jsonb_array_elements_text(m->'services')) ELSE NULL END,
    CASE WHEN jsonb_typeof(m->'social_links') = 'object' THEN m->'social_links' ELSE '{}'::jsonb END,
    CASE WHEN jsonb_typeof(m->'video_urls') = 'array'
      THEN ARRAY(SELECT jsonb_array_elements_text(m->'video_urls')) ELSE NULL END
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$function$;
