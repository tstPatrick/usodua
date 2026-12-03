-- Arquivar e excluir pedidos pelo painel
alter table public.orders add column if not exists archived_at timestamptz;
create index if not exists orders_archived_idx on public.orders (archived_at);

drop policy if exists "admin exclui pedidos" on public.orders;
create policy "admin exclui pedidos" on public.orders
  for delete to authenticated using (public.is_admin());
