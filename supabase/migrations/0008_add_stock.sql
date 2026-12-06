-- Entrada de estoque: soma as peças que chegaram (nunca substitui o número).
-- A soma acontece no banco, então uma venda feita ao mesmo tempo não se perde.
create or replace function public.add_stock(p_product uuid, p_items jsonb)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  it jsonb;
  v_qty int;
  v_total int := 0;
begin
  if not public.is_admin() then
    raise exception 'sem permissão';
  end if;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    v_qty := coalesce((it->>'qty')::int, 0);
    if v_qty <= 0 or v_qty > 10000 then continue; end if;
    update product_variants set stock = stock + v_qty
      where product_id = p_product and color = it->>'color' and size = it->>'size';
    if not found then
      insert into product_variants (product_id, color, color_hex, size, stock, sku, position)
      values (p_product, it->>'color', nullif(it->>'color_hex', ''), it->>'size', v_qty, it->>'sku', coalesce((it->>'position')::int, 0));
    end if;
    v_total := v_total + v_qty;
  end loop;
  update products set updated_at = now() where id = p_product;
  return v_total;
end;
$$;

revoke all on function public.add_stock(uuid, jsonb) from public, anon;
grant execute on function public.add_stock(uuid, jsonb) to authenticated;
