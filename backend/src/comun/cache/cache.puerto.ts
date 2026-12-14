/** Puerto de caché desacoplado del motor (Redis en ejecución, nula en tests). */
export abstract class CachePuerto {
  abstract obtener<T>(clave: string): Promise<T | null>;
  abstract guardar<T>(
    clave: string,
    valor: T,
    ttlSegundos: number,
  ): Promise<void>;
  abstract eliminar(clave: string): Promise<void>;
}
