-- Permite editar pagos existentes; RLS de card-payments.sql limita la operación al propietario.
grant update on table public.card_payments to authenticated;
