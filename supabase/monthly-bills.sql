begin;

alter table public.transactions
  add column if not exists due_on date,
  add column if not exists paid_on date,
  add column if not exists is_paid boolean not null default true;

-- Las transacciones actuales mantienen su comportamiento. Las facturas nuevas
-- pueden quedar impagas y solo afectan balances/reportes al tener paid_on.

create index if not exists transactions_pending_monthly_bills_idx
  on public.transactions (user_id, due_on)
  where category = 'Gastos mensuales' and is_paid = false;

commit;
