# E-commerce - Projeto 4: eventos e fila de e-mail

Continuação do Projeto 3:
https://github.com/daianefsilva/ecommerce-solid-projeto3

Enunciado: https://github.com/maikonb/p4-ecommerce-eventos

A API confirma o pedido e publica seu JSON numa lista do Redis.
Um worker independente consome a lista e envia o e-mail.
PostgreSQL conserva os pedidos do modo dev.

## Como rodar

Com Docker Desktop aberto, na pasta do projeto:

PowerShell:

```powershell
Copy-Item .env.example .env
docker compose up --build -d
docker compose logs -f api worker
```

Linux/macOS:

```bash
cp .env.example .env
docker compose up --build -d
docker compose logs -f api worker
```

Aguarde a mensagem de servidor iniciado. Se a porta 3000 já estiver em uso
pelo Projeto 3, pare esse outro projeto ou configure API_PORT no terminal
antes de subir os containers. A porta padrão da API é 3000.
PostgreSQL e Redis não publicam portas no computador anfitrião.
Não é necessário instalar dependências do Node no computador anfitrião.

## Configuração

```dotenv
APP_ENV=dev
DATABASE_URL=postgresql://ecommerce:ecommerce@banco:5432/ecommerce
REDIS_URL=redis://redis:6379
```

As credenciais do banco são para o exercício local.

- dev: pedidos no PostgreSQL e e-mail Ethereal no worker.
- test: pedidos em memória na API e e-mail no console do worker.
- Em ambos os modos: produtos no PostgreSQL e eventos na lista orders:email.

Para mudar de modo, altere APP_ENV no .env e recrie API e workers:

```powershell
docker compose up -d --force-recreate api worker
```

## Criar e consultar pedido no PowerShell

```powershell
$pedido = @{
  customer = "cliente@ethereal.email"
  items = @(@{ productId = 1; quantity = 1 })
  paymentMethod = "pix"
} | ConvertTo-Json -Depth 5

$resposta = Invoke-RestMethod -Uri "http://localhost:3000/orders" -Method Post -ContentType "application/json" -Body $pedido
$resposta | Format-List
Invoke-RestMethod -Uri ("http://localhost:3000/orders/" + $resposta.orderId)
```

Produto 1: uma unidade custa R$ 110 com frete.
Produto 2: uma unidade custa R$ 50 sem frete.

O POST devolve orderId, total e emailQueued: true, sem aguardar SMTP.
O link do Ethereal aparece apenas em docker compose logs worker.
A consulta GET /orders/:id segue disponível; pedido inexistente retorna 404.

## Testar com worker parado

```powershell
docker compose stop worker
```

Envie novos pedidos. Eles devem responder normalmente. Confira a fila:

```powershell
docker compose exec redis redis-cli LLEN orders:email
docker compose logs api
```

Ligue novamente:

```powershell
docker compose start worker
docker compose logs -f worker
```

A fila é consumida e os e-mails aparecem nos logs do worker.

## Testar dois workers

```powershell
docker compose up -d --scale worker=2
```

Envie vários pedidos e consulte os logs. Cada mensagem de sucesso com
orderId aparece em apenas um dos workers. Cada BRPOP retira um elemento
da lista de forma atômica. Para voltar a um worker:

```powershell
docker compose up -d --scale worker=1
```

## Persistência

```powershell
docker compose down
docker compose up -d
```

Os volumes preservam pedidos de dev e mensagens ainda na lista Redis.
Não use down -v, pois isso remove os volumes. Pedidos de test são voláteis.
O BRPOP não oferece confirmação nem retry: uma falha após remover o item
pode perder o e-mail. Isso é explicado no ADR, sem prometer entrega
exatamente uma vez em falhas.

## Organização

- src/queues/IOrderQueue.ts: contrato publish(order).
- src/queues/RedisOrderQueue.ts: publicação com LPUSH.
- src/worker.ts: consumo BRPOP e chamada do NotificationService pelo container.
- src/container: identificação e montagem das dependências.
- services/ e controllers/ não importam Redis.
- docs/adr-001-fila-de-email.md: Contexto, Decisão e Consequências.

## Verificar TypeScript

```powershell
docker compose exec api npx tsc --noEmit
```
