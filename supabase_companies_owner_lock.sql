-- ═══════════════════════════════════════════════════════════════════════
-- RecoveryCORE — Owner-only writes on the companies table
-- Run this AFTER supabase_companies.sql in:
--   Supabase Dashboard → SQL Editor → New Query
--
-- What this does:
-- 1. Removes browser write access to the `companies` table.
--    Browsers can still READ companies (needed to show plans and locks).
--    No browser can INSERT, UPDATE or DELETE directly, even with the
--    public key.
-- 2. Adds an owner write key. Only the holder of this key can change
--    companies, through two safe database functions.
-- 3. The key is stored as a SHA-256 hash. Nobody can read the key itself.
--
-- After you run this file, set your own key (run ONCE, keep it private):
--
--   SELECT public.set_owner_write_key('PUT-A-LONG-RANDOM-PRIVATE-KEY-HERE');
--
-- Use at least 24 characters. Then open the app as the owner, go to
-- Companies & Plans, and enter the same key in the "Owner write key" box.
-- ═══════════════════════════════════════════════════════════════════════

BEGIN;

-- 1. Owner write key (hash only, one row). No browser access.
CREATE TABLE IF NOT EXISTS public.owner_access (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  key_hash TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.owner_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.owner_access FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.owner_access TO service_role;

-- 2. Set or change the owner write key. Only the SQL editor / service_role
--    can run this. Browsers cannot call it.
CREATE OR REPLACE FUNCTION public.set_owner_write_key(p_key TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_clean TEXT := trim(coalesce(p_key, ''));
BEGIN
  IF length(v_clean) < 24 THEN
    RAISE EXCEPTION 'The owner write key must be at least 24 characters long.';
  END IF;

  INSERT INTO public.owner_access (id, key_hash, updated_at)
  VALUES (1, encode(sha256(convert_to(v_clean, 'UTF8')), 'hex'), now())
  ON CONFLICT (id) DO UPDATE SET
    key_hash = EXCLUDED.key_hash,
    updated_at = now();
END;
$$;

REVOKE ALL ON FUNCTION public.set_owner_write_key(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_owner_write_key(TEXT) TO service_role;

-- 3. Internal key check. Returns true only for the correct key.
CREATE OR REPLACE FUNCTION public.owner_key_matches(p_key TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_hash TEXT;
  v_clean TEXT := trim(coalesce(p_key, ''));
BEGIN
  IF v_clean = '' THEN
    RETURN false;
  END IF;

  SELECT key_hash INTO v_hash FROM public.owner_access WHERE id = 1;

  -- No key set yet: fail closed. Nobody can write.
  IF v_hash IS NULL THEN
    RETURN false;
  END IF;

  RETURN v_hash = encode(sha256(convert_to(v_clean, 'UTF8')), 'hex');
END;
$$;

REVOKE ALL ON FUNCTION public.owner_key_matches(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.owner_key_matches(TEXT) TO service_role;

-- 4. Companies table: read-only for browsers.
DROP POLICY IF EXISTS "Allow company access" ON public.companies;
DROP POLICY IF EXISTS "Allow company reads" ON public.companies;
CREATE POLICY "Allow company reads" ON public.companies
  FOR SELECT TO anon, authenticated
  USING (true);

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.companies FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.companies TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.companies TO service_role;

-- 5. Owner-only save (add or edit a company). Browsers get EXECUTE, but the
--    function refuses any call without the correct owner write key.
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
  p_notes TEXT DEFAULT NULL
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
    RAISE EXCEPTION 'Unsupported plan: %', p_plan_id;
  END IF;

  IF v_status NOT IN ('active', 'inactive') THEN
    RAISE EXCEPTION 'Unsupported company status: %', v_status;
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

  INSERT INTO public.companies (
    id, name, code, plan_id, started_at, expires_at,
    contact_email, phone, status, notes, created_at, updated_at
  )
  VALUES (
    p_id, v_name, coalesce(v_code, 'COMP'), p_plan_id, v_started, v_expires,
    nullif(lower(trim(coalesce(p_contact_email, ''))), ''),
    nullif(trim(coalesce(p_phone, '')), ''),
    v_status,
    nullif(trim(coalesce(p_notes, '')), ''),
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
    'createdAt', v_row.created_at,
    'updatedAt', v_row.updated_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.owner_save_company(
  TEXT, BIGINT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.owner_save_company(
  TEXT, BIGINT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
) TO anon, authenticated;

-- 6. Owner-only delete. The default company UCCL (id = 1) cannot be deleted.
CREATE OR REPLACE FUNCTION public.owner_delete_company(
  p_key TEXT,
  p_company_id BIGINT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id BIGINT := p_company_id;
BEGIN
  IF NOT public.owner_key_matches(p_key) THEN
    RAISE EXCEPTION 'Invalid owner write key. Only the software owner can change companies.';
  END IF;

  IF NOT public.workspace_active() THEN
    RAISE EXCEPTION 'The workspace plan is expired. Renew the workspace plan first.';
  END IF;

  IF v_id IS NULL THEN
    RAISE EXCEPTION 'A valid company id is required.';
  END IF;

  IF v_id = 1 THEN
    RAISE EXCEPTION 'The default company UCCL cannot be deleted.';
  END IF;

  IF (SELECT count(*) FROM public.companies) <= 1 THEN
    RAISE EXCEPTION 'At least one company is required.';
  END IF;

  DELETE FROM public.companies WHERE id = v_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Company not found.';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.owner_delete_company(TEXT, BIGINT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.owner_delete_company(TEXT, BIGINT) TO anon, authenticated;

COMMIT;
