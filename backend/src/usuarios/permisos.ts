export const PERMISOS = [
  'alumnos.ver',
  'alumnos.gestionar',
  'alertas.ver',
  'alertas.gestionar',
  'cargas.notas',
  'cargas.asistencia',
  'cargas.evaluaciones',
  'observaciones.crear',
  'observaciones.verPsicosocial',
  'pie.ver',
  'simce.ver',
  'reportes.exportar',
  'reglasAlerta.gestionar',
  'cursos.gestionar',
  'usuarios.gestionar',
  'auditoria.ver',
] as const;
export type Permiso = (typeof PERMISOS)[number];

export const ALCANCES = ['escuela', 'cursosAsignados'] as const;
export type Alcance = (typeof ALCANCES)[number];

export interface RolInicial {
  codigo: string;
  nombre: string;
  jerarquia: number;
  alcance: Alcance;
  permisos: Permiso[];
}

export const ROLES_INICIALES: RolInicial[] = [
  {
    codigo: 'directora',
    nombre: 'Directora',
    jerarquia: 1,
    alcance: 'escuela',
    permisos: [...PERMISOS],
  },
  {
    codigo: 'inspectorGeneral',
    nombre: 'Inspector General',
    jerarquia: 2,
    alcance: 'escuela',
    permisos: [
      'alumnos.ver',
      'alertas.ver',
      'alertas.gestionar',
      'cargas.asistencia',
      'observaciones.crear',
      'reportes.exportar',
      'auditoria.ver',
    ],
  },
  {
    codigo: 'jefeTecnico',
    nombre: 'Jefe Técnico',
    jerarquia: 3,
    alcance: 'escuela',
    permisos: [
      'alumnos.ver',
      'alertas.ver',
      'alertas.gestionar',
      'cargas.notas',
      'cargas.evaluaciones',
      'simce.ver',
      'reportes.exportar',
      'reglasAlerta.gestionar',
      'cursos.gestionar',
    ],
  },
  {
    codigo: 'coordinadoraConvivencia',
    nombre: 'Coordinadora de Convivencia',
    jerarquia: 4,
    alcance: 'escuela',
    permisos: [
      'alumnos.ver',
      'alertas.ver',
      'alertas.gestionar',
      'observaciones.crear',
      'reportes.exportar',
    ],
  },
  {
    codigo: 'evaluadora',
    nombre: 'Evaluadora',
    jerarquia: 5,
    alcance: 'escuela',
    permisos: [
      'alumnos.ver',
      'alertas.ver',
      'cargas.notas',
      'cargas.evaluaciones',
      'simce.ver',
      'reportes.exportar',
    ],
  },
  {
    codigo: 'orientador',
    nombre: 'Orientador',
    jerarquia: 6,
    alcance: 'escuela',
    permisos: [
      'alumnos.ver',
      'alertas.ver',
      'observaciones.crear',
      'reportes.exportar',
    ],
  },
  {
    codigo: 'duplaPsicosocial',
    nombre: 'Dupla Psicosocial',
    jerarquia: 7,
    alcance: 'escuela',
    permisos: [
      'alumnos.ver',
      'alertas.ver',
      'alertas.gestionar',
      'observaciones.crear',
      'observaciones.verPsicosocial',
      'reportes.exportar',
    ],
  },
  {
    codigo: 'coordinadoraPie',
    nombre: 'Coordinadora PIE',
    jerarquia: 8,
    alcance: 'escuela',
    permisos: [
      'alumnos.ver',
      'alertas.ver',
      'pie.ver',
      'observaciones.crear',
      'reportes.exportar',
    ],
  },
  {
    codigo: 'docente',
    nombre: 'Docente',
    jerarquia: 9,
    alcance: 'cursosAsignados',
    permisos: [
      'alumnos.ver',
      'alertas.ver',
      'cargas.notas',
      'cargas.asistencia',
      'observaciones.crear',
    ],
  },
];
