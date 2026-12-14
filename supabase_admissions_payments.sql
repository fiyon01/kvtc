-- Run this migration in the KVTC Supabase SQL Editor before enabling live admissions payments.
-- The service-role key is used only by server-side API routes and bypasses RLS.

CREATE TABLE IF NOT EXISTS public.mpesa_transactions (
  checkout_request_id TEXT PRIMARY KEY,
  merchant_request_id TEXT,
  idempotency_key TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'success', 'confirming_receipt', 'failed')),
  message TEXT,
  payment_reference TEXT UNIQUE,
  payment_date TIMESTAMPTZ,
  payment_phone TEXT,
  phone TEXT,
  amount NUMERIC(12, 2),
  result_code TEXT,
  initiated_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Keep the database status constraint aligned with callback reconciliation states.
ALTER TABLE public.mpesa_transactions
  DROP CONSTRAINT IF EXISTS mpesa_transactions_status_check;
ALTER TABLE public.mpesa_transactions
  ADD CONSTRAINT mpesa_transactions_status_check
  CHECK (status IN ('pending', 'success', 'confirming_receipt', 'review_required', 'failed'));

CREATE INDEX IF NOT EXISTS mpesa_transactions_status_updated_idx
  ON public.mpesa_transactions (status, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.admission_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  checkout_request_id TEXT NOT NULL UNIQUE
    REFERENCES public.mpesa_transactions(checkout_request_id),
  payment_reference TEXT NOT NULL UNIQUE,
  applicant_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  course TEXT NOT NULL,
  id_number TEXT NOT NULL,
  home_address TEXT,
  next_of_kin_name TEXT,
  next_of_kin_phone TEXT,
  admission_amount NUMERIC(12, 2) NOT NULL,
  payment_date TIMESTAMPTZ NOT NULL,
  payment_phone TEXT,
  status TEXT NOT NULL DEFAULT 'submitted',
  email_status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS admission_applications_created_at_idx
  ON public.admission_applications (created_at DESC);

ALTER TABLE public.mpesa_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admission_applications ENABLE ROW LEVEL SECURITY;

-- No anon/authenticated policies are intentionally created.
-- Server-side service_role operations bypass RLS.
