import { HttpClient } from '@angular/common/http';
import { Injectable, effect, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API } from '../../core/api';
import { mensagemDeErro } from '../../core/erros';
import { Sessao } from '../../core/sessao';

export type EstadoAcao = 'pendente' | 'confirmando' | 'confirmada' | 'cancelada' | 'expirada' | 'erro';

export interface AcaoNaTela {
  id: string;
  tipo: 'registrar_venda' | 'repor_estoque' | 'cancelar_venda' | string;
  resumo: string;
  expires_at: string;
  estado: EstadoAcao;
  detalhe?: string;
}

export interface Mensagem {
  papel: 'usuario' | 'assistente';
  conteudo: string;
  ferramentas?: string[];
  acoes?: AcaoNaTela[];
  erro?: boolean;
}

interface RespostaChat {
  resposta: string;
  ferramentas_usadas: string[];
  acoes_pendentes: { id: string; tipo: string; resumo: string; expires_at: string }[];
}

const HISTORICO_MAXIMO = 10;

/**
 * Conversa com o assistente. LGPD: fica SÓ em memória (nada em localStorage/servidor) e é
 * apagada quando a sessão termina. O histórico enviado à API é limitado às últimas 10 mensagens.
 */
@Injectable({ providedIn: 'root' })
export class Conversa {
  private readonly http = inject(HttpClient);
  private readonly sessao = inject(Sessao);

  readonly mensagens = signal<Mensagem[]>([]);
  readonly pensando = signal(false);

  constructor() {
    effect(() => {
      if (!this.sessao.autenticado()) this.mensagens.set([]);
    });
  }

  async enviar(texto: string): Promise<void> {
    const mensagem = texto.trim();
    if (!mensagem || this.pensando()) return;
    const historico = this.mensagens()
      .filter((m) => !m.erro)
      .slice(-HISTORICO_MAXIMO)
      .map(({ papel, conteudo }) => ({ papel, conteudo }));
    this.mensagens.update((ms) => [...ms, { papel: 'usuario', conteudo: mensagem }]);
    this.pensando.set(true);
    try {
      const r = await firstValueFrom(this.http.post<RespostaChat>(`${API}/chat`, { mensagem, historico }));
      this.mensagens.update((ms) => [...ms, {
        papel: 'assistente', conteudo: r.resposta, ferramentas: r.ferramentas_usadas,
        acoes: r.acoes_pendentes.map((a) => ({ ...a, estado: 'pendente' as const })),
      }]);
    } catch (e) {
      const texto = mensagemDeErro(e, 'Não consegui responder agora.');
      this.mensagens.update((ms) => [...ms, { papel: 'assistente', conteudo: texto, erro: true }]);
    } finally {
      this.pensando.set(false);
    }
  }

  /** Executa a ação no servidor (sem passar pelo modelo). */
  async confirmar(acao: AcaoNaTela): Promise<void> {
    this.atualizar(acao.id, { estado: 'confirmando', detalhe: undefined });
    try {
      const r = await firstValueFrom(this.http.post<{ tipo: string; resultado: Record<string, unknown> }>(`${API}/chat/acoes/${acao.id}/confirmar`, null));
      this.atualizar(acao.id, { estado: 'confirmada', detalhe: descreverResultado(r.tipo, r.resultado) });
    } catch (e) {
      const status = (e as { status?: number }).status;
      this.atualizar(acao.id, status === 410 || status === 404
        ? { estado: 'expirada', detalhe: 'Esta ação expirou. Peça de novo ao assistente.' }
        : { estado: 'erro', detalhe: mensagemDeErro(e) });
    }
  }

  async cancelar(acao: AcaoNaTela): Promise<void> {
    try {
      await firstValueFrom(this.http.delete(`${API}/chat/acoes/${acao.id}`));
    } catch {
      // Já expirada ou removida: para a tela, o efeito é o mesmo.
    }
    this.atualizar(acao.id, { estado: 'cancelada', detalhe: undefined });
  }

  limpar(): void {
    this.mensagens.set([]);
  }

  private atualizar(id: string, mudanca: Partial<AcaoNaTela>): void {
    this.mensagens.update((ms) => ms.map((m) => (m.acoes?.some((a) => a.id === id)
      ? { ...m, acoes: m.acoes.map((a) => (a.id === id ? { ...a, ...mudanca } : a)) }
      : m)));
  }
}

function descreverResultado(tipo: string, r: Record<string, unknown>): string {
  if (tipo === 'registrar_venda') return `Venda #${r['id']} registrada.`;
  if (tipo === 'cancelar_venda') return `Venda #${r['id']} cancelada. O estoque foi devolvido.`;
  if (tipo === 'repor_estoque') return `Estoque de ${r['nome']} agora: ${r['quantidade']} un.`;
  return 'Feito.';
}
