import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'vue-ensemble' },
  {
    path: 'vue-ensemble',
    title: 'AgriGuard · Vue d’ensemble',
    loadComponent: () => import('./pages/overview/overview').then((m) => m.Overview),
  },
  {
    path: 'historique',
    title: 'AgriGuard · Historique',
    loadComponent: () => import('./pages/history/history').then((m) => m.History),
  },
  {
    path: 'heatmap',
    title: 'AgriGuard · Heatmap',
    loadComponent: () => import('./pages/heatmap/heatmap').then((m) => m.Heatmap),
  },
  {
    path: 'efficacite',
    title: 'AgriGuard · Efficacité',
    loadComponent: () => import('./pages/efficacy/efficacy').then((m) => m.EfficacyPage),
  },
  {
    path: 'recommandations',
    title: 'AgriGuard · Recommandations',
    loadComponent: () =>
      import('./pages/recommendations/recommendations').then((m) => m.Recommendations),
  },
  { path: '**', redirectTo: 'vue-ensemble' },
];
