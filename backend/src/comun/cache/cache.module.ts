import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { opcionesRedisDesdeUrl } from '../../configuracion/redis';
import { VariablesEntorno } from '../../configuracion/validacion';
import { CacheNulaService } from './cache-nula.service';
import { CachePuerto } from './cache.puerto';
import { RedisCacheService } from './redis-cache.service';

@Global()
@Module({
  providers: [
    {
      provide: CachePuerto,
      inject: [ConfigService],
      useFactory: (
        configuracion: ConfigService<VariablesEntorno, true>,
      ): CachePuerto => {
        if (configuracion.get('NODE_ENV', { infer: true }) === 'test') {
          return new CacheNulaService();
        }

        const logger = new Logger('CacheRedis');
        const cliente = new Redis({
          ...opcionesRedisDesdeUrl(
            configuracion.get('REDIS_URL', { infer: true }),
          ),
          enableOfflineQueue: false,
          maxRetriesPerRequest: 1,
        });
        let avisado = false;
        cliente.on('error', () => {
          if (!avisado) {
            logger.warn(
              'Redis no disponible para caché; usando MongoDB como respaldo.',
            );
            avisado = true;
          }
        });
        cliente.on('ready', () => {
          avisado = false;
        });
        return new RedisCacheService(cliente);
      },
    },
  ],
  exports: [CachePuerto],
})
export class CacheModule {}
