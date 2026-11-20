export type FormaPagamento = 'pix' | 'cartao_credito' | 'cartao_debito' | 'boleto' | 'dinheiro';
export type StatusVenda = 'concluida' | 'cancelada';

export interface ItemVenda {
  produto_id: number;
  produto_nome: string | null;
  quantidade: number;
  preco_unitario: string;
  subtotal: string;
}

export interface Venda {
  id: number;
  descricao: string;
  cliente_id: number | null;
  /** Abreviado pela API ("Maria S."). */
  cliente_nome: string | null;
  usuario_id: number;
  vendedor_nome: string | null;
  itens: ItemVenda[];
  valor_total: string;
  desconto: string;
  valor_final: string;
  forma_pagamento: FormaPagamento;
  empresa_id: number;
  status: StatusVenda;
  motivo_cancelamento: string | null;
  created_at: string;
  updated_at: string;
}

export const FORMAS_PAGAMENTO: { valor: FormaPagamento; rotulo: string }[] = [
  { valor: 'pix', rotulo: 'Pix' },
  { valor: 'dinheiro', rotulo: 'Dinheiro' },
  { valor: 'cartao_debito', rotulo: 'Cartão de débito' },
  { valor: 'cartao_credito', rotulo: 'Cartão de crédito' },
  { valor: 'boleto', rotulo: 'Boleto' },
];

export const rotuloPagamento = (forma: FormaPagamento): string =>
  FORMAS_PAGAMENTO.find((f) => f.valor === forma)?.rotulo ?? forma;
