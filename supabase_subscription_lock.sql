-- ═══════════════════════════════════════════════════════════════════════
-- RecoveryCORE — Secure workspace plan, activation codes, and expiry lock
-- Run this once in: Supabase Dashboard → SQL Editor → New Query
--
-- What this does:
-- 1. Stores the workspace plan in a protected table. Browsers cannot write it.
-- 2. Adds one-time activation codes. Only a trusted server or the SQL editor
--    (service_role) can issue a code after a payment is verified.
-- 3. Adds a Supabase rule (RLS) that blocks app data when the plan is expired,
--    using database time instead of the browser clock.
-- 4. Blocks the old browser-written subscription key in file_templates.
--
-- After you verify a payment, issue a code from the SQL editor:
--   SELECT public.issue_plan_activation_code(
--     'pro', 'Agency Name', 'billing@agency.com', 'payment-reference-123'
--   );
-- Give the returned code to the buyer. The buyer enters it on the website.
-- ═══════════════════════════════════════════════════════════════════════

BEGIN;

-- 1. Protected subscription table (one row, id = 1)
CREATE TABLE IF NOT EXISTS public.workspace_subscription (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  plan_id TEXT NOT NULL CHECK (plan_id IN ('starter', 'pro', 'premium')),
  plan_name TEXT NOT NULL,
  price TEXT NOT NULL,
  billing_cycle TEXT NOT NULL DEFAULT 'Monthly',
  started_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  agency_name TEXT,
  contact_email TEXT,
  activated_by TEXT,
  payment_reference TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.workspace_subscription ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.workspace_subscription FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_subscription TO service_role;

-- 2. One-time activation codes (only trusted server / SQL editor can issue)
CREATE TABLE IF NOT EXISTS public.plan_activation_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code_hash TEXT NOT NULL UNIQUE,
  plan_id TEXT NOT NULL CHECK (plan_id IN ('starter', 'pro')),
  duration_days INTEGER NOT NULL CHECK (duration_days > 0),
  agency_name TEXT,
  contact_email TEXT,
  payment_reference TEXT,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  code_expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '72 hours'),
  used_at TIMESTAMPTZ,
  used_by_email TEXT
);

ALTER TABLE public.plan_activation_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.plan_activation_codes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.plan_activation_codes TO service_role;

-- 3. Server-side active check. Uses database time, not browser time.
CREATE OR REPLACE FUNCTION public.workspace_active()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_subscription
    WHERE id = 1 AND expires_at > now()
  );
$$;

REVOKE ALL ON FUNCTION public.workspace_active() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.workspace_active() TO anon, authenticated, service_role;

-- 4. Read the current plan with server-computed active flag and server time.
--    This stays readable after expiry so the site can show the renew screen.
CREATE OR REPLACE FUNCTION public.get_workspace_subscription()
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'planId', s.plan_id,
    'planName', s.plan_name,
    'price', s.price,
    'billingCycle', s.billing_cycle,
    'startedAt', s.started_at,
    'expiresAt', s.expires_at,
    'agencyName', s.agency_name,
    'updatedAt', s.updated_at,
    'active', (s.expires_at > now()),
    'serverNow', now()
  )
  FROM public.workspace_subscription s
  WHERE s.id = 1;
$$;

REVOKE ALL ON FUNCTION public.get_workspace_subscription() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_workspace_subscription() TO anon, authenticated, service_role;

-- 5. Activate or renew a plan only with a valid one-time activation code.
CREATE OR REPLACE FUNCTION public.activate_workspace_plan(
  p_code TEXT,
  p_plan_id TEXT,
  p_agency_name TEXT,
  p_contact_email TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_code public.plan_activation_codes%ROWTYPE;
  v_hash TEXT;
  v_plan_name TEXT;
  v_price TEXT;
  v_billing_cycle TEXT;
  v_start TIMESTAMPTZ := now();
  v_expires TIMESTAMPTZ;
  v_agency TEXT := NULLIF(trim(coalesce(p_agency_name, '')), '');
  v_email TEXT := NULLIF(lower(trim(coalesce(p_contact_email, ''))), '');
BEGIN
  IF coalesce(trim(p_code), '') = '' THEN
    RAISE EXCEPTION 'Enter the activation code you received after payment.';
  END IF;

  CASE p_plan_id
    WHEN 'starter' THEN
      v_plan_name := 'Starter';
      v_price := 'BDT 0';
      v_billing_cycle := '14-day trial';
    WHEN 'pro' THEN
      v_plan_name := 'Pro';
      v_price := 'BDT 4,999';
      v_billing_cycle := 'Monthly';
    ELSE
      RAISE EXCEPTION 'This plan cannot be activated with a code.';
  END CASE;

  IF v_agency IS NULL THEN
    RAISE EXCEPTION 'Agency name is required.';
  END IF;

  IF v_email IS NULL OR v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
    RAISE EXCEPTION 'A valid work email is required.';
  END IF;

  v_hash := encode(sha256(convert_to(trim(p_code), 'UTF8')), 'hex');

  SELECT * INTO v_code
  FROM public.plan_activation_codes
  WHERE code_hash = v_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid activation code.';
  END IF;

  IF v_code.used_at IS NOT NULL THEN
    RAISE EXCEPTION 'This activation code was already used.';
  END IF;

  IF v_code.code_expires_at IS NOT NULL AND v_code.code_expires_at <= now() THEN
    RAISE EXCEPTION 'This activation code has expired.';
  END IF;

  IF v_code.plan_id <> p_plan_id THEN
    RAISE EXCEPTION 'This activation code is for a different plan.';
  END IF;

  v_expires := v_start + make_interval(days => v_code.duration_days);

  UPDATE public.plan_activation_codes
  SET used_at = now(), used_by_email = v_email
  WHERE id = v_code.id;

  INSERT INTO public.workspace_subscription (
    id, plan_id, plan_name, price, billing_cycle, started_at, expires_at,
    agency_name, contact_email, activated_by, payment_reference, updated_at
  )
  VALUES (
    1, p_plan_id, v_plan_name, v_price, v_billing_cycle, v_start, v_expires,
    v_agency, v_email, v_email, v_code.payment_reference, now()
  )
  ON CONFLICT (id) DO UPDATE SET
    plan_id = EXCLUDED.plan_id,
    plan_name = EXCLUDED.plan_name,
    price = EXCLUDED.price,
    billing_cycle = EXCLUDED.billing_cycle,
    started_at = EXCLUDED.started_at,
    expires_at = EXCLUDED.expires_at,
    agency_name = EXCLUDED.agency_name,
    contact_email = EXCLUDED.contact_email,
    activated_by = EXCLUDED.activated_by,
    payment_reference = EXCLUDED.payment_reference,
    updated_at = now();

  RETURN public.get_workspace_subscription();
END;
$$;

REVOKE ALL ON FUNCTION public.activate_workspace_plan(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.activate_workspace_plan(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;

-- 6. Trusted code issuer. Only service_role / SQL editor can call this.
CREATE OR REPLACE FUNCTION public.issue_plan_activation_code(
  p_plan_id TEXT,
  p_agency_name TEXT DEFAULT NULL,
  p_contact_email TEXT DEFAULT NULL,
  p_payment_reference TEXT DEFAULT NULL,
  p_valid_hours INTEGER DEFAULT 72
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_duration INTEGER;
  v_hex TEXT;
  v_code TEXT;
  v_hash TEXT;
  v_expires_at TIMESTAMPTZ := now() + make_interval(hours => greatest(1, coalesce(p_valid_hours, 72)));
BEGIN
  CASE p_plan_id
    WHEN 'starter' THEN v_duration := 14;
    WHEN 'pro' THEN v_duration := 30;
    ELSE RAISE EXCEPTION 'Unsupported plan: %', p_plan_id;
  END CASE;

  v_hex := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  v_code := 'RC-' || upper(substr(v_hex, 1, 4)) || '-' || upper(substr(v_hex, 5, 4)) || '-' || upper(substr(v_hex, 9, 4)) || '-' || upper(substr(v_hex, 13, 4));
  v_hash := encode(sha256(convert_to(v_code, 'UTF8')), 'hex');

  INSERT INTO public.plan_activation_codes (
    code_hash, plan_id, duration_days, agency_name, contact_email,
    payment_reference, code_expires_at
  )
  VALUES (
    v_hash, p_plan_id, v_duration,
    nullif(trim(coalesce(p_agency_name, '')), ''),
    nullif(lower(trim(coalesce(p_contact_email, ''))), ''),
    nullif(trim(coalesce(p_payment_reference, '')), ''),
    v_expires_at
  );

  RETURN jsonb_build_object(
    'code', v_code,
    'planId', p_plan_id,
    'durationDays', v_duration,
    'validUntil', v_expires_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.issue_plan_activation_code(TEXT, TEXT, TEXT, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.issue_plan_activation_code(TEXT, TEXT, TEXT, TEXT, INTEGER) TO service_role;

-- 7. New workspaces start on the free Starter 14-day trial. No paid plan
--    is given automatically. Change or renew the plan only with an
--    activation code.
INSERT INTO public.workspace_subscription (
  id, plan_id, plan_name, price, billing_cycle, started_at, expires_at,
  agency_name, updated_at
)
VALUES (
  1, 'starter', 'Starter', 'BDT 0', '14-day trial',
  now(), now() + interval '14 days',
  'New workspace', now()
)
ON CONFLICT (id) DO NOTHING;

-- 8. Block the old browser-written subscription key in file_templates.
DELETE FROM public.file_templates WHERE template_key = 'workspace_subscription_v1';

DROP POLICY IF EXISTS "Protect workspace subscription row" ON public.file_templates;
CREATE POLICY "Protect workspace subscription row"
  ON public.file_templates
  AS RESTRICTIVE
  FOR ALL
  TO anon, authenticated
  USING (template_key <> 'workspace_subscription_v1')
  WITH CHECK (template_key <> 'workspace_subscription_v1');

-- 9. Block all app data when the plan is expired. RLS uses database time,
--    so editing browser storage or the device clock cannot bypass the lock.
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Require active plan on users" ON public.users;
CREATE POLICY "Require active plan on users" ON public.users
  AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (public.workspace_active())
  WITH CHECK (public.workspace_active());

ALTER TABLE public.cases ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Require active plan on cases" ON public.cases;
CREATE POLICY "Require active plan on cases" ON public.cases
  AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (public.workspace_active())
  WITH CHECK (public.workspace_active());

ALTER TABLE public.case_remarks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Require active plan on case_remarks" ON public.case_remarks;
CREATE POLICY "Require active plan on case_remarks" ON public.case_remarks
  AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (public.workspace_active())
  WITH CHECK (public.workspace_active());

ALTER TABLE public.check_ins ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Require active plan on check_ins" ON public.check_ins;
CREATE POLICY "Require active plan on check_ins" ON public.check_ins
  AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (public.workspace_active())
  WITH CHECK (public.workspace_active());

ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Require active plan on collections" ON public.collections;
CREATE POLICY "Require active plan on collections" ON public.collections
  AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (public.workspace_active())
  WITH CHECK (public.workspace_active());

ALTER TABLE public.bank_contacts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Require active plan on bank_contacts" ON public.bank_contacts;
CREATE POLICY "Require active plan on bank_contacts" ON public.bank_contacts
  AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (public.workspace_active())
  WITH CHECK (public.workspace_active());

ALTER TABLE public.file_templates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Require active plan on file_templates" ON public.file_templates;
CREATE POLICY "Require active plan on file_templates" ON public.file_templates
  AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (public.workspace_active())
  WITH CHECK (public.workspace_active());

ALTER TABLE public.hr_records ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Require active plan on hr_records" ON public.hr_records;
CREATE POLICY "Require active plan on hr_records" ON public.hr_records
  AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (public.workspace_active())
  WITH CHECK (public.workspace_active());

ALTER TABLE public.location_pings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Require active plan on location_pings" ON public.location_pings;
CREATE POLICY "Require active plan on location_pings" ON public.location_pings
  AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (public.workspace_active())
  WITH CHECK (public.workspace_active());

COMMIT;
