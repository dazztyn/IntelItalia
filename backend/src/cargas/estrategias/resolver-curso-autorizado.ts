import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { UsuarioAutorizado } from '../../comun/autorizacion';
import type { CursoDocument } from '../../cursos/curso.schema';
import type { CursosService } from '../../cursos/cursos.service';
import { type Nivel, nombreCurso } from '../../cursos/niveles';
import { tieneAccesoACurso } from '../../usuarios/alcance';

/** Resuelve el curso del archivo y valida que esté dentro del alcance del usuario. */
export async function resolverCursoAutorizado(
  cursosService: CursosService,
  anio: number,
  nivel: Nivel,
  letra: string | null,
  usuario: UsuarioAutorizado,
): Promise<CursoDocument> {
  const resultado = await cursosService.resolverCurso(anio, nivel, letra);
  if (resultado.estado !== 'encontrado') {
    const nombre = nombreCurso(nivel, letra);
    throw new BadRequestException(
      resultado.estado === 'noExiste'
        ? `No existe el curso ${nombre} en ${anio}`
        : `Hay varios cursos de ${nombre} en ${anio} y la letra del archivo no coincide con ninguno`,
    );
  }

  if (!tieneAccesoACurso(usuario, resultado.curso._id)) {
    throw new ForbiddenException('El curso del archivo no está asignado');
  }

  return resultado.curso;
}
