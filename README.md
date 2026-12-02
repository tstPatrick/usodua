# DUA — Loja online

Loja virtual da DUA (moda feminina): vitrine, sacola, checkout com Pix, cartão e boleto (Mercado Pago), cálculo de frete e painel do administrador.

**Tecnologias:** Next.js 15 + React 19 + Tailwind CSS · Supabase (banco, login e fotos) · Mercado Pago · Melhor Envio (opcional).
Tudo roda nos planos gratuitos. O único custo fixo é o domínio `.com.br`; o Mercado Pago cobra uma taxa por venda.

## Como a cliente cadastra os produtos

1. Acesse `https://SEU-DOMINIO/admin` e entre com o e-mail e a senha dela.
2. Vá em **Produtos → + Novo produto** e preencha as 7 partes:
   1. **Informações:** código, nome, categoria, coleção, descrição, tecido e cuidados.
   2. **Preço:** preço normal, preço promocional e selo ("Novo", "Mais vendido"…). A tela mostra como o preço aparece na loja (Pix e parcelado).
   3. **Cores, tamanhos e estoque:** escolha os tamanhos, adicione as cores e digite a quantidade de cada combinação. O SKU é criado sozinho.
   4. **Fotos:** envie as fotos de cada cor direto do celular. Elas são reduzidas automaticamente, e a primeira foto de cada cor é a capa.
   5. **Tabela de medidas** e informação da modelo.
   6. **Envio:** peso e medidas da embalagem, usados no frete.
   7. **Visibilidade:** mostrar no site e mostrar em destaque na página inicial.
3. Clique em **Salvar produto**. Ele aparece na loja em até 30 segundos.

Outras telas do painel:

- **Pedidos:** mudar o status, informar o código de rastreio e chamar o cliente no WhatsApp.
- **Categorias**
- **Cupons**
- **Configurações:** aviso do topo, WhatsApp, frete fixo, frete grátis, desconto do Pix e foto da capa.

O estoque só é descontado quando o pagamento é aprovado.

### Criar o login da cliente

1. No Supabase, abra **Authentication → Users → Add user**, informe o e-mail e a senha dela e marque *Auto confirm*.
2. Em **SQL Editor**, rode:

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'email-da-cliente@exemplo.com';
```

## Rodar no computador

```bash
npm install
cp .env.example .env.local   # preencha as chaves
npm run dev
```

## Variáveis de ambiente

| Variável | O que é |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Endereço e chave pública do Supabase (Project Settings → API). |
| `SERVER_SECRET` | Senha interna entre o site e o banco. Precisa ser igual à gravada em `private_settings` (veja `supabase/seed_secret.example.sql`). |
| `NEXT_PUBLIC_SITE_URL` | Endereço do site, por exemplo `https://dua.com.br`. |
| `MP_ACCESS_TOKEN` | Access Token do Mercado Pago (Suas integrações → Credenciais de produção). Sem ele, os pedidos são registrados sem cobrança. |
| `MP_WEBHOOK_SECRET` | Assinatura secreta do webhook do Mercado Pago (recomendado). |
| `MELHOR_ENVIO_TOKEN` / `MELHOR_ENVIO_FROM_CEP` | Opcional. Calcula PAC e SEDEX reais. Sem eles, vale o frete fixo das Configurações. |

### Mercado Pago

1. Crie a aplicação em *Suas integrações* (tipo "Pagamentos online", produto "Checkout Pro").
2. Copie o **Access Token de produção** para `MP_ACCESS_TOKEN`.
3. Em **Webhooks**, cadastre `https://SEU-DOMINIO/api/webhooks/mercadopago` com o evento **Pagamentos** e copie a assinatura secreta para `MP_WEBHOOK_SECRET`.

Pix aparece com QR Code dentro do site. Cartão e boleto abrem o ambiente seguro do Mercado Pago, então a DUA nunca guarda dados de cartão.

## Banco de dados

Os arquivos em `supabase/migrations/` criam as tabelas, as regras de segurança (RLS), as funções de pedido e o local das fotos.
Para montar um projeto novo:

1. Rode as migrations em ordem no SQL Editor.
2. Rode `seed_secret.example.sql` com o seu `SERVER_SECRET`.

## Publicar (grátis)

**Vercel:**

1. Importe o repositório.
2. Cole as variáveis de ambiente.
3. Clique em Deploy.
4. Em **Domains**, adicione o domínio `.com.br` e aponte o DNS no Registro.br.

**Cloudflare:** também funciona, com o adaptador OpenNext (`@opennextjs/cloudflare`).

## Virar app no futuro

O site já funciona bem no celular. Os próximos passos possíveis:

- **PWA:** adicionar à tela inicial.
- **App nativo:** React Native/Expo usando o mesmo Supabase.
