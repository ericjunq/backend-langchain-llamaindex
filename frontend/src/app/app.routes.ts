import { Routes } from '@angular/router';
import { exigeEmpresa, exigeLogin, semEmpresa, soVisitante } from './core/guardas';
import { Shell } from './layout/shell';

// Cada página é carregada só quando acessada (lazy loading): o pacote inicial fica pequeno.
export const routes: Routes = [
  {
    path: 'entrar', title: 'Entrar', canActivate: [soVisitante],
    loadComponent: () => import('./paginas/acesso/entrar').then((m) => m.Entrar),
  },
  {
    path: 'cadastro', title: 'Criar conta', canActivate: [soVisitante],
    loadComponent: () => import('./paginas/acesso/cadastro').then((m) => m.Cadastro),
  },
  {
    path: 'bem-vindo', title: 'Bem-vindo', canActivate: [semEmpresa],
    loadComponent: () => import('./paginas/acesso/bem-vindo').then((m) => m.BemVindo),
  },
  {
    path: '',
    component: Shell,
    canActivate: [exigeLogin, exigeEmpresa],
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
