import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { Paginacao, TAMANHO_PAGINA, paramsDaPagina } from '../../compartilhado/paginacao';
import { API } from '../../core/api';
import { mensagemDeErro } from '../../core/erros';

interface Evento {
  id: number;
  quando: string;
  usuario_id: number | null;
  usuario: string | null;
  categoria: 'acesso' | 'operacao' | 'venda';
  acao: string;
  entidade: string | null;
  entidade_id: string | null;
  origem: 'api' | 'chat';
  detalhes: Record<string, unknown> | null;
}

/** Ações em linguagem comum (a API guarda códigos curtos). */
const ACOES: Record<string, string> = {
  'produto.criado': 'cadastrou produto', 'produto.editado': 'editou produto', 'produto.excluido': 'excluiu produto',
  'produto.desativado': 'desativou produto', 'estoque.reposto': 'repôs estoque',
  'cliente.criado': 'cadastrou cliente', 'cliente.editado': 'editou cliente', 'cliente.excluido': 'excluiu cliente',
  'cliente.anonimizado': 'anonimizou cliente', 'venda.criada': 'registrou venda', 'venda.cancelada': 'cancelou venda',
  'empresa.criada': 'criou a empresa', 'empresa.editada': 'editou a empresa', 'funcionario.cargo_alterado': 'alterou cargo',
  'funcionario.removido': 'removeu da equipe', 'convite.criado': 'criou convite', 'convite.aceito': 'entrou pela empresa via convite',
  'usuario.cadastrado': 'criou a conta', 'usuario.editado': 'editou a própria conta', 'usuario.anonimizado': 'anonimizou a conta',
  'login': 'entrou no sistema', 'login.falhou': 'tentativa de login falhou', 'logout_geral': 'encerrou todas as sessões',
  'token.reuso_detectado': 'sessão comprometida detectada', 'relatorio.exportado': 'exportou relatório',
  'dados_pessoais.exportados': 'exportou os próprios dados',
};

@Component({
  selector: 'app-auditoria',
  imports: [DatePipe, Paginacao],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="text-2xl font-semibold tracking-tight">Auditoria</h1>
    <p class="mt-1 text-sm text-texto-suave">Quem fez o quê e quando. Dados pessoais alterados aparecem só como "alterado".</p>

    <div class="mt-6 flex flex-wrap gap-3">
      <label for="f-categoria" class="sr-only">Categoria</label>
      <select id="f-categoria" class="campo w-44" [value]="categoria() ?? ''" (change)="filtrar({ categoria: $any($event.target).value || null })">
        <option value="">Todas as categorias</option>
        <option value="venda">Vendas</option>
        <option value="operacao">Operações</option>
        <option value="acesso">Acessos</option>
      </select>
      <label for="f-origem" class="sr-only">Origem</label>
      <select id="f-origem" class="campo w-44" [value]="origem() ?? ''" (change)="filtrar({ origem: $any($event.target).value || null })">
        <option value="">Tela e assistente</option>
        <option value="api">Só pela tela</option>
        <option value="chat">Só pelo assistente</option>
      </select>
      <label for="f-periodo" class="sr-only">Período</label>
      <select id="f-periodo" class="campo w-44" [value]="periodo() ?? ''" (change)="filtrar({ periodo: $any($event.target).value || null })">
        <option value="">Todo o período</option>
        <option value="semana">Esta semana</option>
        <option value="mes">Este mês</option>
        <option value="trimestre">Este trimestre</option>
        <option value="semestre">Este semestre</option>
        <option value="ano">Este ano</option>
      </select>
    </div>

    @if (eventos.error()) {
      <div class="alerta-erro mt-6 flex items-center justify-between gap-3" role="alert">
        <span>{{ erro() }}</span>
        <button type="button" class="botao-secundario" (click)="eventos.reload()">Tentar novamente</button>
      </div>
    } @else {
      <div class="cartao mt-4 overflow-hidden" [attr.aria-busy]="eventos.isLoading()">
        @if (itens().length) {
          <ul class="divide-y divide-borda text-sm">
            @for (e of itens(); track e.id) {
              <li class="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-4 py-3">
                <div class="min-w-0">
                  <p><strong>{{ e.usuario ?? 'Alguém' }}</strong> {{ descricao(e) }}
                    @if (e.entidade_id) { <span class="text-texto-suave">#{{ e.entidade_id }}</span> }</p>
                  @if (resumoDetalhes(e); as d) {
                    <p class="mt-0.5 text-xs text-texto-suave">{{ d }}</p>
                  }
                </div>
                <div class="flex shrink-0 items-center gap-2 text-xs text-texto-suave">
                  @if (e.origem === 'chat') {
                    <span class="rounded-full bg-marca-50 px-2 py-0.5 font-medium text-marca-700">assistente</span>
                  }
                  <time [attr.datetime]="e.quando">{{ e.quando | date: 'dd/MM/yyyy HH:mm' }}</time>
                </div>
              </li>
            }
          </ul>
        } @else if (!eventos.isLoading()) {
          <p class="px-4 py-12 text-center text-sm text-texto-suave">Nenhum registro encontrado.</p>
        } @else {
          <p class="px-4 py-12 text-center text-sm text-texto-suave">Carregando…</p>
        }
      </div>
      <div class="mt-4">
        <app-paginacao [pagina]="paginaAtual()" [temProxima]="temProxima()" (mudar)="filtrar({ pagina: $event > 1 ? $event : null })" />
      </div>
    }
  `,
})
export class Auditoria {
  readonly categoria = input<string>();
  readonly origem = input<string>();
  readonly periodo = input<string>();
  readonly pagina = input<string>();

  private readonly router = inject(Router);
  protected readonly paginaAtual = computed(() => Math.max(1, Number(this.pagina()) || 1));

  protected readonly eventos = httpResource<Evento[]>(() => ({
    url: `${API}/auditoria`,
    params: {
      ...paramsDaPagina(this.paginaAtual()),
      ...(this.categoria() ? { categoria: this.categoria()! } : {}),
      ...(this.origem() ? { origem: this.origem()! } : {}),
      ...(this.periodo() ? { periodo: this.periodo()! } : {}),
    },
  }));
  protected readonly itens = computed(() => (this.eventos.value() ?? []).slice(0, TAMANHO_PAGINA));
  protected readonly temProxima = computed(() => (this.eventos.value()?.length ?? 0) > TAMANHO_PAGINA);
  protected readonly erro = computed(() => mensagemDeErro(this.eventos.error(), 'Não foi possível carregar a auditoria.'));

  protected descricao(e: Evento): string {
    return ACOES[e.acao] ?? e.acao;
  }

  /** Detalhes em texto curto: "preco_venda: 30.00 · motivo: Cliente desistiu". */
  protected resumoDetalhes(e: Evento): string | null {
    if (!e.detalhes) return null;
    const pares = e.detalhes['campos'] && typeof e.detalhes['campos'] === 'object'
      ? Object.entries(e.detalhes['campos'] as Record<string, unknown>)
      : Object.entries(e.detalhes);
    const texto = pares
      .filter(([, v]) => v !== null && typeof v !== 'object')
      .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`)
      .join(' · ');
    return texto || null;
  }

  protected filtrar(params: Record<string, string | number | null>): void {
    void this.router.navigate([], {
      queryParams: { ...params, ...('pagina' in params ? {} : { pagina: null }) },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
