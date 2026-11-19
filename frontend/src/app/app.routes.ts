import { Routes } from '@angular/router';
import { Shell } from './layout/shell';

// Cada página é carregada só quando acessada (lazy loading): o pacote inicial fica pequeno.
export const routes: Routes = [
  {
    path: '',
    component: Shell,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'painel' },
      { path: 'painel', title: 'Painel', loadComponent: () => import('./paginas/painel/painel').then((m) => m.Painel) },
    ],
  },
  {
    path: '**',
    title: 'Página não encontrada',
    loadComponent: () => import('./paginas/nao-encontrada').then((m) => m.NaoEncontrada),
  },
];
