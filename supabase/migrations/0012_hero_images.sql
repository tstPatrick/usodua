-- Banner da página inicial com várias fotos (passam sozinhas). Cada item: {"url": "...", "path": "banner/..."}
alter table public.store_settings
  add column if not exists hero_images jsonb not null default '[]'::jsonb
  check (jsonb_typeof(hero_images) = 'array' and jsonb_array_length(hero_images) <= 6);
-- Começa com a foto atual do banner, se houver
update public.store_settings
  set hero_images = jsonb_build_array(jsonb_build_object('url', hero_image_url, 'path', substring(hero_image_url from '/produtos/(banner/.+)$')))
  where hero_image_url is not null and jsonb_array_length(hero_images) = 0;
