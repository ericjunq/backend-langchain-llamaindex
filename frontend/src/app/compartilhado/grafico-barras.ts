import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export interface PontoGrafico {
  rotulo: string;       // ex.: "18/11"
  valor: number;
  descricao: string;    // texto completo da dica e da tabela acessível (ex.: "18/11: R$ 51,00 em 1 venda")
}

/**
 * Gráfico de barras feito só com CSS: sem biblioteca de gráficos (o painel abre leve).
 * Acessível: o desenho é decorativo e há uma tabela equivalente para leitores de tela.
 */
@Component({
  selector: 'app-grafico-barras',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (temDados()) {
      <div class="flex h-40 items-end gap-[3px]" aria-hidden="true">
        @for (ponto of pontos(); track ponto.rotulo) {
          <div class="group relative flex h-full flex-1 items-end" [title]="ponto.descricao">
            <div class="w-full rounded-t bg-marca-500/80 transition-colors group-hover:bg-marca-600"
                 [style.height.%]="altura(ponto.valor)" [class.min-h-[2px]]="ponto.valor > 0"></div>
          </div>
        }
      </div>
      <div class="mt-2 flex justify-between text-xs text-texto-suave" aria-hidden="true">
        <span>{{ pontos()[0]?.rotulo }}</span>
        <span>{{ pontos()[pontos().length - 1]?.rotulo }}</span>
      </div>
      <table class="sr-only">
        <caption>{{ legenda() }}</caption>
        <tbody>
          @for (ponto of pontos(); track ponto.rotulo) {
            <tr><td>{{ ponto.descricao }}</td></tr>
          }
        </tbody>
      </table>
    } @else {
      <p class="grid h-40 place-items-center text-sm text-texto-suave">{{ vazio() }}</p>
    }
  `,
})
export class GraficoBarras {
  readonly pontos = input.required<PontoGrafico[]>();
  readonly legenda = input('Gráfico de barras');
  readonly vazio = input('Sem dados no período');

  private readonly maximo = computed(() => Math.max(0, ...this.pontos().map((p) => p.valor)));
  protected readonly temDados = computed(() => this.maximo() > 0);

  protected altura(valor: number): number {
    return this.maximo() ? (valor / this.maximo()) * 100 : 0;
  }
}
