import { CachePuerto } from './cache.puerto';

/** Null Object para tests: evita conexiones Redis y lecturas obsoletas tras writes directos. */
export class CacheNulaService extends CachePuerto {
  obtener<T>(_clave: string): Promise<T | null> {
    void _clave;
    return Promise.resolve(null);
  }

  guardar<T>(_clave: string, _valor: T, _ttlSegundos: number): Promise<void> {
    void _clave;
    void _valor;
    void _ttlSegundos;
    return Promise.resolve();
  }

  eliminar(_clave: string): Promise<void> {
    void _clave;
    return Promise.resolve();
  }
}
