-- Política de trocas editável no painel (Configurações)
alter table public.store_settings
  add column if not exists exchange_deadline text not null default '7 dias úteis'
    check (char_length(exchange_deadline) between 1 and 40),
  add column if not exists exchange_policy text not null default $pol$Queremos que você ame a sua peça. Se o tamanho ou o modelo não ficou como esperava, a gente resolve.

## Troca de tamanho ou modelo
As trocas podem ser solicitadas em até **7 dias úteis** após o recebimento da peça.

A troca pode ser feita por outro tamanho, outra cor ou outro produto de mesmo valor ou maior, pagando a diferença. Sem a peça desejada em estoque, você recebe um vale-compra no valor da peça.

O frete de envio da peça para troca é por conta da cliente, e o frete para enviar a nova peça é por conta da loja.

## Condições da peça
Para realizar a troca, a peça deverá estar:
- com a etiqueta original;
- sem sinais de uso, manchas, rasgos ou odores;
- em perfeitas condições de conservação, exatamente como foi recebida.

Peças que chegarem fora dessas condições serão devolvidas a você.

## Desistência da compra
Comprou pelo site e se arrependeu? Você pode desistir em até **7 dias corridos** após o recebimento e receber de volta o valor pago, incluindo o frete. A peça precisa voltar nas mesmas condições descritas acima. O valor é devolvido pela mesma forma de pagamento: estorno no cartão ou Pix.

## Peça com defeito
Se a peça tiver defeito de fabricação, fale com a gente em até **90 dias** após o recebimento. Você escolhe entre troca por uma peça igual, outra peça ou o dinheiro de volta. Nesse caso, todo o frete é por conta da loja.

## Como pedir
1. Mande uma mensagem com o **número do pedido** e o que deseja: troca, desistência ou defeito (com fotos, se for defeito).
2. A gente responde com as instruções de envio da peça.
3. Quando a peça chega e é conferida, enviamos a nova peça, o vale ou o reembolso.$pol$
    check (char_length(exchange_policy) between 1 and 20000);
