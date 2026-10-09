import { Navigate, type RouteObject } from 'react-router'
import { LoginPage } from '@/pages/LoginPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { PipelinesPage } from '@/pages/PipelinesPage'
import { RunsPage } from '@/pages/RunsPage'
import { AppLayout } from './AppLayout'

export const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <Navigate to="/pipelines" replace /> },
      { path: 'pipelines', element: <PipelinesPage /> },
      { path: 'runs', element: <RunsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]
