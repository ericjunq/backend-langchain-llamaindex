import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '../../core/api';

export interface Produto {
  id: number;
  nome: string;
  codigo_produto: string;
  descricao: string;
  quantidade: number;
  /** Só vem para dono/admin (a API omite para funcionários). */
  preco_compra?: string;
  preco_venda: string;
  estoque_min: number;
  created_at: string;
  updated_at: string;
}

export interface NovoProduto {
  nome: string;
  descricao: string;
  quantidade: number;
  preco_compra: number;
  preco_venda: number;
  estoque_min: number;
}

export type EdicaoProduto = Partial<Pick<NovoProduto, 'preco_compra' | 'preco_venda' | 'estoque_min' | 'descricao'>>;

/** Escritas de produtos (as leituras usam httpResource direto nas telas). */
@Injectable({ providedIn: 'root' })
export class ProdutosApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${API}/produtos`;

  criar(dados: NovoProduto): Observable<Produto> {
    return this.http.post<Produto>(this.base, dados);
  }

  editar(id: number, dados: EdicaoProduto): Observable<Produto> {
    return this.http.patch<Produto>(`${this.base}/${id}`, dados);
  }

  repor(id: number, quantidade: number): Observable<Produto> {
    return this.http.post<Produto>(`${this.base}/${id}/reposicao`, { quantidade });
  }

  excluir(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.base}/${id}`);
  }
}

const umaCasa = (n: number) => Math.round(n * 10) / 10;

/** Margem: lucro ÷ preço de VENDA, em %. Ex.: compra 10, venda 25 → 60%. */
export function margem(produto: Pick<Produto, 'preco_compra' | 'preco_venda'>): number | null {
  const venda = Number(produto.preco_venda);
  if (produto.preco_compra === undefined || !venda) return null;
  return umaCasa(((venda - Number(produto.preco_compra)) / venda) * 100);
}

/** Markup: lucro ÷ CUSTO, em %. Ex.: compra 10, venda 25 → 150%. */
export function markup(produto: Pick<Produto, 'preco_compra' | 'preco_venda'>): number | null {
  const custo = Number(produto.preco_compra);
  if (produto.preco_compra === undefined || !custo) return null;
  return umaCasa(((Number(produto.preco_venda) - custo) / custo) * 100);
}
