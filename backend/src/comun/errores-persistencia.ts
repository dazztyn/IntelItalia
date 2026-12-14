/** Conflicto de unicidad en la base de datos, independiente del motor usado. */
export class ErrorRegistroDuplicado extends Error {
  constructor(mensaje = 'Registro duplicado') {
    super(mensaje);
    this.name = ErrorRegistroDuplicado.name;
  }
}

/** Error de validación del esquema al persistir, independiente del motor usado. */
export class ErrorValidacionPersistencia extends Error {
  constructor(readonly detalles: string[]) {
    super(detalles.join('; '));
    this.name = ErrorValidacionPersistencia.name;
  }
}
