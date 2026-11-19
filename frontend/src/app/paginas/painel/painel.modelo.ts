/** Resposta de GET /api/v1/painel. */
export interface ResumoVendas {
  quantidade: number;
  total: number;
}

export interface VendaResumida {
  id: number;
  data: string;
  valor: number;
  status: 'concluida' | 'cancelada';
  cliente: string | null;
}

export type Necessidade = 'comprar_agora' | 'em_breve' | 'ok';

export interface VisaoEmpresa {
  faturamento_mes: number;
  faturamento_mesmo_periodo_mes_anterior: number;
  variacao_pct: number | null;
  vendas_mes: number;
  vendas_por_dia: { data: string; quantidade: number; total: number }[];
  estoque_abaixo_minimo: {
    total: number;
    itens: { id: number; produto: string; estoque: number; estoque_min: number }[];
  };
  reposicao: {
    por_necessidade: Record<Necessidade, number>;
    gasto_estimado_reposicao: number;
    comprar_agora: { produto_id: number; produto: string; comprar: number }[];
  };
}

export interface DadosPainel {
  minhas_vendas: { hoje: ResumoVendas; mes: ResumoVendas };
  minhas_ultimas_vendas: VendaResumida[];
  empresa: VisaoEmpresa | null;
}
