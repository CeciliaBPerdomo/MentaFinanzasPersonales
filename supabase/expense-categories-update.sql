begin;

alter table public.transactions
  drop constraint if exists transactions_category_check;

alter table public.transactions
  add constraint transactions_category_check check (
    category in (
      'Compras',
      'Restaurantes',
      'Servicios',
      'Otros',
      'Ingresos',
      'Supermercado',
      'Verdulería',
      'Mascotas',
      'Gastos mensuales',
      'Gastos anuales',
      'Salidas y diversión',
      'Gastos casa'
    )
  );

commit;