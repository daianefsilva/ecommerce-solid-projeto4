import 'reflect-metadata';
import 'dotenv/config';
import { createClient } from 'redis';
import { container } from './container/container';
import { TYPES } from './container/types';
import { Order } from './domain/Order';
import { NotificationService } from './services/NotificationService';
import { ORDER_EMAIL_QUEUE } from './queues/config';
import logger from './lib/logger';

const notification = container.get<NotificationService>(TYPES.NotificationService);
const redis = createClient({ url: container.get<string>(TYPES.RedisUrl) });
let stopping = false;

redis.on('error', (error) => {
  if (!stopping) logger.error('Erro no Redis do worker', { message: error.message });
});

function stop(): void {
  stopping = true;
  // Encerra também o BRPOP bloqueado, sem publicar mensagem artificial.
  if (redis.isOpen) redis.destroy();
}

process.once('SIGTERM', stop);
process.once('SIGINT', stop);

function parseOrder(value: string): Order {
  const order: unknown = JSON.parse(value);
  if (!order || typeof order !== 'object') throw new Error('Pedido inválido na fila');
  const data = order as Order;
  if (!Number.isSafeInteger(data.id) || typeof data.customer !== 'string' ||
      !Array.isArray(data.items) || typeof data.total !== 'number' ||
      typeof data.status !== 'string') {
    throw new Error('Pedido inválido na fila');
  }
  return data;
}

async function main(): Promise<void> {
  await redis.connect();
  logger.info('Worker aguardando pedidos', { queue: ORDER_EMAIL_QUEUE });

  while (!stopping) {
    // LPUSH + BRPOP é FIFO; cada remoção é atômica entre os workers.
    const message = await redis.brPop(ORDER_EMAIL_QUEUE, 0);
    if (!message) continue;
    try {
      const order = parseOrder(message.element);
      const emailPreview = await notification.orderConfirmed(order);
      logger.info('E-mail enviado pelo worker', { orderId: order.id, emailPreview });
    } catch (error: unknown) {
      // A falha não chega à API e não derruba o processamento seguinte.
      // Sem retry automático: as limitações de entrega estão no ADR.
      logger.error('Falha ao processar e-mail no worker', {
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

main().catch((error: unknown) => {
  if (!stopping) {
    logger.error('Worker interrompido', {
      message: error instanceof Error ? error.message : String(error),
    });
    process.exitCode = 1;
  }
  if (redis.isOpen) redis.destroy();
});
