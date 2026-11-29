# ADR 001 - Fila de e-mails com lista do Redis

## Contexto

No Projeto 3 a API salva o pedido e espera o envio de e-mail. SMTP lento
atrasa a resposta e uma falha no envio pode produzir erro HTTP mesmo com
o pedido já confirmado. Precisamos separar essa operação e permitir
que pedidos aguardem enquanto o worker estiver parado.

## Decisão

O OrderService depende apenas de IOrderQueue. Após salvar o pedido,
publica seu JSON com LPUSH na lista orders:email e responde sem chamar
NotificationService. RedisOrderQueue é montada pelo container Inversify.

Um processo worker, em outro container, usa conexão própria para BRPOP.
Recebe NotificationService do mesmo container e realiza o envio.
LPUSH insere à esquerda e BRPOP retira à direita: os pedidos são retirados
na ordem de entrada (FIFO). A retirada é atômica: dois workers concorrentes
não recebem o mesmo elemento. O BRPOP bloqueante evita consultas repetidas.

Não usamos publish/subscribe: mensagens Pub/Sub não aguardam consumidores
desconectados. A lista conserva os pedidos quando todos os workers param.
O Redis usa AOF e volume persistente, sem publicar sua porta no anfitrião.

## Consequências

A resposta do POST depende de salvar no banco e publicar no Redis, mas
não depende do SMTP. emailQueued informa enfileiramento, não entrega.
O link do Ethereal é registrado no log do worker, não na resposta da API.
É possível escalar workers; cada elemento retirado é processado por um
único consumidor durante operação normal.

Esta lista simples não oferece confirmação de processamento nem retry:
se um worker falhar depois do BRPOP ou se o envio falhar, aquele e-mail
pode se perder. O erro é registrado e o worker continua. Não há garantia
de entrega exatamente uma vez em falhas; para isso seriam necessários
acknowledgement, fila de processamento e idempotência.

Banco e Redis não participam de uma transação única: se o pedido for salvo
e a publicação falhar, pode existir pedido sem evento. Uma evolução seria
o padrão transactional outbox. AOF reduz a perda de mensagens, mas não
é uma promessa de durabilidade absoluta. No modo test, pedidos continuam
em memória na API; o worker recebe todos os dados pelo JSON da fila.
