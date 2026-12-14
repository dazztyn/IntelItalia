import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { traducirErrorMongoose } from '../../comun/mongoose-errores';
import { Alumno, AlumnoDocument, DatosPie } from '../alumno.schema';
import {
  DatosAlumno,
  DatosPersonalesAlumno,
  MatriculaActivaCurso,
} from '../interfaces/datos-alumno.interface';
import { AlumnosRepository } from './alumnos.repository';

@Injectable()
export class MongooseAlumnosRepository extends AlumnosRepository {
  constructor(
    @InjectModel(Alumno.name)
    private readonly alumnoModel: Model<AlumnoDocument>,
  ) {
    super();
  }

  crear(datos: DatosAlumno): Promise<AlumnoDocument> {
    return traducirErrorMongoose(() => this.alumnoModel.create(datos));
  }

  guardar(alumno: AlumnoDocument): Promise<AlumnoDocument> {
    return traducirErrorMongoose(() => alumno.save());
  }

  actualizarDatosPersonales(
    alumno: AlumnoDocument,
    cambios: Partial<DatosPersonalesAlumno>,
  ): Promise<AlumnoDocument> {
    if (cambios.rut !== undefined) alumno.rut = cambios.rut;
    if (cambios.ipe !== undefined) alumno.ipe = cambios.ipe;
    if (cambios.nombres !== undefined) alumno.nombres = cambios.nombres;
    if (cambios.apellidoPaterno !== undefined) {
      alumno.apellidoPaterno = cambios.apellidoPaterno;
    }
    if (cambios.apellidoMaterno !== undefined) {
      alumno.apellidoMaterno = cambios.apellidoMaterno;
    }
    return traducirErrorMongoose(() => alumno.save());
  }

  buscarPorId(id: Types.ObjectId): Promise<AlumnoDocument | null> {
    return this.alumnoModel.findById(id).exec();
  }

  buscarPorRut(rutNormalizado: string): Promise<AlumnoDocument | null> {
    return this.alumnoModel.findOne({ rut: rutNormalizado }).exec();
  }

  buscarPorIpe(ipe: string): Promise<AlumnoDocument | null> {
    return this.alumnoModel.findOne({ ipe }).exec();
  }

  buscarPorRutsEIpes(
    rutsNormalizados: string[],
    ipesNormalizados: string[],
  ): Promise<AlumnoDocument[]> {
    const filtros: Array<Record<string, unknown>> = [];
    if (rutsNormalizados.length > 0) {
      filtros.push({ rut: { $in: rutsNormalizados } });
    }
    if (ipesNormalizados.length > 0) {
      filtros.push({ ipe: { $in: ipesNormalizados } });
    }
    if (filtros.length === 0) return Promise.resolve([]);

    return this.alumnoModel.find({ $or: filtros }).exec();
  }

  listarPorCurso(
    cursoId: Types.ObjectId,
    anio: number,
  ): Promise<AlumnoDocument[]> {
    return this.alumnoModel
      .find({ matriculas: { $elemMatch: { cursoId, anio, estado: 'activa' } } })
      .sort({ apellidoPaterno: 1, apellidoMaterno: 1, nombres: 1 })
      .exec();
  }

  async listarActivosPorCursos(
    cursoIds: Types.ObjectId[],
    anio: number,
  ): Promise<MatriculaActivaCurso[]> {
    if (cursoIds.length === 0) return [];

    const cursosSet = new Set(cursoIds.map(String));
    const alumnos = await this.alumnoModel
      .find(
        {
          matriculas: {
            $elemMatch: { cursoId: { $in: cursoIds }, anio, estado: 'activa' },
          },
        },
        { matriculas: 1 },
      )
      .lean()
      .exec();

    const resultado: MatriculaActivaCurso[] = [];
    for (const alumno of alumnos) {
      for (const matricula of alumno.matriculas) {
        if (
          matricula.anio === anio &&
          matricula.estado === 'activa' &&
          cursosSet.has(String(matricula.cursoId))
        ) {
          resultado.push({
            alumnoId: alumno._id,
            cursoId: matricula.cursoId,
          });
        }
      }
    }
    return resultado;
  }

  listarTodosPorCurso(
    cursoId: Types.ObjectId,
    anio: number,
  ): Promise<AlumnoDocument[]> {
    return this.alumnoModel
      .find({ matriculas: { $elemMatch: { cursoId, anio } } })
      .sort({ apellidoPaterno: 1, apellidoMaterno: 1, nombres: 1 })
      .exec();
  }

  buscarPorNombreEnCurso(
    claveNombre: string,
    cursoId: Types.ObjectId,
    anio: number,
  ): Promise<AlumnoDocument[]> {
    return this.alumnoModel
      .find({
        nombreNormalizado: claveNombre,
        matriculas: { $elemMatch: { cursoId, anio } },
      })
      .exec();
  }

  async obtenerDatosPie(
    alumnoId: Types.ObjectId,
  ): Promise<DatosPie | undefined> {
    const alumno = await this.alumnoModel
      .findById(alumnoId)
      .select('+pie')
      .exec();
    return alumno?.pie;
  }
}
