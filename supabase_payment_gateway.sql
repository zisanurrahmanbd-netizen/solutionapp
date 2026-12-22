-- ═══════════════════════════════════════════════════════════════════════
-- RecoveryCORE — SSLCommerz online checkout + one-time activation code
-- Run this AFTER supabase_subscription_lock.sql and
-- supabase_payment_webhook.sql in:
--   Supabase Dashboard → SQL Editor → New Query
--
-- What this does:
-- 1. Adds payment_plan_prices, the server-side price list. The browser never
--    sends the amount; the server reads it from this table.
-- 2. Adds payment_orders, one row per checkout. Browsers cannot read it.
-- 3. Adds create_payment_order() (service_role only), called by the
--    create-checkout Edge Function before it opens SSLCommerz.
-- 4. Adds fulfill_payment_order() (service_role only), called by the
--    payment-ipn and payment-return Edge Functions after SSLCommerz validates
--    the payment. It issues the one-time activation code and marks the order
--    paid. A retry returns the same code.
-- 5. Adds get_payment_order_status() (anon/authenticated). The buyer must give
--    the order id AND the email used at checkout. The activation code is
--    returned only after the order is paid.
-- ═══════════════════════════════════════════════════════════════════════

BEGIN;

-- 1. Paid plan prices. Update or add a row here when a paid plan price changes.
CREATE TABLE IF NOT EXISTS public.payment_plan_prices (
  plan_id TEXT PRIMARY KEY,
  plan_name TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'BDT' CHECK (currency = 'BDT'),
  duration_days INTEGER NOT NULL CHECK (duration_days > 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.payment_plan_prices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.payment_plan_prices FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_plan_prices TO service_role;

INSERT INTO public.payment_plan_prices (plan_id, plan_name, amount, currency, duration_days)
VALUES ('pro', 'Pro', 4999, 'BDT', 30)
ON CONFLICT (plan_id) DO NOTHING;

-- 2. One row per checkout order.
CREATE TABLE IF NOT EXISTS public.payment_orders (
  tran_id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL CHECK (plan_id IN ('pro', 'premium')),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL CHECK (currency = 'BDT'),
  duration_days INTEGER NOT NULL CHECK (duration_days > 0),
  agency_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'paid', 'failed', 'cancelled', 'expired')),
  val_id TEXT,
  bank_tran_id TEXT,
  card_type TEXT,
  activation_code TEXT,
  code_valid_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.payment_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.payment_orders FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_orders TO service_role;

CREATE INDEX IF NOT EXISTS idx_payment_orders_email
  ON public.payment_orders(lower(contact_email));

CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_orders_bank_tran
  ON public.payment_orders(bank_tran_id)
  WHERE bank_tran_id IS NOT NULL;

-- 3. Create a pending order. Price comes from payment_plan_prices.
CREATE OR REPLACE FUNCTION public.create_payment_order(
  p_tran_id TEXT,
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
  v_tran TEXT := trim(coalesce(p_tran_id, ''));
  v_agency TEXT := nullif(trim(coalesce(p_agency_name, '')), '');
  v_email TEXT := nullif(lower(trim(coalesce(p_contact_email, ''))), '');
  v_plan public.payment_plan_prices%ROWTYPE;
BEGIN
  IF v_tran !~ '^[a-z0-9_]{8,30}$' THEN
    RAISE EXCEPTION 'Invalid order id.';
  END IF;

  IF v_agency IS NULL OR length(v_agency) > 200 THEN
    RAISE EXCEPTION 'A valid agency name is required.';
  END IF;

  IF v_email IS NULL OR length(v_email) > 320
     OR v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
    RAISE EXCEPTION 'A valid buyer email is required.';
  END IF;

  SELECT * INTO v_plan
  FROM public.payment_plan_prices
  WHERE plan_id = p_plan_id AND active = TRUE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This plan cannot be paid online.';
  END IF;

  INSERT INTO public.payment_orders (
    tran_id, plan_id, amount, currency, duration_days, agency_name, contact_email
  )
  VALUES (
    v_tran, v_plan.plan_id, v_plan.amount, v_plan.currency, v_plan.duration_days,
    v_agency, v_email
  );

  RETURN jsonb_build_object(
    'tranId', v_tran,
    'planId', v_plan.plan_id,
    'planName', v_plan.plan_name,
    'amount', v_plan.amount,
    'currency', v_plan.currency,
    'durationDays', v_plan.duration_days,
    'agencyName', v_agency,
    'email', v_email
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_payment_order(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_payment_order(TEXT, TEXT, TEXT, TEXT) TO service_role;

-- 4. Mark an order paid and issue the one-time activation code.
--    Only call this after SSLCommerz Order Validation says VALID / VALIDATED.
CREATE OR REPLACE FUNCTION public.fulfill_payment_order(
  p_tran_id TEXT,
  p_val_id TEXT,
  p_bank_tran_id TEXT,
  p_amount NUMERIC,
  p_currency TEXT,
  p_card_type TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tran TEXT := trim(coalesce(p_tran_id, ''));
  v_order public.payment_orders%ROWTYPE;
  v_issued JSONB;
  v_duration INTEGER;
  v_payment_ref TEXT;
BEGIN
  IF v_tran = '' THEN
    RAISE EXCEPTION 'Missing order id.';
  END IF;

  SELECT * INTO v_order
  FROM public.payment_orders
  WHERE tran_id = v_tran
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unknown payment order.';
  END IF;

  -- Repeated delivery: return the same code.
  IF v_order.status = 'paid' AND v_order.activation_code IS NOT NULL THEN
    RETURN jsonb_build_object(
      'code', v_order.activation_code,
      'planId', v_order.plan_id,
      'durationDays', v_order.duration_days,
      'validUntil', v_order.code_valid_until,
      'duplicate', TRUE,
      'paymentReference', coalesce(v_order.bank_tran_id, v_order.val_id, v_order.tran_id)
    );
  END IF;

  IF v_order.status <> 'pending' THEN
    RAISE EXCEPTION 'This payment order is not open for payment.';
  END IF;

  IF p_amount IS NULL OR p_amount IS DISTINCT FROM v_order.amount THEN
    RAISE EXCEPTION 'Payment amount does not match this order.';
  END IF;

  IF upper(coalesce(p_currency, '')) IS DISTINCT FROM v_order.currency THEN
    RAISE EXCEPTION 'Payment currency does not match this order.';
  END IF;

  IF nullif(trim(coalesce(p_val_id, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Missing payment validation id.';
  END IF;

  v_payment_ref := coalesce(
    nullif(trim(coalesce(p_bank_tran_id, '')), ''),
    trim(p_val_id)
  );

  v_issued := public.issue_plan_activation_code(
    v_order.plan_id,
    v_order.agency_name,
    v_order.contact_email,
    v_payment_ref,
    168
  );

  v_duration := (v_issued->>'durationDays')::int;

  UPDATE public.payment_orders
  SET status = 'paid',
      val_id = trim(p_val_id),
      bank_tran_id = nullif(trim(coalesce(p_bank_tran_id, '')), ''),
      card_type = nullif(trim(coalesce(p_card_type, '')), ''),
      activation_code = v_issued->>'code',
      code_valid_until = (v_issued->>'validUntil')::timestamptz,
      duration_days = v_duration,
      paid_at = now(),
      updated_at = now()
  WHERE tran_id = v_tran;

  RETURN jsonb_build_object(
    'code', v_issued->>'code',
    'planId', v_order.plan_id,
    'durationDays', v_duration,
    'validUntil', v_issued->>'validUntil',
    'duplicate', FALSE,
    'paymentReference', v_payment_ref
  );
END;
$$;

REVOKE ALL ON FUNCTION public.fulfill_payment_order(TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fulfill_payment_order(TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT)
  TO service_role;

-- 5. Close a pending order that failed, was cancelled, or expired.
CREATE OR REPLACE FUNCTION public.set_payment_order_status(
  p_tran_id TEXT,
  p_status TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_status TEXT := lower(trim(coalesce(p_status, '')));
  v_row public.payment_orders%ROWTYPE;
BEGIN
  IF v_status NOT IN ('failed', 'cancelled', 'expired') THEN
    RAISE EXCEPTION 'Unsupported order status.';
  END IF;

  UPDATE public.payment_orders
  SET status = v_status, updated_at = now()
  WHERE tran_id = trim(coalesce(p_tran_id, ''))
    AND status = 'pending'
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    SELECT * INTO v_row FROM public.payment_orders WHERE tran_id = trim(coalesce(p_tran_id, ''));
  END IF;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unknown payment order.';
  END IF;

  RETURN jsonb_build_object('orderId', v_row.tran_id, 'status', v_row.status);
END;
$$;

REVOKE ALL ON FUNCTION public.set_payment_order_status(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_payment_order_status(TEXT, TEXT) TO service_role;

-- 6. Buyer reads the status and activation code with order id + email.
CREATE OR REPLACE FUNCTION public.get_payment_order_status(
  p_tran_id TEXT,
  p_email TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order public.payment_orders%ROWTYPE;
  v_plan_name TEXT;
BEGIN
  SELECT * INTO v_order
  FROM public.payment_orders
  WHERE tran_id = trim(coalesce(p_tran_id, ''))
    AND lower(contact_email) = lower(trim(coalesce(p_email, '')));

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment not found. Check the order number and the email used at checkout.';
  END IF;

  SELECT plan_name INTO v_plan_name
  FROM public.payment_plan_prices
  WHERE plan_id = v_order.plan_id;

  RETURN jsonb_build_object(
    'orderId', v_order.tran_id,
    'status', v_order.status,
    'planId', v_order.plan_id,
    'planName', coalesce(v_plan_name, v_order.plan_id),
    'amount', v_order.amount,
    'currency', v_order.currency,
    'agencyName', v_order.agency_name,
    'activationCode', CASE WHEN v_order.status = 'paid' THEN v_order.activation_code ELSE NULL END,
    'validUntil', CASE WHEN v_order.status = 'paid' THEN v_order.code_valid_until ELSE NULL END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_payment_order_status(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_payment_order_status(TEXT, TEXT) TO anon, authenticated, service_role;

COMMIT;
