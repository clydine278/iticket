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
