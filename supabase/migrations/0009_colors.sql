-- Cores cadastradas da loja: todo produto novo começa com elas.
create table if not exists public.colors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  hex text not null default '#f4eee6',
  position int not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists colors_name_key on public.colors (lower(trim(name)));

alter table public.colors enable row level security;
create policy "admin gerencia cores" on public.colors for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.colors from anon;

-- Começa com as cores que já estão nos produtos: uma por nome, com o nome e o tom mais usados.
with pv as (
  select distinct product_id, trim(color) as color, color_hex, lower(trim(color)) as k
  from public.product_variants where trim(color) <> ''
),
names as (
  select distinct on (k) k, color as name from (
    select k, color, count(distinct product_id) n from pv group by k, color
  ) x order by k, n desc, color
),
hexes as (
  select distinct on (k) k, color_hex as hex from (
    select k, color_hex, count(distinct product_id) n from pv where color_hex is not null group by k, color_hex
  ) x order by k, n desc, color_hex
),
uses as (select k, count(distinct product_id) n from pv group by k)
insert into public.colors (name, hex, position)
select names.name, coalesce(hexes.hex, '#f4eee6'), (row_number() over (order by uses.n desc, names.name)) - 1
from names join uses using (k) left join hexes using (k)
on conflict do nothing;
