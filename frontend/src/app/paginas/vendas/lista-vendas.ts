import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Plus } from 'lucide';
import { Avisos } from '../../compartilhado/avisos';
import { Dialogo } from '../../compartilhado/dialogo';
import { Icone } from '../../compartilhado/icone';
import { Paginacao, TAMANHO_PAGINA, paramsDaPagina } from '../../compartilhado/paginacao';
import { API } from '../../core/api';
import { mensagemDeErro } from '../../core/erros';
import { Sessao } from '../../core/sessao';
import { FORMAS_PAGAMENTO, Venda, rotuloPagamento } from './vendas.modelo';

/** Funcionário vê só as próprias vendas (a API já filtra); dono/admin veem as da empresa. */
@Component({
  selector: 'app-lista-vendas',
  imports: [CurrencyPipe, DatePipe, FormsModule, RouterLink, Icone, Dialogo, Paginacao],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-wrap items-center justify-between gap-4">
      <h1 class="text-2xl font-semibold tracking-tight">Vendas</h1>
      <a routerLink="/vendas/nova" class="botao-primario"><app-icone [icone]="iconeNova" [tamanho]="16" /> Nova venda</a>
    </div>

    <!-- Filtros na URL: só códigos (status, pagamento, período), nada pessoal. -->
    <div class="mt-6 flex flex-wrap gap-3">
      <div class="w-44">
        <label for="f-periodo" class="sr-only">Período</label>
        <select id="f-periodo" class="campo" [ngModel]="periodo() ?? ''" (ngModelChange)="filtrar({ periodo: $event || null })">
          <option value="">Todo o período</option>
          <option value="semana">Esta semana</option>
          <option value="mes">Este mês</option>
          <option value="trimestre">Este trimestre</option>
          <option value="semestre">Este semestre</option>
          <option value="ano">Este ano</option>
        </select>
      </div>
      <div class="w-44">
        <label for="f-status" class="sr-only">Situação</label>
        <select id="f-status" class="campo" [ngModel]="status() ?? ''" (ngModelChange)="filtrar({ status: $event || null })">
          <option value="">Todas as situações</option>
          <option value="concluida">Concluídas</option>
          <option value="cancelada">Canceladas</option>
        </select>
      </div>
      <div class="w-52">
        <label for="f-pagamento" class="sr-only">Forma de pagamento</label>
        <select id="f-pagamento" class="campo" [ngModel]="pagamento() ?? ''" (ngModelChange)="filtrar({ pagamento: $event || null })">
          <option value="">Todas as formas de pagamento</option>
          @for (f of formas; track f.valor) {
            <option [value]="f.valor">{{ f.rotulo }}</option>
          }
        </select>
      </div>
    </div>

    @if (vendas.error()) {
      <div class="alerta-erro mt-6 flex items-center justify-between gap-3" role="alert">
        <span>{{ erro() }}</span>
        <button type="button" class="botao-secundario" (click)="vendas.reload()">Tentar novamente</button>
      </div>
    } @else {
      <div class="cartao mt-4 overflow-hidden" [attr.aria-busy]="vendas.isLoading()">
        @if (itens().length) {
          <ul class="divide-y divide-borda">
            @for (v of itens(); track v.id) {
              <li>
                <button type="button" class="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-fundo"
                        (click)="detalhe.set(v)" [attr.aria-label]="'Ver venda ' + v.id">
                  <div class="min-w-0">
                    <p class="truncate font-medium">#{{ v.id }} · {{ v.cliente_nome ?? 'Sem cliente' }}</p>
                    <p class="text-xs text-texto-suave">
                      {{ v.created_at | date: 'dd/MM/yyyy HH:mm' }} · {{ pagamentoDe(v) }}
                      @if (sessao.gestor() && v.vendedor_nome) { · por {{ v.vendedor_nome }} }
                    </p>
                  </div>
                  <div class="shrink-0 text-right">
                    <p class="font-medium" [class.line-through]="v.status === 'cancelada'">{{ v.valor_final | currency: 'BRL' }}</p>
                    @if (v.status === 'cancelada') {
                      <p class="text-xs text-perigo">cancelada</p>
                    } @else {
                      <p class="text-xs text-texto-suave">{{ v.itens.length }} {{ v.itens.length === 1 ? 'item' : 'itens' }}</p>
                    }
                  </div>
                </button>
              </li>
            }
          </ul>
        } @else if (!vendas.isLoading()) {
          <p class="px-4 py-12 text-center text-sm text-texto-suave">Nenhuma venda encontrada.</p>
        } @else {
          <p class="px-4 py-12 text-center text-sm text-texto-suave">Carregando…</p>
        }
      </div>
      <div class="mt-4">
        <app-paginacao [pagina]="paginaAtual()" [temProxima]="temProxima()" (mudar)="filtrar({ pagina: $event > 1 ? $event : null })" />
      </div>
    }

    <app-dialogo [aberto]="!!detalhe() && !cancelando()" [titulo]="'Venda #' + (detalhe()?.id ?? '')" (fechar)="detalhe.set(null)">
      @if (detalhe(); as v) {
        <dl class="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          <dt class="text-texto-suave">Data</dt><dd class="text-right">{{ v.created_at | date: 'dd/MM/yyyy HH:mm' }}</dd>
          <dt class="text-texto-suave">Cliente</dt><dd class="text-right">{{ v.cliente_nome ?? 'Sem cliente' }}</dd>
          <dt class="text-texto-suave">Pagamento</dt><dd class="text-right">{{ pagamentoDe(v) }}</dd>
          @if (v.vendedor_nome) {
            <dt class="text-texto-suave">Vendedor</dt><dd class="text-right">{{ v.vendedor_nome }}</dd>
          }
        </dl>
        <ul class="mt-4 divide-y divide-borda border-y border-borda text-sm">
          @for (item of v.itens; track item.produto_id) {
            <li class="flex justify-between gap-3 py-2">
              <span>{{ item.quantidade }}× {{ item.produto_nome ?? 'Produto #' + item.produto_id }}</span>
              <span>{{ item.subtotal | currency: 'BRL' }}</span>
            </li>
          }
        </ul>
        <dl class="mt-3 grid grid-cols-2 gap-y-1 text-sm">
          @if (+v.desconto > 0) {
            <dt class="text-texto-suave">Desconto</dt><dd class="text-right">− {{ v.desconto | currency: 'BRL' }}</dd>
          }
          <dt class="font-semibold">Total</dt><dd class="text-right font-semibold">{{ v.valor_final | currency: 'BRL' }}</dd>
        </dl>
        @if (v.status === 'cancelada') {
          <p class="alerta-erro mt-4">Cancelada: {{ v.motivo_cancelamento }}</p>
        }
        <div class="mt-6 flex justify-end gap-2">
          @if (podeCancelar(v)) {
            <button type="button" class="botao-secundario text-perigo" (click)="iniciarCancelamento()">Cancelar venda</button>
          }
          <button type="button" class="botao-primario" (click)="detalhe.set(null)">Fechar</button>
        </div>
      }
    </app-dialogo>

    <app-dialogo [aberto]="cancelando()" [titulo]="'Cancelar venda #' + (detalhe()?.id ?? '')" (fechar)="cancelando.set(false)">
      <form (ngSubmit)="confirmarCancelamento()">
        <p class="text-sm text-texto-suave">O estoque dos itens é devolvido. O cancelamento fica registrado com o motivo.</p>
        <label for="motivo" class="rotulo mt-4">Motivo</label>
        <input id="motivo" name="motivo" class="campo" maxlength="60" required [ngModel]="motivo()" (ngModelChange)="motivo.set($event)" />
        <p class="mt-1 text-xs text-texto-suave">Entre 3 e 60 caracteres.</p>
        <div class="mt-6 flex justify-end gap-2">
          <button type="button" class="botao-secundario" (click)="cancelando.set(false)">Voltar</button>
          <button type="submit" class="botao bg-perigo text-white hover:bg-perigo/90"
                  [disabled]="salvando() || motivo().trim().length < 3">Cancelar venda</button>
        </div>
      </form>
    </app-dialogo>
  `,
})
export class ListaVendas {
  readonly periodo = input<string>();
  readonly status = input<string>();
  readonly pagamento = input<string>();
  readonly pagina = input<string>();

  protected readonly sessao = inject(Sessao);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  private readonly avisos = inject(Avisos);

  protected readonly formas = FORMAS_PAGAMENTO;
  protected readonly iconeNova = Plus;
  protected readonly paginaAtual = computed(() => Math.max(1, Number(this.pagina()) || 1));

  protected readonly vendas = httpResource<Venda[]>(() => ({
    url: `${API}/vendas`,
    params: {
      ...paramsDaPagina(this.paginaAtual()),
      ...(this.periodo() ? { periodo: this.periodo()! } : {}),
      ...(this.status() ? { status: this.status()! } : {}),
      ...(this.pagamento() ? { forma_pagamento: this.pagamento()! } : {}),
    },
  }));
  protected readonly itens = computed(() => (this.vendas.value() ?? []).slice(0, TAMANHO_PAGINA));
  protected readonly temProxima = computed(() => (this.vendas.value()?.length ?? 0) > TAMANHO_PAGINA);
  protected readonly erro = computed(() => mensagemDeErro(this.vendas.error(), 'Não foi possível carregar as vendas.'));

  protected readonly detalhe = signal<Venda | null>(null);
  protected readonly cancelando = signal(false);
  protected readonly motivo = signal('');
  protected readonly salvando = signal(false);

  protected pagamentoDe(v: Venda): string {
    return rotuloPagamento(v.forma_pagamento);
  }

  /** Espelha a regra da API: funcionário só cancela as próprias vendas. */
  protected podeCancelar(v: Venda): boolean {
    return v.status === 'concluida' && (this.sessao.gestor() || v.usuario_id === this.sessao.usuario()?.id);
  }

  protected filtrar(params: Record<string, string | number | null>): void {
    void this.router.navigate([], {
      queryParams: { ...params, ...('pagina' in params ? {} : { pagina: null }) },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected iniciarCancelamento(): void {
    this.motivo.set('');
    this.cancelando.set(true);
  }

  protected async confirmarCancelamento(): Promise<void> {
    const venda = this.detalhe();
    const motivo = this.motivo().trim();
    if (!venda || motivo.length < 3 || this.salvando()) return;
    this.salvando.set(true);
    try {
      await firstValueFrom(this.http.post(`${API}/vendas/${venda.id}/cancelar`, { motivo_cancelamento: motivo }));
      this.avisos.mostrar(`Venda #${venda.id} cancelada. O estoque foi devolvido.`);
      this.cancelando.set(false);
      this.detalhe.set(null);
      this.vendas.reload();
    } catch (e) {
      this.avisos.mostrar(mensagemDeErro(e), 'erro');
    } finally {
      this.salvando.set(false);
    }
  }
}
