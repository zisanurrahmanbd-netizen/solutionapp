-- ═══════════════════════════════════════════════════════════════════════
-- RecoveryCORE — Server-side admin lock for the users table
-- Run this AFTER supabase_companies_owner_lock.sql and
-- supabase_subscription_lock.sql in:
--   Supabase Dashboard → SQL Editor → New Query
--
-- What this does:
-- 1. Blocks direct browser INSERT, UPDATE and DELETE on public.users.
--    Browsers can still READ users (needed for login and team lists).
-- 2. Adds key-checked database functions for adding, changing and deleting
--    users. Every call must include the private owner write key stored in
--    public.owner_access. Non-admin users cannot call them successfully.
-- 3. Adds a small presence function so the app can still update online
--    status and last location without full write access to users.
--
-- The same owner write key used on Companies & Plans is used here.
-- Set it once in Supabase with:
--   SELECT public.set_owner_write_key('PUT-A-LONG-RANDOM-PRIVATE-KEY-HERE');
-- Then enter the same key in the app under Companies & Plans.
-- ═══════════════════════════════════════════════════════════════════════

BEGIN;

-- 1. Make public.users read-only for browser roles.
DROP POLICY IF EXISTS "Allow all access on users" ON public.users;
DROP POLICY IF EXISTS "Allow user reads" ON public.users;

CREATE POLICY "Allow user reads" ON public.users
  FOR SELECT TO anon, authenticated
  USING (true);

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.users FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.users TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.users TO service_role;

-- 2. Admin-only create/update. Needs the owner write key.
--    p_user is a JSON object using users table column names.
--    Missing keys keep their existing value on update.
CREATE OR REPLACE FUNCTION public.owner_save_user(
  p_key TEXT,
  p_user JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id BIGINT;
  v_existing public.users%ROWTYPE;
  v_found BOOLEAN := false;
  v_name TEXT;
  v_email TEXT;
  v_phone TEXT;
  v_employee_id TEXT;
  v_role TEXT;
  v_status TEXT;
  v_password TEXT;
  v_manager_id BIGINT;
  v_manager_name TEXT;
  v_company_id BIGINT;
  v_company_role TEXT;
  v_row public.users%ROWTYPE;
  v_admin_email CONSTANT TEXT := 'zisanurrahmanbd@gmail.com';
BEGIN
  IF NOT public.owner_key_matches(p_key) THEN
    RAISE EXCEPTION 'Invalid owner write key. Only the software admin can change users.';
  END IF;

  IF NOT public.workspace_active() THEN
    RAISE EXCEPTION 'The workspace plan is expired. Renew the workspace plan first.';
  END IF;

  IF p_user IS NULL OR jsonb_typeof(p_user) <> 'object' THEN
    RAISE EXCEPTION 'User data is required.';
  END IF;

  BEGIN
    v_id := (p_user->>'id')::bigint;
  EXCEPTION WHEN others THEN
    RAISE EXCEPTION 'A valid user id is required.';
  END;
  IF v_id IS NULL OR v_id <= 0 THEN
    RAISE EXCEPTION 'A valid user id is required.';
  END IF;

  SELECT * INTO v_existing FROM public.users WHERE id = v_id;
  v_found := FOUND;

  IF v_found THEN
    v_name := CASE WHEN p_user ? 'name' THEN nullif(trim(coalesce(p_user->>'name', '')), '') ELSE v_existing.name END;
    v_email := CASE WHEN p_user ? 'email' THEN lower(nullif(trim(coalesce(p_user->>'email', '')), '')) ELSE v_existing.email END;
    v_phone := CASE WHEN p_user ? 'phone' THEN coalesce(p_user->>'phone', '') ELSE coalesce(v_existing.phone, '') END;
    v_employee_id := CASE WHEN p_user ? 'employee_id' THEN coalesce(p_user->>'employee_id', '') ELSE coalesce(v_existing.employee_id, '') END;
    v_role := CASE WHEN p_user ? 'role' THEN coalesce(nullif(p_user->>'role', ''), 'agent') ELSE v_existing.role END;
    v_status := CASE WHEN p_user ? 'status' THEN lower(coalesce(nullif(p_user->>'status', ''), 'active')) ELSE v_existing.status END;
    v_password := CASE
      WHEN p_user ? 'password' AND nullif(trim(coalesce(p_user->>'password', '')), '') IS NOT NULL
        THEN trim(p_user->>'password')
      ELSE coalesce(v_existing.password, '')
    END;
    v_manager_id := CASE WHEN p_user ? 'manager_id' THEN nullif(p_user->>'manager_id', '')::bigint ELSE v_existing.manager_id END;
    v_manager_name := CASE WHEN p_user ? 'manager_name' THEN nullif(p_user->>'manager_name', '') ELSE v_existing.manager_name END;
    v_company_id := CASE WHEN p_user ? 'company_id' THEN nullif(p_user->>'company_id', '')::bigint ELSE v_existing.company_id END;
    v_company_role := CASE WHEN p_user ? 'company_role' THEN nullif(p_user->>'company_role', '') ELSE v_existing.company_role END;
  ELSE
    v_name := nullif(trim(coalesce(p_user->>'name', '')), '');
    v_email := lower(nullif(trim(coalesce(p_user->>'email', '')), ''));
    v_phone := coalesce(p_user->>'phone', '');
    v_employee_id := coalesce(p_user->>'employee_id', '');
    v_role := coalesce(nullif(p_user->>'role', ''), 'agent');
    v_status := lower(coalesce(nullif(p_user->>'status', ''), 'active'));
    v_password := coalesce(nullif(trim(coalesce(p_user->>'password', '')), ''), '@Pass2026');
    v_manager_id := nullif(p_user->>'manager_id', '')::bigint;
    v_manager_name := nullif(p_user->>'manager_name', '');
    v_company_id := coalesce(nullif(p_user->>'company_id', '')::bigint, 1);
    v_company_role := nullif(p_user->>'company_role', '');
  END IF;

  IF v_name IS NULL THEN
    RAISE EXCEPTION 'User name is required.';
  END IF;

  IF v_email IS NULL OR v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN
    RAISE EXCEPTION 'A valid email address is required.';
  END IF;

  IF v_role NOT IN ('admin', 'manager', 'agent') THEN
    RAISE EXCEPTION 'Unsupported role: %', v_role;
  END IF;

  IF v_status NOT IN ('active', 'inactive') THEN
    RAISE EXCEPTION 'Unsupported user status: %', v_status;
  END IF;

  IF v_company_role IS NOT NULL AND v_company_role NOT IN ('owner', 'manager', 'agent') THEN
    RAISE EXCEPTION 'Unsupported company role: %', v_company_role;
  END IF;

  IF v_company_id IS NOT NULL THEN
    IF v_company_id <= 0 THEN
      RAISE EXCEPTION 'A valid company id is required.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.companies WHERE id = v_company_id) THEN
      RAISE EXCEPTION 'Company not found.';
    END IF;
  END IF;

  -- There is only one admin account. Never let it be demoted, deactivated
  -- or moved to another email address.
  IF v_found AND lower(coalesce(v_existing.email, '')) = v_admin_email THEN
    v_email := v_existing.email;
    v_role := 'admin';
    v_status := 'active';
    v_company_role := 'owner';
  ELSIF v_email = v_admin_email THEN
    v_role := 'admin';
    v_status := 'active';
    v_company_role := 'owner';
  END IF;

  IF v_role = 'admin' AND v_email <> v_admin_email THEN
    RAISE EXCEPTION 'Only the software admin can have the admin role.';
  END IF;

  IF v_found THEN
    UPDATE public.users SET
      name = v_name,
      email = v_email,
      phone = v_phone,
      employee_id = v_employee_id,
      role = v_role,
      status = v_status,
      password = v_password,
      manager_id = v_manager_id,
      manager_name = v_manager_name,
      company_id = v_company_id,
      company_role = v_company_role,
      updated_at = now()
    WHERE id = v_id
    RETURNING * INTO v_row;
  ELSE
    INSERT INTO public.users (
      id, name, email, phone, employee_id, role, status, password,
      manager_id, manager_name, company_id, company_role, created_at, updated_at
    )
    VALUES (
      v_id, v_name, v_email, v_phone, v_employee_id, v_role, v_status, v_password,
      v_manager_id, v_manager_name, v_company_id, v_company_role, now(), now()
    )
    RETURNING * INTO v_row;
  END IF;

  RETURN jsonb_build_object(
    'id', v_row.id,
    'name', v_row.name,
    'email', v_row.email,
    'phone', v_row.phone,
    'employee_id', v_row.employee_id,
    'role', v_row.role,
    'status', v_row.status,
    'manager_id', v_row.manager_id,
    'manager_name', v_row.manager_name,
    'company_id', v_row.company_id,
    'company_role', v_row.company_role
  );
END;
$$;

REVOKE ALL ON FUNCTION public.owner_save_user(TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.owner_save_user(TEXT, JSONB) TO anon, authenticated;

-- 3. Admin-only delete. Needs the owner write key.
CREATE OR REPLACE FUNCTION public.owner_delete_user(
  p_key TEXT,
  p_user_id BIGINT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_email TEXT;
  v_admin_email CONSTANT TEXT := 'zisanurrahmanbd@gmail.com';
BEGIN
  IF NOT public.owner_key_matches(p_key) THEN
    RAISE EXCEPTION 'Invalid owner write key. Only the software admin can change users.';
  END IF;

  IF NOT public.workspace_active() THEN
    RAISE EXCEPTION 'The workspace plan is expired. Renew the workspace plan first.';
  END IF;

  IF p_user_id IS NULL OR p_user_id <= 0 THEN
    RAISE EXCEPTION 'A valid user id is required.';
  END IF;

  SELECT lower(coalesce(email, '')) INTO v_email FROM public.users WHERE id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found.';
  END IF;

  IF p_user_id = 1 OR v_email = v_admin_email THEN
    RAISE EXCEPTION 'The software admin account cannot be deleted.';
  END IF;

  DELETE FROM public.users WHERE id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.owner_delete_user(TEXT, BIGINT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.owner_delete_user(TEXT, BIGINT) TO anon, authenticated;

-- 4. Narrow presence update for online status and live location.
--    This cannot change names, emails, roles, passwords or company fields.
CREATE OR REPLACE FUNCTION public.app_update_user_presence(
  p_user_id BIGINT,
  p_latitude DOUBLE PRECISION DEFAULT NULL,
  p_longitude DOUBLE PRECISION DEFAULT NULL,
  p_is_online BOOLEAN DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.workspace_active() THEN
    RETURN;
  END IF;

  IF p_user_id IS NULL OR p_user_id <= 0 THEN
    RETURN;
  END IF;

  UPDATE public.users SET
    last_latitude = coalesce(p_latitude, last_latitude),
    last_longitude = coalesce(p_longitude, last_longitude),
    last_ping_at = CASE
      WHEN p_latitude IS NOT NULL AND p_longitude IS NOT NULL THEN now()
      ELSE last_ping_at
    END,
    is_online = coalesce(p_is_online, is_online)
  WHERE id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.app_update_user_presence(BIGINT, DOUBLE PRECISION, DOUBLE PRECISION, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.app_update_user_presence(BIGINT, DOUBLE PRECISION, DOUBLE PRECISION, BOOLEAN) TO anon, authenticated;

COMMIT;
