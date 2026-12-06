-- Opinião das clientes: avaliação das peças (aparece na loja depois de aprovada) e opinião sobre a loja (só o painel vê).
-- A cliente avalia pela página do pedido, uma vez, depois que o pedido é marcado como entregue.

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete set null,
  product_id uuid not null references public.products(id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  fit text check (fit in ('pequeno', 'certinho', 'grande')),
  comment text check (char_length(comment) <= 1000),
  author text not null check (char_length(author) between 1 and 60),
  status text not null default 'pendente' check (status in ('pendente', 'publicada', 'oculta')),
  created_at timestamptz not null default now(),
  unique (order_id, product_id)
);
create index if not exists reviews_product_idx on public.reviews (product_id, status, created_at desc);

create table if not exists public.store_feedback (
  id uuid primary key default gen_random_uuid(),
  order_id uuid unique references public.orders(id) on delete set null,
  order_number int,
  author text not null,
  rating int check (rating between 1 and 5),
  tags text[] not null default '{}',
  comment text check (char_length(comment) <= 1500),
  created_at timestamptz not null default now()
);

alter table public.reviews enable row level security;
alter table public.store_feedback enable row level security;

create policy "admin gerencia avaliacoes" on public.reviews for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "loja mostra avaliacoes publicadas" on public.reviews for select to anon, authenticated
  using (status = 'publicada');
create policy "admin le opinioes" on public.store_feedback for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- A loja só lê as colunas públicas (nunca o pedido)
revoke all on public.reviews from anon;
grant select (id, product_id, rating, fit, comment, author, status, created_at) on public.reviews to anon;
revoke all on public.store_feedback from anon;

-- "Ana Souza" -> "Ana S."
create or replace function public.short_name(p text) returns text
language sql immutable set search_path = public as $$
  select case when array_length(regexp_split_to_array(trim(p), '\s+'), 1) > 1
    then initcap(split_part(trim(p), ' ', 1)) || ' ' || upper(left(regexp_replace(trim(p), '^.*\s', ''), 1)) || '.'
    else initcap(trim(p)) end;
$$;

-- Página do pedido: pode avaliar? já avaliou? quais peças?
create or replace function public.get_order_review(p_id uuid, p_token uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'eligible', o.status = 'entregue',
    'done', exists (select 1 from public.store_feedback f where f.order_id = o.id)
         or exists (select 1 from public.reviews r where r.order_id = o.id),
    'items', (select coalesce(jsonb_agg(x order by x->>'name'), '[]'::jsonb) from (
      select distinct on (i.product_id) jsonb_build_object(
        'product_id', i.product_id, 'name', i.name, 'color', i.color, 'size', i.size, 'image_url', i.image_url) x
      from public.order_items i join public.products p on p.id = i.product_id
      where i.order_id = o.id order by i.product_id) s))
  from public.orders o where o.id = p_id and o.access_token = p_token;
$$;
grant execute on function public.get_order_review(uuid, uuid) to anon, authenticated;

-- Envia tudo de uma vez: p_reviews = [{product_id, rating, fit, comment}], p_feedback = {rating, tags, comment}
create or replace function public.submit_order_review(p_id uuid, p_token uuid, p_reviews jsonb, p_feedback jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  o public.orders;
  r jsonb;
  v_author text;
  v_rating int;
  v_fit text;
  v_count int := 0;
  v_tags text[];
begin
  select * into o from public.orders where id = p_id and access_token = p_token;
  if not found then raise exception 'pedido nao encontrado'; end if;
  if o.status <> 'entregue' then raise exception 'pedido ainda nao entregue'; end if;
  if exists (select 1 from public.store_feedback where order_id = o.id)
     or exists (select 1 from public.reviews where order_id = o.id) then
    raise exception 'avaliacao ja enviada';
  end if;
  v_author := public.short_name(o.customer_name);

  for r in select * from jsonb_array_elements(coalesce(p_reviews, '[]'::jsonb)) loop
    v_rating := nullif(r->>'rating', '')::int;
    continue when v_rating is null;
    if v_rating < 1 or v_rating > 5 then raise exception 'nota invalida'; end if;
    if not exists (select 1 from public.order_items i where i.order_id = o.id and i.product_id = (r->>'product_id')::uuid) then
      raise exception 'peca nao pertence ao pedido';
    end if;
    v_fit := nullif(r->>'fit', '');
    insert into public.reviews (order_id, product_id, rating, fit, comment, author)
    values (o.id, (r->>'product_id')::uuid, v_rating, v_fit, nullif(left(trim(coalesce(r->>'comment', '')), 1000), ''), v_author)
    on conflict (order_id, product_id) do nothing;
    v_count := v_count + 1;
  end loop;

  v_rating := nullif(p_feedback->>'rating', '')::int;
  if v_rating is not null and (v_rating < 1 or v_rating > 5) then raise exception 'nota invalida'; end if;
  select coalesce(array_agg(left(t, 40)), '{}') into v_tags
    from (select jsonb_array_elements_text(coalesce(p_feedback->'tags', '[]'::jsonb)) t limit 10) s;
  if v_rating is not null or coalesce(trim(p_feedback->>'comment'), '') <> '' or cardinality(v_tags) > 0 then
    insert into public.store_feedback (order_id, order_number, author, rating, tags, comment)
    values (o.id, o.number, v_author, v_rating, v_tags, nullif(left(trim(coalesce(p_feedback->>'comment', '')), 1500), ''));
    v_count := v_count + 1;
  end if;

  if v_count = 0 then raise exception 'nada para enviar'; end if;
end $$;
revoke all on function public.submit_order_review(uuid, uuid, jsonb, jsonb) from public;
grant execute on function public.submit_order_review(uuid, uuid, jsonb, jsonb) to anon, authenticated;
