import {
  type ClienteRedisCache,
  RedisCacheService,
} from './redis-cache.service';

describe('RedisCacheService', () => {
  let redis: jest.Mocked<ClienteRedisCache>;
  let cache: RedisCacheService;

  beforeEach(() => {
    redis = {
      get: jest.fn(),
      set: jest.fn(),
      del: jest.fn(),
      quit: jest.fn().mockResolvedValue('OK'),
    };
    cache = new RedisCacheService(redis);
  });

  it('guarda y recupera valores serializados con TTL en segundos', async () => {
    const rol = { codigo: 'docente', alcance: 'cursosAsignados' };
    redis.get.mockResolvedValueOnce(JSON.stringify(rol));

    await cache.guardar('rol:docente', rol, 300);
    const leido = await cache.obtener<typeof rol>('rol:docente');

    expect(redis.set).toHaveBeenCalledWith(
      'rol:docente',
      JSON.stringify(rol),
      'EX',
      300,
    );
    expect(leido).toEqual(rol);
  });

  it('devuelve null en miss o si Redis falla', async () => {
    redis.get.mockResolvedValueOnce(null);
    await expect(cache.obtener('inexistente')).resolves.toBeNull();

    redis.get.mockRejectedValueOnce(new Error('Redis abajo'));
    await expect(cache.obtener('rol:docente')).resolves.toBeNull();
  });

  it('no lanza error si fallan guardar o eliminar', async () => {
    redis.set.mockRejectedValueOnce(new Error('Redis abajo'));
    redis.del.mockRejectedValueOnce(new Error('Redis abajo'));

    await expect(cache.guardar('k', { ok: true }, 60)).resolves.toBeUndefined();
    await expect(cache.eliminar('k')).resolves.toBeUndefined();
  });
});
