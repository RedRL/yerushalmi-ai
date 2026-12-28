import { Routes } from '@angular/router';

export const routes: Routes = [
  ...['clips/projects', 'weddings/projects', 'collect'].map((path) => ({
    path,
    loadComponent: () => import('./features/journey/area').then((m) => m.Area),
  })),
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'clips',
  },
  {
    path: 'clips',
    loadComponent: () => import('./features/home/home.component').then((m) => m.HomeComponent),
    title: 'YERUSHALMI.AI | קליפים מוזיקליים ושירים בהתאמה אישית',
  },
  {
    path: 'clips/terms',
    loadComponent: () => import('./features/terms/terms.component').then((m) => m.TermsComponent),
    title: 'YERUSHALMI.AI | תקנון שירות',
  },
  {
    path: 'clips/privacy',
    loadComponent: () => import('./features/privacy/privacy.component').then((m) => m.PrivacyComponent),
    title: 'YERUSHALMI.AI | מדיניות פרטיות',
  },
  {
    path: 'terms',
    redirectTo: 'clips/terms',
  },
  {
    path: 'privacy',
    redirectTo: 'clips/privacy',
  },
  {
    path: 'weddings',
    loadComponent: () =>
      import('./features/weddings/weddings.component').then((m) => m.WeddingsComponent),
    title: 'YERUSHALMI.AI | קליפי חתונה ושירים אישיים',
  },
  {
    path: 'weddings/terms',
    loadComponent: () => import('./features/terms/terms.component').then((m) => m.TermsComponent),
    title: 'YERUSHALMI.AI | תקנון שירות',
  },
  {
    path: 'weddings/privacy',
    loadComponent: () => import('./features/privacy/privacy.component').then((m) => m.PrivacyComponent),
    title: 'YERUSHALMI.AI | מדיניות פרטיות',
  },
  {
    path: '**',
    redirectTo: 'clips',
  },
];
