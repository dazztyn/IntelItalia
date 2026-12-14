import { Error as ErrorMongoose } from 'mongoose';
import {
  ErrorRegistroDuplicado,
  ErrorValidacionPersistencia,
} from './errores-persistencia';

/**
 * Traduce errores propios de Mongoose/MongoDB a errores de persistencia
 * agnósticos del motor. Solo debe usarse dentro de repositorios Mongoose.
 */
export async function traducirErrorMongoose<T>(
  operacion: () => Promise<T>,
): Promise<T> {
  try {
    return await operacion();
  } catch (error) {
    if (error instanceof ErrorMongoose.ValidationError) {
      throw new ErrorValidacionPersistencia(
        Object.values(error.errors).map((detalle) => detalle.message),
      );
    }
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: unknown }).code === 11000
    ) {
      throw new ErrorRegistroDuplicado();
    }
    throw error;
  }
}
