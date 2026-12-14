import { Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import {
  DatosAsistenciaMensual,
  RegistroAsistenciaMensual,
} from './interfaces/datos-asistencia.interface';
import { AsistenciasRepository } from './repositorios/asistencias.repository';

@Injectable()
export class AsistenciasService {
  constructor(private readonly asistenciasRepo: AsistenciasRepository) {}

  listarPorAlumnos(
    alumnoIds: Types.ObjectId[],
    anio: number,
  ): Promise<RegistroAsistenciaMensual[]> {
    return this.asistenciasRepo.listarPorAlumnos(alumnoIds, anio);
  }

  /**
   * Guarda la asistencia del mes. El porcentaje se calcula aquí porque
   * `updateOne` no ejecuta los `pre('validate')` del esquema.
   */
  guardarMensual(datos: DatosAsistenciaMensual): Promise<void> {
    return this.asistenciasRepo.guardarMensual({
      ...datos,
      porcentaje: calcularPorcentaje(datos.diasPresente, datos.diasTrabajados),
    });
  }

  guardarMensualesLote(datos: DatosAsistenciaMensual[]): Promise<void> {
    const registros = datos.map((item) => ({
      ...item,
      porcentaje: calcularPorcentaje(item.diasPresente, item.diasTrabajados),
    }));
    return this.asistenciasRepo.guardarMensualesLote(registros);
  }
}

/** % de asistencia con un decimal: 15 de 17 días → 88,2. */
export function calcularPorcentaje(
  diasPresente: number,
  diasTrabajados: number,
): number {
  if (
    !Number.isInteger(diasPresente) ||
    !Number.isInteger(diasTrabajados) ||
    diasTrabajados < 1 ||
    diasPresente < 0 ||
    diasPresente > diasTrabajados
  ) {
    throw new Error(
      `Días de asistencia inválidos: ${diasPresente} de ${diasTrabajados}`,
    );
  }
  return Math.round((diasPresente / diasTrabajados) * 1000) / 10;
}
