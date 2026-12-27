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
