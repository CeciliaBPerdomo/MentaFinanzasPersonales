begin;

create table public.transfers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  source_account_id uuid not null,
  destination_account_id uuid not null,
  currency text not null check (currency in ('UYU', 'USD')),
  amount numeric(12, 2) not null check (amount > 0 and amount <= 100000000),
  occurred_on date not null,
  created_at timestamptz not null default now(),
  constraint transfers_distinct_accounts check (source_account_id <> destination_account_id),
  constraint transfers_source_owner_currency_fk foreign key (source_account_id, user_id, currency)
    references public.accounts (id, user_id, currency) on delete restrict,
  constraint transfers_destination_owner_currency_fk foreign key (destination_account_id, user_id, currency)
    references public.accounts (id, user_id, currency) on delete restrict
);

create index transfers_user_date_idx on public.transfers (user_id, occurred_on desc);

alter table public.transfers enable row level security;
revoke all on table public.transfers from anon, authenticated;
grant select, insert, update, delete on table public.transfers to authenticated;

create policy transfers_owner_access on public.transfers
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create function public.validate_transfer()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  source_kind text;
  source_opening date;
  destination_kind text;
  destination_opening date;
begin
  select kind, opening_date into source_kind, source_opening
    from public.accounts where id = new.source_account_id and user_id = new.user_id;
  select kind, opening_date into destination_kind, destination_opening
    from public.accounts where id = new.destination_account_id and user_id = new.user_id;
  if source_kind is distinct from 'cash' or destination_kind is distinct from 'cash' then
    raise exception 'Las transferencias deben conectar dos cuentas bancarias.';
  end if;
  if new.occurred_on < source_opening or new.occurred_on < destination_opening
    or new.occurred_on > (now() at time zone 'America/Montevideo')::date then
    raise exception 'La fecha debe ser posterior o igual a los saldos iniciales y no futura.';
  end if;
  return new;
end;
$$;

revoke all on function public.validate_transfer() from public, anon, authenticated;
create trigger validate_transfer before insert or update on public.transfers
  for each row execute function public.validate_transfer();

commit;
