import { Route, Routes } from '@angular/router';
import { exigeCargo, exigeEmpresa, exigeLogin, semEmpresa, soVisitante } from './core/guardas';
import { Shell } from './layout/shell';
import { MENU } from './layout/navegacao';

/** Rotas do menu ainda sem tela: mostram "em construção" (respeitando o cargo). */
const PRONTAS = new Set(['/painel', '/produtos', '/clientes', '/vendas', '/equipe', '/relatorios', '/previsoes', '/auditoria', '/assistente']);
const GESTORES = exigeCargo('dono', 'admin');
const emConstrucao: Route[] = MENU.filter((item) => !PRONTAS.has(item.rota)).map((item) => ({
  path: item.rota.slice(1),
  title: item.rotulo,
  data: { titulo: item.rotulo },
  canActivate: item.cargos ? [exigeCargo(...item.cargos)] : [],
  loadComponent: () => import('./paginas/em-construcao').then((m) => m.EmConstrucao),
}));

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
    // Link de convite: /convite#codigo (o código fica no fragmento, que não vai ao servidor).
    path: 'convite', title: 'Convite',
    loadComponent: () => import('./paginas/acesso/convite').then((m) => m.Convite),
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
      { path: 'produtos', title: 'Produtos', loadComponent: () => import('./paginas/produtos/lista-produtos').then((m) => m.ListaProdutos) },
      {
        path: 'produtos/novo', title: 'Novo produto', canActivate: [GESTORES],
        loadComponent: () => import('./paginas/produtos/formulario-produto').then((m) => m.FormularioProduto),
      },
      {
        path: 'produtos/:id', title: 'Editar produto', canActivate: [GESTORES],
        loadComponent: () => import('./paginas/produtos/formulario-produto').then((m) => m.FormularioProduto),
      },
      { path: 'clientes', title: 'Clientes', loadComponent: () => import('./paginas/clientes/lista-clientes').then((m) => m.ListaClientes) },
      { path: 'vendas', title: 'Vendas', loadComponent: () => import('./paginas/vendas/lista-vendas').then((m) => m.ListaVendas) },
      { path: 'vendas/nova', title: 'Nova venda', loadComponent: () => import('./paginas/vendas/nova-venda').then((m) => m.NovaVenda) },
      { path: 'equipe', title: 'Equipe', loadComponent: () => import('./paginas/equipe/equipe').then((m) => m.Equipe) },
      {
        path: 'relatorios', title: 'Relatórios', canActivate: [GESTORES],
        loadComponent: () => import('./paginas/relatorios/relatorios').then((m) => m.Relatorios),
      },
      {
        path: 'previsoes', title: 'Previsões', canActivate: [GESTORES],
        loadComponent: () => import('./paginas/previsoes/previsoes').then((m) => m.Previsoes),
      },
      {
        path: 'auditoria', title: 'Auditoria', canActivate: [exigeCargo('dono')],
        loadComponent: () => import('./paginas/auditoria/auditoria').then((m) => m.Auditoria),
      },
      { path: 'assistente', title: 'Assistente', loadComponent: () => import('./paginas/assistente/assistente').then((m) => m.Assistente) },
      { path: 'conta', title: 'Minha conta', loadComponent: () => import('./paginas/conta/minha-conta').then((m) => m.MinhaConta) },
      ...emConstrucao,
    ],
  },
  {
    path: '**',
    title: 'Página não encontrada',
    loadComponent: () => import('./paginas/nao-encontrada').then((m) => m.NaoEncontrada),
  },
];
