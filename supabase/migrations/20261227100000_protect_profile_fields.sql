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
