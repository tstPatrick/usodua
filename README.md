# DUA — Loja online

Loja virtual da DUA (moda feminina): vitrine, sacola, checkout com Pix e cartão (Mercado Pago), cálculo de frete e painel do administrador.

**Tecnologias:** Next.js 15 + React 19 + Tailwind CSS · Supabase (banco, login e fotos) · Mercado Pago · Melhor Envio (opcional).
Tudo roda nos planos gratuitos. O único custo fixo é o domínio `.com.br`; o Mercado Pago cobra uma taxa por venda.

## Como a cliente cadastra os produtos

1. Acesse `https://SEU-DOMINIO/admin` e entre com o e-mail e a senha dela.
2. Vá em **Produtos → + Novo produto**. O cadastro tem 5 etapas, e dá para voltar a qualquer uma tocando no nome dela no topo:
   1. **Peça:** toque na categoria (ou em *+ Nova categoria*). Logo abaixo, *Qual peça está à venda nas fotos?* (*Parte de cima*, *Parte de baixo* ou *Peça inteira*) vem marcado pela categoria. Assim, numa foto de blusa com short, só a blusa é analisada.
   2. **Fotos e cores:** envie **todas as fotos de uma vez**, de todas as cores (ou arraste para a caixa no computador). Cada foto é enviada na hora, em alta qualidade (até 2400 px; JPG e WebP que já estão nesse tamanho vão sem recompressão).
      O site **lê a cor da peça em cada foto e separa as fotos por cor sozinho**, criando um bloco para cada cor (ex.: *Branco*, *Rosa Bebê*). Confira o nome; para acertar o tom, toque em **Ajustar tom**: a peça analisada aparece contornada e, se errou, toque na peça certa da foto.
      - Se uma foto parece de outra cor, aparece *Parece X. Mover?*. A cor de cada foto também pode ser trocada no seletor embaixo dela.
      - A primeira foto de cada cor é a capa (use ← → para mudar a ordem). Fotos com menos de 1000 px ganham o aviso *Foto pequena*.
      - Faltou uma cor sem foto? Use *+ Adicionar cor* no fim da etapa.
   3. **Estoque:** toque nos tamanhos e digite a quantidade de cada cor. O SKU é criado sozinho.
   4. **Nome e preço:** nome, código (sugerido pelo nome), preço, preço promocional e selo. Ao lado aparece o cartão do produto como vai ficar na loja.
   5. **Detalhes (opcional):** descrição, tecido e cuidados, tabela de medidas e informação da modelo, peso e embalagem (usados no frete), coleção e destaque na página inicial.
   No fim, toque em **Publicar produto** ou **Salvar rascunho** (fica escondido da loja até publicar).
3. Depois de publicado, ele aparece na loja em até 30 segundos. Para editar, toque no produto na lista: as mesmas etapas abrem, com *Salvar alterações* sempre à mão.

Outras telas do painel:

- **Pedidos:** mudar o status, informar o código de rastreio e chamar o cliente no WhatsApp.
- **Etiqueta de envio:** abra o pedido e toque em **Imprimir etiqueta de envio** (o botão fica em destaque quando o pedido está pago). A tela já vem com nome, endereço, bairro, telefone e complemento do pedido; dá para corrigir qualquer campo (só na etiqueta), mudar a mensagem do Instagram e tirar o QR code. Escolha **Térmica 10×15** ou **Folha A4** (4 por folha) e toque em **Baixar PDF**. Em **Pedidos**, marque as caixinhas dos pedidos e toque em **Gerar etiquetas** para imprimir várias de uma vez (no A4, 4 por folha); o botão **Etiquetas de envio** no topo junta as de todos os pedidos pagos. O texto padrão e a impressora ficam em **Configurações → Etiqueta de envio**.
- **Categorias**
- **Cupons**
- **Configurações:** aviso do topo, WhatsApp, frete fixo, frete grátis, prazo de entrega, desconto do Pix e foto da capa.

O estoque só é descontado quando o pagamento é aprovado.

### Criar o login da cliente

1. No Supabase, abra **Authentication → Users → Add user**, informe o e-mail e a senha dela e marque *Auto confirm*.
2. Em **SQL Editor**, rode:

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'email-da-cliente@exemplo.com';
```

## Área de entrega

A loja só entrega em **Salvador e região metropolitana**. São 13 cidades:

> Salvador, Camaçari, Candeias, Dias d'Ávila, Itaparica, Lauro de Freitas, Madre de Deus, Mata de São João, Pojuca, São Francisco do Conde, São Sebastião do Passé, Simões Filho e Vera Cruz.

O site consulta o CEP no ViaCEP e recusa endereços fora dessa lista, tanto no cálculo de frete quanto ao fechar o pedido. A cidade gravada no pedido é sempre a do CEP.

- **Cidades atendidas:** a lista fica em `src/lib/shipping.ts` (`DELIVERY_CITIES`).
- **Valor do frete, frete grátis e prazo de entrega:** ficam no painel, em Configurações.

## Pedidos: arquivar e excluir

Em **Pedidos**, cada linha tem os botões **Arquivar** e **Excluir**. O mesmo vale para a página do pedido.

- **Arquivar:** tira o pedido da lista principal sem apagar nada. Ele fica na aba **Arquivados** e pode ser desarquivado.
- **Excluir:** apaga o pedido para sempre, depois de uma confirmação. Em pedido já pago, o estoque não volta.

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

Pix aparece com QR Code dentro do site. O cartão abre o ambiente seguro do Mercado Pago, então a DUA nunca guarda dados de cartão. Boleto está desativado.

## Banco de dados

Os arquivos em `supabase/migrations/` criam as tabelas, as regras de segurança (RLS), as funções de pedido e o local das fotos.
Para montar um projeto novo:

1. Rode as migrations em ordem no SQL Editor.
2. Rode `seed_secret.example.sql` com o seu `SERVER_SECRET`.

## Publicar na Cloudflare (grátis, permite vender)

O site roda no **Cloudflare Workers** com o adaptador OpenNext. A configuração está em `wrangler.jsonc` e `open-next.config.ts`.

1. Em dash.cloudflare.com, abra **Workers & Pages → Create → Import a repository** e escolha o repositório no GitHub.
2. Preencha a configuração do build:
   - **Build command:** `npx opennextjs-cloudflare build`
   - **Deploy command:** `npx opennextjs-cloudflare deploy`
3. Em **Build variables** (usadas no momento do build), cadastre:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_SITE_URL`
4. Depois do primeiro deploy, abra **Settings → Variables and Secrets** e cadastre as variáveis de funcionamento:
   - as mesmas 3 acima;
   - `SERVER_SECRET` (tipo *Secret*);
   - quando forem usar: `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `MELHOR_ENVIO_TOKEN` e `MELHOR_ENVIO_FROM_CEP`.
5. A cada `git push` na `main`, a Cloudflare publica sozinha.

**Domínio:** em **Settings → Domains & Routes → Add → Custom domain**. O domínio precisa estar na Cloudflare; troque os DNS no Registro.br para os da Cloudflare.

**Testar localmente:** copie `.dev.vars.example` para `.dev.vars`, preencha e rode `npm run preview`.

**Sem cache de páginas:** as páginas da loja são geradas na hora (`force-dynamic`), por isso não é preciso R2 nem outro serviço pago. As fotos usam o Cloudflare Images, cujo plano grátis cobre uma loja pequena.

## Virar app no futuro

O site já funciona bem no celular. Os próximos passos possíveis:

- **PWA:** adicionar à tela inicial.
- **App nativo:** React Native/Expo usando o mesmo Supabase.
