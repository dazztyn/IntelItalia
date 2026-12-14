import { createBrowserRouter, Navigate } from 'react-router'
import { RutaProtegida } from '../components/RutaProtegida'
import { LayoutPrincipal } from '../layouts/LayoutPrincipal'
import { CargaEvaluaciones } from '../pages/CargaEvaluaciones'
import { CursosAlumnos } from '../pages/CursosAlumnos'
import { FichaAlumno } from '../pages/FichaAlumno'
import { Login } from '../pages/Login'
import { VistaGeneral } from '../pages/VistaGeneral'
import { AdministrarUsuarios } from '../pages/AdministrarUsuarios'

export const router = createBrowserRouter([
  { path: '/ingresar', element: <Login /> },
  {
    element: <RutaProtegida />,
    children: [
      {
        element: <LayoutPrincipal />,
        children: [
          { path: '/', element: <VistaGeneral /> },
          { path: '/alumnos/:id', element: <FichaAlumno /> },
          {
            element: <RutaProtegida permiso="cargas.evaluaciones" />,
            children: [{ path: '/cargas', element: <CargaEvaluaciones /> }],
          },
          {
            element: <RutaProtegida permiso="alumnos.gestionar" />,
            children: [{ path: '/cursos', element: <CursosAlumnos /> }],
          },
          {
            element: <RutaProtegida permiso="usuarios.gestionar" />,
            children: [{ path: '/admin/usuarios', element: <AdministrarUsuarios /> }],
          },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])