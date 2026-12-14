import { OnModuleDestroy } from '@nestjs/common';
import type Redis from 'ioredis';
import { CachePuerto } from './cache.puerto';

export type ClienteRedisCache = Pick<Redis, 'get' | 'set' | 'del' | 'quit'>;

/** Implementación Redis de `CachePuerto` con degradación silenciosa si Redis cae. */
export class RedisCacheService extends CachePuerto implements OnModuleDestroy {
  constructor(private readonly redis: ClienteRedisCache) {
    super();
  }

  async obtener<T>(clave: string): Promise<T | null> {
    try {
      const crudo = await this.redis.get(clave);
      return crudo ? (JSON.parse(crudo) as T) : null;
    } catch {
      return null;
    }
  }

  async guardar<T>(
    clave: string,
    valor: T,
    ttlSegundos: number,
  ): Promise<void> {
    try {
      await this.redis.set(clave, JSON.stringify(valor), 'EX', ttlSegundos);
    } catch {
      // Si Redis no responde, la operación sigue contra MongoDB sin fallar.
    }
  }

  async eliminar(clave: string): Promise<void> {
    try {
      await this.redis.del(clave);
    } catch {
      // Misma degradación silenciosa.
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.redis.quit().catch(() => undefined);
  }
}
