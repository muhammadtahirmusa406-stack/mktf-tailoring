-- Persist customer-selected fabric yardage and recipient category ('adult' | 'child') on orders
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS yards NUMERIC,
  ADD COLUMN IF NOT EXISTS recipient_category TEXT;
