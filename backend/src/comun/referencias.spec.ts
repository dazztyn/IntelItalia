import { AlertaSchema } from '../alertas/schemas/alerta.schema';
import { EstadoAlumnoSchema } from '../alertas/schemas/estado-alumno.schema';
import { MatriculaSchema } from '../alumnos/alumno.schema';
import { AsistenciaSchema } from '../asistencias/schemas/asistencia.schema';
import { RegistroAuditoriaSchema } from '../auditoria/schemas/registro-auditoria.schema';
import { AliasNombreSchema } from '../cargas/schemas/alias-nombre.schema';
import { CargaSchema } from '../cargas/schemas/carga.schema';
import { CursoSchema } from '../cursos/curso.schema';
import { ResultadoEvaluacionSchema } from '../evaluaciones/schemas/resultado-evaluacion.schema';
import { ObservacionSchema } from '../observaciones/observacion.schema';
import { UsuarioSchema } from '../usuarios/schemas/usuario.schema';

// Con `Types.ObjectId` en @Prop, Mongoose registra Mixed y no convierte ids en texto.
describe('Referencias de los esquemas', () => {
  it('registra como ObjectId los campos con ref', () => {
    const esquemas = [
      AlertaSchema,
      EstadoAlumnoSchema,
      MatriculaSchema,
      AsistenciaSchema,
      RegistroAuditoriaSchema,
      AliasNombreSchema,
      CargaSchema,
      CursoSchema,
      ResultadoEvaluacionSchema,
      ObservacionSchema,
      UsuarioSchema,
    ];

    for (const esquema of esquemas) {
      let referencias = 0;
      esquema.eachPath((nombre, path) => {
        // En los arreglos, el ref está en el tipo de cada elemento.
        const tipo = (path as { caster?: typeof path }).caster ?? path;
        if (!tipo.options.ref) return;
        referencias++;
        expect([nombre, tipo.instance]).toEqual([nombre, 'ObjectId']);
      });
      expect(referencias).toBeGreaterThan(0);
    }
  });
});
