import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { Paginacao, TAMANHO_PAGINA, paramsDaPagina } from '../../compartilhado/paginacao';
import { API } from '../../core/api';
import { mensagemDeErro } from '../../core/erros';
import { Horizonte, ProdutosPrevistos, ROTULO_CONFIANCA, percentual } from './previsoes.modelo';

/** Unidades previstas por produto + faturamento e lucro bruto ESTIMADOS, ordenados por lucro. */
@Component({
  selector: 'app-aba-produtos-previstos',
  imports: [CurrencyPipe, DecimalPipe, Paginacao],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (produtos.error()) {
      <div class="alerta-erro flex items-center justify-between gap-3" role="alert">
        <span>{{ erro() }}</span>
        <button type="button" class="botao-secundario" (click)="produtos.reload()">Tentar novamente</button>
      </div>
    } @else if (produtos.value(); as r) {
      @if (!r.disponivel) {
        <div class="alerta-info">Ainda não há previsões por produto. Use <strong>Recalcular</strong> para gerar agora.</div>
      } @else {
        <p class="text-sm text-texto-suave">{{ r.total_produtos }} produtos · lucro bruto estimado no total:
          <strong class="text-texto">{{ r.lucro_bruto_estimado_total | currency: 'BRL' }}</strong></p>
        <div class="cartao mt-4 overflow-x-auto">
          <table class="w-full min-w-[760px] text-left text-sm">
            <caption class="sr-only">Previsão por produto ({{ r.rotulo }}), valores estimados</caption>
            <thead class="border-b border-borda bg-fundo text-xs text-texto-suave uppercase">
              <tr>
                <th scope="col" class="px-4 py-3 font-medium">Produto</th>
                <th scope="col" class="px-4 py-3 text-right font-medium">Unidades</th>
                <th scope="col" class="px-4 py-3 text-right font-medium">Faturamento est.</th>
                <th scope="col" class="px-4 py-3 text-right font-medium">Lucro bruto est.</th>
                <th scope="col" class="px-4 py-3 text-right font-medium"><abbr title="Margem: lucro ÷ preço de venda">Margem</abbr></th>
                <th scope="col" class="px-4 py-3 text-right font-medium"><abbr title="Markup: lucro ÷ custo">Markup</abbr></th>
                <th scope="col" class="px-4 py-3 text-right font-medium">Estoque dura</th>
                <th scope="col" class="px-4 py-3 font-medium">Confiança</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-borda">
              @for (p of itens(); track p.produto_id) {
                <tr>
                  <th scope="row" class="px-4 py-3 font-normal">{{ p.produto }}</th>
                  <td class="px-4 py-3 text-right">{{ p.unidades | number: '1.0-1' }}
                    <p class="text-xs text-texto-suave">{{ p.unidades_minimo | number: '1.0-1' }}–{{ p.unidades_maximo | number: '1.0-1' }}</p></td>
                  <td class="px-4 py-3 text-right">{{ p.faturamento_estimado | currency: 'BRL' }}</td>
                  <td class="px-4 py-3 text-right font-medium" [class.text-perigo]="p.lucro_bruto_estimado < 0">{{ p.lucro_bruto_estimado | currency: 'BRL' }}</td>
                  <td class="px-4 py-3 text-right">{{ pct(p.margem_pct) }}</td>
                  <td class="px-4 py-3 text-right">{{ pct(p.markup_pct) }}</td>
                  <td class="px-4 py-3 text-right" [class.text-perigo]="p.dias_de_estoque !== null && p.dias_de_estoque < 7">
                    {{ p.dias_de_estoque === null ? '—' : (p.dias_de_estoque | number: '1.0-0') + ' dias' }}</td>
                  <td class="px-4 py-3" [class.text-alerta]="p.confianca === 'baixa'">{{ confianca(p.confianca) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <div class="mt-4"><app-paginacao [pagina]="pagina()" [temProxima]="temProxima()" (mudar)="pagina.set($event)" /></div>
        <p class="mt-3 text-xs text-texto-suave">Faturamento e lucro estimados pelo preço e custo praticados nos últimos 90 dias
          (sem vendas recentes, pelos preços do cadastro). Lucro bruto não desconta despesas.</p>
      }
    } @else {
      <p class="text-sm text-texto-suave">Carregando…</p>
    }
  `,
})
export class AbaProdutosPrevistos {
  readonly horizonte = input.required<Horizonte>();
  readonly versao = input(0);

  /** Volta para a página 1 quando o horizonte muda. */
  protected readonly pagina = linkedSignal({ source: this.horizonte, computation: () => 1 });

  protected readonly produtos = httpResource<ProdutosPrevistos>(() => {
    this.versao();
    return { url: `${API}/previsoes/produtos`, params: { horizonte: this.horizonte(), ...paramsDaPagina(this.pagina()) } };
  });
  protected readonly itens = computed(() => (this.produtos.value()?.itens ?? []).slice(0, TAMANHO_PAGINA));
  protected readonly temProxima = computed(() => (this.produtos.value()?.itens.length ?? 0) > TAMANHO_PAGINA);
  protected readonly erro = computed(() => mensagemDeErro(this.produtos.error(), 'Não foi possível carregar as previsões por produto.'));
  protected readonly pct = percentual;

  protected confianca(c: keyof typeof ROTULO_CONFIANCA): string {
    return ROTULO_CONFIANCA[c];
  }
}
