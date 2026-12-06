-- Frete por distância: taxa base + valor por km, com mínimo e máximo.
alter table public.store_settings
  add column if not exists ship_distance boolean not null default false,
  add column if not exists ship_base numeric(10,2) not null default 5 check (ship_base >= 0),
  add column if not exists ship_per_km numeric(10,2) not null default 1 check (ship_per_km >= 0),
  add column if not exists ship_min numeric(10,2) not null default 8 check (ship_min >= 0),
  add column if not exists ship_max numeric(10,2) check (ship_max is null or ship_max >= 0);
update public.store_settings set ship_max = 35 where id = 1 and ship_max is null;

-- Ponto de saída das encomendas. Fica fora de store_settings (que é pública)
-- para que o CEP e a localização não possam ser lidos pela loja.
create table if not exists public.shipping_origin (
  id int primary key default 1 check (id = 1),
  cep text not null check (cep ~ '^\d{8}$'),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  label text,
  updated_at timestamptz not null default now()
);
alter table public.shipping_origin enable row level security;
revoke all on public.shipping_origin from anon;
create policy "admin gerencia ponto de saida" on public.shipping_origin
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- O servidor da loja lê o ponto de saída com o segredo do servidor (nunca pelo navegador).
create or replace function public.get_shipping_origin(p_secret text)
returns table (lat double precision, lng double precision)
language plpgsql security definer set search_path = public as $$
begin
  perform public.check_server_secret(p_secret);
  return query select o.lat, o.lng from public.shipping_origin o where o.id = 1;
end $$;
revoke all on function public.get_shipping_origin(text) from public;
grant execute on function public.get_shipping_origin(text) to anon, authenticated;
