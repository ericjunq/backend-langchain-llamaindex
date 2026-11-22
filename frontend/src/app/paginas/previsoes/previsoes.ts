import { DatePipe } from '@angular/common';
import { HttpClient, HttpErrorResponse, httpResource } from '@angular/common/http';
import {
  ChangeDetectionStrategy, Component, DOCUMENT, DestroyRef, computed, effect, inject, input, signal, untracked,
} from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Download, RefreshCw } from 'lucide';
import { Avisos } from '../../compartilhado/avisos';
import { baixarArquivo } from '../../compartilhado/download';
import { Icone } from '../../compartilhado/icone';
import { API } from '../../core/api';
import { mensagemDeErro } from '../../core/erros';
import { AbaClientesPrevistos } from './aba-clientes-previstos';
import { AbaProdutosPrevistos } from './aba-produtos-previstos';
import { AbaReposicao } from './aba-reposicao';
import { AbaVisaoGeral } from './aba-visao-geral';
import { EstadoPrevisoes, HORIZONTES, Horizonte } from './previsoes.modelo';

type Aba = 'visao' | 'produtos' | 'clientes' | 'reposicao';
const ABAS: { valor: Aba; rotulo: string }[] = [
  { valor: 'visao', rotulo: 'Visão geral' },
  { valor: 'produtos', rotulo: 'Produtos' },
  { valor: 'clientes', rotulo: 'Clientes' },
  { valor: 'reposicao', rotulo: 'Reposição' },
];

/**
 * Previsões com machine learning (calculadas de madrugada ou pelo botão "Recalcular") + reposição.
 * Aba e horizonte ficam na URL (sem dado pessoal). Valores em dinheiro são ESTIMATIVAS.
 */
@Component({
  selector: 'app-previsoes',
  imports: [DatePipe, Icone, AbaVisaoGeral, AbaProdutosPrevistos, AbaClientesPrevistos, AbaReposicao],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">Previsões</h1>
        <p class="mt-1 text-sm text-texto-suave" aria-live="polite">
          @if (calculando()) { Calculando as previsões… isso pode levar alguns instantes. }
          @else if (estado.value()?.gerada_em; as gerada) { Atualizadas em {{ gerada | date: 'dd/MM/yyyy HH:mm' }} · recalculadas toda madrugada }
          @else if (estado.value()) { Ainda não calculadas. }
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        @if (abaAtual() !== 'reposicao') {
          <label for="horizonte" class="sr-only">Horizonte da previsão</label>
          <select id="horizonte" class="campo w-48" [value]="horizonteAtual()" (change)="navegar({ horizonte: $any($event.target).value })">
            @for (h of horizontes; track h.valor) { <option [value]="h.valor">{{ h.rotulo }}</option> }
          </select>
          <button type="button" class="botao-secundario" [disabled]="exportando()" (click)="exportar()">
            <app-icone [icone]="iconeBaixar" [tamanho]="16" /> {{ exportando() ? 'Gerando…' : 'Exportar Excel' }}
          </button>
        }
        <button type="button" class="botao-secundario" [disabled]="calculando() || pedindo()" (click)="recalcular()">
          <app-icone [icone]="iconeRecalcular" [tamanho]="16" [class.animate-spin]="calculando()" /> Recalcular
        </button>
      </div>
    </div>

    @if (estado.value()?.ultima_execucao?.status === 'erro' && !calculando()) {
      <p class="alerta-erro mt-4" role="alert">O último cálculo falhou. As previsões mostradas são as anteriores; tente recalcular.</p>
    }

    <div class="mt-6 flex gap-1 overflow-x-auto border-b border-borda" role="tablist" aria-label="Tipo de previsão">
      @for (a of abas; track a.valor) {
        <button type="button" role="tab" [attr.aria-selected]="abaAtual() === a.valor"
                class="-mb-px border-b-2 px-4 py-2 text-sm font-medium whitespace-nowrap"
                [class]="abaAtual() === a.valor ? 'border-marca-600 text-marca-700' : 'border-transparent text-texto-suave hover:text-texto'"
                (click)="navegar({ aba: a.valor })">{{ a.rotulo }}</button>
      }
    </div>

    <div class="mt-6" role="tabpanel">
      @switch (abaAtual()) {
        @case ('visao') { <app-aba-visao-geral [horizonte]="horizonteAtual()" [versao]="versao()" /> }
        @case ('produtos') { <app-aba-produtos-previstos [horizonte]="horizonteAtual()" [versao]="versao()" /> }
        @case ('clientes') { <app-aba-clientes-previstos [horizonte]="horizonteAtual()" [versao]="versao()" /> }
        @case ('reposicao') { <app-aba-reposicao /> }
      }
    </div>
  `,
})
export class Previsoes {
  readonly aba = input<string>();
  readonly horizonte = input<string>();

  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  private readonly documento = inject(DOCUMENT);
  private readonly avisos = inject(Avisos);

  protected readonly abas = ABAS;
  protected readonly horizontes = HORIZONTES;
  protected readonly iconeBaixar = Download;
  protected readonly iconeRecalcular = RefreshCw;

  protected readonly abaAtual = computed<Aba>(() => ABAS.find((a) => a.valor === this.aba())?.valor ?? 'visao');
  protected readonly horizonteAtual = computed<Horizonte>(() => HORIZONTES.find((h) => h.valor === this.horizonte())?.valor ?? 'mes');

  /** Sobe a cada recálculo concluído: as abas buscam os dados de novo. */
  protected readonly versao = signal(0);
  protected readonly pedindo = signal(false);
  protected readonly exportando = signal(false);

  protected readonly estado = httpResource<EstadoPrevisoes>(() => `${API}/previsoes/estado`);
  protected readonly calculando = computed(() => this.estado.value()?.ultima_execucao?.status === 'rodando');

  /** Intervalo entre as consultas ao estado enquanto calcula (1 consulta leve por vez). */
  intervaloMs = 3000;
  private acompanhando = false;
  private temporizador?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.temporizador));
    effect(() => {
      const status = this.estado.value()?.ultima_execucao?.status;
      untracked(() => this.acompanhar(status));
    });
  }

  private acompanhar(status: string | undefined): void {
    clearTimeout(this.temporizador);
    if (status === 'rodando') {
      this.acompanhando = true;
      this.temporizador = setTimeout(() => this.estado.reload(), this.intervaloMs);
    } else if (this.acompanhando && status) {
      this.acompanhando = false;
      if (status === 'ok') {
        this.versao.update((v) => v + 1);
        this.avisos.mostrar('Previsões atualizadas.');
      } else {
        this.avisos.mostrar('Não foi possível calcular as previsões.', 'erro');
      }
    }
  }

  protected navegar(params: Record<string, string | null>): void {
    void this.router.navigate([], { queryParams: params, queryParamsHandling: 'merge', replaceUrl: true });
  }

  protected async recalcular(): Promise<void> {
    this.pedindo.set(true);
    try {
      await firstValueFrom(this.http.post(`${API}/previsoes/recalcular`, null));
      this.estado.reload();
    } catch (e) {
      // 409 (já calculando) e 429 (calculou há pouco): a API explica; mostramos a mensagem dela.
      const detalhe = e instanceof HttpErrorResponse && typeof e.error?.detail === 'string' ? e.error.detail : null;
      this.avisos.mostrar(detalhe ?? mensagemDeErro(e, 'Não foi possível recalcular.'), 'erro');
      if (e instanceof HttpErrorResponse && e.status === 409) this.estado.reload();
    } finally {
      this.pedindo.set(false);
    }
  }

  protected async exportar(): Promise<void> {
    this.exportando.set(true);
    try {
      const nome = await baixarArquivo(this.http, this.documento, `${API}/relatorios/previsoes/exportar`,
        { horizonte: this.horizonteAtual() }, `relatorio_previsoes_${this.horizonteAtual()}.xlsx`);
      this.avisos.mostrar(`Relatório baixado: ${nome}`);
    } catch (e) {
      this.avisos.mostrar(mensagemDeErro(e, 'Não foi possível exportar.'), 'erro');
    } finally {
      this.exportando.set(false);
    }
  }
}
