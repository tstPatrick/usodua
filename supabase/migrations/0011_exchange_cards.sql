-- Quadros do topo da página de trocas, editáveis em Configurações.
-- O valor do primeiro quadro é sempre o "Prazo para troca" (exchange_deadline).
alter table public.store_settings
  add column if not exists exchange_cards jsonb not null default '[
    {"value": "7 dias úteis", "text": "para pedir a troca, a partir do recebimento"},
    {"value": "7 dias", "text": "para desistir da compra e receber o dinheiro de volta"},
    {"value": "90 dias", "text": "para peças com defeito de fabricação"}
  ]'::jsonb
  check (jsonb_typeof(exchange_cards) = 'array' and jsonb_array_length(exchange_cards) <= 4);
