-- ═══════════════════════════════════════════════════════════════════════
-- RecoveryCORE — Custom company packages + company roles (users)
-- Run this AFTER supabase_companies.sql and supabase_companies_owner_lock.sql
-- in: Supabase Dashboard → SQL Editor → New Query
--
-- What this does:
-- 1. Adds a "custom" package to companies. For a custom package you set
--    the price text, max users, max files and the allowed functions.
-- 2. Updates owner_save_company() so the owner can save custom packages.
--    Writes still need the owner write key.
-- 3. Links each user to one company and gives each user a company role:
--    owner (Company Owner), manager, or agent.
--    Existing users go to UCCL (company id 1) and keep their current level:
--    admin -> owner, manager -> manager, everything else -> agent.
--
-- Note: user-to-company separation is checked in the app. Supabase RLS
-- still blocks all company data when the workspace plan is expired.
-- ═══════════════════════════════════════════════════════════════════════

BEGIN;

-- 1. Custom package columns on companies
ALTER TABLE public.companies DROP CONSTRAINT IF EXISTS companies_plan_id_check;
ALTER TABLE public.companies
  ADD CONSTRAINT companies_plan_id_check
  CHECK (plan_id IN ('starter', 'pro', 'premium', 'custom'));

ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS custom_price TEXT;
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS custom_user_limit INTEGER;
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS custom_file_limit INTEGER;
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS custom_modules JSONB;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'companies_custom_user_limit_check') THEN
    ALTER TABLE public.companies
      ADD CONSTRAINT companies_custom_user_limit_check
      CHECK (custom_user_limit IS NULL OR custom_user_limit > 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'companies_custom_file_limit_check') THEN
    ALTER TABLE public.companies
      ADD CONSTRAINT companies_custom_file_limit_check
      CHECK (custom_file_limit IS NULL OR custom_file_limit > 0);
  END IF;
END
$$;

-- 2. Owner-only save with custom package support
DROP FUNCTION IF EXISTS public.owner_save_company(
  TEXT, BIGINT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
);

CREATE OR REPLACE FUNCTION public.owner_save_company(
  p_key TEXT,
  p_id BIGINT,
  p_name TEXT,
  p_code TEXT,
  p_plan_id TEXT,
  p_started_at TEXT,
  p_expires_at TEXT,
  p_contact_email TEXT DEFAULT NULL,
  p_phone TEXT DEFAULT NULL,
  p_status TEXT DEFAULT 'active',
  p_notes TEXT DEFAULT NULL,
  p_custom_price TEXT DEFAULT NULL,
  p_custom_user_limit INTEGER DEFAULT NULL,
  p_custom_file_limit INTEGER DEFAULT NULL,
  p_custom_modules JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_name TEXT := nullif(trim(coalesce(p_name, '')), '');
  v_code TEXT := upper(nullif(trim(coalesce(p_code, '')), ''));
  v_status TEXT := lower(coalesce(nullif(trim(coalesce(p_status, '')), ''), 'active'));
  v_started TIMESTAMPTZ;
  v_expires TIMESTAMPTZ;
  v_custom_price TEXT := NULL;
  v_custom_user_limit INTEGER := NULL;
  v_custom_file_limit INTEGER := NULL;
  v_custom_modules JSONB := '[]'::jsonb;
  v_row public.companies%ROWTYPE;
BEGIN
  IF NOT public.owner_key_matches(p_key) THEN
    RAISE EXCEPTION 'Invalid owner write key. Only the software owner can change companies.';
  END IF;

  IF NOT public.workspace_active() THEN
    RAISE EXCEPTION 'The workspace plan is expired. Renew the workspace plan first.';
  END IF;

  IF p_id IS NULL OR p_id <= 0 THEN
    RAISE EXCEPTION 'A valid company id is required.';
  END IF;

  IF v_name IS NULL THEN
    RAISE EXCEPTION 'Company name is required.';
  END IF;

  IF p_plan_id NOT IN ('starter', 'pro', 'premium', 'custom') THEN
    RAISE EXCEPTION 'Unsupported package: %', p_plan_id;
  END IF;

  IF v_status NOT IN ('active', 'inactive') THEN
    RAISE EXCEPTION 'Unsupported company status: %', v_status;
  END IF;

  IF p_custom_user_limit IS NOT NULL AND p_custom_user_limit <= 0 THEN
    RAISE EXCEPTION 'User limit must be more than 0.';
  END IF;

  IF p_custom_file_limit IS NOT NULL AND p_custom_file_limit <= 0 THEN
    RAISE EXCEPTION 'File limit must be more than 0.';
  END IF;

  BEGIN
    v_started := coalesce(nullif(trim(coalesce(p_started_at, '')), '')::timestamptz, now());
    v_expires := nullif(trim(coalesce(p_expires_at, '')), '')::timestamptz;
  EXCEPTION WHEN others THEN
    RAISE EXCEPTION 'Invalid start or expiry date.';
  END;

  IF v_expires IS NULL THEN
    RAISE EXCEPTION 'Plan expiry date and time is required.';
  END IF;

  -- Custom package details are kept only when the package is custom.
  IF p_plan_id = 'custom' THEN
    v_custom_price := nullif(trim(coalesce(p_custom_price, '')), '');
    v_custom_user_limit := p_custom_user_limit;
    v_custom_file_limit := p_custom_file_limit;

    IF p_custom_modules IS NOT NULL THEN
      IF jsonb_typeof(p_custom_modules) <> 'array' THEN
        RAISE EXCEPTION 'Functions must be a list.';
      END IF;
      SELECT coalesce(jsonb_agg(m), '[]'::jsonb) INTO v_custom_modules
      FROM (
        SELECT DISTINCT value AS m
        FROM jsonb_array_elements_text(p_custom_modules)
        WHERE value IN (
          'dashboard', 'powerbi', 'agent_profiles', 'cases', 'file_export',
          'bulk_messages', 'map', 'workhub', 'excel_upload', 'contacts',
          'reports_perf', 'reports_expiry', 'reports_legal', 'cash_collected',
          'team', 'device_logins'
        )
      ) allowed;
    END IF;
  END IF;

  INSERT INTO public.companies (
    id, name, code, plan_id, started_at, expires_at,
    contact_email, phone, status, notes,
    custom_price, custom_user_limit, custom_file_limit, custom_modules,
    created_at, updated_at
  )
  VALUES (
    p_id, v_name, coalesce(v_code, 'COMP'), p_plan_id, v_started, v_expires,
    nullif(lower(trim(coalesce(p_contact_email, ''))), ''),
    nullif(trim(coalesce(p_phone, '')), ''),
    v_status,
    nullif(trim(coalesce(p_notes, '')), ''),
    v_custom_price, v_custom_user_limit, v_custom_file_limit, v_custom_modules,
    now(), now()
  )
  ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    code = EXCLUDED.code,
    plan_id = EXCLUDED.plan_id,
    started_at = EXCLUDED.started_at,
    expires_at = EXCLUDED.expires_at,
    contact_email = EXCLUDED.contact_email,
    phone = EXCLUDED.phone,
    status = EXCLUDED.status,
    notes = EXCLUDED.notes,
    custom_price = EXCLUDED.custom_price,
    custom_user_limit = EXCLUDED.custom_user_limit,
    custom_file_limit = EXCLUDED.custom_file_limit,
    custom_modules = EXCLUDED.custom_modules,
    updated_at = now();

  SELECT * INTO v_row FROM public.companies WHERE id = p_id;

  RETURN jsonb_build_object(
    'id', v_row.id,
    'name', v_row.name,
    'code', v_row.code,
    'planId', v_row.plan_id,
    'startedAt', v_row.started_at,
    'expiresAt', v_row.expires_at,
    'contactEmail', v_row.contact_email,
    'phone', v_row.phone,
    'status', v_row.status,
    'notes', v_row.notes,
    'customPrice', v_row.custom_price,
    'customUserLimit', v_row.custom_user_limit,
    'customFileLimit', v_row.custom_file_limit,
    'customModules', coalesce(v_row.custom_modules, '[]'::jsonb),
    'createdAt', v_row.created_at,
    'updatedAt', v_row.updated_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.owner_save_company(
  TEXT, BIGINT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, JSONB
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.owner_save_company(
  TEXT, BIGINT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, JSONB
) TO anon, authenticated;

-- 3. Company + company role on users
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS company_id BIGINT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS company_role TEXT;

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_company_role_check;
ALTER TABLE public.users
  ADD CONSTRAINT users_company_role_check
  CHECK (company_role IS NULL OR company_role IN ('owner', 'manager', 'agent'));

-- Put existing users in UCCL (company 1) and set their company role.
UPDATE public.users
SET
  company_id = coalesce(company_id, 1),
  company_role = coalesce(
    company_role,
    CASE
      WHEN role = 'admin' THEN 'owner'
      WHEN role = 'manager' THEN 'manager'
      ELSE 'agent'
    END
  )
WHERE company_id IS NULL OR company_role IS NULL;

COMMIT;
