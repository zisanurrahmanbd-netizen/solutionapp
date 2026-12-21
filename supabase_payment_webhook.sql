-- ═══════════════════════════════════════════════════════════════════════
-- RecoveryCORE — Verified payment webhook → one-time activation code
-- Run this AFTER supabase_subscription_lock.sql in:
--   Supabase Dashboard → SQL Editor → New Query
--
-- What this does:
-- 1. Stores verified payment events so the same payment cannot issue two codes.
-- 2. Adds process_verified_payment(), a service-role-only function that checks
--    the paid plan, amount, and currency before issuing the activation code.
-- 3. Keeps the raw activation code in a protected table so retries can return
--    the same code. Browsers cannot read this table.
--
-- Only the Edge Function (service_role) can call process_verified_payment().
-- The Edge Function verifies the webhook HMAC signature before calling it.
-- ═══════════════════════════════════════════════════════════════════════

BEGIN;

-- 1. Verified payment events (one row per payment / webhook event).
CREATE TABLE IF NOT EXISTS public.payment_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id TEXT NOT NULL UNIQUE,
  payment_reference TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL CHECK (event_type = 'payment.paid'),
  plan_id TEXT NOT NULL CHECK (plan_id = 'pro'),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL CHECK (currency = 'BDT'),
  agency_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  duration_days INTEGER NOT NULL CONSTRAINT payment_webhook_duration_days_check CHECK (duration_days > 0),
  status TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'issued', 'failed')),
  activation_code TEXT,
  code_valid_until TIMESTAMPTZ,
  error_message TEXT,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at TIMESTAMPTZ
);

ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.payment_webhook_events FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_webhook_events TO service_role;

CREATE INDEX IF NOT EXISTS idx_payment_webhook_events_payment_ref
  ON public.payment_webhook_events(payment_reference);

-- 2. Trusted processor. Only service_role can run this.
CREATE OR REPLACE FUNCTION public.process_verified_payment(
  p_event_id TEXT,
  p_event_type TEXT,
  p_payment_reference TEXT,
  p_plan_id TEXT,
  p_amount NUMERIC,
  p_currency TEXT,
  p_agency_name TEXT,
  p_contact_email TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_event public.payment_webhook_events%ROWTYPE;
  v_issued JSONB;
  v_clean_event TEXT := nullif(trim(coalesce(p_event_id, '')), '');
  v_clean_payment TEXT := nullif(trim(coalesce(p_payment_reference, '')), '');
  v_clean_agency TEXT := nullif(trim(coalesce(p_agency_name, '')), '');
  v_clean_email TEXT := nullif(lower(trim(coalesce(p_contact_email, ''))), '');
  v_duration INTEGER;
BEGIN
  IF v_clean_event IS NULL THEN
    RAISE EXCEPTION 'Missing event id.';
  END IF;

  IF v_clean_payment IS NULL THEN
    RAISE EXCEPTION 'Missing payment reference.';
  END IF;

  IF p_event_type IS DISTINCT FROM 'payment.paid' THEN
    RAISE EXCEPTION 'Unsupported payment event.';
  END IF;

  IF p_plan_id IS DISTINCT FROM 'pro' THEN
    RAISE EXCEPTION 'Only the Pro plan can be activated by a payment webhook.';
  END IF;

  IF p_currency IS DISTINCT FROM 'BDT' THEN
    RAISE EXCEPTION 'Payment currency must be BDT.';
  END IF;

  IF p_amount IS DISTINCT FROM 4999 THEN
    RAISE EXCEPTION 'Payment amount must match the Pro plan price (BDT 4,999).';
  END IF;

  IF v_clean_agency IS NULL THEN
    RAISE EXCEPTION 'Agency name is required.';
  END IF;

  IF v_clean_email IS NULL OR v_clean_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
    RAISE EXCEPTION 'A valid buyer email is required.';
  END IF;

  -- Repeated delivery of the same event: return the same code.
  SELECT * INTO v_event
  FROM public.payment_webhook_events
  WHERE event_id = v_clean_event;

  IF FOUND THEN
    IF v_event.status = 'issued' AND v_event.activation_code IS NOT NULL THEN
      RETURN jsonb_build_object(
        'code', v_event.activation_code,
        'planId', v_event.plan_id,
        'durationDays', v_event.duration_days,
        'validUntil', v_event.code_valid_until,
        'duplicate', true,
        'paymentReference', v_event.payment_reference
      );
    END IF;
    RAISE EXCEPTION 'This webhook event was already received.';
  END IF;

  -- Same payment sent again with a new event id: return the first code.
  SELECT * INTO v_event
  FROM public.payment_webhook_events
  WHERE payment_reference = v_clean_payment;

  IF FOUND THEN
    IF v_event.status = 'issued' AND v_event.activation_code IS NOT NULL THEN
      RETURN jsonb_build_object(
        'code', v_event.activation_code,
        'planId', v_event.plan_id,
        'durationDays', v_event.duration_days,
        'validUntil', v_event.code_valid_until,
        'duplicate', true,
        'paymentReference', v_event.payment_reference
      );
    END IF;
    RAISE EXCEPTION 'This payment reference was already received.';
  END IF;

  INSERT INTO public.payment_webhook_events (
    event_id, payment_reference, event_type, plan_id, amount, currency,
    agency_name, contact_email, duration_days
  )
  VALUES (
    v_clean_event, v_clean_payment, p_event_type, p_plan_id, p_amount, p_currency,
    v_clean_agency, v_clean_email, 30
  );

  v_issued := public.issue_plan_activation_code(
    p_plan_id,
    v_clean_agency,
    v_clean_email,
    v_clean_payment
  );

  v_duration := (v_issued->>'durationDays')::int;

  UPDATE public.payment_webhook_events
  SET status = 'issued',
      activation_code = v_issued->>'code',
      code_valid_until = (v_issued->>'validUntil')::timestamptz,
      duration_days = v_duration,
      processed_at = now()
  WHERE event_id = v_clean_event;

  RETURN jsonb_build_object(
    'code', v_issued->>'code',
    'planId', p_plan_id,
    'durationDays', v_duration,
    'validUntil', v_issued->>'validUntil',
    'duplicate', false,
    'paymentReference', v_clean_payment
  );

EXCEPTION
  WHEN unique_violation THEN
    -- Two deliveries arrived at the same time. Return the code if the other
    -- delivery already issued it.
    SELECT * INTO v_event
    FROM public.payment_webhook_events
    WHERE event_id = v_clean_event OR payment_reference = v_clean_payment
    ORDER BY received_at ASC
    LIMIT 1;

    IF FOUND AND v_event.status = 'issued' AND v_event.activation_code IS NOT NULL THEN
      RETURN jsonb_build_object(
        'code', v_event.activation_code,
        'planId', v_event.plan_id,
        'durationDays', v_event.duration_days,
        'validUntil', v_event.code_valid_until,
        'duplicate', true,
        'paymentReference', v_event.payment_reference
      );
    END IF;

    RAISE;
END;
$$;

REVOKE ALL ON FUNCTION public.process_verified_payment(
  TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.process_verified_payment(
  TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT
) TO service_role;

COMMIT;
