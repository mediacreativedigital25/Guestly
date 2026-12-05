-- ============================================================
-- GUESTLY PRODUCTION RLS SECURITY HARDENING
-- Run in Supabase SQL Editor AFTER setting SUPABASE_SERVICE_ROLE_KEY
-- in your production server environment variables.
-- ============================================================

ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

-- Remove overly permissive settings policies
DROP POLICY IF EXISTS "Public Read Settings" ON public.settings;
DROP POLICY IF EXISTS "Superadmin Write Settings" ON public.settings;
DROP POLICY IF EXISTS "Allow All Settings" ON public.settings;

-- Block direct client access to server-only OTP reset records
CREATE POLICY "Settings Read Excluding Private OTP"
  ON public.settings
  FOR SELECT
  USING (id NOT LIKE 'doc:password_reset_otp:%');

CREATE POLICY "Settings Write Excluding Private OTP"
  ON public.settings
  FOR ALL
  USING (id NOT LIKE 'doc:password_reset_otp:%')
  WITH CHECK (id NOT LIKE 'doc:password_reset_otp:%');

-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
