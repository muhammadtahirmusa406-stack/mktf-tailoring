ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_payment_choice_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_choice_check
  CHECK (
    payment_choice IS NULL OR payment_choice IN (
      '80_PERCENT_DEPOSIT',
      '50_PERCENT_DEPOSIT',
      '100_PERCENT_FULL',
      '80%',
      '50%',
      '100%'
    )
  );
