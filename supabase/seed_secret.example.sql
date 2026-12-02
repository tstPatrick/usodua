-- Rode uma vez no SQL Editor do Supabase, com o mesmo valor de SERVER_SECRET do .env
insert into public.private_settings (id, server_secret) values (1, 'COLE_AQUI_O_SERVER_SECRET')
on conflict (id) do update set server_secret = excluded.server_secret;
