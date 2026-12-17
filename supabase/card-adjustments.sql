begin;

create table public.card_adjustments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  account_id uuid not null,
  currency text not null check (currency in ('UYU', 'USD')),
  statement_period date not null,
  amount numeric(12, 2) not null check (amount <> 0 and abs(amount) <= 100000000),
  created_at timestamptz not null default now(),
  constraint card_adjustments_unique unique (user_id, account_id, statement_period),
  constraint card_adjustments_account_fk foreign key (account_id, user_id, currency)
    references public.accounts (id, user_id, currency) on delete restrict,
  constraint card_adjustments_statement_fk foreign key (user_id, statement_period)
    references public.credit_statements (user_id, period) on delete restrict
);

alter table public.card_adjustments enable row level security;
revoke all on table public.card_adjustments from anon, authenticated;
grant select, insert, update, delete on table public.card_adjustments to authenticated;
create policy card_adjustments_owner_access on public.card_adjustments
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create function public.validate_card_adjustment()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  account_kind text;
  account_institution text;
  account_opening date;
  statement_closing date;
begin
  select kind, institution, opening_date into account_kind, account_institution, account_opening
    from public.accounts where id = new.account_id and user_id = new.user_id;
  select closing_on into statement_closing
    from public.credit_statements where user_id = new.user_id and period = new.statement_period;
  if account_kind is distinct from 'credit' or account_institution is distinct from 'BBVA' then
    raise exception 'El ajuste debe corresponder a Visa BBVA.';
  end if;
  if statement_closing is null or statement_closing < account_opening then
    raise exception 'El cierre debe existir y no puede ser anterior a la cuenta.';
  end if;
  return new;
end;
$$;
revoke all on function public.validate_card_adjustment() from public, anon, authenticated;
create trigger validate_card_adjustment before insert or update on public.card_adjustments
  for each row execute function public.validate_card_adjustment();

commit;
