-- Cartão recusado na hora: o pedido que acabou de ser criado é descartado,
-- para não acumular pedidos cancelados no painel. A cliente tenta de novo e gera outro pedido.
create or replace function public.discard_unpaid_order(p_secret text, p_order_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.check_server_secret(p_secret);
  delete from public.orders
   where id = p_order_id and status = 'aguardando_pagamento' and payment_method = 'cartao'
     and coalesce(mp_status, '') <> 'approved' and not stock_applied;
end $$;
revoke all on function public.discard_unpaid_order(text, uuid) from public;
grant execute on function public.discard_unpaid_order(text, uuid) to anon, authenticated;
