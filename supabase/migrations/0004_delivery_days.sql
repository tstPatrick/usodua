-- Prazo de entrega editável no painel (Configurações)
alter table public.store_settings
  add column if not exists delivery_days text not null default '1 a 3 dias úteis'
  check (char_length(delivery_days) between 1 and 60);
