import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'accueil' },
  {
    path: 'accueil',
    title: 'AgriGuard · Accueil',
    loadComponent: () => import('./pages/home/home').then((m) => m.Home),
  },
  {
    // Pages du tableau de bord, avec le menu latéral
    path: '',
    loadComponent: () => import('./layout/layout').then((m) => m.Layout),
    children: [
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
        path: 'journee',
        title: 'AgriGuard · Rejouer la journée',
        loadComponent: () => import('./pages/journee/journee').then((m) => m.Journee),
      },
      {
        path: 'previsions',
        title: 'AgriGuard · Prévisions',
        loadComponent: () => import('./pages/previsions/previsions').then((m) => m.Previsions),
      },
      {
        path: 'laboratoire',
        title: 'AgriGuard · Laboratoire du signal',
        loadComponent: () => import('./pages/labo/labo').then((m) => m.Labo),
      },
      {
        path: 'parametres',
        title: 'AgriGuard · Paramètres',
        loadComponent: () => import('./pages/parametres/parametres').then((m) => m.Parametres),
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
    ],
  },
  { path: '**', redirectTo: 'accueil' },
];
