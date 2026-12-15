# IntelItalia — Documento de Arquitectura y Diseño

> **Estado:** borrador para revisión del equipo y del profesor guía.
> **Proyecto:** Proyecto Integrador Gestión TI (modalidad A+S) — Escuela Básica República de Italia, Coquimbo.
> **Socia comunitaria:** Jenny Salinas Rosales (Directora).
>
> Todo lo marcado con **⏳ Pendiente de formato** depende de los archivos reales que exporta cada fuente (Mi Aula, Letrapps, DIA, SEPA) y se ajustará cuando se revisen.

## Índice

1. [Contexto y objetivos](#1-contexto-y-objetivos)
2. [Arquitectura general](#2-arquitectura-general)
3. [Modelo de datos (MongoDB)](#3-modelo-de-datos-mongodb)
4. [Evaluaciones externas](#4-evaluaciones-externas)
5. [Motor de alertas](#5-motor-de-alertas)
6. [Carga de datos](#6-carga-de-datos)
7. [Autenticación, roles y permisos](#7-autenticación-roles-y-permisos)
8. [Privacidad y protección de datos (Ley 21.719)](#8-privacidad-y-protección-de-datos-ley-21719)
9. [Frontend (vistas)](#9-frontend-vistas)
10. [Preguntas abiertas y próximos pasos](#10-preguntas-abiertas-y-próximos-pasos)

---

## 1. Contexto y objetivos

### Problema

La escuela lleva la asistencia, las calificaciones y los resultados de evaluaciones externas en fuentes separadas, y los datos no coinciden entre sí. Así cuesta ver a tiempo, por ejemplo, que un alumno con bajo rendimiento en Lenguaje también tiene baja asistencia, y cuesta tomar decisiones de apoyo oportunas.

### Objetivo

Centralizar los datos de cada alumno en una **ficha única**. A partir de esa información, un **sistema de alertas** clasifica la situación del alumno:

- rendimiento aceptable,
- baja asistencia,
- rendimiento deficiente en general, o **solo en Lenguaje** o **solo en Matemática**.

### Usuarios

Personal directivo, profesionales y docentes de la escuela, organizados en nueve roles (ver [sección 7](#7-autenticación-roles-y-permisos)). Los docentes acceden solo a los cursos que tienen asignados. No hay acceso para apoderados ni alumnos en esta etapa.

### Relación con Mi Aula

**Mi Aula sigue siendo el sistema donde se registran la asistencia y las notas.** IntelItalia no lo reemplaza ni duplica ese registro: importa las exportaciones de Mi Aula para completar la ficha del alumno y cruzarlas con las demás fuentes (Letrapps, DIA, SEPA). Registrar la asistencia directamente en la plataforma queda como posible mejora futura (ver [sección 10.2](#102-hoja-de-ruta-propuesta)).

### Alcance del MVP (mínimo aceptable)

Lo que la plataforma **debe centralizar y usar para emitir alertas**, siempre **por alumno**:

| # | Fuente | Datos | Uso en alertas |
|---|--------|-------|----------------|
| 1 | **Mi Aula** (exportación) | **Notas por curso y asignatura** y **asistencia** | Base de las alertas de rendimiento y de inasistencia |
| 2 | **Letrapps** | Resultados de la prueba de velocidad lectora | Alertas de Lenguaje |
| 3 | **DIA** (Agencia de Calidad) | Resultados de Lectura y Matemática | Alertas de Lenguaje y Matemática |
| 4 | **SEPA** | Resultados de 2° básico | Alertas de Lenguaje y Matemática |

La **prioridad** son las áreas de **Lenguaje y Matemática**.

> **Notas: cómo cargarlas queda por decidir después del MVP.** Mi Aula no permite exportarlas, y el único documento disponible es un reporte semestral que arma la escuela (sección 4.4). Es demasiado espaciado para alertas oportunas. La opción propuesta es que la escuela suba **un Excel armado por ella a partir de los registros de calificaciones de Mi Aula**, con una frecuencia por acordar. El MVP centra las alertas en la asistencia y las evaluaciones externas.

**Fuera del mínimo, pero contemplado en el diseño:**

- **SIMCE:** solo entrega resultados agregados de la escuela, no por alumno. Irá en un módulo aparte, cuyo contenido está por definir. No se usa para las alertas individuales.
- **Evaluaciones propias** de la escuela: el catálogo de tipos de evaluación permite agregarlas sin cambiar código.


---

## 2. Arquitectura general

```text
                        ┌──────────────────────────────────────────────┐
                        │        Servidor propio de la escuela         │
                        │                                              │
 Navegador   HTTPS      │  ┌───────────┐     ┌──────────────────────┐  │
 (personal ─────────────┼─▶│  Proxy /  │────▶│  Frontend (React +   │  │
  escuela)              │  │  Nginx    │     │  Vite, estáticos)    │  │
                        │  └─────┬─────┘     └──────────────────────┘  │
                        │        │ /api                                │
                        │        ▼                                     │
                        │  ┌──────────────────────┐                    │
                        │  │  API NestJS          │   jobs   ┌───────┐ │
                        │  │  (REST + workers     │◀────────▶│ Redis │ │
                        │  │   BullMQ)            │  BullMQ  └───────┘ │
                        │  └──────────┬───────────┘                    │
                        │             │                                │
                        │             ▼                                │
                        │       ┌───────────┐                          │
                        │       │  MongoDB  │   (solo red interna)     │
                        │       └───────────┘                          │
                        └──────────────────────────────────────────────┘
                                      ▲
                                      │ verificación del ID token
                                ┌─────┴──────┐
                                │  Google    │
                                └────────────┘
```

### Tecnologías

| Capa | Tecnología | Uso |
|------|------------|-----|
| Frontend | React 19 + Vite, React Router, TanStack Query, librería de gráficos (p. ej. Recharts) | SPA para el personal de la escuela |
| Backend | NestJS 11 (TypeScript), `@nestjs/mongoose`, `@nestjs/config`, `@nestjs/jwt`, `google-auth-library` | API REST, reglas de negocio, autenticación |
| Base de datos | **MongoDB** | Fuente de verdad. El modelo documental absorbe los formatos heterogéneos de las evaluaciones externas y los conceptos de PK/K |
| Colas | **Redis** + **BullMQ** (`@nestjs/bullmq`) | Procesa en segundo plano las cargas de archivos y el recálculo de alertas. Redis **no** guarda datos que sean fuente de verdad |
| Lectura de archivos | `exceljs` (XLSX) y `csv-parse` (CSV) | Parsers de cada fuente |

> **¿Por qué MongoDB?** Que cada curso tenga asignaturas distintas se resuelve con cualquier base de datos. El argumento de fondo es el requisito de **adaptarse a distintos formatos de prueba**: Letrapps, DIA, SEPA y las evaluaciones propias entregan métricas diferentes, y pre-kínder y kínder se evalúan con conceptos en vez de notas. Cada resultado se guarda con su forma original y además con un **nivel normalizado** común (ver [sección 4](#4-evaluaciones-externas)).

### Módulos del backend (NestJS)

| Módulo | Responsabilidad |
|--------|-----------------|
| `autenticacion` | Login con Google, emisión y validación de la sesión (JWT) |
| `usuarios` | Lista blanca de usuarios, asignación de roles, gestión de roles y permisos |
| `alumnos` | Ficha del alumno, matrículas por año |
| `cursos` | Cursos por año (nivel + letra opcional) |
| `asignaturas` | Catálogo de asignaturas con su área (lenguaje, matemática u otra) |
| `cargas` | Subida de archivos, cola de procesamiento, informe de errores |
| `calificaciones` | Notas y conceptos |
| `asistencia` | Registros y porcentajes de asistencia |
| `evaluaciones` | Tipos de evaluación externa y sus resultados |
| `simce` | Resultados agregados de la escuela (módulo por definir) |
| `alertas` | Reglas, motor de cálculo y estado de cada alumno |
| `observaciones` | Anotaciones del personal sobre cada alumno |
| `auditoria` | Registro de accesos y acciones sobre datos personales |

**Capas de cada módulo:** controlador (HTTP, permisos) → servicio (reglas de negocio) → **repositorio** (consultas a MongoDB). Cada repositorio es una clase abstracta (`repositorios/x.repository.ts`) con su implementación en Mongoose (`repositorios/mongoose-x.repository.ts`), y el módulo los conecta con `{ provide: XRepository, useClass: MongooseXRepository }`. Los servicios no usan `@InjectModel`. Los tipos compartidos van en `interfaces/`.

### Despliegue

- **Docker Compose** con cuatro servicios: `api` (NestJS, incluye los workers), `web` (frontend compilado servido por Nginx), `mongo` y `redis`.
- ⏳ **El hosting está por definir.** Hay tres escenarios posibles: el **servidor propio de la escuela**, un **servidor nacional** (datacenter en Chile) o un **PaaS externo**. Sus implicancias legales están en la [sección 8.5](#85-escenarios-de-hosting).
- El diagrama muestra el escenario del servidor de la escuela, detrás de su proxy. HTTPS termina en el proxy o en el Nginx interno.
- **Solo el proxy queda expuesto a la red.** MongoDB y Redis quedan en la red interna de Docker, con autenticación activada y sin puertos publicados.
- **Portabilidad:** el mismo `docker-compose.yml` y la misma configuración sirven para los tres escenarios. Los servicios externos se conectan por variables de entorno (`MONGO_URI`, `REDIS_URL`, etc.), así que se puede usar una base de datos administrada sin cambiar el código. No se usan servicios propios de un proveedor.
- La configuración va en variables de entorno (`.env`, nunca en el repositorio), validadas al iniciar con `@nestjs/config`. Si falta una variable obligatoria, la API no arranca.

**Implementación (PGT-42):**

| Archivo | Uso |
|---------|-----|
| `docker-compose.yml` | Despliegue completo. Solo `web` publica un puerto (`PUERTO_WEB`, por defecto 8080). Nginx sirve el frontend y reenvía `/api` a `api:3000` |
| `docker-compose.dev.yml` | Override de desarrollo: publica MongoDB y Redis **solo en `127.0.0.1`** para correr la API y Vite en local. No se usa en el servidor |
| `docker/mongo/crear-usuario-app.js` | Al crear la base, crea un usuario con `readWrite` solo sobre `intelitalia`. La API usa ese usuario, no el root (mínimo privilegio) |
| `.env.example` | Plantilla de variables. Se copia a `.env`, que nunca se sube |
| `.github/workflows/ci.yml` | En cada pull request: lint, build y tests del backend (unitarios y e2e con MongoDB en memoria) y lint y build del frontend |

- **Variables de la API:** `NODE_ENV`, `PUERTO`, `MONGO_URI`, `REDIS_URL` y `ORIGEN_FRONTEND` (origen permitido por CORS, con credenciales para la cookie de sesión). Están validadas en `backend/src/configuracion/validacion.ts`.
- **Salud:** `GET /api/salud` responde `{ estado, mongo, redis }`: 200 si todo está arriba y 503 si algo falla. Lo usan los healthchecks de Docker y del proxy. No expone datos personales ni detalles internos.
- Todas las rutas de la API llevan el prefijo `/api`.

### Convención de nombres

- **Módulos, colecciones, campos, rutas de la API y permisos en español.**
- **camelCase, sin tildes ni ñ**: `anio`, `nivelLogro`, `fechaNacimiento`, `apellidoPaterno`. Así se evitan problemas de codificación en consultas, índices y URLs.
- Colecciones en plural (`alumnos`, `cursos`), campos en singular salvo los arreglos (`matriculas[]`).
- Las palabras propias del framework se mantienen en inglés en los nombres de clases y archivos: `AlumnosModule`, `AlumnosController`, `AlumnosService`, `AlumnoSchema`, `CrearAlumnoDto`, `alumnos.service.ts`.
- Rutas de la API: `/api/alumnos`, `/api/cursos/:id/alumnos`, `/api/cargas/:id`.

---

## 3. Modelo de datos (MongoDB)

Los identificadores entre colecciones (`alumnoId`, `cursoId`, etc.) son `ObjectId`. Todas las colecciones llevan `creadoEn` y `actualizadoEn` (timestamps de Mongoose). Los nombres de los campos son una propuesta inicial.

### 3.1 `alumnos`

```js
{
  _id: ObjectId,
  rut: "12345678-5",          // normalizado: sin puntos, con guion, DV en mayúscula
  ipe: null,                  // Identificador Provisorio Escolar (alumnos extranjeros sin RUT)
  nombres: "Ana María",
  apellidoPaterno: "Pérez",
  apellidoMaterno: "Soto",       // opcional (null si tiene un solo apellido)
  nombreNormalizado: "ANA MARIA PEREZ SOTO",  // calculado: sin tildes, mayúsculas, palabras ordenadas
  fechaNacimiento: ISODate,      // ⏳ solo si Mi Aula la exporta y se usa
  matriculas: [
    { anio: 2026, cursoId: ObjectId, estado: "activa",   // activa | retirada | trasladada
      fechaIngreso: ISODate, fechaRetiro: null }          // de la nómina del SIGE; null si se ingresó a mano
  ],
  pie: {                       // ⚠️ dato sensible: solo roles autorizados (ver sección 7)
    participa: true,
    tipoNee: "transitoria"     // transitoria | permanente
  }
}
```

- **Índices:** `rut` único (parcial, cuando no es `null`), `ipe` único (parcial), `matriculas.anio + matriculas.cursoId`, `nombreNormalizado`.
- El RUT se valida con el dígito verificador (módulo 11) antes de guardarse.
- **Implementación (PGT-43):**
  - todo alumno necesita RUT o IPE, y no puede tener dos matrículas **activas** el mismo año (una retirada y otra activa sí, para cambios de curso);
  - `nombreNormalizado` no depende del orden de nombres y apellidos: "Pérez Soto Ana María" y "Ana María Pérez Soto" dan la misma clave. Sirve para identificar al alumno en fuentes sin RUT;
  - `pie` tiene `select: false`: **no aparece en ninguna consulta** salvo que se pida explícitamente (`AlumnosService.obtenerDatosPie`), que solo se usará detrás del permiso `pie.ver`;
  - los alumnos se listan por curso con `GET /api/cursos/:id/alumnos` (sección 3.2), y la ficha de cada uno se obtiene con `GET /api/alumnos/:id` (sección 9.1).
- **Ingreso manual y corrección:** para alumnos que llegan a mitad de semestre y todavía no salen en la nómina del SIGE (secciones 4.4 y 6.2.1). Los dos endpoints exigen `alumnos.gestionar` (hoy, solo la Directora) y el alcance por curso de la [sección 7.4](#74-alcance-por-curso):

| Endpoint | Qué hace | Errores |
|----------|----------|---------|
| `POST /api/cursos/:id/alumnos` | Cuerpo `{ rut?, ipe?, nombres, apellidoPaterno, apellidoMaterno? }`. Crea al alumno con matrícula activa en el curso, en el año del curso. Si el RUT (o el IPE, si no hay RUT) ya existe, solo le agrega la matrícula y conserva sus datos. Responde 201 con los campos del listado y `existente` | 400 sin RUT ni IPE, con un RUT inválido o un cuerpo mal formado; 403 fuera del alcance; 404 si el curso no existe; 409 si ya tiene matrícula activa ese año, en este curso o en otro |
| `PATCH /api/alumnos/:id` | Cuerpo con cualquiera de esos campos; `rut`, `ipe` y `apellidoMaterno` aceptan `null`. Se guarda con `save()`, que recalcula `nombreNormalizado` y vuelve a validar. Responde con los campos del listado | 400 sin campos, o si queda sin RUT ni IPE; 403 si ninguna matrícula está en su alcance; 404 si no existe; 409 si el RUT o IPE es de otro alumno |

  - **Asistencia:** el cálculo no usa la fecha de ingreso de la matrícula. Mi Aula entrega 0 y 0 en los meses sin matrícula (sección 4.4), y el % del semestre suma solo los meses con datos. ⏳ Falta confirmar cómo cuenta Mi Aula a un alumno que entra a mitad de mes.
  - **Auditoría:** `alumno.ingresar` y `alumno.corregir`, solo con identificadores.
  - **Alias:** apuntan al `alumnoId`, así que corregir un nombre no los rompe.
  - ⏳ Retiro, traslado y cambio de curso: todavía no tienen endpoint.
- **Minimización:** solo se guardan los campos que se usan. No se importan dirección, teléfono, datos del apoderado ni diagnósticos detallados, aunque vengan en el archivo.

### 3.2 `cursos`

```js
{
  _id: ObjectId,
  anio: 2026,
  nivel: "4",                 // "PK" | "K" | "1" … "8"
  letra: null,                // opcional; hoy la escuela no usa letras
  nombre: "4° Básico",        // calculado; con letra sería "4° Básico A"
  asignaturaIds: [ObjectId]
}
```

**Escalabilidad ante cursos con letra (4° A, 4° B):**

- Hoy la escuela tiene **un solo curso por nivel**. Aun así, el curso se modela desde el principio como su propia entidad (`anio` + `nivel` + `letra`) y **no** como un simple "nivel". Si en el futuro existen 4° A y 4° B, solo se crean dos documentos en `cursos`; ni el esquema ni el código cambian.
- **Índice único compuesto** `{ anio, nivel, letra }`, con `letra: null` como valor válido.
- Todo lo que depende del curso (`matriculas`, `calificaciones`, `asistencias`, filtros y dashboards) referencia siempre **`cursoId`**, nunca el nivel directamente. Los reportes "por nivel" se obtienen agrupando los cursos de ese nivel.
- En el frontend, el selector muestra el `nombre` del curso. Mientras no haya letras se ve igual que hoy ("4° Básico").
- **Resolución del curso al cargar archivos** (por año + nivel + letra):
  - Si el nivel tiene **un solo curso sin letra**, la fila se asigna a ese curso, **traiga o no letra el archivo**. Esto importa porque los instrumentos externos escriben una letra aunque la escuela no la use: Letrapps pone "3° Básico A" y el DIA, "3 A".
  - Si el nivel tiene **un solo curso con letra** (p. ej. solo existe 5° A), la fila se asigna si el archivo trae esa letra o no trae ninguna. Si trae **otra** (5° B), es un curso que no existe y la carga se rechaza ("No existe el curso 5° Básico B").
  - Si el nivel tiene **más de un curso**, la letra del archivo tiene que coincidir con la de un curso. Si el archivo no trae letra o la letra no existe, la fila se marca como **error que hay que resolver**.
  - Cada parser traduce el formato de curso de su fuente ("3° Básico A", "3 A", "3°B") a nivel + letra.
- **Creación de cursos:** la Directora define los cursos que se imparten cada año (endpoints abajo, con el permiso `cursos.gestionar`). Las cargas y la asignación de cursos a docentes rechazan cursos que no existen, así que los cursos creados son el límite de lo que se puede cargar. Cada curso nuevo recibe las asignaturas del catálogo para su nivel.
  - En un mismo nivel y año **no se mezclan** cursos sin letra y con letra (p. ej. "3° Básico" y "3° Básico A"): la resolución de arriba no sabría a cuál va una fila. Hay un solo curso sin letra o todos con letra.
- **Cuando la escuela empiece a usar letras:** se crean los cursos del año nuevo con su letra (p. ej. 3° A y 3° B). Los cursos de años anteriores, con `letra: null`, no cambian, así que el historial se mantiene.
- **Implementación (PGT-56/57):** dos endpoints de lectura, ambos con `@RequierePermisos('alumnos.ver')` y el alcance por curso de la [sección 7.4](#74-alcance-por-curso):

| Endpoint | Responde | Errores |
|----------|----------|---------|
| `GET /api/cursos?anio=2026` | `[{ id, anio, nivel, letra, nombre }]` en orden de nivel. Sin `anio`, usa el año actual. Un docente solo recibe sus cursos | 400 si `anio` no es un número |
| `GET /api/cursos/:id/alumnos` | `[{ id, rut, ipe, nombres, apellidoPaterno, apellidoMaterno }]`: alumnos con matrícula activa en el curso, ordenados por apellido | 400 si el id no es válido; 403 si el curso está fuera del alcance (se revisa antes de buscarlo, para no revelar qué ids existen); 404 si no existe |

  - El listado de alumnos **nunca** incluye `pie`, `nombreNormalizado` ni `matriculas` (minimización, sección 8.4).
  - Sin sesión responden 401, como todas las rutas protegidas (sección 7.3).
  - `GET /api/cursos/:id/resumen` suma la asistencia y el semáforo de cada alumno (sección 9.2).
  - `GET /api/dashboard` entrega los totales de la escuela y de cada curso (sección 9.3).

**Creación de cursos**, ambos con `@RequierePermisos('cursos.gestionar')` (hoy, solo la Directora):

| Endpoint | Recibe | Responde | Errores |
|----------|--------|----------|---------|
| `POST /api/cursos` | `{ anio, nivel, letra? }`; `nivel` es `"PK"`, `"K"` o `"1"` a `"8"`, y `letra` es una sola letra (se guarda en mayúscula) | 201 con `{ id, anio, nivel, letra, nombre }` | 400 si los datos no son válidos; 409 si el curso ya existe o mezclaría cursos con y sin letra en el nivel |
| `POST /api/cursos/preparar-anio` | `{ anio }` | 201 con `{ creados, cursos: [{ id, anio, nivel, letra, nombre }] }`: crea, sin letra, el curso de cada nivel (PK a 8°) que no tenga ninguno ese año, y lista todos los cursos del año. Se puede repetir sin duplicar | 400 si `anio` no es válido |

### 3.3 `asignaturas`

```js
{
  _id: ObjectId,
  codigo: "LEN",
  nombre: "Lenguaje y Comunicación",
  area: "lenguaje",           // "lenguaje" | "matematica" | "otra"
  aliases: ["Lenguaje", "Lenguaje y Comunicación", "Lengua y Literatura"]
}
```

- El campo **`area`** permite que las alertas "solo Lenguaje" o "solo Matemática" funcionen aunque cada curso o archivo nombre la asignatura de otra forma.
- Los **`aliases`** permiten reconocer la asignatura al cargar archivos con nombres distintos.
- **Implementación (PGT-43):** el campo calculado `nombresNormalizados` (nombre y aliases sin tildes y en mayúsculas) permite buscar por cualquiera de ellos. Un alias puede repetirse entre niveles ("Lenguaje" en PK/K y en básica), así que al cargar se busca **dentro de las asignaturas del curso** (`curso.asignaturaIds`). El catálogo inicial está en `backend/src/asignaturas/catalogo.ts` y la API crea las asignaturas que falten al iniciar, sin modificar las existentes (⏳ confirmar con la malla de la escuela y los nombres de Mi Aula, sobre todo PK y K).

### 3.4 `calificaciones`

```js
{
  _id: ObjectId,
  alumnoId: ObjectId,
  cursoId: ObjectId,
  asignaturaId: ObjectId,
  periodo: "2026-S1",         // semestre: "2026-S1" | "2026-S2" (la escuela trabaja por semestres)
  numeroEvaluacion: 3,        // solo para notas parciales; ⏳ depende de cómo se decida cargar las notas (sección 4.4)
  tipo: "parcial",            // "parcial" | "promedioPeriodo" | "promedioFinal"
  nota: 5.4,                  // 1.0–7.0 (1° a 8° básico)
  concepto: null,             // PK/K: "L" (logrado) | "ML" (medianamente logrado) | "PL" (por lograr) ⏳
  fecha: ISODate,
  cargaId: ObjectId           // qué carga originó el dato (trazabilidad)
}
```

- **Índice único:** `{ alumnoId, asignaturaId, periodo, tipo, numeroEvaluacion }`. Hace que volver a cargar el mismo archivo actualice los datos en vez de duplicarlos.

### 3.5 `asistencias`

```js
{
  _id: ObjectId,
  alumnoId: ObjectId,
  cursoId: ObjectId,
  periodo: "2026-09",         // mes (AAAA-MM): Mi Aula exporta la asistencia por mes
  diasTrabajados: 20,
  diasPresente: 17,
  porcentaje: 85.0,           // calculado = diasPresente / diasTrabajados * 100
  cargaId: ObjectId
}
```

- **Granularidad mensual:** Mi Aula entrega un informe por curso y mes (sección 4.4), así que se guarda un documento por alumno, curso y mes. El porcentaje del semestre se calcula sumando `diasPresente` y `diasTrabajados` de sus meses, nunca promediando porcentajes.
- **Índice único** `{ alumnoId, cursoId, periodo }`: volver a cargar un mes reemplaza el dato. `porcentaje` lo calcula `AsistenciasService` (un decimal), porque el upsert no ejecuta los `pre('validate')` del esquema.
- **Implementación (PGT-8):** módulo `backend/src/asistencias/`, sin controlador. Se llena desde la carga `miAulaAsistencia` (sección 6.2.1).
- La escuela mide la asistencia **por semestre**: la alerta usa el porcentaje del semestre en curso (sección 5.2 a).

### 3.6 `tiposEvaluacion`

Catálogo que describe **cómo se lee y cómo se normaliza** cada instrumento. Agregar una evaluación nueva, como una prueba propia de la escuela, es crear un documento aquí, no programar.

Ejemplos con los campos reales de cada instrumento (ver [sección 4.4](#44-formatos-recibidos)):

```js
// Letrapps: categorías ordenadas, comparadas con el estándar Mineduc del nivel
{
  _id: ObjectId,
  codigo: "LETRAPPS",
  nombre: "Letrapps — Dominio lector",
  areas: ["lenguaje"],
  niveles: ["1", "2", "3", "4", "5", "6", "7", "8"],   // ⏳ a confirmar
  momentos: ["medicion1", "medicion2", "medicion3"],   // ⏳ cuántas mediciones hay al año
  campos: [
    { clave: "ppm", tipo: "numero", min: 0 },           // palabras por minuto
    { clave: "velocidad", tipo: "categoria",
      orden: ["noLector", "muyLenta", "lenta", "medioBaja", "medioAlta", "rapida", "muyRapida"] },
    { clave: "calidad", tipo: "categoria",
      orden: ["noLector", "silabica", "palabraAPalabra", "unidadesCortas", "fluida"] },
    { clave: "textoLeido", tipo: "texto" }              // p. ej. "Cómo plantar un árbol"
  ],
  reglaNormalizacion: {                                 // ⏳ PROVISIONAL, a validar con la Jefa Técnica
    tipo: "estandarNivel",                              // distancia a la categoría estándar del nivel
    campos: ["calidad"],                                // con varios campos manda el peor
    toleranciaMedio: 1,                                 // en el estándar o sobre él → adecuado; 1 bajo → medio; 2+ → bajo
    estandarPorNivel: {                                 // estándar Mineduc de la Medición N° 1 (sección 4.3)
      "1": { velocidad: "medioAlta", calidad: "silabica" },
      "2": { velocidad: "medioAlta", calidad: "palabraAPalabra" },
      "3": { velocidad: "medioAlta", calidad: "unidadesCortas" },  // igual en 4° y 5°
      "6": { velocidad: "medioAlta", calidad: "fluida" }           // igual en 7° y 8°
    }
  },
  activo: true
}

// DIA: porcentajes por eje (Lectura), por OA (Matemática, diagnóstico) o por eje temático
// (Matemática, monitoreo). El monitoreo trae además el nivel de logro de la Agencia
{
  _id: ObjectId,
  codigo: "DIA",
  nombre: "Diagnóstico Integral de Aprendizajes",
  areas: ["lenguaje", "matematica"],
  niveles: ["2", "3", "4", "5", "6", "7", "8"],        // ⏳ a confirmar
  momentos: ["diagnostico", "monitoreo", "cierre"],
  campos: [
    // lenguaje: { localizar, interpretarRelacionar, reflexionar }; matematica: { OA2, OA3, … }
    // o, en monitoreo, { numerosOperaciones, patronesAlgebra, geometria, medicion, datosProbabilidades }
    { clave: "porcentajesPorEje", tipo: "mapaNumeros", min: 0, max: 100 },
    { clave: "porcentajeLogro", tipo: "numero", min: 0, max: 100, calculado: "promedio de porcentajesPorEje" },
    { clave: "nivelLogro", tipo: "categoria", orden: ["nivelI", "nivelII", "nivelIII"] }  // solo monitoreo
  ],
  reglaNormalizacion: {                                 // niveles de logro oficiales de la Agencia
    tipo: "mapa",
    campo: "nivelLogro",
    mapa: { nivelI: "bajo", nivelII: "medio", nivelIII: "adecuado" }
  },
  activo: true
}
```

- **Tipos de normalización:** `mapa` (categoría → nivel), `rangos` (número → nivel) y `estandarNivel` (posición respecto de la categoría esperada para el nivel del alumno). Cada instrumento usa **su propio criterio**; el catálogo solo dice cómo traducirlo a la escala común.
- **Implementación (PGT-54):** colección y servicio en `backend/src/evaluaciones/`. El catálogo trae `DIA` y `LETRAPPS` (PGT-11), definidos en `tipos-iniciales.ts`, que se crean al iniciar la API si no existen, como los roles. La `reglaNormalizacion` del DIA traduce el nivel de logro de la Agencia (sección 4.3), y la de Letrapps trae el estándar de 1° a 8° (provisional, sección 4.3). SEPA se agrega con su carga.
- **Cálculo:** `normalizarResultado` (`backend/src/evaluaciones/normalizacion.ts`) implementa `estandarNivel` y `mapa` (`rangos` no se usa todavía). Con otra regla, un nivel sin estándar (PK, K), un valor que falta o una categoría desconocida devuelve `null`. `LetrappsEstrategia` y `DiaEstrategia` lo usan al guardar, con el nivel del curso.
- ⏳ `renormalizar-evaluaciones` copia solo `reglaNormalizacion`, no `campos`: en una base existente, el tipo DIA no lista `nivelLogro` en `campos`. No afecta la clasificación (`mapa` no usa `campos`).
- **Cambiar una regla en una base que ya existe:** los tipos iniciales no se pisan al iniciar la API. Después de editar `tipos-iniciales.ts`, correr `npm run renormalizar-evaluaciones -- <año>`: copia la regla a la base, vuelve a clasificar los resultados del año y recalcula las alertas. ⏳ Cuando exista una API para editar la regla, este script dejará de copiarla desde el código.

### 3.7 `resultadosEvaluacion`

```js
{
  _id: ObjectId,
  alumnoId: ObjectId,
  tipoEvaluacionId: ObjectId,
  cursoId: ObjectId,
  anio: 2026,
  momento: "diagnostico",     // DIA: diagnostico | monitoreo | cierre; Letrapps: medicion1, medicion2…
  area: "lenguaje",
  resultados: { porcentajesPorEje: { localizar: 55, interpretarRelacionar: 70, reflexionar: 20 }, porcentajeLogro: 48.3 },
                                                          // forma libre, según tiposEvaluacion.campos
  nivelNormalizado: "bajo",                               // "bajo" | "medio" | "adecuado"
  fechaAplicacion: ISODate,
  cargaId: ObjectId
}
```

- **Índice único:** `{ alumnoId, tipoEvaluacionId, anio, momento, area }`.
- **Implementación (PGT-54):** `EvaluacionesService.guardarResultado` hace un upsert por el índice único, así que recargar un archivo actualiza en vez de duplicar. El DIA de monitoreo se clasifica con el nivel de logro de la Agencia; el diagnóstico no lo trae y queda con `nivelNormalizado: null` ("sin clasificar"): no genera alertas, y la ficha muestra los porcentajes. Letrapps se clasifica al guardar con el estándar de su nivel (provisional, sección 4.3), y queda `null` si no se puede (p. ej. un curso sin estándar).

### 3.8 `resultadosSimce`

Resultados **agregados de la escuela**, sin datos por alumno.

```js
{
  _id: ObjectId,
  anio: 2026,
  nivel: "4",
  asignatura: "lectura",      // "lectura" | "matematica" | …
  puntajePromedio: 262,
  distribucionNiveles: { insuficiente: 30.5, elemental: 40.1, adecuado: 29.4 },  // % de alumnos
  comparacionMismoGse: "similar"  // ⏳ según lo que se quiera mostrar
}
```

### 3.9 Colecciones de alertas

**`reglasAlerta`**: umbrales configurables. Se pueden editar desde la plataforma sin tocar código.

```js
{
  _id: ObjectId,
  codigo: "asistencia",
  descripcion: "Categorías de asistencia de la escuela",
  activa: true,
  parametros: {
    // "desde" es inclusivo y "hasta" exclusivo: 50 ≤ X < 85 → grave
    rangos: [
      { desde: 90, hasta: null, categoria: "esperado",    severidad: "ninguna" },
      { desde: 85, hasta: 90,   categoria: "reiterada",   severidad: "media" },
      { desde: 50, hasta: 85,   categoria: "grave",       severidad: "alta" },
      { desde: null, hasta: 50, categoria: "critica",     severidad: "critica" }
    ],
    // Meses (1–12) de cada semestre. ⏳ Confirmar con la escuela
    semestres: [
      { codigo: "S1", meses: [3, 4, 5, 6, 7] },
      { codigo: "S2", meses: [8, 9, 10, 11, 12] }
    ]
  }
}

{
  _id: ObjectId,
  codigo: "rendimiento",
  descripcion: "Umbrales de notas por área y promedio general",
  activa: true,
  parametros: {
    umbralAlto: 4.0,                 // promedio < 4.0 → alta
    umbralPreventivo: 4.5,           // 4.0 ≤ promedio < 4.5 → media (⏳ ¿5.0?)
    escalaNotas: [                   // categoría que se muestra en la ficha
      { desde: 6.0, categoria: "destacado" },
      { desde: 5.0, categoria: "bueno" },
      { desde: 4.0, categoria: "suficiente" },
      { desde: 1.0, categoria: "insuficiente" }
    ],
    decimalesPromedio: 1,            // ⏳ confirmar regla de redondeo de la escuela
    areasPrioritarias: ["lenguaje", "matematica"],
    general: {
      severidadMaximaSinArea: "media" // tope si Lenguaje y Matemática no tienen alerta
    }
  }
}
```

**`alertas`**: cada alerta detectada, con su historial.

```js
{
  _id: ObjectId,
  alumnoId: ObjectId,
  anio: 2026,
  tipo: "rendimientoArea",    // ver sección 5
  area: "matematica",         // cuando aplica
  severidad: "alta",          // "informativa" | "media" | "alta" | "critica"
  detalle: { promedio: 3.8, umbral: 4.0 },
  fechaDeteccion: ISODate,
  estado: "activa",           // "activa" | "enSeguimiento" | "cerrada"
  cerradaEn: null,
  cerradaPor: null,           // null en una alerta cerrada = la cerró el motor
  comentarioCierre: null
}
```

**`estadosAlumno`**: resumen materializado por alumno y año. Así el dashboard lee un solo documento por alumno en vez de recalcular todo en cada consulta.

```js
{
  _id: ObjectId,
  alumnoId: ObjectId,
  anio: 2026,
  cursoId: ObjectId,
  semaforo: "rojo",                  // "verde" | "amarillo" | "naranjo" | "rojo" | null (sin datos)
  categoriaAsistencia: "reiterada",
  porcentajeAsistencia: 87.3,
  periodoAsistencia: "2026-S2",      // semestre en curso, del que salen los dos de arriba
  promedios: { general: 4.9, lenguaje: 3.8, matematica: 5.2 },
  alertasActivas: [ObjectId],
  resumen: "Rendimiento bajo solo en Lenguaje · Inasistencia reiterada",
  calculadoEn: ISODate
}
```

**Implementación (PGT-27):** las tres colecciones están en `backend/src/alertas/`.

- La regla `asistencia` (`reglas-iniciales.ts`) se crea al iniciar la API si no existe, así que no pisa lo que se edite. ⏳ Todavía no hay API ni pantalla para editarla.
- `estadosAlumno` es único por `{ alumnoId, anio }`. `promedios` y `resumen` llegan con las alertas de rendimiento.

### 3.10 Otras colecciones

| Colección | Campos principales | Notas |
|-----------|-------------------|-------|
| `observaciones` | `alumnoId`, `autorId`, `tipo` (pedagogica, convivencia, psicosocial, pie, general), `texto`, `confidencial`, `fecha` | Las de tipo `psicosocial` y `pie` son **sensibles**. Para **crearlas o verlas** hay que tener `observaciones.verPsicosocial` o `pie.ver`, respectivamente. Sin esos permisos solo se crean las de tipo `pedagogica`, `convivencia` y `general`. **Implementado hoy:** ver la nota de abajo |
| `cargas` | `fuente` (miAulaNotas, miAulaAsistencia, letrapps, dia, nominaSige, sepa, simce), `nombreArchivo`, `usuarioId`, `estado`, `filasTotales`, `filasOk`, `errores[]` (`fila`, `campo`, `mensaje`), `iniciadaEn`, `finalizadaEn` | El archivo original **no** se conserva después de procesarlo |
| `usuarios` | `correo`, `nombre`, `rol`, `cursoIds[]`, `activo`, `ultimoAcceso` | Lista blanca: sin documento aquí no hay acceso. `cursoIds` son los cursos asignados; se usan cuando el rol tiene `alcance: "cursosAsignados"` |
| `roles` | `codigo`, `nombre`, `jerarquia`, `alcance` (`escuela` \| `cursosAsignados`), `permisos[]` | Editables por la Directora. `alcance` limita los datos que ve el rol (ver [sección 7.4](#74-alcance-por-curso)) |
| `aliasNombres` | `fuente`, `cursoId`, `clave`, `alumnoId`, `creadoPor` | Lo que el usuario resolvió en la vista previa de una carga (sección 6.2). Único por `{ fuente, cursoId, clave }`. `clave` es el nombre normalizado, no el texto del archivo |
| `registroAuditoria` | `usuarioId`, `accion`, `recurso`, `recursoId`, `alumnoId`, `ip`, `fecha` | Solo se agregan registros, nunca se editan. Se conservan por un tiempo definido (⏳ a acordar) |

**Observaciones, lo implementado (`backend/src/observaciones/`):**

- **Esquema:** `alumnoId`, `cursoId`, `anio`, `tipo`, `detalle` (máx. 1000 caracteres), `autorId`, `creadoEn` y `actualizadoEn`.
- **Tipos:** los cinco de la tabla (`TIPOS_OBSERVACION`). Las `psicosocial` exigen `observaciones.verPsicosocial` y las `pie`, `pie.ver`, tanto para crearlas como para verlas. El perfil del alumno las muestra y permite crearlas (`ObservacionesPerfil.tsx`).
- **Crear:** `POST /api/alumnos/:id/observaciones` con `{ tipo?, detalle, anio? }` y el permiso `observaciones.crear`. El tipo por defecto es `general`. Una `psicosocial` exige además `observaciones.verPsicosocial`, y una `pie`, `pie.ver` (si no, 403).
- **Alcance:** se guarda con el curso de la matrícula activa del alumno (la del `anio` pedido, si viene) que esté en el alcance del usuario. Si el alumno no está en sus cursos, responde 403. Si no existe, 404.
- **Leer:** solo en la ficha (`observaciones`, sección 9.1). No hay endpoint de listado ni de edición.
- ⏳ Crear una observación todavía **no** queda en `registroAuditoria`.

**Consulta de la auditoría:** `GET /api/auditoria?limite=100` con `auditoria.ver`. Devuelve los registros más recientes primero (`id`, `usuarioId`, `accion`, `recurso`, `recursoId`, `alumnoId`, `ip`, `fecha`). `limite` va de 1 a 200 (por defecto, 100). Todavía no filtra por usuario, acción ni fecha.

Las acciones y los recursos que se pueden registrar están en `backend/src/comun/auditoria.ts` (`ACCIONES_AUDITORIA` y `RECURSOS_AUDITORIA`):

- **Acciones:** `inicioSesion`, `cierreSesion`, `accesoDenegado`, `ficha.ver`, `carga.crear`, `alumno.ingresar`, `alumno.corregir`, `usuario.crear`, `usuario.actualizar` y `rol.actualizarPermisos`.
- **Una acción nueva** se agrega primero a esa lista. Para registrarla se emite `EVENTO_AUDITORIA_ACCESO` con un `NuevoRegistroAuditoria`.

---

## 4. Evaluaciones externas

### 4.1 Instrumentos

| Instrumento | Nivel de detalle | Áreas | Cursos | Momentos | Estado |
|-------------|-----------------|-------|--------|----------|--------|
| **Letrapps** | Por alumno | Lenguaje: es la **prueba de velocidad lectora** de la escuela (dominio lector: PPM, velocidad y calidad) | ⏳ a confirmar (hay muestra de 3°) | Mediciones numeradas (N° 1, N° 2…) | **MVP** (carga en PDF, PGT-11) |
| **DIA** (Agencia de Calidad) | Por alumno | Lectura y Matemática (el área socioemocional queda fuera de alcance) | ⏳ a confirmar (hay muestra de 3°) | Diagnóstico, monitoreo intermedio, cierre | **MVP** |
| **SEPA** (MIDE UC) | Por alumno | Lenguaje y Matemática | 2° básico | ⏳ a confirmar | **MVP** (⏳ formato de carga por definir) |
| **SIMCE** | Agregado de escuela | Lectura, Matemática (y otras según el año) | 4° todos los años; 6° y 8° se alternan | Anual | Módulo aparte, por definir |
| **Evaluaciones propias** | Por alumno | Configurable | Configurable | Configurable | Soportado por el catálogo |

Todos los detalles marcados con ⏳ se confirman con los archivos reales. El formato de cada instrumento está en la [sección 4.4](#44-formatos-recibidos).

### 4.2 Calendario del SIMCE

Según lo informado por la escuela:

| Año | Niveles evaluados |
|-----|-------------------|
| 2026 | 4° y 6° |
| 2027 | 4° y 8° |
| … | 4° todos los años; 6° en años pares y 8° en años impares (por verificar) |

El calendario **no se deja fijo en el código**: se guarda como configuración, porque la Agencia de Calidad puede cambiarlo.

### 4.3 Normalización a una escala común

Cada instrumento usa su propia escala: porcentaje de logro, categorías, palabras por minuto, puntaje estandarizado. Para que el motor de alertas los pueda combinar, cada resultado se traduce a un **nivel normalizado de 3 valores**:

| Nivel normalizado | Significado |
|-------------------|-------------|
| `bajo` | Bajo lo esperado; requiere apoyo |
| `medio` | Cerca de lo esperado; requiere monitoreo |
| `adecuado` | Logra lo esperado |

- La traducción la define `tiposEvaluacion.reglaNormalizacion`: un mapa de categorías, rangos numéricos o la comparación con el estándar del nivel.
- **Se guardan siempre ambos valores**: el resultado original (`resultados`) y el normalizado. La ficha muestra el dato original y las alertas usan el normalizado.
- Cada instrumento tiene **su propio criterio de medición**, y la traducción lo respeta:

| Instrumento | Criterio propio | Traducción propuesta |
|-------------|-----------------|----------------------|
| **Letrapps** | Categorías de velocidad y calidad, y un **estándar Mineduc** por nivel (tabla de abajo) | `estandarNivel` **solo sobre la calidad**: en el estándar o sobre él → `adecuado`; una categoría bajo él → `medio`; dos o más → `bajo`. ⏳ **Provisional**, a validar con la Jefa Técnica |
| **DIA** | Porcentajes por eje u OA. En monitoreo, además, el **nivel de logro oficial de la Agencia** por alumno (I, II, III) | `mapa` sobre el nivel de logro: I → `bajo`, II → `medio`, III → `adecuado`. El diagnóstico no trae nivel: queda sin clasificar y no alerta |
| **SEPA** | Porcentajes por eje, porcentaje del área y puntaje | ⏳ A definir cuando se tenga el formato de carga |

**Estándar Mineduc de Letrapps.** Lo muestran los gráficos de cada informe, como la línea "Estándar Mineduc". Se tomó de los informes de la Medición N° 1 de 1° a 8° (diciembre 2026) y vale para las tres mediciones. ⏳ No se sabe si cambia en las mediciones 2 y 3.

| Nivel | Velocidad | Calidad |
|-------|-----------|---------|
| 1° | Medio alta | Silábica |
| 2° | Medio alta | Palabra a palabra |
| 3°, 4° y 5° | Medio alta | Unidades cortas |
| 6°, 7° y 8° | Medio alta | Fluida |

- **La velocidad ya viene ajustada al nivel:** Letrapps la clasifica según el curso (95 ppm es "Muy rápida" en 2° y 120 ppm es "Muy lenta" en 7°), por eso su estándar es "Medio alta" en todos los niveles.
- **Por qué solo la calidad:** en los 204 alumnos de las muestras, la velocidad dejaba al 83% en `bajo` (28 de 29 en 7°), y el semáforo dejaría de distinguir a quién priorizar. Con la calidad queda: 70 `adecuado`, 71 `medio` y 63 `bajo` (31%). La velocidad se guarda y se muestra en la ficha.
- **1°:** el estándar de calidad es Silábica, así que un "No lector" queda en `medio` y no en `bajo`. ⏳ Confirmar con la escuela.

### 4.4 Formatos recibidos

Muestras anonimizadas que entregó la escuela (octubre y diciembre 2026). Las muestras **no se guardan en el repositorio**; aquí solo se describe su estructura.

> **Solo la nómina del SIGE trae el RUN.** Mi Aula y las evaluaciones externas identifican al alumno por nombre y n° de lista dentro del curso. Por eso esas cargas buscan a cada alumno por curso y nombre (ver [sección 6.2](#62-reglas-de-la-carga)), y la nómina es la que crea a los alumnos con su RUN.

#### Nómina de alumnos (SIGE)

- **Origen:** la "Lista de Curso" del **SIGE** (Ministerio de Educación), **no** Mi Aula. La muestra (diciembre 2026) es de 1° básico A, con 21 alumnos, y tiene el RUN, el nombre y la edad censurados.
- **Formato:** PDF con capa de texto, un archivo por curso (p. ej. `ListaCurso-110-1-A-1.pdf`), con el pie "SIGE - Ministerio de Educación" y "1 de 1".
- **Encabezado:**
  - "Establecimiento : 13557 ESCUELA BASICA REPUBLICA DE ITALIA" (RBD);
  - "Curso : 110 Enseñanza Básica 1° básico A". 110 es el código de enseñanza, y el curso trae letra, que se resuelve como en Letrapps y el DIA (sección 3.2);
  - "Profesor Jefe", que no se lee.
- **Tabla, una fila por alumno:**

| Columna | Ejemplo (inventado) | Uso |
|---------|---------------------|-----|
| N/L | 1 | identifica la fila en la vista previa (solo de apoyo) |
| RUN | 12345678-5 | `rut`, o `ipe` si empieza en 100 millones |
| Nombre | PÉREZ SOTO ANA MARÍA | `apellidoPaterno`, `apellidoMaterno` y `nombres` |
| Edad 31 Marzo | 6 | **no se lee** (minimización) |
| Fecha Incorporación | 01/03/2026 | fecha de ingreso de la matrícula |
| Comuna | COQUIMBO | **no se lee** (minimización) |
| Observaciones | RET. 10/07/2026 | retiro y su fecha |

- **RUN:**
  - solo el número y el DV, sin puntos y con guion: "12345678-9";
  - los alumnos sin RUN chileno traen su **IPE** en la misma columna y con el mismo formato. Se distinguen porque el número empieza en **100 millones** ("100xxxxxx-y");
  - se guarda en `rut` o en `ipe` según ese rango.
  - ⏳ Confirmar que el DV del IPE también se calcula con módulo 11.
- **Nombre:**
  - una sola columna, en **mayúsculas, sin comas** y separado por espacios;
  - el orden es **apellido paterno, apellido materno y nombres**;
  - los nombres pueden ser uno, dos o tres, y los compuestos van unidos con guion;
  - se corta así: la 1.ª palabra es el apellido paterno, la 2.ª el materno y el resto, los nombres.
  - ⏳ Un apellido de varias palabras ("DE LA FUENTE") o un alumno con un solo apellido quedarían mal cortados. Eso **no** afecta la identificación, porque se hace por RUN, y `claveNombre` ignora el orden y trata el guion como un espacio. Solo se vería mal el nombre, y se corrige con `PATCH /api/alumnos/:id`.
- **Fecha de incorporación:** casi todas son del 01 al 03/03, pero la muestra trae ingresos el 08/04 y el 09/07. Sirve para los alumnos que llegan a mitad de año (sección 3.1).
- **Retiro:** "RET. dd/mm/aaaa" en Observaciones. La matrícula queda `retirada`, con su fecha. Es la única marca que trae la muestra.
- **Año:** no viene explícito. Se toma de las fechas de incorporación o lo elige el usuario al subir el archivo, como en Letrapps.
- ⏳ **Por confirmar:**
  - si un nombre largo ocupa dos líneas (en la muestra todos caben en una);
  - cómo sigue un curso de más de una página. En otros documentos de la escuela, la tabla sigue sin repetir el encabezado. El lector debe aceptar las dos formas, como el de la asistencia.
- **Implementación:**
  - **Listo (PGT-22, parte 1):** el lector (`cargas/parsers/nomina-sige.parser.ts`) y el generador de nóminas ficticias (`npm run nomina-ficticia -- 3 2026`). El IPE se valida solo en formato (⏳ DV).
  - **Listo (PGT-22, parte 2):** la carga en el backend (fuente `nominaSige`, sección 6.2.1), que crea y matricula por RUN o IPE, marca los retiros y guarda `fechaIngreso` y `fechaRetiro` en la matrícula.
  - ⏳ Falta la pestaña del frontend.
  - Los nombres se guardan **tal como vienen, en mayúsculas**. A un alumno que ya existe no se le cambian.
- **Casos conocidos (⏳ por resolver):**

| Caso | Qué pasa | Qué hacer mientras | Arreglo propuesto |
|------|----------|--------------------|-------------------|
| **Un alumno con IPE recibe RUN** (p. ej. un alumno migrante que regulariza su situación) | La carga lo busca solo por el número que trae el archivo. Como no lo encuentra por el RUN nuevo, **lo crea de nuevo**: el mismo alumno queda dos veces, activo en el mismo curso. Las cargas que identifican por nombre (asistencia, DIA, Letrapps) lo ven **ambiguo**, y su historial queda partido en dos registros. | En la vista previa sale como `nuevo` aunque ya exista. **Antes de confirmar**, agregarle el RUN al alumno existente con `PATCH /api/alumnos/:id`. Así la carga lo encuentra. | Si no se encuentra por RUN, buscar en el curso a un alumno con IPE y el mismo `claveNombre`, y marcar la fila como "posible mismo alumno". Conviene hacerlo **antes de cargar datos reales**. |
| **La matrícula no guarda su `cargaId`** | La asistencia y los resultados sí guardan la carga que los creó, pero las matrículas no. La auditoría registra quién subió la nómina y cuándo (`carga.crear`), pero **no qué alumnos cambió**. Por eso no se puede revertir automáticamente una carga equivocada (p. ej. una nómina antigua que reactiva un retiro). | Volver a subir la nómina correcta: la carga deja cada matrícula como dice el archivo. Corregir a mano lo que haga falta. | Agregar `cargaId` a `Matricula` y guardarlo al crear, matricular o actualizar. |
| **Retirados con alertas** | El motor de alertas recalcula solo a los alumnos activos. Las alertas y el semáforo que un alumno tenía antes de su retiro quedan como estaban. | No afecta los listados, el resumen del curso ni el dashboard, que solo cuentan a los activos. La ficha del retirado sigue mostrando su último semáforo. | Cerrar las alertas de un alumno al retirarlo. |

#### Notas: reporte semestral de la escuela

> **⏳ Por decidir después del MVP (diciembre 2026):**
>
> - **El problema** no es leer un archivo, sino **conseguir las notas con la frecuencia necesaria**. La escuela las ingresa periódicamente en **Mi Aula**, pero Mi Aula **no permite exportarlas**. El único documento con notas por alumno es el **reporte semestral** descrito abajo, que arma la escuela. Se encontró en un drive compartido y su fuente no está confirmada. Con una sola carga por semestre, una alerta de rendimiento llegaría tarde.
> - **Opción propuesta:** que la escuela arme **un Excel a partir de los registros de calificaciones de Mi Aula** y lo suba manualmente con la frecuencia que se acuerde (p. ej. mensual).
>   - **Formato:** por definir con la escuela. Una plantilla propia, con curso, N° de lista, apellidos, nombres y un promedio o notas de Lenguaje y Matemática, sería lo más simple de leer y de llenar.
>   - **Antes de implementarlo** hay que acordar quién la llena, cada cuánto y si trae promedios o notas parciales.
> - **Otra opción:** leer el reporte semestral tal como está. El formato ya está descrito abajo, pero solo da dos datos por año.
>
> Mientras no se decida, **no hay carga de notas**. Por eso no hay alertas de rendimiento por área (PGT-28), ni notas en la ficha ni promedios en el dashboard.

- **Formato:** PDF "ANÁLISIS DE NOTAS POR CURSO", uno por curso y semestre, carta vertical (612 × 792 pt). Tiene capa de texto. La muestra (8° A, primer semestre 2026) trae los nombres y las notas censurados.
- **Encabezado:**
  - "ESCUELA BÁSICA REPÚBLICA DE ITALIA" y "FECHA REPORTE: 18-06-2026", arriba a la izquierda;
  - el título y "8° Básico A | PRIMER SEMESTRE 2026", que dan el curso, el semestre (`2026-S1`) y el año.
  - La fecha muestra que el reporte puede ser de **mitad de semestre**: volver a cargarlo debe actualizar el promedio, no duplicarlo.
- **Tabla, una fila por alumno:**

| Columna | Ejemplo | Uso |
|---------|---------|-----|
| N° | 1 | n° de lista (solo de apoyo). Faltan números, probablemente de alumnos retirados |
| APELLIDOS | PÉREZ SOTO (inventado) | identifica al alumno, junto con los nombres. No trae RUT |
| NOMBRES | ANA MARÍA (inventado) | ídem |
| Una columna por asignatura | 5.4 | el **promedio del semestre** en esa asignatura (`calificaciones.tipo: "promedioPeriodo"`, sección 3.4). **No** trae las notas parciales |
| PROMEDIO | 5.7 | **no se lee** (se puede calcular) |
| NOTAS DEFICIENTES | 3 | **no se lee** (minimización) |

- **Asignaturas:**
  - los títulos van **rotados en 90°**, cada uno como un texto con su posición x (p. ej. `LENGUA Y LITERATURA` en x 330 y `MATEMÁTICA` en x 408);
  - **el orden cambia entre cursos**, así que las columnas se identifican **por el título**, nunca por la posición;
  - cada título se busca en las asignaturas del curso (`nombresNormalizados`, sección 3.3), y para el MVP se leen solo las de `area` `lenguaje` o `matematica`. El catálogo ya reconoce "Lengua y Literatura" (7° y 8°) y "Lenguaje y Comunicación" (1° a 6°) como `LEN`, y "Matemática" como `MAT`.
- **Valores:** nota con **punto decimal** (5.4). Una asignatura sin nota queda con la **celda en blanco**, que es "sin resultado", nunca 0.
- **Pie de la tabla:** "PROMEDIOS DE CURSO POR ASIGNATURA" y los porcentajes por tramo (1–3,9; 4–4,9; 5–5,9; 6–7). El lector se detiene ahí, y no se guardan.
- **Alcance:** 1° a 8° básico. ⏳ PK y K: no hay muestra (usan conceptos en vez de notas). Ningún nivel pasa de una página hoy, pero ⏳ no se sabe cómo sigue un curso más grande.

#### Asistencia mensual (Mi Aula)

- **Formato:** PDF "Registro de asistencia" (`RPTInformeAsistenciaMensual`), uno por curso y mes, A4 apaisado. Tiene capa de texto. Una tabla larga sigue en la página 2, que **no** repite el encabezado de columnas.
- **Encabezado:** título "REGISTRO DE ASISTENCIA - 1° Básico A" (en cada página) y, solo en la página 1, "MES: SEPTIEMBRE DE: 2026".
- **Tabla, una fila por alumno:**

| Columna | Ejemplo | Uso |
|---------|---------|-----|
| N° | 1 | identifica la fila en la vista previa (solo de apoyo) |
| Nombre Alumno | APELLIDOS NOMBRES, en mayúsculas; los largos ocupan dos líneas | se usa para identificar al alumno; no se guarda |
| 1 … 30 (31) | una marca por día | **no se lee** (minimización) |
| Asistencia | 15 | `diasPresente` |
| Inasistencia | 2 | `diasTrabajados` = Asistencia + Inasistencia |

- **Marcas por día** (deducidas de la muestra, ⏳ confirmar la leyenda con la escuela): `.` presente, `X` ausente, `F` feriado, `/` sin clases o sin matrícula. ⏳ No se sabe cómo vienen los atrasos ni las inasistencias justificadas.
- **Filas con 0 y 0:** alumnos de la nómina que no tuvieron matrícula ese mes (todas las marcas `/`). Se tratan como "sin resultado", nunca 0%.
- **Pie:** filas "- ASIST", "- INASIST" y "- MATRIC" con los totales por día. El lector se detiene ahí.
- **No trae RUT.** ⏳ PK y K: falta una muestra (el lector solo reconoce "N° Básico X").

#### Letrapps (dominio lector)

- **Formato actual:** informe PDF por curso y medición ("Informe por curso · Gráfico de Barras · Dominio Lector"). El PDF tiene una capa de texto, así que se puede leer. ⏳ Consultar si Letrapps permite exportar a `.xlsx`; si lo permite, se prefiere ese formato.
- **Encabezado:** escuela, curso ("3° Básico A"), **medición** ("Medición N° 1"), **texto leído** ("Lectura: Cómo plantar un árbol") y avance ("Resultados 22 de 22 estudiantes · 100% de avance").
- **Tabla, una fila por alumno:**

| Columna | Ejemplo | Campo interno |
|---------|---------|---------------|
| `#` | 1 | n° de lista (solo de apoyo) |
| Nombre del Estudiante | APELLIDOS NOMBRES, en mayúsculas | se usa para identificar al alumno; no se guarda como dato del resultado |
| PPM | "66 ppm" | `ppm` (número; se quita " ppm") |
| Velocidad | "Lenta" | `velocidad` |
| Calidad | "Palabra a Palabra" | `calidad` |

- **Categorías de velocidad**, de menor a mayor: No Lector, Muy lenta, Lenta, Medio baja, Medio alta, Rápida, Muy rápida.
- **Categorías de calidad**, de menor a mayor: No Lector (NL), Silábica (SL), Palabra a Palabra (PP), Unidades Cortas (UC), Fluida (FL).
- **Estándar Mineduc:** los gráficos del informe muestran la categoría esperada para el nivel. La tabla de 1° a 8° está en la sección 4.3.
- **Ojo:** una tabla larga puede seguir en la página siguiente, así que el parser debe leer todas las páginas antes de los gráficos. El orden en que pdf.js entrega los textos de la página 2 varía entre informes (en 3°, la fila sale antes que el encabezado repetido; en 6°, con 3 filas en la página 2, también). Por eso el lector ubica cada fila por su `#`, no por el orden. Se probó con los informes censurados de 1° a 8° (medición 1): lee todas las filas, incluidas las de la página 2 de 6°.
- **No trae el año ni la fecha** en ninguna parte: lo elige el usuario al cargar.
- La columna Calidad va **centrada**, así que sus textos empiezan a la izquierda de su título: velocidad y calidad se leen por orden, no por posición de columna.
- **Ausentes:** no aparecen en la tabla. El `#` salta (p. ej. en 1° faltan el 12 y el 16, "17 de 19 estudiantes"). Una fila con nombre y sin PPM, que no se ha visto, se trata igual como "sin resultado".
- ⏳ PK y K: falta una muestra (el lector solo reconoce "N° Básico X").

#### DIA (Agencia de Calidad)

- **Formato:** `.xlsx`, un archivo por curso y área, con una sola hoja.
- **Encabezado:** fila 5 "Establecimiento", fila 6 "Curso" ("3 A"), fila 7 "Fecha de descarga de este reporte" ("23/04/2026 17:09:32").
- **Tabla:** encabezados en la fila 13 y datos desde la fila 14. La fila 12 es un título combinado sobre las columnas de resultados.
  - Columnas fijas: "Número de Lista" y "Nombre del Estudiante".
  - **Lectura:** título "EJES DE HABILIDAD" y columnas Localizar, Interpretar y relacionar, Reflexionar.
  - **Matemática (diagnóstico):** título "Porcentaje de respuestas de cada estudiante según aprendizajes previos que son clave para abordar los OA basales del nivel actual" y una columna por OA (OA2, OA3, OA5…; en 3° son 12). Los OA cambian según el nivel.
  - **Matemática (monitoreo):** título "EJES TEMÁTICOS" y una columna por eje: Números y operaciones, Patrones y álgebra, Geometría, Medición, Datos y probabilidades (claves `numerosOperaciones`, `patronesAlgebra`, `geometria`, `medicion`, `datosProbabilidades`).
  - **Monitoreo (Lectura y Matemática):** al final, la columna **"NIVEL DE LOGRO"**, con `nivel I`, `nivel II` o `nivel III`. Es la clasificación oficial de la Agencia: I "no logran alcanzar los aprendizajes mínimos", II "logran alcanzar parcialmente", III "logran alcanzar satisfactoriamente". Se guarda como `nivelLogro` (`nivelI`, `nivelII`, `nivelIII`). Un texto distinto es error de fila.
- **Valores:** porcentajes guardados **como texto con coma decimal** ("73,08"). Se convierten a número.
- **No viene en el archivo:** el momento y el año. El momento lo elige el usuario al subir el archivo, y se valida con el formato: un diagnóstico con "NIVEL DE LOGRO" o un monitoreo sin esa columna se rechazan (400). El área se reconoce por el título de la fila 12 ("EJES TEMÁTICOS" es Matemática), y el usuario la confirma en la vista previa.
- **El nivel de la Agencia no es el promedio de los ejes:** en Lectura de 2°, un alumno con 100, 69 y 75 quedó en nivel II, y otro con 100, 92 y 50, en nivel III. Por eso se usa el nivel del archivo y no un corte sobre `porcentajeLogro`.
- **Muestras de monitoreo 2026** (Lectura 2° y 3°, Matemática 2°; nombres vacíos): Lectura 2° 2/14/2 alumnos en los niveles I/II/III, Lectura 3° 1/17/1 y Matemática 2° 1/10/13. Coinciden con el gráfico de torta del informe PDF de la Agencia, que no hace falta cargar.
- **Cierre: fuera del MVP.** No hay archivos de cierre en el drive de la escuela. Mientras tanto, la carga de cierre acepta el archivo con o sin "NIVEL DE LOGRO"; cuando haya una muestra, confirmar el formato y exigir la columna como en el monitoreo.
- **Solo `.xlsx`.** Los diagnósticos del drive vienen en **`.xls`** (formato antiguo), que `exceljs` no lee. Se convierten a mano: abrir en Excel → Guardar como → Libro de Excel (`.xlsx`). Al subir un `.xls`, la API y el frontend responden "El archivo es .xls (formato antiguo): ábralo en Excel y guárdelo como .xlsx". Se probó con los diagnósticos de 5° convertidos (Lectura, 27 filas; Matemática, 18 OA y 26 filas): se leen sin cambios. Leer `.xls` directamente queda para después del MVP: la única librería conocida (SheetJS) tiene vulnerabilidades en su versión de npm, y las corregidas solo se publican en su sitio.
- Faltan algunos n° de lista (alumnos que no rindieron), así que **no** se puede suponer una lista correlativa.

#### SEPA (MIDE UC)

- **Formato actual:** solo informes PDF, con una tabla por alumno y un gráfico de distribución. La muestra recibida es una **imagen**, sin texto que se pueda leer.
- **Contenido (Lenguaje):** porcentaje por eje (exp: información explícita, imp: información implícita, sgl: sentido global, sce: situación comunicativa y elementos estructurales), "Porcentaje Lenguaje" y "Puntaje Lenguaje". Además trae filas de "Promedio del curso" y "Promedio sin NEEP", y una escala de colores de 0% a 100%.
- **Marcas del informe:** NEEP (necesidad educativa especial permanente), "A" (ausente o sin respuestas válidas) y (\*) (RUT erróneo). La marca NEEP es un **dato sensible PIE y no se importa** (minimización). "A" se registra como "sin resultado".
- ⏳ **Pendiente:** consultar si la plataforma SEPA permite descargar en Excel, y conseguir el informe de Matemática. Mientras tanto no se implementa el parser. Si no hay Excel, la alternativa es ingresar los datos a mano.

#### SIMCE

- Fuera del foco del MVP (módulo aparte). Al ser pocos datos agregados al año, se propone ingresarlos a mano.

---

## 5. Motor de alertas

### 5.1 Principios

- **Reglas configurables:** los umbrales viven en `reglasAlerta` y la Directora o Jefe Técnico los pueden ajustar sin programar.
- **Explicables:** cada alerta guarda en `detalle` los datos que la generaron, como el promedio y el umbral. La idea es que el personal entienda *por qué* salta una alerta.
- **Materializadas:** el resultado se guarda en `alertas` y `estadosAlumno`, así el dashboard es rápido.

### 5.2 Reglas

#### a) Asistencia

Criterios entregados por la escuela:

| % asistencia | Categoría | Severidad | Semáforo |
|--------------|-----------|-----------|----------|
| ≥ 90% | **Esperado** | — | 🟢 verde |
| 85% ≤ X < 90% | **Inasistencia reiterada** | media | 🟡 amarillo |
| 50% ≤ X < 85% | **Grave** | alta | 🟠 naranjo |
| < 50% | **Crítica** | crítica | 🔴 rojo |

- Los rangos se escriben como **intervalos continuos**: se usa `< 90%` en vez de "hasta 89%" y `< 85%` en vez de "hasta 84%". Así ningún porcentaje con decimales queda sin categoría (p. ej. 89,5% o 84,7%).
- **Exactamente 50%** cuenta como "Grave" (confirmado por la escuela).
- **El porcentaje se calcula por semestre** (confirmado). La categoría del alumno es la del semestre en curso. Los semestres anteriores quedan en el historial de la ficha.
- **Semestres:** S1 = marzo a julio y S2 = agosto a diciembre, configurables en la regla. Enero y febrero no cuentan. ⏳ Confirmar con la escuela.
- **Semestre en curso:** el último del año con datos del alumno (no depende de la fecha del sistema). Se suman los días presentes y trabajados de sus meses, en cualquier curso.

#### b) Rendimiento por área (notas)

**Escala de notas de la escuela.** Se muestra en la ficha junto a cada promedio. Los rangos y nombres se configuran en `reglasAlerta`:

| Rango | Categoría | Nota |
|-------|-----------|------|
| 6.0 – 7.0 | **Destacado** | Criterio de la escuela |
| 5.0 – 5.9 | **Bueno** | La escuela lo llama "suficiente"; en Chile se suele llamar "bueno". ⏳ Confirmar el nombre |
| 4.0 – 4.9 | **Suficiente** | La escuela no le da nombre; en Chile se suele llamar "suficiente". ⏳ Confirmar el nombre |
| 1.0 – 3.9 | **Insuficiente** | Criterio de la escuela |

- ⏳ **Redondeo:** confirmar si los promedios se redondean a un decimal como es habitual (p. ej. 3,95 → 4,0). El cálculo usa la misma regla que la escuela, para no generar discrepancias con Mi Aula.

**Alertas.** Se importan las notas de **todas** las asignaturas. Con ellas se calculan tres promedios por alumno: **Lenguaje** (asignaturas con `area: "lenguaje"`), **Matemática** (`area: "matematica"`) y **general** (todas). Las asignaturas con `area: "otra"` no generan alertas propias; solo cuentan en el promedio general.

**Lenguaje y Matemática** son la prioridad:

| Condición | Severidad |
|-----------|-----------|
| Promedio < 4.0 | alta |
| 4.0 ≤ promedio < 4.5 (umbral preventivo) | media |

**Promedio general**, con un tope de severidad:

| Condición | Severidad |
|-----------|-----------|
| Promedio general < 4.5 y Lenguaje y Matemática **sin** alerta | media (**tope**: como máximo 🟡 amarillo) |
| Promedio general < 4.0 y Lenguaje o Matemática **con** alerta | alta |
| 4.0 ≤ promedio general < 4.5 y Lenguaje o Matemática **con** alerta | media |

- **Por qué el tope:** el promedio general se tiene en cuenta, pero por sí solo no enciende el naranjo ni el rojo. Esos colores quedan para Lenguaje, Matemática, la asistencia y las evaluaciones externas, que son la prioridad de la escuela.
- **"Solo en Lenguaje" / "Solo en Matemática":** si hay alerta en un área y no en la otra, el resumen del alumno lo dice explícitamente (p. ej. *"Rendimiento bajo solo en Lenguaje"*).
- **Solo el promedio general bajo:** el resumen lo aclara, p. ej. *"Promedio general bajo (Lenguaje y Matemática dentro de lo esperado)"*.
- Los umbrales (4.0 / 4.5) y el tope se configuran en `reglasAlerta` (ver [sección 3.9](#39-colecciones-de-alertas)).
- ⏳ **Umbral preventivo:** está en 4.5. Falta decidir con la escuela si se amplía a todo el rango "Suficiente" (4.0 – 4.9), es decir, `umbralPreventivo: 5.0`. Es un cambio de configuración, no de código.
- **PK y K:** no tienen notas numéricas, así que la regla usa los conceptos (p. ej. mayoría de "Por lograr"). ⏳ Se define al ver el formato de Mi Aula para estos niveles.

#### c) Evaluaciones externas

| Condición | Severidad |
|-----------|-----------|
| Último resultado del área (DIA, Letrapps o SEPA) en nivel `bajo` | alta |
| Último resultado en nivel `medio` y anterior también `medio` o peor | media |

**Implementación (provisional, a validar con la Jefa Técnica):** `EvaluadorEvaluacionesExternas` (`backend/src/alertas/evaluadores/`), con la regla `evaluacionesExternas`:

```javascript
parametros: { severidadBajo: "alta", severidadMedio: "media", medioSoloSiSeRepite: true }
```

- **Una alerta por instrumento y área**, no una por área. `tipo` es el código del instrumento en minúsculas (`letrapps`, después `dia` o `sepa`). Hoy tienen nivel normalizado Letrapps y el DIA de monitoreo (el diagnóstico no trae nivel), sin cambios en el evaluador.
- **"Último" y "anterior"** son mediciones del **mismo año**, en el orden de `tiposEvaluacion.momentos`, no en el de carga. Un ausente no tiene resultado, así que se compara con la medición anterior que sí tenga.
- **Con `medioSoloSiSeRepite: false`**, un `medio` siempre alerta.
- **`detalle`:** `{ instrumento, momento, nivelNormalizado, momentoAnterior, nivelAnterior }`.
- **Datos:** el motor trae en una consulta por curso los resultados del año con nivel normalizado (`EvaluacionesService.listarParaAlertas`). Un alumno con resultados, pero sin alerta, queda en 🟢 y no en "sin datos".
- **Ejemplos** (M = medición):

| M1 | M2 | M3 | Después de M1 | Después de M2 | Después de M3 |
|----|----|----|---------------|---------------|---------------|
| bajo | medio | adecuado | 🟠 | 🟡 | 🟢 |
| medio | medio | medio | 🟢 | 🟡 | 🟡 |
| adecuado | medio | bajo | 🟢 | 🟢 | 🟠 |
| medio | adecuado | medio | 🟢 | 🟢 | 🟢 |

#### d) Alertas cruzadas

- **Baja asistencia + bajo rendimiento:** si hay alerta de asistencia (reiterada o peor) y además alerta de rendimiento en Lenguaje o Matemática, la severidad **sube un nivel**. Es el caso central de la problemática. La alerta de promedio general con tope no hace subir el nivel.
- **Discrepancia entre notas y evaluaciones externas:** promedio del área ≥ 5.0, pero el resultado externo de la misma área está en nivel `bajo`, o al revés. Severidad **informativa**: no es necesariamente un problema del alumno, pero muestra las *discrepancias* entre fuentes que motivaron el proyecto.

#### e) Tendencia

- Baja del promedio de un área **≥ 0,5 puntos** entre semestres consecutivos → severidad media.
- Baja de la asistencia de una categoría a otra peor entre semestres → informativa. Si Mi Aula entrega el detalle mensual, también se puede comparar mes a mes dentro del semestre.

### 5.3 Semáforo del alumno

El semáforo de `estadosAlumno` corresponde a la **severidad más alta** entre sus alertas activas:

| Severidad máxima | Semáforo |
|------------------|----------|
| ninguna / informativa | 🟢 verde |
| media | 🟡 amarillo |
| alta | 🟠 naranjo |
| crítica | 🔴 rojo |

Si ningún tipo de alerta tiene datos del alumno, el semáforo es `null` (**sin datos**), nunca verde.

### 5.4 Cuándo se recalcula

1. **Después de cada carga:** al terminar el job de carga se encola un job `recalcularAlertas` en BullMQ, solo con los alumnos afectados.
2. **Al cambiar una regla:** se recalculan todos los alumnos del año en curso.
3. **Recálculo manual** desde la administración, por si algo queda inconsistente.

Una alerta que deja de cumplirse se **cierra automáticamente** y queda en el historial. El personal también puede ponerla en seguimiento o cerrarla con un comentario.

**Implementación (PGT-27):**

- **Un evaluador por tipo de alerta** (`backend/src/alertas/evaluadores/`), hoy solo el de asistencia. El motor (`motor-alertas.service.ts`) los corre, los concilia con las alertas abiertas (por tipo y área) y calcula el semáforo. Una alerta que sigue cumpliéndose conserva su estado y su fecha de detección, y actualiza `severidad` y `detalle`. Si su regla está inactiva, el evaluador se salta y sus alertas abiertas se cierran.
- **Después de cada carga** con al menos una fila guardada, `CargasService` emite `carga.confirmada` y se recalculan los alumnos con matrícula activa en ese curso. Se hace dentro de la petición, todavía sin BullMQ. Si falla, la carga no se pierde: se registra el `cursoId` en los logs.
- **Recálculo manual:** `npm run recalcular-alertas -- 2026` (todos los cursos del año). Es también la forma de aplicar un cambio de regla y de calcular lo cargado antes del motor. ⏳ Falta hacerlo desde la administración.
- ⏳ Faltan poner en seguimiento y cerrar a mano (`alertas.gestionar`).

---

## 6. Carga de datos

### 6.1 Flujo

```text
 Usuario sube archivo ─▶ POST /api/cargas (multipart, fuente = miAulaNotas | …)
                             │
                             ├─ crea documento en `cargas` (estado: pendiente)
                             └─ encola job "procesarCarga" en BullMQ
                                          │
                         Worker ◀─────────┘
                           1. Lee XLSX/CSV con el parser de la fuente
                           2. Mapea columnas → campos internos (descarta el resto)
                           3. Valida cada fila (RUT, curso, asignatura, rangos)
                           4. Upsert de filas válidas; registra errores por fila
                           5. Borra el archivo temporal
                           6. Estado: completada | completadaConErrores | fallida
                           7. Encola "recalcularAlertas" (alumnos afectados)
                                          │
 Frontend consulta GET /api/cargas/:id ◀──┘  (avance e informe de errores)
```

### 6.2 Reglas de la carga

- **Un parser por fuente:** nómina del SIGE, notas (reporte semestral), Mi Aula asistencia, Letrapps, DIA y SEPA. La nómina del SIGE, el reporte semestral de notas, la asistencia de Mi Aula, Letrapps y el DIA ya tienen formato conocido (sección 4.4). ⏳ Cómo se cargan las notas queda por decidir después del MVP (sección 4.4), y ⏳ SEPA sigue pendiente de formato. El SIMCE se ingresa a mano.
- **Vista previa:** antes de confirmar, el usuario puede validar el archivo y ver cuántas filas se cargarían y qué errores hay, sin guardar nada.
- **Validación del RUT:** se normaliza (quita puntos, espacios y pasa el DV a mayúscula) y se valida el dígito verificador. Un RUT inválido es error de fila, no de todo el archivo.
- **Alumnos:** un alumno que no existe se crea desde la carga de la **nómina del SIGE**, que es la fuente oficial de matrícula y la única que trae el RUN (formato en la sección 4.4, carga en la 6.2.1). Las cargas de Mi Aula y de evaluaciones externas **no** crean alumnos.
- **Identificación en evaluaciones externas** (Letrapps, DIA, SEPA), que no traen RUT (sección 4.4). El alumno se busca entre **todos los matriculados en el curso** ese año, incluidos los retirados y trasladados (rindieron mientras estaban en el curso), en este orden:
  1. por RUT, si el archivo lo trae;
  2. por **nombre normalizado**: sin tildes ni signos, en mayúsculas, con espacios simples y sin importar el orden de nombres y apellidos;
  3. el **n° de lista** solo sirve para desempatar. Nunca identifica por sí solo, porque cambia cuando entran o se retiran alumnos.
  
  Si no hay coincidencia o hay más de un candidato, la fila aparece en la **vista previa** para que el usuario elija al alumno o la descarte. Al resolver, el usuario solo puede elegir alumnos con matrícula **activa** en el curso. Lo que elige se guarda como un alias del nombre en esa fuente y ese curso (`aliasNombres`), para no volver a preguntarlo en las cargas siguientes. El nombre que trae el archivo se usa solo para identificar al alumno y no se guarda en el resultado.
- **Valores especiales:** la marca de ausente (p. ej. "A" en SEPA, o un alumno que no aparece en el archivo) se registra como "sin resultado", nunca como 0%. En Letrapps, "No Lector" con 0 ppm **sí** es un resultado.
- **Alcance por curso:** si quien sube el archivo tiene un rol con `alcance: "cursosAsignados"` (p. ej. `docente`), las filas de cursos que no tiene asignados se marcan como **error de fila** y no se cargan. Esto incluye la creación de alumnos desde la nómina del SIGE.
- **Idempotencia:** se usan upserts sobre las claves únicas (sección 3). Cargar dos veces el mismo archivo no duplica datos.
- **Minimización:** solo se leen las columnas mapeadas y el resto se descarta. El archivo original se elimina después de procesarlo.
- **Trazabilidad:** cada dato guarda el `cargaId` que lo originó.

### 6.2.1 Implementación de la carga de evaluaciones externas (PGT-54)

Código en `backend/src/cargas/`, con una **estrategia por fuente**:

- **`CargasService`** elige la estrategia según `fuente`, registra la carga en `cargas` y la audita.
- **`estrategias/procesador-carga.base.ts`** (`ProcesadorCargaBase`) tiene el flujo común: resolver el curso, revisar el alcance, identificar a los alumnos (sección 6.2) y aplicar las resoluciones. Trae a los alumnos del curso en una sola consulta y los busca en memoria.
- **`estrategias/dia.estrategia.ts`** (`DiaEstrategia`) aporta lo propio del DIA: leer el archivo con `parsers/dia.parser.ts` (busca las filas por su texto, "Curso", "Fecha de descarga", "Nombre del Estudiante", y no por número fijo), armar los datos de la vista previa y guardar en `resultadosEvaluacion`.
- **`estrategias/mi-aula-asistencia.estrategia.ts`** (`MiAulaAsistenciaEstrategia`, PGT-8): lee el PDF con `parsers/asistencia.parser.ts` (`pdfjs-dist` 3, con `isEvalSupported: false`) y guarda en `asistencias`. Ubica las columnas por el texto del encabezado de la página 1 y agrupa cada fila desde su N°, porque los nombres largos ocupan dos líneas. El **momento** de la carga es el mes del archivo (`"2026-09"`) y el **área** es `null`.
- **`estrategias/letrapps.estrategia.ts`** (`LetrappsEstrategia`, PGT-11): lee el PDF con `parsers/letrapps.parser.ts` (comparte con la asistencia el extractor de texto `parsers/pdf.ts`) y guarda en `resultadosEvaluacion` con área `lenguaje` y `resultados: { ppm, velocidad, calidad, textoLeido }`. El usuario elige el **año** (`anio`, porque el archivo no lo trae) y la **medición** (`momento`), que se compara con la "Medición N° X" del archivo. Las categorías se guardan como en la sección 3.6; una desconocida es error de esa fila.
- Cada estrategia que extiende la base decide dónde guarda (`guardarFilas`).
- **`estrategias/nomina-sige.estrategia.ts`** (`NominaSigeEstrategia`, PGT-22): **no** extiende la base, porque identifica por RUN o IPE y crea alumnos (ver abajo).
- **Cada estrategia declara su `permiso`, su `extension` y su `firmaBytes`** (el DIA: `cargas.evaluaciones` y `.xlsx`; Letrapps: `cargas.evaluaciones` y `.pdf`; la asistencia: `cargas.asistencia` y `.pdf`; la nómina: `alumnos.gestionar` y `.pdf`). Los endpoints de `/api/cargas` solo exigen sesión (`@SoloAutenticado`), y `CargasService` revisa el permiso, la extensión y que los primeros bytes del archivo correspondan a su formato (`firmas-archivo.ts`, `FIRMAS_ARCHIVO`). Si no corresponden, responde 400.
- **Registro:** las estrategias se inyectan juntas con el token `ESTRATEGIAS_CARGA` (`cargas.module.ts`), y `CargasService` arma el mapa por `fuente`. Los lectores de PDF comparten `parsers/pdf-layout.ts` (agrupar por página y por línea). El historial y el detalle muestran solo las cargas de las fuentes y los cursos que el usuario puede ver.
- **Alias de nombres** (sección 6.2): `ProcesadorCargaBase` busca primero el alias de la fuente y el curso y, si no hay, por nombre. Un alias solo vale mientras el alumno siga matriculado en el curso ese año. Al confirmar, cada fila resuelta con un alumno guarda su alias; las descartadas (`null`) no.

**Nómina del SIGE (PGT-22).** `NominaAlumnosService.planificarNomina` (`backend/src/alumnos/nomina-alumnos.service.ts`) decide qué hacer con cada fila, sin guardar nada (vista previa y confirmación), y `aplicarNomina` lo guarda con `save()`. El **año** es `anio` o, si no viene, el de las fechas de incorporación. El curso y el alcance se revisan como en las demás cargas.

| Situación del alumno (por RUT o IPE) | `accion` |
|--------------------------------------|----------|
| No existe | `crear`, con la matrícula `activa`, o `retirada` si trae "RET." |
| Matriculado en este curso ese año, con las mismas fechas y estado | `sinCambios` |
| Matriculado en este curso ese año, con fechas o estado distintos | `actualizar` (pasa a `retirada` si ahora trae "RET.", o vuelve a `activa` si ya no) |
| Sin matrícula en este curso ese año | `matricular` |
| Con matrícula **activa en otro curso** ese año y la fila no es un retiro | `error`: se resuelve cargando primero la nómina de ese curso. La carga nunca toca otro curso |
| El mismo RUN o IPE en dos filas del archivo | la segunda es `error` |

- Un alumno que ya existe **conserva sus datos**. Si el nombre del SIGE es distinto, la fila trae `nombreDistinto: true` y se corrige con `PATCH /api/alumnos/:id`.
- No hay filas dudosas: `resoluciones` se ignora. `filasOk` no cuenta las filas `sinCambios`, así que una nómina repetida queda con `filasOk: 0` (y como `fallida` si además tiene alguna fila con error).
- La matrícula **no** guarda el `cargaId` (excepción a la trazabilidad de la sección 6.2). La carga queda auditada como `carga.crear`, sin un registro por alumno.

**Desviaciones del flujo de la sección 6.1, aceptadas para la presentación:**

- **Se procesa dentro de la petición, sin BullMQ**: un DIA trae unas 25 filas. Cuando lleguen archivos grandes (Mi Aula de toda la escuela), el mismo servicio pasa a la cola `procesarCarga`.
- **El archivo se procesa en memoria** y nunca se escribe en disco, así que no hay archivo temporal que borrar. La vista previa y la confirmación reciben el mismo archivo: el servidor no guarda nada entre una y otra.

**Contrato para el frontend** (todo con la cookie de sesión). Los `POST` son `multipart/form-data`:

| Endpoint | Recibe | Responde |
|----------|--------|----------|
| `POST /api/cargas/vista-previa` | `archivo` (con la extensión de la fuente, máx. 5 MB), `fuente` (`dia` \| `letrapps` \| `miAulaAsistencia` \| `nominaSige`), `momento` (obligatorio en el DIA: `diagnostico` \| `monitoreo` \| `cierre`; y en Letrapps: `medicion1` \| `medicion2` \| `medicion3`; la asistencia lo toma del archivo y la nómina no lo usa), `anio` (Letrapps, obligatorio; nómina, opcional; las otras fuentes lo ignoran) | 200 con la vista previa (abajo). **No guarda nada** |
| `POST /api/cargas` | lo mismo + `resoluciones` (opcional, JSON como texto) | 201 con la carga: `{ id, fuente, nombreArchivo, cursoId, anio, momento, area, estado, filasTotales, filasOk, errores: [{ fila, campo, mensaje }], iniciadaEn, finalizadaEn }` |
| `GET /api/cargas` | — | Las últimas 50 cargas de las fuentes y cursos del usuario, como arriba pero sin `errores` |
| `GET /api/cargas/:id` | — | Una carga con sus `errores` |

Vista previa:

```json
{
  "curso": { "id": "…", "nombre": "3° Básico" },
  "anio": 2026, "area": "lenguaje", "momento": "diagnostico",
  "ejes": ["localizar", "interpretarRelacionar", "reflexionar"],
  "filas": [{
    "fila": 14, "numeroLista": 1, "nombre": "PÉREZ SOTO ANA MARÍA",
    "estado": "encontrado",
    "alumnoId": "…",
    "candidatos": [{ "id": "…", "nombreCompleto": "Ana María Pérez Soto" }],
    "resultados": { "porcentajesPorEje": { "localizar": 55.5, "interpretarRelacionar": 70, "reflexionar": 20 }, "porcentajeLogro": 48.5 },
    "porcentajesPorEje": { "localizar": 55.5, "interpretarRelacionar": 70, "reflexionar": 20 },
    "porcentajeLogro": 48.5
  }]
}
```

- **Asistencia de Mi Aula:** `area: null`, `momento: "2026-09"` (el mes del archivo), `ejes: []` y, en cada fila, `resultados: { "periodo": "2026-09", "diasPresente": 15, "diasTrabajados": 17, "porcentaje": 88.2 }`. Una fila con 0 y 0 viene como `sinResultado`. La carga queda con el mismo `momento` y `area: null`.
- **Letrapps:** `area: "lenguaje"`, `momento: "medicion1"`, `ejes: []` y, en cada fila, `resultados: { "ppm": 66, "velocidad": "lenta", "calidad": "palabraAPalabra", "textoLeido": "Cómo plantar un árbol" }`. "No Lector" con 0 ppm es un resultado; una fila sin PPM viene como `sinResultado`.
- **Nómina del SIGE:** `area: null`, `momento: "nomina"`, `ejes: []`, `candidatos: []` y, en cada fila, `resultados: { "accion": "crear", "rut": "12345678-5", "ipe": null, "apellidoPaterno": "PÉREZ", "apellidoMaterno": "SOTO", "nombres": "ANA MARÍA", "fechaIngreso": "2026-03-01", "fechaRetiro": null, "nombreDistinto": false }`. El `estado` es `nuevo` (se va a crear), `encontrado` (ya existe) o `error`.
- **`resultados`** es lo que se va a guardar, y su forma depende de la fuente (sección 3.6). `porcentajesPorEje` y `porcentajeLogro` son los mismos datos para el DIA y quedan **obsoletos**: el frontend debe pasar a leer `resultados`. En otras fuentes vendrán en `null`.
- **`estado` de cada fila:**
  - `nuevo`: solo la nómina; el alumno se va a crear;
  - `encontrado`: un solo alumno coincide, o se identificó por un alias (`porAlias: true`);
  - `ambiguo`: varios coinciden, y están en `candidatos`;
  - `noEncontrado`: nadie coincide. El frontend ofrece los alumnos del curso con `GET /api/cursos/:id/alumnos`;
  - `sinResultado`: el alumno no rindió. No se guarda nada, nunca 0%;
  - `error`: datos inválidos o incompletos (porcentajes del DIA, categorías de Letrapps…), explicado en `mensaje`. Ese campo solo viene en las filas con error.
- **`resoluciones`:** `{ "<fila>": "<alumnoId>" | null }`, solo para las filas dudosas. `null` descarta la fila. El alumno elegido tiene que estar matriculado en el curso. Una fila `ambiguo` o `noEncontrado` sin resolver queda como error de la carga.
- **`estado` de la carga:** `completada` (sin errores), `completadaConErrores` o `fallida` (no se guardó ninguna fila).
- **Errores de la petición:**
  - 400: falta el archivo, no tiene la extensión de la fuente, `fuente` o `momento` no son válidos, en Letrapps falta `anio` o la medición del archivo no es la elegida, en la nómina no se puede deducir el año o no es el de `anio`, el archivo no tiene el formato de la fuente, el curso no existe ese año o las `resoluciones` están mal formadas;
  - 403: falta el permiso de la fuente, o la carga o el curso están fuera del alcance;
  - 413: el archivo supera 5 MB.
- **Auditoría:** cada carga confirmada registra `carga.crear`.

### 6.3 Ingreso manual

Además de los archivos, se podrán ingresar o corregir datos a mano desde la ficha del alumno: una nota, un resultado de evaluación o una observación. Estos cambios quedan en el registro de auditoría.

✅ Ya se puede ingresar a un alumno en un curso y corregir su RUT, IPE o nombre (sección 3.1, permiso `alumnos.gestionar`).

---

## 7. Autenticación, roles y permisos

### 7.1 Inicio de sesión con Google

```text
 Frontend (botón "Iniciar sesión con Google", Google Identity Services)
     │ ID token
     ▼
 POST /api/autenticacion/google
     1. Verifica el ID token con google-auth-library (firma, audiencia = client ID, expiración)
     2. Verifica email_verified y el dominio institucional (claim `hd`)
     3. Busca el correo en `usuarios` → debe existir y estar activo (LISTA BLANCA)
     4. Emite un JWT propio en cookie httpOnly + Secure + SameSite=Lax (duración: jornada laboral)
     5. Registra el acceso en `registroAuditoria`
```

- **Lista blanca:** solo pueden entrar los correos que la Directora registró antes con un rol. Otro correo, aunque sea del dominio institucional, es rechazado.
- **Primer usuario:** la cuenta de la Directora se crea al iniciar el sistema a partir de una variable de entorno (`CORREO_DIRECTORA_INICIAL`).
- ⏳ **Dominio institucional:** por confirmar (¿`@slepuertocordillera.cl`?).
- ⏳ **Alineación con Datademy:** el enfoque final se ajusta al módulo de autenticación del proyecto Datademy del equipo, cuando se revise su repositorio.

### 7.2 Roles

En orden jerárquico:

| # | Código | Rol |
|---|--------|-----|
| 1 | `directora` | Directora — **acceso total** |
| 2 | `inspectorGeneral` | Inspector(a) General |
| 3 | `jefeTecnico` | Jefe(a) Técnico(a) (UTP) |
| 4 | `coordinadoraConvivencia` | Coordinador(a) de Convivencia Escolar |
| 5 | `evaluadora` | Evaluador(a) |
| 6 | `orientador` | Orientador(a) |
| 7 | `duplaPsicosocial` | Dupla Psicosocial |
| 8 | `coordinadoraPie` | Coordinador(a) PIE |
| 9 | `docente` | Docente — solo sus cursos asignados |

### 7.3 Permisos (propuesta a validar con la escuela)

Los permisos se guardan en la colección `roles` y la **Directora puede editarlos** desde la plataforma. El backend los exige con un decorador por ruta, por ejemplo `@RequierePermisos('alumnos.ver')`, y un guard global.

| Permiso | Dir. | Insp. | UTP | Conv. | Eval. | Orient. | Dupla | PIE | Doc.¹ |
|---------|:----:|:-----:|:---:|:-----:|:-----:|:-------:|:-----:|:---:|:-----:|
| `alumnos.ver` (ficha general, notas, asistencia, evaluaciones) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `alumnos.gestionar` (ingresar alumnos a un curso y corregir sus datos) | ✅ | — | — | — | — | — | — | — | — |
| `alertas.ver` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `alertas.gestionar` (seguimiento / cierre) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| `cargas.notas` (Mi Aula notas) | ✅ | — | ✅ | — | ✅ | — | — | — | ✅ |
| `cargas.asistencia` (Mi Aula asistencia) | ✅ | ✅ | ✅ | — | — | — | — | — | ✅ |
| `cargas.evaluaciones` (Letrapps, DIA, SEPA, SIMCE) | ✅ | — | ✅ | — | ✅ | — | — | — | — |
| `observaciones.crear` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `observaciones.verPsicosocial` ⚠️ | ✅ | — | — | ✅ | — | ✅ | ✅ | — | — |
| `pie.ver` ⚠️ | ✅ | — | ✅ | — | — | — | — | ✅ | — |
| `simce.ver` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | —² |
| `reportes.exportar` | ✅ | — | ✅ | — | ✅ | — | — | — | — |
| `reglasAlerta.gestionar` | ✅ | — | ✅ | — | — | — | — | — | — |
| `cursos.gestionar` (cursos que se imparten cada año) | ✅ | — | — | — | — | — | — | — | — |
| `usuarios.gestionar` | ✅ | — | — | — | — | — | — | — | — |
| `auditoria.ver` | ✅ | — | — | — | — | — | — | — | — |

⚠️ Datos **sensibles** según la Ley 21.719 (ver sección 8). Aunque un rol esté alto en la jerarquía, no ve estos datos si no los necesita para su función.

¹ **Docente:** todos sus permisos se limitan a los **cursos asignados** (ver [sección 7.4](#74-alcance-por-curso)). Puede ver la ficha y las alertas para tener contexto al registrar observaciones, pero no gestiona alertas. Solo crea observaciones de tipo `pedagogica`, `convivencia` y `general`.

² El SIMCE son datos agregados de escuela, sin datos personales. Queda en "—" hasta validarlo con la escuela.

**Implementación (PGT-7):**

| Archivo | Uso |
|---------|-----|
| `backend/src/usuarios/permisos.ts` | Catálogo `PERMISOS` (la tabla de arriba) y `ROLES_INICIALES` |
| `backend/src/usuarios/guards/permisos.guard.ts` | Guard global (`APP_GUARD`) |
| `backend/src/comun/autorizacion.ts` | `@RequierePermisos(...)`, `@Publica()`, `@SoloAutenticado()`, `@UsuarioActual()` y los tipos `UsuarioAutorizado` y `SolicitudAutorizada` |
| `backend/src/usuarios/alcance.ts` | Filtro por curso para los servicios (sección 7.4) |

- **Sesión:** el guard lee `request.sesion = { usuarioId }`. Si no viene, la obtiene de la cookie de sesión (JWT) con `SesionCookieService` (PGT-6). En cada request carga de la base el usuario y su rol, así que desactivar a alguien o cambiar sus permisos tiene efecto inmediato.
- **Respuestas:** sin sesión, o con un usuario inexistente o inactivo, responde **401**. Si falta un permiso, responde **403**.
- **Se deniega por defecto:** una ruta sin `@RequierePermisos` responde 403. Las rutas sin sesión (salud y el login) se marcan con `@Publica()`, y las que solo exigen haber iniciado sesión (perfil, salir) con `@SoloAutenticado()`.
- **Excepción:** en `/api/cargas` el permiso depende de la fuente del archivo, así que los endpoints solo exigen sesión y `CargasService` revisa el permiso que declara cada estrategia (sección 6.2.1).
- **Roles iniciales:** se crean al iniciar la API si no existen, también en producción. Los ya existentes no se modifican, para no pisar lo que edite la Directora.
- `usuarios.rol` guarda el **código** del rol (p. ej. `"docente"`).
- **Los 9 roles** están en `ROLES_INICIALES`. `directora` y `docente` tienen los permisos de la tabla. Los otros 7 parten con permisos **distintos de la propuesta** (ver abajo).
- **La Directora siempre tiene todos los permisos:** al iniciar la API recibe los permisos nuevos del catálogo y recupera los que se le hayan quitado. Así nunca pierde el acceso a la administración.
- **Accesos denegados:** el guard registra cada 403 en `registroAuditoria` (`accesoDenegado`). Los cambios de usuarios y de permisos de un rol también quedan registrados (`usuario.crear`, `usuario.actualizar` y `rol.actualizarPermisos`).
- **Administración (PGT-51):** `/api/usuarios` y `/api/usuarios/roles` (ver abajo).

**Permisos iniciales que difieren de la tabla de arriba** ⏳ (decidir con la escuela cuál se queda y dejar el código y la tabla iguales):

| Rol | En el código, y no en la tabla | En la tabla, y no en el código |
|-----|--------------------------------|--------------------------------|
| `inspectorGeneral` | `reportes.exportar`, `auditoria.ver` | `simce.ver` |
| `jefeTecnico` | `cursos.gestionar` | `cargas.asistencia`, `observaciones.crear`, `pie.ver` |
| `coordinadoraConvivencia` | `reportes.exportar` | `observaciones.verPsicosocial`, `simce.ver` |
| `evaluadora` | — | `alertas.gestionar`, `observaciones.crear` |
| `orientador` | `reportes.exportar` | `alertas.gestionar`, `observaciones.verPsicosocial`, `simce.ver` |
| `duplaPsicosocial` | `reportes.exportar` | `simce.ver` |
| `coordinadoraPie` | `reportes.exportar` | `alertas.gestionar`, `simce.ver` |

- **Lo más delicado:** `auditoria.ver` para el Inspector General. El registro incluye la IP y los identificadores de quien entra a cada ficha, y la tabla lo deja solo a la Directora.
- **Para cambiarlos:** los roles iniciales solo se crean si no existen. Cambiar `ROLES_INICIALES` no modifica una base que ya tiene los roles. Ahí se editan con `PATCH /api/usuarios/roles/:codigo/permisos`.

**API de usuarios y roles** (con `usuarios.gestionar`):

| Método y ruta | Uso |
|---------------|-----|
| `GET /api/usuarios` | Lista de usuarios |
| `POST /api/usuarios` | Agrega un correo a la lista blanca: `{ correo, nombre, rol, cursoIds?, activo? }` |
| `PATCH /api/usuarios/:id` | Cambia nombre, rol, cursos o `activo`. Un usuario no puede cambiarse su propio rol ni desactivarse |
| `GET /api/usuarios/roles` | Roles con su alcance y permisos |
| `PATCH /api/usuarios/roles/:codigo/permisos` | Reemplaza los permisos de un rol. A `directora` no se le puede quitar `usuarios.gestionar`, y al reiniciar la API recupera todos los permisos |

- **Forma de un usuario:** `{ id, correo, nombre, rol, cursoIds, activo, ultimoAcceso }`. Se devuelve `id`, no `_id`, y no vienen las fechas de creación ni de actualización.
- **Forma de un rol:** `{ codigo, nombre, jerarquia, alcance, permisos }`.

### 7.4 Alcance por curso

Además de los permisos, cada rol tiene un **`alcance`** guardado en `roles`. Así se cumple el principio de minimización sin codificar nada por rol:

| `alcance` | Qué datos ve el rol | Roles (propuesta) |
|-----------|---------------------|-------------------|
| `escuela` | Todos los alumnos y cursos | Todos menos `docente` |
| `cursosAsignados` | Solo los alumnos matriculados en los cursos de `usuarios.cursoIds` | `docente` |

- **Dónde se aplica:** el guard de permisos revisa *qué* acción se puede hacer. Los servicios filtran *sobre qué datos* según `cursoIds`, en listados, dashboard, vista de curso, ficha, alertas, cargas (ver [sección 6.2](#62-reglas-de-la-carga)) y observaciones.
- **Acceso fuera del alcance:** pedir la ficha de un alumno de otro curso responde **403** y el intento queda en `registroAuditoria`.
- **Asignación:** la Directora asigna los cursos de cada usuario desde `/admin/usuarios`. ⏳ Por definir si se asignan como profesor jefe, por asignatura o ambos.
- Un usuario con alcance `cursosAsignados` y sin cursos asignados no ve ningún alumno.
- **Implementación (PGT-7):** el guard deja en `request.usuario` (decorador `@UsuarioActual()`) el alcance y los `cursoIds` del usuario. Los servicios filtran con `cursosPermitidos(usuario)`, que devuelve `null` para el alcance `escuela` y los cursos asignados en otro caso, y con `tieneAccesoACurso(usuario, cursoId)`.

---

## 8. Privacidad y protección de datos (Ley 21.719)

> ⚠️ **Esto no es asesoría legal.** Es una guía para diseñar el sistema según la nueva ley. Debe validarse con la unidad jurídica del SLEP Puerto Cordillera.

### 8.1 Marco general

- La **Ley 21.719** (publicada en diciembre de 2024) reemplaza casi por completo la Ley 19.628 sobre protección de la vida privada y crea la **Agencia de Protección de Datos Personales**. Entra en vigencia el **1 de diciembre de 2026** (verificar), en pleno desarrollo del proyecto.
- **Responsable del tratamiento:** la escuela o el SLEP, que deciden para qué se usan los datos.
- **Encargado del tratamiento:** el equipo de desarrollo, mientras tenga acceso a los datos. Solo puede tratarlos según las instrucciones del responsable y bajo confidencialidad. Se recomienda que el **convenio A+S** incluya una cláusula de tratamiento de datos. Si el hosting queda en un proveedor (escenarios 2 y 3 de la [sección 8.5](#85-escenarios-de-hosting)), ese proveedor también es encargado.
- **Base legal:** como organismo público, la escuela puede tratar los datos de sus alumnos dentro de sus funciones legales (educativas) sin pedir el consentimiento de cada apoderado. El límite es la **finalidad**: los datos se usan solo para el seguimiento pedagógico y de bienestar. Se recomienda **informar a las familias** que el tratamiento existe.
- **Datos de niños, niñas y adolescentes:** siempre se tratan atendiendo a su **interés superior**. Esto refuerza todas las medidas siguientes.

### 8.2 Datos sensibles

| Dato | Por qué es sensible | Medida en el sistema |
|------|---------------------|----------------------|
| Participación en PIE y tipo de NEE | Se relaciona con la salud o condición del alumno | Permiso `pie.ver` restringido; no se importan diagnósticos detallados |
| Observaciones psicosociales | Situación familiar, social o de salud | Tipo `psicosocial` con permiso `observaciones.verPsicosocial` |

### 8.3 De los principios de la ley a medidas en el sistema

| Principio / obligación | Medida concreta |
|------------------------|-----------------|
| **Finalidad** | El uso se limita a seguimiento pedagógico y alertas. No se comparten datos con terceros |
| **Minimización** | Solo se importan las columnas necesarias; el archivo original se borra después de procesarlo (sección 6) |
| **Seguridad** | HTTPS, cookies httpOnly, lista blanca, permisos por rol con el mínimo necesario, MongoDB y Redis sin exposición externa y con autenticación, cifrado en disco o en la base, respaldos |
| **Responsabilidad proactiva** | `registroAuditoria` guarda quién vio la ficha de qué alumno, quién cargó, exportó o cambió permisos |
| **Filtraciones** | Procedimiento para avisar a la Agencia y, según el riesgo, a los afectados. La auditoría permite saber el alcance |
| **Derechos de los titulares** (acceso, rectificación, supresión, oposición, portabilidad, bloqueo) | Exportar la ficha completa de un alumno, corregir datos (queda auditado) y bloquear o suprimir alumnos egresados según la política de conservación |
| **Conservación** | ⏳ Definir por cuánto tiempo se guardan los datos de alumnos retirados o egresados |
| **Desarrollo** | **Nunca subir datos reales al repositorio.** En desarrollo y pruebas se usan datos ficticios generados. Los archivos de ejemplo se anonimizan (nombres y RUT) |

### 8.4 Medidas que no dependen del hosting

Como el hosting todavía no está definido, el cumplimiento se apoya sobre todo en la **lógica de negocio** de la aplicación. Estas reglas se implementan **siempre**, en cualquiera de los escenarios de la [sección 8.5](#85-escenarios-de-hosting):

| Regla de negocio | Cómo se implementa |
|------------------|--------------------|
| **Finalidad** | Solo hay funciones de seguimiento pedagógico, de asistencia y de bienestar. No hay integraciones que envíen datos a terceros |
| **Minimización de columnas** | Cada parser lee solo las columnas mapeadas y el archivo original se borra al terminar (sección 6) |
| **Minimización por curso** | Los roles con `alcance: "cursosAsignados"` solo ven y cargan datos de sus cursos (sección 7.4) |
| **Datos sensibles** | Para crear o ver datos PIE y observaciones psicosociales hay que tener `pie.ver` u `observaciones.verPsicosocial`. Sin el permiso, la API ni siquiera devuelve esos campos |
| **Mínimo privilegio** | Permisos por rol en la base de datos. El menú y los endpoints dependen de esos permisos |
| **Auditoría** | `registroAuditoria` guarda (solo agregando registros) los accesos a fichas, los accesos denegados, las cargas, las exportaciones, las correcciones manuales y los cambios de usuarios, roles y permisos |
| **Logs sin datos personales** | Los logs técnicos usan identificadores (`alumnoId`, `cargaId`), no RUT, nombres ni notas |
| **Derechos de los titulares** | Exportar la ficha completa de un alumno, corregir datos (queda auditado), y bloquear o suprimir alumnos |
| **Conservación** | Marcar a los alumnos retirados o egresados y aplicar la política de conservación (⏳ plazo por definir) |
| **Filtraciones** | La auditoría permite saber qué datos y de qué alumnos se vieron comprometidos para avisar a la Agencia y a los afectados |
| **Desarrollo** | Datos ficticios en desarrollo y pruebas. Nunca datos reales en el repositorio |

### 8.5 Escenarios de hosting

⏳ **Por definir.** La aplicación se diseña para funcionar igual en los tres escenarios (ver [sección 2](#despliegue)). Cambian las obligaciones legales y de operación:

| | 1. Servidor de la escuela | 2. Servidor nacional | 3. PaaS externo |
|---|---|---|---|
| **Ubicación de los datos** | Chile, en la escuela | Chile, en un datacenter de un proveedor | Normalmente fuera de Chile |
| **Transferencia internacional** | No | No | **Sí** |
| **Encargados del tratamiento** | Solo el equipo de desarrollo (mientras tenga acceso) | El equipo y el proveedor de hosting | El equipo y el proveedor de hosting |
| **Quién mantiene el servidor** | La escuela o el SLEP | Compartido con el proveedor | Sobre todo el proveedor |
| **Requisito principal** | Capacidad técnica de la escuela | Contrato de encargo con el proveedor | Garantías para la transferencia y validación del SLEP |

**1. Servidor propio de la escuela**

- La aplicación se despliega en un **servidor de la escuela**, expuesto a través de su proxy.
- Los datos quedan **en Chile y bajo control de la institución**, así que en principio **no hay transferencia internacional**. Esto facilita el cumplimiento.
- **Obligaciones.** La escuela o el SLEP queda a cargo de la seguridad física y lógica del servidor. Se necesita:
  - HTTPS en el proxy;
  - MongoDB y Redis **sin exponer a internet** (solo red interna, con autenticación);
  - cifrado del disco o de la base de datos;
  - **respaldos periódicos fuera del mismo servidor**;
  - un responsable de mantener actualizados el sistema operativo, Docker y las dependencias.

**2. Servidor nacional (datacenter en Chile)**

- La aplicación corre en un VPS o servidor de un proveedor con **datacenter en Chile**.
- **No hay transferencia internacional** mientras los datos y los respaldos se queden en Chile. Hay que confirmar con el proveedor dónde guarda los respaldos.
- El proveedor pasa a ser **encargado del tratamiento**. Hace falta:
  - un **contrato de encargo** que fije confidencialidad, medidas de seguridad, el deber de avisar si hay filtraciones y la devolución o borrado de los datos al terminar el servicio;
  - las mismas medidas técnicas del escenario 1 (HTTPS, MongoDB y Redis sin exponer, cifrado, respaldos);
  - **validación del SLEP** antes de subir datos reales.

**3. PaaS externo**

- Si se usa un PaaS o servicios administrados con servidores fuera de Chile (Render, Railway, MongoDB Atlas u otros), **sí hay transferencia internacional** de datos personales, además de datos de menores y sensibles.
- En ese caso hay que:
  - identificar el país de destino y si ofrece un nivel de protección adecuado;
  - si no, contar con garantías adecuadas (p. ej. cláusulas contractuales con el proveedor);
  - documentar la transferencia;
  - **validarla con el SLEP antes de subir datos reales**.
- Si el proveedor permite elegir la región, conviene la más cercana con protección adecuada y cifrado en reposo.

**En todos los escenarios:** guardar los **respaldos** en una nube extranjera (Google Drive, S3, etc.) cuenta como transferencia internacional, aunque la aplicación corra en Chile.

---

## 9. Frontend (vistas)

| Ruta | Vista | Contenido | Estado |
|------|-------|-----------|--------|
| `/ingresar` | Inicio de sesión | Botón de Google; mensaje claro si el correo no está autorizado | ✅ |
| `/` | **Vista general**, con dos pestañas en la barra superior | **Listado de alumnos** (por defecto): selector de curso (`?curso=<id>`) y tabla de alumnos del curso, cada uno con enlace a su ficha. Es la vista de curso: no tiene ruta propia | ✅ Tabla con semáforo, % de asistencia y nivel del DIA por área (`GET /api/cursos/:id/resumen`, sección 9.2) y resumen del curso. ⏳ Promedios ("por definir") |
| | | **Dashboard de desempeño** (`?vista=dashboard`): resumen de la escuela (alumnos por semáforo, por categoría de asistencia y por área con alertas) | ✅ Asistencia y semáforo con datos reales (`GET /api/dashboard`, sección 9.3). Las notas aparecen "por definir" |
| `/alumnos/:id` | **Ficha del alumno** | Resumen y semáforo; asistencia en el tiempo; notas por asignatura (Lenguaje y Matemática destacadas); línea de tiempo de evaluaciones externas; alertas activas e historial; observaciones (según permisos) | ✅ Datos, matrícula, asistencia por semestre, semáforo, alertas y evaluaciones (DIA y Letrapps). ⏳ Notas ("por definir") y observaciones (la API ya las entrega y las crea) |
| `/cargas` | Cargas | Una pestaña por fuente y una tarjeta por curso: subir archivo, vista previa, resolver filas dudosas, guardar e informe de errores por fila. Las tarjetas muestran lo ya cargado (`GET /api/cargas`). Exige `cargas.evaluaciones` | ✅ DIA, Letrapps y asistencia de Mi Aula. ⏳ SEPA y notas aparecen como "Pronto" |
| `/cursos` | Cursos y alumnos | Cursos del año, ingreso manual de alumnos y carga de la nómina del SIGE. Exige `alumnos.gestionar` | ✅ |
| `/simce` | SIMCE | Resultados de la escuela por año, nivel y asignatura | ⏳ |
| `/admin/usuarios` | Usuarios | Lista blanca: agregar o desactivar correos, asignar roles y, a los docentes, sus cursos. Exige `usuarios.gestionar` | ✅ |
| `/admin/roles` | Roles y permisos | Matriz editable (solo Directora) | ⏳ (la API ya existe) |
| `/admin/reglas` | Reglas de alerta | Edición de umbrales | ⏳ |
| `/admin/auditoria` | Auditoría | Consulta del registro de accesos (solo Directora) | ⏳ (la API ya existe: `GET /api/auditoria`, sección 3.10) |

- **Estructura:** todas las rutas, salvo `/ingresar`, van dentro de `RutaProtegida` (sesión) y de `LayoutPrincipal` (`Topbar` con el menú `Sidebar`). Las que exigen un permiso se envuelven en `<RutaProtegida permiso="…" />`.

- El menú se arma según los permisos del usuario: lo que no puede usar no aparece.
- Para un usuario con alcance `cursosAsignados`, el dashboard, los selectores de curso y las búsquedas muestran solo sus cursos.
- Los colores del semáforo van acompañados de texto o ícono, para no depender solo del color (accesibilidad).

---

### 9.1 Implementación de la ficha del alumno (PGT-9)

`GET /api/alumnos/:id`, en `backend/src/fichas/`. Va en un módulo aparte porque junta alumnos, cursos y evaluaciones. **Contrato para el frontend:**

```json
{
  "id": "…", "rut": "12345678-5", "ipe": null,
  "nombres": "Ana María", "apellidoPaterno": "Pérez", "apellidoMaterno": "Soto",
  "matriculas": [{ "anio": 2026, "estado": "activa", "curso": { "id": "…", "nombre": "3° Básico" } }],
  "pie": { "participa": true, "tipoNee": "transitoria" },
  "evaluaciones": [{
    "tipo": "DIA", "nombre": "Diagnóstico Integral de Aprendizajes",
    "anio": 2026, "momento": "diagnostico", "area": "lenguaje",
    "resultados": { "porcentajesPorEje": { "localizar": 55, "interpretarRelacionar": 70, "reflexionar": 20 }, "porcentajeLogro": 48.33 },
    "nivelNormalizado": null
  }],
  "asistencia": [{ "periodo": "2026-S2", "diasPresente": 9, "diasTrabajados": 20, "porcentaje": 45, "categoria": "critica" }],
  "semaforo": "rojo",
  "alertas": [{
    "id": "…", "tipo": "asistencia", "area": null, "severidad": "critica",
    "detalle": { "periodo": "2026-S2", "porcentaje": 45, "categoria": "critica", "diasPresente": 9, "diasTrabajados": 20, "desde": null, "hasta": 50 },
    "estado": "activa", "fechaDeteccion": "2026-10-05T12:00:00.000Z"
  }],
  "observaciones": [{
    "id": "…", "alumnoId": "…", "cursoId": "…", "anio": 2026,
    "tipo": "general", "detalle": "…", "autorId": "…"
  }]
}
```

- **Permiso:** `alumnos.ver`. Sin sesión responde 401.
- **Alcance:** un usuario con `cursosAsignados` solo ve a los alumnos con alguna matrícula en sus cursos. Si no, responde **403** y registra `accesoDenegado`.
- **`pie`** solo viene si el usuario tiene `pie.ver` (sección 8.2). Puede ser `null` si el alumno no tiene el dato. Sin el permiso, el campo **no aparece**.
- **Orden:** `matriculas` va del año más reciente al más antiguo. `evaluaciones` también, y dentro del año va por instrumento, momento (en el orden del instrumento: diagnóstico, monitoreo, cierre) y área.
- **`nivelNormalizado: null`** significa "sin clasificar": el diagnóstico del DIA no trae nivel de logro (sección 4.3); el monitoreo sí y viene clasificado. Letrapps sí viene clasificado (`bajo`, `medio` o `adecuado`), con el criterio provisional de la sección 4.3.
- **Implementación (PGT-27):** `asistencia`, `semaforo` y `alertas` son del año de la matrícula activa o, si no hay, de la más reciente.
  - **`asistencia`:** un elemento por semestre con datos, el último es el semestre en curso. Lista vacía si no hay.
  - **`semaforo` y `alertas`** solo vienen si el usuario tiene `alertas.ver`; sin el permiso, las claves **no aparecen**. `semaforo: null` es "sin datos". `alertas` trae las abiertas (`activa` o `enSeguimiento`).
- **`observaciones`** son las del mismo año, de la más reciente a la más antigua. Las `psicosocial` solo vienen con `observaciones.verPsicosocial`, y las `pie` solo con `pie.ver`. ⏳ No traen la fecha ni el nombre del autor (solo `autorId`).
- ⏳ **Notas** no vienen todavía: cómo cargarlas está por decidir (sección 1). El frontend las muestra como "por definir".
- **Auditoría:** cada acceso registra `ficha.ver`, con `alumnoId`.
- **Errores:** 400 si el id no es válido, 404 si el alumno no existe.

### 9.2 Implementación del resumen de curso (PGT-27)

`GET /api/cursos/:id/resumen`, en `backend/src/alertas/` (no en `cursos/`, para evitar una dependencia circular). El año es el del curso.

```json
{
  "curso": { "id": "…", "nombre": "3° Básico", "anio": 2026 },
  "alumnos": [{
    "id": "…", "rut": "12345678-5", "ipe": null,
    "nombres": "Ana María", "apellidoPaterno": "Pérez", "apellidoMaterno": "Soto",
    "porcentajeAsistencia": 45, "categoriaAsistencia": "critica", "periodoAsistencia": "2026-S2",
    "dia": {
      "lenguaje": { "momento": "monitoreo", "nivelLogro": "nivelII", "nivelNormalizado": "medio" },
      "matematica": null
    },
    "semaforo": "rojo", "alertasActivas": 1
  }],
  "conteo": { "verde": 0, "amarillo": 0, "naranjo": 0, "rojo": 1, "sinDatos": 0 }
}
```

- **Permiso:** `alumnos.ver`. `semaforo`, `alertasActivas` y `conteo` solo vienen con `alertas.ver`.
- **Alumnos:** los de matrícula activa en el curso, ordenados por apellido, con los campos del listado. Sin datos, los tres campos de asistencia y `semaforo` van en `null`, y `alertasActivas` en 0.
- **`dia`:** el **último resultado del DIA del año con nivel de logro**, por área, en el orden de los momentos (hoy, el monitoreo; si hay cierre, el cierre). Un área en `null` significa que no hay DIA con nivel: el diagnóstico no trae nivel, así que un alumno con solo diagnóstico queda en `null`. Viene siempre, con `alumnos.ver` (no depende de `alertas.ver`). Lo arma `ultimoDiaPorArea` (`alertas/resumen-estados.ts`) con una consulta por curso (`EvaluacionesService.listarParaAlertas`). El frontend lo muestra en las columnas "DIA Lenguaje" y "DIA Matemática": "Nivel I/II/III" con el color de `nivelNormalizado`.
- **Errores:** 400 si el id no es válido; 403 fuera del alcance (se revisa antes de buscar el curso); 404 si no existe.
- Sin auditoría, igual que el listado.

### 9.3 Implementación del dashboard

`GET /api/dashboard?anio=2026`, en `backend/src/alertas/`.

```json
{
  "anio": 2026,
  "totalAlumnos": 200,
  "asistenciaPromedio": 88.6,
  "conteo": { "verde": 10, "amarillo": 1, "naranjo": 4, "rojo": 4, "sinDatos": 181 },
  "porCurso": [{
    "id": "…", "nombre": "3° Básico", "totalAlumnos": 20, "asistenciaPromedio": 88.6,
    "conteo": { "verde": 10, "amarillo": 1, "naranjo": 4, "rojo": 4, "sinDatos": 1 }
  }]
}
```

- **Permiso:** `alumnos.ver`. `conteo` y `porCurso[].conteo` solo vienen con `alertas.ver`.
- **Año:** sin `anio`, usa el año actual.
- **Alcance:** un usuario con `cursosAsignados` recibe solo sus cursos, y los totales son los de esos cursos.
- **Alumnos:** los de matrícula activa; el estado de un retirado no cuenta.
- **`asistenciaPromedio`:** promedio del % de los alumnos con datos (el del semestre en curso de cada uno), con un decimal; `null` si ninguno tiene.
- **Errores:** 400 si `anio` no es un número.
- ⏳ **Promedios de notas** (general, Lenguaje y Matemática): no vienen todavía; llegan con las notas de Mi Aula (PGT-28). Tampoco hay conteo por categoría de asistencia ni por área con alertas.
- Sin auditoría: son agregados, sin datos personales.

## 10. Preguntas abiertas y próximos pasos

### 10.1 Preguntas abiertas

**Datos y formatos**

- [x] Asistencia de **Mi Aula** → informe **mensual** en PDF por curso, sin RUT (sección 4.4). ⏳ Falta la leyenda de las marcas (atrasos, justificadas), una muestra de PK y K, y saber cómo cuenta los días de un alumno que entra a mitad de mes.
- [x] **Nómina de alumnos** → "Lista de Curso" del **SIGE** en PDF, con RUN (o IPE), nombre, fecha de incorporación y retiros (sección 4.4). ⏳ Falta saber cómo sigue un curso de más de una página.
- [x] **Notas** → Mi Aula **no exporta** las notas. El único documento es el reporte semestral "Análisis de notas por curso" que arma la escuela, con un promedio por asignatura (sección 4.4).
- [ ] **Notas, después del MVP:** ¿la escuela puede armar un Excel desde los registros de calificaciones de Mi Aula y subirlo, por ejemplo, cada mes? ¿Con qué formato, quién lo llena y si trae promedios o notas parciales? ⏳ También falta saber cómo se evalúa en PK y K.
- [x] Formatos de **Letrapps** y **DIA**: recibidos y descritos en la sección 4.4.
- [ ] ¿**Letrapps** permite exportar a `.xlsx`? Si no, se lee el PDF (así funciona desde PGT-11).
- [ ] ¿Cómo aparece en el informe de **Letrapps** un alumno ausente?
- [ ] ¿La plataforma **SEPA** permite descargar en Excel? Falta además el informe de Matemática.
- [ ] En qué cursos y momentos se aplica cada instrumento, y cuántas mediciones de Letrapps hay al año.
- [x] ¿Qué es la "prueba de velocidad lectora" de la propuesta? → Es **Letrapps**, con resultados por alumno.
- [x] Calendario de la escuela → **semestres**.
- [x] Letra del curso → hoy hay un curso por nivel y la letra que traen los instrumentos ("3 A") es solo de formato. A futuro podría haber letras (3° A y 3° B); el modelo ya lo soporta (sección 3.2).

**Reglas de alerta**

- [x] **Asistencia exactamente 50%** → "Grave".
- [x] ¿Cómo se mide la asistencia? → **Por semestre**.
- [ ] ¿Qué **meses** tiene cada semestre? Hoy: S1 marzo a julio y S2 agosto a diciembre.
- [x] Escala de notas de la escuela → recibida (sección 5.2 b).
- [ ] Nombres de las categorías 5.0–5.9 y 4.0–4.9 ("Bueno" y "Suficiente").
- [ ] **Umbral preventivo:** ¿4.5 o todo el rango 4.0–4.9? Y validar la regla de tendencia.
- [ ] **Redondeo** de los promedios (¿3,95 → 4,0?).
- [ ] **Normalización:** estándar Mineduc de Letrapps para cada nivel (y si manda la velocidad, la calidad o la peor de las dos), el nivel de logro del DIA ya viene de la Agencia (✅ monitoreo; ⏳ cierre sin muestra) y faltan los cortes de SEPA.

**Usuarios y acceso**

- [ ] Dominio del correo institucional.
- [ ] Validar la matriz de permisos por rol, especialmente el acceso a datos PIE y psicosociales.
- [ ] **Docentes:** ¿los cursos se asignan como profesor jefe, por asignatura o ambos? ¿El docente puede ver el módulo SIMCE (`simce.ver`)?
- [ ] Revisar el repositorio de **Datademy** para alinear el módulo de autenticación.

**Infraestructura y legal**

- [ ] **Decisión de hosting:** servidor de la escuela, servidor nacional o PaaS externo (ver [sección 8.5](#85-escenarios-de-hosting)).
- [ ] Si se usa el servidor de la escuela: sistema operativo, RAM, disco, si admite Docker, quién lo administra, política de respaldos.
- [ ] Confirmación del **SLEP** sobre el hosting y el convenio de tratamiento de datos (y el contrato de encargo con el proveedor, si se usa uno).
- [ ] Política de conservación de datos de alumnos egresados o retirados.

**SIMCE**

- [ ] Qué se quiere ver en el módulo SIMCE (evolución histórica, comparación entre niveles, distribución por niveles de logro, etc.).

### 10.2 Hoja de ruta propuesta

| Etapa | Contenido | Depende de |
|-------|-----------|------------|
| **0. Diseño** | Este documento; revisión con el equipo, el profesor y la escuela | — |
| **1. Base** | Docker Compose, configuración, MongoDB, BullMQ, login con Google y lista blanca, roles y permisos con alcance por curso, auditoría, cursos, asignaturas y alumnos con datos ficticios, estructura del frontend | Dominio institucional, repo Datademy |
| **2. Mi Aula + alertas** | Cargas de notas y asistencia, motor de alertas (asistencia, rendimiento por área, tendencia), dashboard, vista de curso, ficha del alumno | Formatos de Mi Aula |
| **3. Evaluaciones externas** | Parsers de Letrapps, DIA y SEPA, identificación por nombre con resolución en la vista previa, normalización, alertas externas, cruzadas y de discrepancia | Carga de la nómina del SIGE, criterios de normalización, formato de carga de SEPA |
| **4. Cierre** | Observaciones, módulo SIMCE, exportación de ficha (derechos de los titulares), endurecimiento de seguridad, despliegue en el hosting elegido, capacitación | Definición SIMCE, decisión de hosting |
| **Futuro** | Registro de asistencia en la plataforma, notificaciones a apoderados, justificación de inasistencias, multi-escuela | Nuevos requerimientos |
