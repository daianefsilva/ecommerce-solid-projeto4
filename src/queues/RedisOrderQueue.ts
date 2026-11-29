import { inject, injectable } from 'inversify';
import { createClient } from 'redis';
import { TYPES } from '../container/types';
import { Order } from '../domain/Order';
import logger from '../lib/logger';
import { IOrderQueue } from './IOrderQueue';
import { ORDER_EMAIL_QUEUE } from './config';

@injectable()
export class RedisOrderQueue implements IOrderQueue {
  private readonly client: ReturnType<typeof createClient>;
  private connection?: Promise<unknown>;

  constructor(@inject(TYPES.RedisUrl) url: string) {
    this.client = createClient({ url });
    this.client.on('error', (error) => {
      logger.error('Erro na conexão da fila Redis', { message: error.message });
    });
  }

  async publish(order: Order): Promise<void> {
    // Uma conexão compartilhada também atende publicações simultâneas.
    if (!this.client.isOpen) {
      this.connection ??= this.client.connect().catch((error) => {
        this.connection = undefined;
        throw error;
      });
      await this.connection;
    }
    await this.client.lPush(ORDER_EMAIL_QUEUE, JSON.stringify(order));
  }
}
