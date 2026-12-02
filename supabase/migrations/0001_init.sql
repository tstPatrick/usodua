-- DUA Loja — estrutura inicial do banco
create extension if not exists pgcrypto;

-- ---------- Administradores ----------
create table public.admins (
  user_id uuid primary key references auth.users on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------- Catálogo ----------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  image_url text,
  position int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  slug text not null unique,
  name text not null,
  category_id uuid references public.categories on delete set null,
  collection text,
  description text,
  fabric text,
  care text,
  price numeric(10,2) not null check (price >= 0),
  promo_price numeric(10,2) check (promo_price is null or promo_price >= 0),
  badge text check (badge in ('novo','mais_vendido','promocao','ultimas')),
  weight_g int check (weight_g is null or weight_g >= 0),
  length_cm numeric(6,1),
  width_cm numeric(6,1),
  height_cm numeric(6,1),
  model_info text,
  featured boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.products (category_id);

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products on delete cascade,
  color text not null,
  color_hex text,
  size text not null,
  stock int not null default 0 check (stock >= 0),
  sku text not null unique,
  position int not null default 0,
  unique (product_id, color, size)
);
create index on public.product_variants (product_id);

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products on delete cascade,
  color text,
  path text not null,
  url text not null,
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.product_images (product_id);

create table public.size_measures (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products on delete cascade,
  size text not null,
  bust numeric(5,1),
  waist numeric(5,1),
  hip numeric(5,1),
  length numeric(5,1),
  sleeve numeric(5,1),
  position int not null default 0,
  unique (product_id, size)
);

-- ---------- Cupons e configurações ----------
create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code = upper(code)),
  kind text not null check (kind in ('percent','fixed')),
  value numeric(10,2) not null check (value > 0),
  min_subtotal numeric(10,2) not null default 0,
  max_uses int,
  uses int not null default 0,
  expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.store_settings (
  id int primary key default 1 check (id = 1),
  pix_discount numeric(4,3) not null default 0.05,
  free_shipping_min numeric(10,2) not null default 299,
  flat_shipping numeric(10,2) not null default 19.90,
  max_installments int not null default 6,
  announcement text not null default 'Frete grátis acima de R$ 299 · Parcele em até 6x sem juros · 5% off no Pix',
  hero_kicker text not null default 'NOVA COLEÇÃO',
  hero_title text not null default 'Nova Coleção',
  hero_text text not null default 'Peças atemporais, versáteis e cheias de estilo para acompanhar você em todas as ocasiões.',
  hero_image_url text,
  whatsapp text,
  instagram text,
  contact_email text,
  updated_at timestamptz not null default now()
);
insert into public.store_settings (id) values (1);

-- Segredo compartilhado só entre o servidor do site e o banco (sem acesso público)
create table public.private_settings (
  id int primary key default 1 check (id = 1),
  server_secret text not null
);

-- ---------- Pedidos ----------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number int generated always as identity (start with 1001) unique,
  access_token uuid not null default gen_random_uuid(),
  status text not null default 'aguardando_pagamento'
    check (status in ('aguardando_pagamento','pago','em_separacao','enviado','entregue','cancelado')),
  customer_name text not null,
  customer_email text not null,
  customer_phone text not null,
  customer_cpf text not null,
  cep text not null,
  street text not null,
  street_number text not null,
  complement text,
  district text not null,
  city text not null,
  state text not null,
  payment_method text not null check (payment_method in ('pix','cartao','boleto')),
  subtotal numeric(10,2) not null,
  discount numeric(10,2) not null default 0,
  shipping numeric(10,2) not null default 0,
  total numeric(10,2) not null,
  coupon_code text,
  shipping_service text,
  tracking_code text,
  mp_payment_id text,
  mp_preference_id text,
  mp_status text,
  pix_qr text,
  pix_qr_base64 text,
  pix_expires_at timestamptz,
  stock_applied boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index on public.orders (status, created_at desc);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  product_id uuid references public.products on delete set null,
  variant_id uuid references public.product_variants on delete set null,
  name text not null,
  color text not null,
  size text not null,
  sku text not null,
  unit_price numeric(10,2) not null,
  quantity int not null check (quantity > 0),
  image_url text
);
create index on public.order_items (order_id);

-- ---------- Segurança (RLS) ----------
alter table public.admins enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_images enable row level security;
alter table public.size_measures enable row level security;
alter table public.coupons enable row level security;
alter table public.store_settings enable row level security;
alter table public.private_settings enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
revoke all on public.private_settings from anon, authenticated;

create policy "admin le a propria linha" on public.admins for select to authenticated using (user_id = auth.uid());

create policy "publico ve categorias ativas" on public.categories for select using (active or public.is_admin());
create policy "admin gerencia categorias" on public.categories for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "publico ve produtos ativos" on public.products for select using (active or public.is_admin());
create policy "admin gerencia produtos" on public.products for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "publico ve variacoes" on public.product_variants for select
  using (public.is_admin() or exists (select 1 from public.products p where p.id = product_id and p.active));
create policy "admin gerencia variacoes" on public.product_variants for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "publico ve fotos" on public.product_images for select
  using (public.is_admin() or exists (select 1 from public.products p where p.id = product_id and p.active));
create policy "admin gerencia fotos" on public.product_images for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "publico ve medidas" on public.size_measures for select
  using (public.is_admin() or exists (select 1 from public.products p where p.id = product_id and p.active));
create policy "admin gerencia medidas" on public.size_measures for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "admin gerencia cupons" on public.coupons for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "publico ve configuracoes" on public.store_settings for select using (true);
create policy "admin altera configuracoes" on public.store_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "admin ve pedidos" on public.orders for select to authenticated using (public.is_admin());
create policy "admin altera pedidos" on public.orders for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin ve itens" on public.order_items for select to authenticated using (public.is_admin());

-- updated_at automático
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger products_touch before update on public.products for each row execute function public.touch_updated_at();
create trigger settings_touch before update on public.store_settings for each row execute function public.touch_updated_at();

-- ---------- Funções da loja ----------
create or replace function public.check_server_secret(p_secret text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_secret is null or not exists (select 1 from public.private_settings where server_secret = p_secret) then
    raise exception 'acesso negado';
  end if;
end $$;
revoke all on function public.check_server_secret(text) from public, anon, authenticated;

-- Calcula o desconto de um cupom (pode ser usado pela loja para mostrar ao cliente)
create or replace function public.coupon_discount(p_code text, p_subtotal numeric) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare c public.coupons;
begin
  select * into c from public.coupons where code = upper(trim(p_code)) and active
    and (expires_at is null or expires_at > now())
    and (max_uses is null or uses < max_uses)
    and p_subtotal >= min_subtotal;
  if not found then return null; end if;
  if c.kind = 'percent' then return round(p_subtotal * least(c.value, 100) / 100, 2); end if;
  return least(c.value, p_subtotal);
end $$;
grant execute on function public.coupon_discount(text, numeric) to anon, authenticated;

-- Cria o pedido. Só o servidor do site chama (segredo). Preços e estoque vêm do banco, nunca do navegador.
create or replace function public.create_order(p_secret text, p_order jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s public.store_settings;
  it jsonb;
  v record;
  v_subtotal numeric := 0;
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

  -- valida itens e soma
  for it in select * from jsonb_array_elements(p_order->'items') loop
    v_qty := (it->>'quantity')::int;
    if v_qty is null or v_qty < 1 or v_qty > 20 then raise exception 'quantidade invalida'; end if;
    select pv.*, p.name, p.price, p.promo_price, p.active into v
      from public.product_variants pv join public.products p on p.id = pv.product_id
      where pv.id = (it->>'variant_id')::uuid;
    if not found or not v.active then raise exception 'produto indisponivel'; end if;
    if v.stock < v_qty then raise exception 'estoque insuficiente para % (% %)', v.name, v.color, v.size; end if;
    v_unit := coalesce(v.promo_price, v.price);
    v_subtotal := v_subtotal + v_unit * v_qty;
  end loop;

  if v_coupon is not null then
    v_discount := coalesce(public.coupon_discount(v_coupon, v_subtotal), 0);
    if v_discount = 0 then v_coupon := null; end if;
  end if;
  if v_method = 'pix' then
    v_pix := round((v_subtotal - v_discount) * s.pix_discount, 2);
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
end $$;
revoke all on function public.create_order(text, jsonb) from public;
grant execute on function public.create_order(text, jsonb) to anon, authenticated;

-- Guarda os dados do pagamento gerado no Mercado Pago
create or replace function public.set_order_payment(p_secret text, p_order_id uuid, p_data jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.check_server_secret(p_secret);
  update public.orders set
    mp_payment_id = coalesce(p_data->>'mp_payment_id', mp_payment_id),
    mp_preference_id = coalesce(p_data->>'mp_preference_id', mp_preference_id),
    mp_status = coalesce(p_data->>'mp_status', mp_status),
    pix_qr = coalesce(p_data->>'pix_qr', pix_qr),
    pix_qr_base64 = coalesce(p_data->>'pix_qr_base64', pix_qr_base64),
    pix_expires_at = coalesce((p_data->>'pix_expires_at')::timestamptz, pix_expires_at)
  where id = p_order_id;
end $$;
revoke all on function public.set_order_payment(text, uuid, jsonb) from public;
grant execute on function public.set_order_payment(text, uuid, jsonb) to anon, authenticated;

-- Atualiza o pedido com o status confirmado pelo Mercado Pago (chamado pelo webhook)
create or replace function public.apply_payment_status(p_secret text, p_order_id uuid, p_mp_status text, p_payment_id text)
returns void language plpgsql security definer set search_path = public as $$
declare o public.orders; it public.order_items;
begin
  perform public.check_server_secret(p_secret);
  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'pedido nao encontrado'; end if;

  update public.orders set mp_status = p_mp_status, mp_payment_id = coalesce(p_payment_id, mp_payment_id) where id = o.id;

  if p_mp_status = 'approved' and o.status = 'aguardando_pagamento' then
    update public.orders set status = 'pago', paid_at = now() where id = o.id;
    if not o.stock_applied then
      for it in select * from public.order_items where order_id = o.id loop
        update public.product_variants set stock = greatest(stock - it.quantity, 0) where id = it.variant_id;
      end loop;
      update public.orders set stock_applied = true where id = o.id;
      if o.coupon_code is not null then
        update public.coupons set uses = uses + 1 where code = o.coupon_code;
      end if;
    end if;
  elsif p_mp_status in ('rejected','cancelled','expired') and o.status = 'aguardando_pagamento' then
    update public.orders set status = 'cancelado' where id = o.id;
  end if;
end $$;
revoke all on function public.apply_payment_status(text, uuid, text, text) from public;
grant execute on function public.apply_payment_status(text, uuid, text, text) to anon, authenticated;

-- Página "meu pedido": o cliente só vê o pedido com o código secreto do link
create or replace function public.get_order(p_id uuid, p_token uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', o.id, 'number', o.number, 'status', o.status, 'payment_method', o.payment_method,
    'subtotal', o.subtotal, 'discount', o.discount, 'shipping', o.shipping, 'total', o.total,
    'customer_name', o.customer_name, 'pix_qr', o.pix_qr, 'pix_qr_base64', o.pix_qr_base64,
    'pix_expires_at', o.pix_expires_at, 'tracking_code', o.tracking_code, 'created_at', o.created_at,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'color', i.color, 'size', i.size,
               'quantity', i.quantity, 'unit_price', i.unit_price, 'image_url', i.image_url)), '[]'::jsonb)
              from public.order_items i where i.order_id = o.id))
  from public.orders o where o.id = p_id and o.access_token = p_token;
$$;
grant execute on function public.get_order(uuid, uuid) to anon, authenticated;

-- ---------- Fotos (Storage) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('produtos', 'produtos', true, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "publico ve fotos dos produtos" on storage.objects for select using (bucket_id = 'produtos');
create policy "admin envia fotos" on storage.objects for insert to authenticated with check (bucket_id = 'produtos' and public.is_admin());
create policy "admin altera fotos" on storage.objects for update to authenticated using (bucket_id = 'produtos' and public.is_admin());
create policy "admin apaga fotos" on storage.objects for delete to authenticated using (bucket_id = 'produtos' and public.is_admin());
