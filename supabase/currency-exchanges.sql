begin;

create table public.currency_exchanges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  source_account_id uuid not null,
  source_currency text not null check (source_currency in ('UYU', 'USD')),
  source_amount numeric(12, 2) not null check (source_amount > 0 and source_amount <= 100000000),
  destination_account_id uuid not null,
  destination_currency text not null check (destination_currency in ('UYU', 'USD')),
  destination_amount numeric(12, 2) not null check (destination_amount > 0 and destination_amount <= 100000000),
  occurred_on date not null,
  created_at timestamptz not null default now(),
  constraint currency_exchanges_different_currencies check (source_currency <> destination_currency),
  constraint currency_exchanges_source_fk foreign key (source_account_id, user_id, source_currency)
    references public.accounts (id, user_id, currency) on delete restrict,
  constraint currency_exchanges_destination_fk foreign key (destination_account_id, user_id, destination_currency)
    references public.accounts (id, user_id, currency) on delete restrict
);

create index currency_exchanges_user_date_idx on public.currency_exchanges (user_id, occurred_on desc);
alter table public.currency_exchanges enable row level security;
revoke all on table public.currency_exchanges from anon, authenticated;
grant select, insert, update, delete on table public.currency_exchanges to authenticated;
create policy currency_exchanges_owner_access on public.currency_exchanges
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create function public.validate_currency_exchange()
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
    raise exception 'El cambio debe conectar dos cuentas bancarias.';
  end if;
  if new.occurred_on < source_opening or new.occurred_on < destination_opening
    or new.occurred_on > (now() at time zone 'America/Montevideo')::date then
    raise exception 'La fecha debe ser posterior o igual a los saldos iniciales y no futura.';
  end if;
  return new;
end;
$$;
revoke all on function public.validate_currency_exchange() from public, anon, authenticated;
create trigger validate_currency_exchange before insert or update on public.currency_exchanges
  for each row execute function public.validate_currency_exchange();

commit;
