begin;

alter table public.transactions
  add column discount_amount numeric(12, 2) not null default 0,
  add constraint transactions_discount_check check (
    discount_amount >= 0
    and discount_amount <= 100000000
    and (category <> 'Ingresos' or discount_amount = 0)
  );

commit;
