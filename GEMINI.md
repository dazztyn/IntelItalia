# GEMINI.md — Registro de refactorización y cambios en `rama-pablo`

Resumen de las mejoras de arquitectura, rendimiento, seguridad y nuevas capacidades implementadas en el backend dentro de `rama-pablo`, manteniendo `CLAUDE.md` intacto para evitar conflictos de merge.

## Principios aplicados

- **SOLID:**
  - **SRP:** Extracción de `NominaAlumnosService` desde `AlumnosService`; extracción de `AlertasService.resumenCurso()` desde `ResumenCursoController`; descomposición de `ProcesadorCargaBase.procesarConfirmacion()` en `filtrarFilasConfirmadas()` y `extraerAliasesNuevos()`.
  - **OCP:** Registro multi-provider de estrategias de carga (`ESTRATEGIAS_CARGA`) y evaluadores de alerta (`EVALUADORES` con `@Injectable()` y `useFactory`).
  - **LSP:** Contrato uniforme `EstrategiaCarga` con `firmaBytes` y `campoErrorFila` específico por estrategia.
  - **ISP:** Puerto estrecho `ConsultaAlumnosCurso` (`CONSULTA_ALUMNOS_CURSO`) para desacoplar `alertas/` de `AlumnosService`, corte de dependencia inversa `alumnos -> cargas` (`FilaNominaEntrada`), y separación de `TextoPdf` en `texto-pdf.interface.ts`.
  - **DIP (Nivel 1 — Persistence Ignorance):** Los servicios ya no importan `ErrorMongoose` ni revisan el código `11000`. Los repositorios Mongoose traducen fallos con `traducirErrorMongoose()` (`comun/mongoose-errores.ts`) hacia `ErrorRegistroDuplicado` y `ErrorValidacionPersistencia` (`comun/errores-persistencia.ts`).
- **Clean Code, DRY y tipado estricto:**
  - `noImplicitAny: true` activado en `backend/tsconfig.json`.
  - `resolverCursoAutorizado()` compartido entre `ProcesadorCargaBase` y `NominaSigeEstrategia`.
  - Traducción centralizada de `FormatoInvalidoError` en `CargasService.ejecutarEstrategia()`.
  - Validación de Magic Bytes (`cargas/firmas-archivo.ts`) obligatoria en todas las estrategias.
  - Respuestas HTTP siempre encapsuladas con mapeadores explícitos (`resumenUsuario`, `resumenRol`, `resumenAuditoria`, `resumenObservacion`), sin devolver documentos crudos de Mongoose.
  - Uniformidad de carpetas: `auditoria/repositorios/auditoria.repository.ts`, `cargas/interfaces/estrategia-carga.interface.ts`, tipos privados encapsulados dentro de cada estrategia.

## Rendimiento de base de datos y algoritmia

- **Escrituras en lote (`bulkWrite`):** `EvaluacionesRepository.guardarResultadosLote`, `AsistenciasRepository.guardarMensualesLote`, `AliasNombresRepository.guardarVarios`, `AlertasRepository.aplicarCambiosLote` y `EstadosAlumnoRepository.guardarVarios`.
- **Eliminación de consultas $N+1$ y *waterfalls*:**
  - `AlumnosRepository.buscarPorRutsEIpes` (1 consulta `$or` para nóminas SIGE).
  - `AlumnosRepository.listarActivosPorCursos` (1 consulta proyectada con `.lean()` para el dashboard).
  - Consultas en paralelo con `Promise.all` en `FichasService.obtener`, `MotorAlertasService.recalcularCurso`, `ProcesadorCargaBase.analizar` y `CursosService.prepararAnio`.
- **Índices y consultas B-Tree:**
  - `AsistenciasRepository.listarPorAlumnos` reemplaza `RegExp` por rango `$gte`/`$lte` con índice `{ alumnoId: 1, periodo: 1 }`.
  - Nuevos índices compuestos en `CargaSchema` (`{ fuente: 1, cursoId: 1, iniciadaEn: -1 }`) y `ResultadoEvaluacionSchema` (`{ cursoId: 1, anio: 1 }`).
- **Caché Redis con puerto desacoplado (`comun/cache/`):**
  - `CachePuerto`, `RedisCacheService` (degradación silenciosa si Redis cae y cierre limpio en `OnModuleDestroy`) y `CacheNulaService` (Null Object para `NODE_ENV=test`).
  - `UsuariosService` cachea roles (`rol:<codigo>`, TTL 300 s) con invalidación al actualizar permisos o asegurar roles iniciales.
- **Algoritmia:**
  - `alertas/conciliar.ts`: conciliación de alertas en $O(A + D)$ mediante `Map` con colas FIFO por `tipo|area`.
  - `cargas/parsers/pdf-layout.ts`: agrupación por página y algoritmo *Sweep-Line* (`extraerFranjasY`) en $O(T \log T)$ compartido por `asistencia`, `letrapps` y `nomina-sige`, más validación sin casts en `pdf.ts`.
  - `comun/similitud-nombre.ts`: sugerencia *fuzzy* (Levenshtein + Jaccard suave) en filas `noEncontrado` de la vista previa (solo sugiere en `candidatos`, nunca auto-asigna `alumnoId`).

## Nuevas capacidades y cambios de contrato

- **Roles iniciales completos (9 roles):** `usuarios/permisos.ts` incorpora `inspectorGeneral`, `jefeTecnico`, `coordinadoraConvivencia`, `evaluadora`, `orientador`, `duplaPsicosocial` y `coordinadoraPie` junto a `directora` y `docente`.
- **Auditoría centralizada y consulta:**
  - `comun/auditoria.ts` unifica `EVENTO_AUDITORIA_ACCESO`, acciones y recursos; `PermisosGuard` audita los 403 y `UsuariosService` audita cambios de usuarios/roles.
  - `AuditoriaListener` implementa `OnModuleDestroy` para drenar registros pendientes antes del apagado.
  - Nuevo endpoint `GET /api/auditoria?limite=100` (`@RequierePermisos('auditoria.ver')`).
- **Módulo `observaciones` (Ley 21.719):**
  - Nuevo endpoint `POST /api/alumnos/:id/observaciones` (`@RequierePermisos('observaciones.crear')`).
  - Las observaciones de tipo `psicosocial` exigen `observaciones.verPsicosocial` tanto para crearse como para leerse en `GET /api/alumnos/:id` (`observaciones` en la ficha).
- **Cambio de contrato coordinado con frontend en `/api/usuarios`:**
  - `GET /api/usuarios`, `POST /api/usuarios`, `PATCH /api/usuarios/:id`, `GET /api/usuarios/roles` y `PATCH /api/usuarios/roles/:codigo/permisos` ahora devuelven objetos mapeados con `id` (sin `_id`, `__v`, `creadoEn` ni `actualizadoEn`) y `PATCH /api/usuarios/:id` valida ObjectId con `ParseObjectIdPipe`.

## Pendiente para después del MVP

- **BullMQ para recálculo asíncrono de alertas** (`carga.confirmada`) y levantamiento de Redis en tests/CI.
- **Retirar campos `@deprecated`** (`porcentajesPorEje`, `porcentajeLogro`) de `VistaPrevia` una vez que `frontend/src/api/cargas.ts` migre a `resultados`.
- **Alertas de notas (`PGT-28`) y evaluaciones externas (DIA, Letrapps, SEPA):** pendientes de definición de formatos y umbrales con la escuela.
- **Desacoplamiento Nivel 2 (Hexagonal pura):** eliminar `Types.ObjectId` y `*Document` de los servicios módulo por módulo.

## Verificación

```bash
cd backend
npm run lint:check && npm run build && npm test && npm run test:e2e
```