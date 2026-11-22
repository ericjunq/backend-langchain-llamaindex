/** Tipos das rotas de previsão com machine learning (`/previsoes/resumo|produtos|clientes|estado`). */
export type Horizonte = 'semana' | 'mes' | 'trimestre' | 'semestre' | 'ano';
export type Confianca = 'baixa' | 'media' | 'alta';

export const HORIZONTES: { valor: Horizonte; rotulo: string }[] = [
  { valor: 'semana', rotulo: 'Próximos 7 dias' },
  { valor: 'mes', rotulo: 'Próximos 30 dias' },
  { valor: 'trimestre', rotulo: 'Próximos 3 meses' },
  { valor: 'semestre', rotulo: 'Próximos 6 meses' },
  { valor: 'ano', rotulo: 'Próximos 12 meses' },
];

export const ROTULO_CONFIANCA: Record<Confianca, string> = { baixa: 'baixa', media: 'média', alta: 'alta' };

export const ROTULO_MODELO: Record<string, string> = {
  base: 'média recente',
  holt_winters: 'Holt-Winters',
  gradient_boosting: 'gradient boosting',
};

export interface SeriePrevista {
  valor: number;
  minimo?: number;
  maximo?: number;
  periodo_anterior: number;
  variacao_pct: number | null;
  modelo?: string;
  erro_pct?: number | null;
  confianca: Confianca;
  historico_dias?: number;
}

export interface PontoCurva {
  data: string;
  faturamento: number;
  faturamento_min: number;
  faturamento_max: number;
  lucro_bruto: number;
}

export interface ResumoPrevisoes {
  disponivel: boolean;
  horizonte: Horizonte;
  horizonte_dias: number;
  rotulo?: string;
  gerada_em?: string;
  series?: Partial<Record<'faturamento' | 'lucro_bruto' | 'vendas' | 'clientes_novos' | 'ticket_medio', SeriePrevista>>;
  curva?: PontoCurva[];
  observacoes?: string[];
}

export interface ProdutoPrevisto {
  produto_id: number;
  produto: string;
  estoque: number;
  unidades: number;
  unidades_minimo: number;
  unidades_maximo: number;
  faturamento_estimado: number;
  lucro_bruto_estimado: number;
  margem_pct: number | null;
  markup_pct: number | null;
  dias_de_estoque: number | null;
  confianca: Confianca;
}

export interface ProdutosPrevistos {
  disponivel: boolean;
  rotulo?: string;
  total_produtos?: number;
  lucro_bruto_estimado_total?: number;
  itens: ProdutoPrevisto[];
}

export interface ClientesPrevistos {
  disponivel: boolean;
  rotulo?: string;
  base_atual?: number;
  novos_previstos?: number;
  novos_minimo?: number;
  novos_maximo?: number;
  novos_periodo_anterior?: number;
  base_prevista?: number;
  crescimento_pct?: number | null;
  confianca?: Confianca;
}

export interface EstadoPrevisoes {
  gerada_em: string | null;
  ultima_execucao: null | {
    id: number;
    origem: 'agenda' | 'manual';
    status: 'rodando' | 'ok' | 'erro';
    iniciada_em: string;
    concluida_em: string | null;
  };
}

/** "+12,5%" / "−3%" / "—". */
export function variacao(pct: number | null | undefined): string {
  if (pct === null || pct === undefined) return '—';
  const n = Math.abs(pct).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  return `${pct > 0 ? '+' : pct < 0 ? '−' : ''}${n}%`;
}

export function percentual(pct: number | null | undefined): string {
  return pct === null || pct === undefined ? '—' : `${pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
}

export const diaMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
