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
