import { ConflictException, Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { AsignaturasService } from '../asignaturas/asignaturas.service';
import { CATALOGO_ASIGNATURAS } from '../asignaturas/catalogo';
import { ErrorRegistroDuplicado } from '../comun/errores-persistencia';
import { CursoDocument } from './curso.schema';
import { DatosCurso } from './interfaces/datos-curso.interface';
import { ResultadoResolverCurso } from './interfaces/resultado-resolver-curso.interface';
import { NIVELES, Nivel, nombreCurso } from './niveles';
import { CursosRepository } from './repositorios/cursos.repository';

@Injectable()
export class CursosService {
  constructor(
    private readonly cursosRepo: CursosRepository,
    private readonly asignaturasService: AsignaturasService,
  ) {}

  async crear(datos: DatosCurso): Promise<CursoDocument> {
    return this.cursosRepo.crear({
      ...datos,
      asignaturaIds:
        datos.asignaturaIds ?? (await this.asignaturasDelNivel(datos.nivel)),
    });
  }

  async registrar(datos: DatosCurso): Promise<CursoDocument> {
    const letra = datos.letra?.trim().toUpperCase() || null;
    const nombre = `${nombreCurso(datos.nivel, letra)} en ${datos.anio}`;
    const existentes = await this.cursosRepo.buscarPorAnioYNivel(
      datos.anio,
      datos.nivel,
    );

    if (existentes.some((curso) => curso.letra === letra)) {
      throw new ConflictException(`Ya existe ${nombre}`);
    }
    if (existentes.some((curso) => !curso.letra !== !letra)) {
      throw new ConflictException(
        `No se puede crear ${nombre}: en un nivel, los cursos del año van todos con letra o uno solo sin letra`,
      );
    }

    try {
      return await this.crear({ ...datos, letra });
    } catch (error) {
      if (error instanceof ErrorRegistroDuplicado) {
        throw new ConflictException(`Ya existe ${nombre}`);
      }
      throw error;
    }
  }

  async prepararAnio(anio: number): Promise<number> {
    const [nivelesExistentes, asignaturas] = await Promise.all([
      this.cursosRepo.listarNivelesConCursoEnAnio(anio),
      this.asignaturasService.listar(),
    ]);
    const conCurso = new Set(nivelesExistentes);
    const faltantes = NIVELES.filter((nivel) => !conCurso.has(nivel));
    if (faltantes.length === 0) return 0;

    const idPorCodigo = new Map(
      asignaturas.map((asignatura) => [asignatura.codigo, asignatura._id]),
    );

    // Se usa `cursosRepo.crear` para que corra `pre('validate')` y calcule `nombre`.
    await Promise.all(
      faltantes.map((nivel) => {
        const asignaturaIds = CATALOGO_ASIGNATURAS.filter(({ niveles }) =>
          niveles.includes(nivel),
        ).flatMap(({ codigo }) => {
          const id = idPorCodigo.get(codigo);
          return id ? [id] : [];
        });
        return this.cursosRepo.crear({ anio, nivel, asignaturaIds });
      }),
    );
    return faltantes.length;
  }

  listarPorAnio(
    anio: number,
    cursoIds: Types.ObjectId[] | null = null,
  ): Promise<CursoDocument[]> {
    return this.cursosRepo.listarPorAnio(anio, cursoIds);
  }

  buscarPorId(id: Types.ObjectId | string): Promise<CursoDocument | null> {
    return this.cursosRepo.buscarPorId(id);
  }

  buscarPorIds(ids: Types.ObjectId[]): Promise<CursoDocument[]> {
    return this.cursosRepo.buscarPorIds(ids);
  }

  async resolverCurso(
    anio: number,
    nivel: Nivel,
    letra?: string | null,
  ): Promise<ResultadoResolverCurso> {
    const cursos = await this.cursosRepo.buscarPorAnioYNivel(anio, nivel);
    const letraBuscada = letra?.trim().toUpperCase() || null;

    if (cursos.length === 0) return { estado: 'noExiste' };
    if (cursos.length === 1) {
      const [curso] = cursos;
      return curso.letra && letraBuscada && curso.letra !== letraBuscada
        ? { estado: 'noExiste' }
        : { estado: 'encontrado', curso };
    }

    const coincidencia = cursos.find((curso) => curso.letra === letraBuscada);
    return coincidencia
      ? { estado: 'encontrado', curso: coincidencia }
      : { estado: 'ambiguo', cursos };
  }

  private async asignaturasDelNivel(nivel: Nivel): Promise<Types.ObjectId[]> {
    const codigos = CATALOGO_ASIGNATURAS.filter(({ niveles }) =>
      niveles.includes(nivel),
    ).map(({ codigo }) => codigo);

    const asignaturas = await this.asignaturasService.buscarPorCodigos(codigos);
    return asignaturas.map((asignatura) => asignatura._id);
  }
}
