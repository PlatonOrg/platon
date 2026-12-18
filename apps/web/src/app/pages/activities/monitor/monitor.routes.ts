import { Routes } from '@angular/router'
import { CourseActivityMonitorPage } from './monitor.page'

export default [
  {
    path: ':courseId/:activityId',
    component: CourseActivityMonitorPage,
  },
  {
    path: ':courseId/:activityId/live/:activitySessionId',
    loadComponent: () => import('./live/live.page').then((m) => m.ActivityLivePage),
  },
] as Routes
