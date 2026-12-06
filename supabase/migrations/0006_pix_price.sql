-- Preço no Pix por produto (opcional). Sem ele, vale o desconto Pix geral da loja.
alter table public.products
  add column if not exists pix_price numeric(10,2) check (pix_price is null or pix_price >= 0);

create or replace function public.create_order(p_secret text, p_order jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  s public.store_settings;
  it jsonb;
  v record;
  v_subtotal numeric := 0;
  v_pix_subtotal numeric := 0;
  v_discount numeric := 0;
  v_pix numeric := 0;
  v_shipping numeric := coalesce((p_order->>'shipping')::numeric, 0);
  v_coupon text := nullif(upper(trim(p_order->>'coupon_code')), '');
  v_method text := p_order->>'payment_method';
  v_order public.orders;
  v_qty int;
  v_unit numeric;
begin
  perform public.check_server_secret(p_secret);
  select * into s from public.store_settings where id = 1;

  if jsonb_array_length(coalesce(p_order->'items', '[]'::jsonb)) = 0 then
    raise exception 'sacola vazia';
  end if;

  for it in select * from jsonb_array_elements(p_order->'items') loop
    v_qty := (it->>'quantity')::int;
    if v_qty is null or v_qty < 1 or v_qty > 20 then raise exception 'quantidade invalida'; end if;
    select pv.*, p.name, p.price, p.promo_price, p.pix_price, p.active into v
      from public.product_variants pv join public.products p on p.id = pv.product_id
      where pv.id = (it->>'variant_id')::uuid;
    if not found or not v.active then raise exception 'produto indisponivel'; end if;
    if v.stock < v_qty then raise exception 'estoque insuficiente para % (% %)', v.name, v.color, v.size; end if;
    v_unit := coalesce(v.promo_price, v.price);
    v_subtotal := v_subtotal + v_unit * v_qty;
    v_pix_subtotal := v_pix_subtotal + case
      when v.pix_price is not null then least(v.pix_price, v_unit)
      else round(v_unit * (1 - s.pix_discount), 2) end * v_qty;
  end loop;

  if v_coupon is not null then
    v_discount := coalesce(public.coupon_discount(v_coupon, v_subtotal), 0);
    if v_discount = 0 then v_coupon := null; end if;
  end if;
  if v_method = 'pix' and v_subtotal > 0 then
    -- diferença entre o preço no cartão e o preço no Pix, proporcional ao que sobra depois do cupom
    v_pix := round((v_subtotal - v_pix_subtotal) * (v_subtotal - v_discount) / v_subtotal, 2);
  end if;
  if v_subtotal - v_discount >= s.free_shipping_min then v_shipping := 0; end if;
  if v_shipping < 0 then raise exception 'frete invalido'; end if;

  insert into public.orders (
    customer_name, customer_email, customer_phone, customer_cpf,
    cep, street, street_number, complement, district, city, state,
    payment_method, subtotal, discount, shipping, total, coupon_code, shipping_service, notes)
  values (
    p_order->>'customer_name', lower(p_order->>'customer_email'), p_order->>'customer_phone', p_order->>'customer_cpf',
    p_order->>'cep', p_order->>'street', p_order->>'street_number', nullif(p_order->>'complement',''),
    p_order->>'district', p_order->>'city', upper(p_order->>'state'),
    v_method, v_subtotal, v_discount + v_pix, v_shipping,
    v_subtotal - v_discount - v_pix + v_shipping, v_coupon, p_order->>'shipping_service', nullif(p_order->>'notes',''))
  returning * into v_order;

  for it in select * from jsonb_array_elements(p_order->'items') loop
    select pv.*, p.name, p.price, p.promo_price,
      (select url from public.product_images i where i.product_id = p.id
         order by (i.color = pv.color) desc nulls last, i.position limit 1) as img
      into v
      from public.product_variants pv join public.products p on p.id = pv.product_id
      where pv.id = (it->>'variant_id')::uuid;
    insert into public.order_items (order_id, product_id, variant_id, name, color, size, sku, unit_price, quantity, image_url)
    values (v_order.id, v.product_id, v.id, v.name, v.color, v.size, v.sku,
            coalesce(v.promo_price, v.price), (it->>'quantity')::int, v.img);
  end loop;

  return jsonb_build_object('id', v_order.id, 'number', v_order.number, 'access_token', v_order.access_token,
                            'total', v_order.total, 'customer_email', v_order.customer_email);
end $function$;
