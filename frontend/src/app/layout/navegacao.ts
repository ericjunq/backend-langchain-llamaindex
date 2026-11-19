import { Bot, ChartColumn, LayoutDashboard, Package, ShieldCheck, ShoppingCart, TrendingUp, Users, UsersRound } from 'lucide';
import type { IconNode } from 'lucide';

export type Cargo = 'dono' | 'admin' | 'funcionario';

export interface ItemMenu {
  rotulo: string;
  rota: string;
  icone: IconNode;
  /** Cargos que veem o item (vazio = todos). Espelha as permissões da API. */
  cargos?: readonly Cargo[];
}

const GESTORES: readonly Cargo[] = ['dono', 'admin'];

export const MENU: readonly ItemMenu[] = [
  { rotulo: 'Painel', rota: '/painel', icone: LayoutDashboard },
  { rotulo: 'Vendas', rota: '/vendas', icone: ShoppingCart },
  { rotulo: 'Produtos', rota: '/produtos', icone: Package },
  { rotulo: 'Clientes', rota: '/clientes', icone: Users },
  { rotulo: 'Previsões', rota: '/previsoes', icone: TrendingUp, cargos: GESTORES },
  { rotulo: 'Relatórios', rota: '/relatorios', icone: ChartColumn, cargos: GESTORES },
  { rotulo: 'Equipe', rota: '/equipe', icone: UsersRound },
  { rotulo: 'Auditoria', rota: '/auditoria', icone: ShieldCheck, cargos: ['dono'] },
  { rotulo: 'Assistente', rota: '/assistente', icone: Bot },
];

export function menuDoCargo(cargo: Cargo | null): ItemMenu[] {
  return MENU.filter((item) => !item.cargos || (cargo !== null && item.cargos.includes(cargo)));
}
