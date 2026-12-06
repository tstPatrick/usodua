-- Aviso de venda: no celular (notificação) e por e-mail, só quando o pagamento é aprovado.

-- Aparelhos que recebem o aviso (cadastrados em Configurações, por quem é admin)
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  label text,
  user_id uuid default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
create policy "admin gerencia aparelhos" on public.push_subscriptions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.push_subscriptions from anon;

-- Chaves: a do aviso no celular (gerada uma vez) e a do serviço de e-mail (colada pela dona no painel)
alter table public.private_settings
  add column if not exists vapid_public text,
  add column if not exists vapid_private_jwk text,
  add column if not exists resend_api_key text,
  add column if not exists notify_email text;

-- Para não avisar duas vezes o mesmo pedido (o Mercado Pago pode mandar a confirmação mais de uma vez)
alter table public.orders add column if not exists sale_notified_at timestamptz;

-- Chave pública do aviso no celular (o painel precisa dela para cadastrar o aparelho)
create or replace function public.get_vapid_public() returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'acesso negado'; end if;
  return (select vapid_public from public.private_settings where id = 1);
end $$;
revoke all on function public.get_vapid_public() from public, anon;
grant execute on function public.get_vapid_public() to authenticated;

-- Configuração do e-mail no painel: a chave só é gravada, nunca lida de volta
create or replace function public.get_notify_email_settings() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'acesso negado'; end if;
  return (select jsonb_build_object('email', ps.notify_email, 'has_key', coalesce(ps.resend_api_key, '') <> '')
          from public.private_settings ps where ps.id = 1);
end $$;
revoke all on function public.get_notify_email_settings() from public, anon;
grant execute on function public.get_notify_email_settings() to authenticated;

create or replace function public.set_notify_email_settings(p_email text, p_key text, p_clear_key boolean default false) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'acesso negado'; end if;
  if p_email is not null and p_email <> '' and p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'e-mail invalido'; end if;
  update public.private_settings set
    notify_email = nullif(trim(coalesce(p_email, '')), ''),
    resend_api_key = case when p_clear_key then null when nullif(trim(coalesce(p_key, '')), '') is not null then trim(p_key) else resend_api_key end
  where id = 1;
end $$;
revoke all on function public.set_notify_email_settings(text, text, boolean) from public, anon;
grant execute on function public.set_notify_email_settings(text, text, boolean) to authenticated;

-- Só o servidor do site (com o SERVER_SECRET): para onde mandar e com quais chaves
create or replace function public.notify_targets(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.check_server_secret(p_secret);
  return (select jsonb_build_object(
    'vapid_public', ps.vapid_public, 'vapid_private_jwk', ps.vapid_private_jwk,
    'resend_api_key', ps.resend_api_key, 'email', coalesce(ps.notify_email, ss.contact_email),
    'subs', (select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb) from public.push_subscriptions s))
    from public.private_settings ps, public.store_settings ss where ps.id = 1 and ss.id = 1);
end $$;
revoke all on function public.notify_targets(text) from public;
grant execute on function public.notify_targets(text) to anon, authenticated;

-- Marca o pedido como avisado e devolve o resumo. Devolve null se não está pago ou já foi avisado.
create or replace function public.claim_sale_notification(p_secret text, p_order_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  perform public.check_server_secret(p_secret);
  update public.orders set sale_notified_at = now()
    where id = p_order_id and status = 'pago' and sale_notified_at is null
    returning * into o;
  if not found then return null; end if;
  return jsonb_build_object(
    'id', o.id, 'number', o.number, 'total', o.total, 'payment_method', o.payment_method,
    'customer_name', o.customer_name, 'district', o.district, 'city', o.city,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'color', i.color, 'size', i.size, 'quantity', i.quantity)), '[]'::jsonb)
              from public.order_items i where i.order_id = o.id));
end $$;
revoke all on function public.claim_sale_notification(text, uuid) from public;
grant execute on function public.claim_sale_notification(text, uuid) to anon, authenticated;

-- Aparelho que não existe mais (o serviço de notificação respondeu 404/410)
create or replace function public.drop_push_subscription(p_secret text, p_endpoint text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.check_server_secret(p_secret);
  delete from public.push_subscriptions where endpoint = p_endpoint;
end $$;
revoke all on function public.drop_push_subscription(text, text) from public;
grant execute on function public.drop_push_subscription(text, text) to anon, authenticated;
