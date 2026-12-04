-- Etiqueta de envio: mensagem do Instagram e formato de impressão (Configurações)
alter table public.store_settings
  add column if not exists label_title text not null default 'Tire uma foto com sua peça!'
    check (char_length(label_title) between 1 and 60),
  add column if not exists label_message text not null default 'Poste, marque a gente no Instagram e concorra a descontos incríveis.'
    check (char_length(label_message) between 1 and 160),
  add column if not exists label_format text not null default 'termica'
    check (label_format in ('termica', 'a4'));
