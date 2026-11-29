# Verificação do Projeto 4

Continuação de https://github.com/daianefsilva/ecommerce-solid-projeto3.
Verificação executada em 28/11/2026 com Docker Desktop, PostgreSQL e Redis reais.

- Build e inicialização com Docker Compose: API, banco, Redis e worker.
- TypeScript: npx tsc --noEmit sem erros localmente e no container.
- Modo dev: criação e consulta de pedidos físicos (R$ 110) e digitais (R$ 50).
- Worker parado: quatro POST responderam e LLEN confirmou quatro pedidos na lista.
- Dois workers: quatro pedidos enviados pelo Ethereal, cada orderId com um único
  registro de sucesso; fila esvaziada. Nenhum SMTP executado pela API.
- Persistência: pedido e evento pendente preservados após docker compose down/up.
- Modo test: pedido em memória consultável e e-mail no console do worker.
- Mensagem malformada: falha registrada sem impedir o próximo envio.
- Consulta inexistente retorna 404; ID inválido retorna 400.
- Banco e Redis não publicam portas.
- Services e controllers sem imports do pacote Redis.
- ADR incluído em docs/adr-001-fila-de-email.md.

A retirada por BRPOP é atômica, mas não oferece confirmação de processamento.
O teste com dois workers verifica ausência de duplicação em operação normal,
não uma garantia de entrega exatamente uma vez em cenários de falha.
