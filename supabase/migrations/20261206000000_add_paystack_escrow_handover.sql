-- 1. Dealer Bank & Paystack Transfer Recipient Fields
ALTER TABLE public.vendor_partners
  ADD COLUMN IF NOT EXISTS bank_name TEXT,
  ADD COLUMN IF NOT EXISTS bank_code TEXT,
  ADD COLUMN IF NOT EXISTS account_number TEXT,
  ADD COLUMN IF NOT EXISTS account_name TEXT,
  ADD COLUMN IF NOT EXISTS paystack_recipient_code TEXT,
  ADD COLUMN IF NOT EXISTS payout_mode TEXT NOT NULL DEFAULT 'instant'; -- 'instant' | 'daily_batch'

-- 2. Order Payment Split, Handover PIN/QR, and Automated Dealer Payout Tracking
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS vendor_id UUID REFERENCES public.vendor_partners(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS fabric_amount_ngn NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS atelier_amount_ngn NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS paystack_reference TEXT,
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'unpaid', -- 'unpaid' | 'paid' | 'refunded'
  ADD COLUMN IF NOT EXISTS fabric_handover_pin TEXT,
  ADD COLUMN IF NOT EXISTS fabric_handover_token TEXT,
  ADD COLUMN IF NOT EXISTS fabric_handover_status TEXT NOT NULL DEFAULT 'pending', -- 'not_required' | 'pending' | 'confirmed'
  ADD COLUMN IF NOT EXISTS fabric_handover_confirmed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS dealer_payout_status TEXT NOT NULL DEFAULT 'pending', -- 'not_applicable' | 'pending' | 'processing' | 'paid' | 'failed'
  ADD COLUMN IF NOT EXISTS dealer_payout_reference TEXT,
  ADD COLUMN IF NOT EXISTS dealer_payout_paid_at TIMESTAMPTZ;

-- Index for fast webhook & QR/PIN lookups
CREATE INDEX IF NOT EXISTS idx_orders_paystack_reference ON public.orders(paystack_reference);
CREATE INDEX IF NOT EXISTS idx_orders_handover_token ON public.orders(fabric_handover_token);