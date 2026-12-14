# IntelItalia

**IntelItalia** es una plataforma de centralización de datos y alertas de seguimiento estudiantil, desarrollada a medida para la **Escuela Básica República de Italia** (Coquimbo). Es un proyecto universitario en modalidad A+S y cubre PK, K y 1° a 8° básico.

## Propósito

Hoy la escuela maneja la asistencia, las notas y las evaluaciones externas en sistemas separados. IntelItalia reúne esa información por alumno a partir de los archivos que la escuela ya recibe:

- **Mi Aula:** notas y asistencia. Sigue siendo el sistema donde se registran; la plataforma solo importa sus exportaciones.
- **DIA:** resultados por eje en Lenguaje y Matemática.
- **Letrapps:** velocidad y calidad lectora.
- **SEPA:** en 2° básico.

Con esos datos, la plataforma busca dar a la directiva y a los docentes **alertas tempranas** de inasistencia y bajo rendimiento, con prioridad en Lenguaje y Matemática y con umbrales que la escuela puede configurar.

## Estado actual

| Área | Implementado | Para el MVP (15 de diciembre) | Después del MVP |
|------|--------------|-------------------------------|-----------------|
| Base | Infraestructura con Docker Compose y CI; cursos, asignaturas y alumnos; ingreso manual y corrección de alumnos por curso (API); semilla con datos ficticios, Pasar `VITE_GOOGLE_CLIENT_ID` al build de Docker para la demo |  | Despliegue en el hosting definitivo (por decidir) |
| Acceso | Login con Google y lista blanca de correos; sesión con cookie httpOnly; los 9 roles con permisos editables y alcance por curso; administración de usuarios; auditoría de accesos con su consulta (API); observaciones por alumno (API) | — | Validar con la escuela los permisos de cada rol y los tipos de observación |
| Lectura | Cursos, alumnos por curso y ficha del alumno con los resultados del DIA, asistencia por semestre, alertas y semáforo, resumen de curso (`GET /api/cursos/:id/resumen`) y dashboard (`GET /api/dashboard`), con alcance por curso y auditoría de la ficha | — | Notas en la ficha y promedios en el dashboard |
| Cargas | Carga del DIA con vista previa, resolución de filas dudosas, alias de nombres y confirmación; permiso y extensión por fuente (ver [Cómo funciona la carga del DIA](#cómo-funciona-la-carga-del-dia)). Asistencia mensual de Mi Aula (PDF), Letrapps (PDF) y nómina del SIGE (PDF, crea y matricula a los alumnos), con sus pantallas en `/cargas` y `/cursos` | — | Notas: cómo cargarlas, por decidir (Mi Aula no las exporta; la opción propuesta es un Excel que la escuela arme desde Mi Aula). SEPA, a la espera de un formato utilizable |
| Alertas | Motor de alertas de asistencia por semestre, de Letrapps (criterio provisional) y del DIA de monitoreo (nivel de logro de la Agencia), `reglasAlerta` y semáforo del alumno; recálculo después de cada carga y con `npm run recalcular-alertas -- <año>` | — | Validar el criterio de Letrapps con la escuela; alertas de rendimiento, cruzadas y de tendencia; formato del DIA de cierre (no hay muestras); leer el `.xls` del diagnóstico del DIA sin convertirlo; recálculo con BullMQ |
| Frontend | Login con Google y rutas protegidas; menú según permisos; listado de alumnos con semáforo y % de asistencia; ficha con asistencia, alertas, DIA y Letrapps; dashboard con datos reales; cargas de DIA, Letrapps y asistencia; cursos con ingreso manual y nómina; administración de usuarios; lectura en voz alta. Las notas aparecen "por definir" | — | Observaciones en la ficha; pantallas de alertas, roles, reglas de alerta y auditoría; módulo SIMCE |

El MVP del 15 de diciembre se demuestra con datos ficticios: no se cargan alumnos reales. Falta decidir el hosting. El diseño completo, lo que falta y las decisiones tomadas están en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).

## Stack

Monorepo sin `package.json` raíz: cada carpeta se instala y se ejecuta por separado.

| Parte | Tecnología |
|-------|------------|
| Backend | NestJS 11 + TypeScript, MongoDB (Mongoose), Redis + BullMQ |
| Frontend | React 19 + Vite + TypeScript, Tailwind CSS, React Router |
| Despliegue | Docker Compose (MongoDB, Redis, API y Nginx). El hosting está por definir |

## Estructura del repositorio

```text
IntelItalia/
├── backend/                 # API REST (NestJS)
│   ├── src/                 # un módulo por carpeta: alumnos, cursos, cargas, fichas, usuarios…
│   └── test/                # tests e2e (MongoDB en memoria)
├── frontend/                # SPA (React + Vite), servida con Nginx en Docker
├── docker/mongo/            # script que crea el usuario de la app en MongoDB
├── docs/ARQUITECTURA.md     # fuente de verdad del diseño
├── docker-compose.yml       # todo el sistema, como en el servidor
├── docker-compose.dev.yml   # publica MongoDB y Redis en 127.0.0.1 para desarrollar
└── .env.example             # variables de entorno (copiar a .env)
```

## Puesta en marcha (desarrollo)

Requisitos: Node.js 22, Docker Desktop y un Client ID de OAuth de Google ("Aplicación web") con `http://localhost:5173` en sus orígenes autorizados.

1. **Variables de entorno.** Copiar `.env.example` a `.env` y completarlo. Para generar `JWT_SECRETO`:

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

   En `CORREO_DIRECTORA_INICIAL` va el correo de quien va a entrar primero. Además, crear `frontend/.env` con `VITE_GOOGLE_CLIENT_ID=<el mismo Client ID>` (Vite no lee el `.env` de la raíz).

2. **MongoDB y Redis** (solo en `127.0.0.1`):

   ```bash
   docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d mongo redis
   ```

   Si el puerto 27017 está ocupado, probablemente hay un MongoDB instalado en Windows: detenerlo con `Stop-Service MongoDB` (PowerShell como administrador).

3. **Backend:**

   ```bash
   cd backend
   npm ci
   npm run semilla -- 2026   # datos FICTICIOS: asignaturas, cursos PK–8° y alumnos. Nunca en producción
   npm run start:dev         # http://localhost:3000/api/salud
   ```

4. **Frontend:**

   ```bash
   cd frontend
   npm ci
   npm run dev               # http://localhost:5173
   ```

Para levantar todo en Docker, como en el servidor: `docker compose up -d --build` (queda en `http://localhost:8080`). El Client ID se toma de GOOGLE_CLIENT_ID del .env raíz, y debe tener http://localhost:8080 en sus orígenes autorizados.

## Cómo funciona la carga del DIA

La pantalla `/cargas` sube el reporte del **DIA** (Agencia de Calidad) de un curso. El formato completo está en la sección 4.4 de [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md) y el contrato de la API, en la sección 6.2.1.

### Formato del archivo

Es un `.xlsx` por curso y área, con una sola hoja. El lector (`backend/src/cargas/parsers/dia.parser.ts`) busca las etiquetas en las primeras 30 filas, sin depender de posiciones fijas:

| Dato | De dónde sale | Ejemplo |
|------|---------------|---------|
| Curso | Fila "Curso" | "3 A", "3°B" o "3 Básico A" → nivel 3, letra A |
| Año | Fila "Fecha de descarga" (el DIA no trae el año) | "23/04/2026 17:09:32" → 2026 |
| Área | Título sobre la tabla | "EJES DE HABILIDAD" → Lenguaje; "PORCENTAJE DE RESPUESTAS…" → Matemática |
| Alumnos | Filas bajo el encabezado "Nombre del Estudiante" | Una fila por alumno |
| Resultados | Las demás columnas del encabezado | Lectura: `localizar`, `interpretarRelacionar`, `reflexionar`. Matemática: `OA2`, `OA5`… |

- Los porcentajes vienen como texto con coma ("73,08") y se convierten a número. `porcentajeLogro` es el promedio de los ejes u OA.
- Una fila sin ningún porcentaje es un alumno que no rindió (`sinResultado`), nunca un 0%. Una fila incompleta o con un valor fuera de 0–100 queda con error.
- El **momento** (diagnóstico, monitoreo o cierre) no viene en el archivo: lo elige el usuario.

### Flujo en dos pasos

El archivo no se guarda en el servidor: se procesa en memoria y se sube dos veces.

1. **`POST /api/cargas/vista-previa`** lee el archivo, identifica el curso y los alumnos, y muestra el resultado sin escribir nada.
2. **`POST /api/cargas/confirmar`** recibe el mismo archivo y las decisiones del usuario sobre las filas dudosas, repite el análisis y guarda.

Antes de leer, `CargasService` elige la estrategia de la fuente (`DiaEstrategia`) y revisa su permiso (`cargas.evaluaciones`, si no responde 403) y su extensión (`.xlsx`, si no responde 400).

### Cómo se detecta el curso

El curso sale del archivo, no de la tarjeta donde se sube. Con el año, el nivel y la letra, `CursosService.resolverCurso` busca:

- **Ningún curso de ese nivel en ese año:** error 400.
- **Un solo curso:** se usa ese, aunque el archivo traiga una letra ("3 A" encuentra al 3° Básico sin letra), salvo que el curso tenga otra letra.
- **Varios cursos (3° A y 3° B):** el de la misma letra; si ninguno coincide, error 400.

Si el usuario no tiene ese curso asignado (alcance por curso), la carga responde 403.

### Cómo se identifica a cada alumno

El DIA no trae RUT, así que el alumno se busca por **curso y nombre**:

1. Se toman todas las matrículas del curso en ese año, incluidas las de alumnos retirados o trasladados.
2. Cada nombre se normaliza con `claveNombre`: mayúsculas, sin tildes ni signos y con las palabras en orden alfabético. Así "PÉREZ SOTO ANA" y "Ana Pérez Soto" coinciden.
3. Cada fila queda en uno de estos estados:

| Estado | Cuándo |
|--------|--------|
| `encontrado` con `porAlias` | Ese nombre ya se resolvió en una carga anterior del DIA en ese curso |
| `encontrado` | El nombre coincide con un solo alumno |
| `ambiguo` | Coincide con varios; la fila trae los candidatos |
| `noEncontrado` | No coincide con nadie (sobrenombre, error de tipeo, un nombre que falta) |
| `sinResultado` / `error` | Lo decidió el lector (ver arriba) |

Las filas `ambiguo` y `noEncontrado` se muestran en la pantalla para que el usuario elija al alumno o descarte la fila.

### Qué se guarda al confirmar

- Cada fila aprobada va a `resultadosEvaluacion`, una por alumno, prueba, año, momento y área. Subir otra vez el mismo DIA y momento **reemplaza** el resultado, no lo duplica.
- Un alumno elegido a mano debe tener matrícula activa en el curso y no repetirse en otra fila. Si no, la fila va al informe de errores.
- Lo que el usuario resolvió se guarda como **alias** en `aliasNombres` (por fuente y curso), para no volver a preguntarlo. Las filas descartadas no crean alias.
- Queda un registro en `cargas`, con totales y errores por número de fila (sin nombres), y la auditoría `carga.crear`.

Para probarlo con datos ficticios: `npm run semilla -- 2026` y después `npm run dia-ficticio -- 3 lenguaje 2026` en `backend/`. El año tiene que ser el mismo. El archivo queda en `backend/archivos-ficticios/`, que no se sube al repositorio.

Para agregar otra prueba con el mismo flujo, ver "Cómo agregar una prueba nueva" en [CLAUDE.md](CLAUDE.md).

## Comandos útiles

| Carpeta | Comando | Qué hace |
|---------|---------|----------|
| `backend` | `npm run lint:check` | ESLint sin corregir (lo que corre el CI); `npm run lint` corrige |
| `backend` | `npm test` | Tests unitarios (Jest) |
| `backend` | `npm run test:e2e` | Tests e2e con MongoDB en memoria |
| `backend` | `npm run build` | Compila la API |
| `backend` | `npm run dia-ficticio -- 3 lenguaje 2026` | Genera un DIA ficticio con los alumnos de la semilla |
| `backend` | `npm run asistencia-ficticia -- 3 2026 9` | Genera una asistencia mensual de Mi Aula ficticia (PDF) con los alumnos de la semilla |
| `backend` | `npm run letrapps-ficticio -- 3 1 2026` | Genera un informe de Letrapps ficticio (PDF) con los alumnos de la semilla |
| `backend` | `npm run recalcular-alertas -- 2026` | Recalcula las alertas y el semáforo de todos los cursos del año |
| `frontend` | `npm run lint` | ESLint |
| `frontend` | `npm run build` | Verifica los tipos y compila |

El CI (`.github/workflows/ci.yml`) corre lint, build y tests de ambas carpetas en cada pull request.

## Forma de trabajo

- Las ramas de tareas de Jira empiezan con la clave del issue (`PGT-42-infraestructura-base`); los commits, en español y en infinitivo (`PGT-42 Agregar docker compose`).
- Todo cambio entra a `master` por pull request.
- Las dependencias se instalan con `npm install` y se commitean `package.json` y `package-lock.json` juntos.

## Privacidad

El sistema trata datos de menores, algunos sensibles (PIE y observaciones psicosociales), bajo la Ley 21.719. **Nunca se suben** archivos `.env`, credenciales ni archivos con datos reales de alumnos: para desarrollar y probar se usan datos ficticios. Las reglas completas están en la sección 8 de [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).
