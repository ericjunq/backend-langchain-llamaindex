import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '../../core/api';

/** A API devolve só id e nome (mínima exposição): email, CPF e telefone nunca voltam para a tela. */
export interface Cliente {
  id: number;
  nome: string;
  created_at: string;
  updated_at: string;
}

export interface NovoCliente {
  nome: string;
  email: string;
  cpf: string;
  telefone: string;
}

export type EdicaoCliente = Partial<Pick<NovoCliente, 'nome' | 'email' | 'telefone'>>;

export type TipoBusca = 'nome' | 'email' | 'cpf' | 'telefone';

@Injectable({ providedIn: 'root' })
export class ClientesApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${API}/clientes`;

  criar(dados: NovoCliente): Observable<Cliente> {
    return this.http.post<Cliente>(this.base, dados);
  }

  editar(id: number, dados: EdicaoCliente): Observable<Cliente> {
    return this.http.patch<Cliente>(`${this.base}/${id}`, dados);
  }

  excluir(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.base}/${id}`);
  }
}
