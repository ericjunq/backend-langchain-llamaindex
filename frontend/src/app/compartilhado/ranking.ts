import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export interface ItemRanking {
  rotulo: string;
  valor: number;
  texto: string; // valor já formatado ("R$ 51,00", "12 un.")
}

/** Ranking com barras horizontais em CSS (leve, sem biblioteca de gráficos). */
@Component({
  selector: 'app-ranking',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h3 class="text-sm font-semibold">{{ titulo() }}</h3>
    @if (itens().length) {
      <ol class="mt-3 space-y-2 text-sm">
        @for (item of itens(); track item.rotulo + $index) {
          <li>
            <div class="flex justify-between gap-3"><span class="truncate">{{ item.rotulo }}</span><span class="shrink-0 text-texto-suave">{{ item.texto }}</span></div>
            <div class="mt-1 h-1.5 rounded-full bg-fundo" aria-hidden="true">
              <div class="h-full rounded-full bg-marca-500" [style.width.%]="largura(item.valor)"></div>
            </div>
          </li>
        }
      </ol>
    } @else {
      <p class="mt-3 text-sm text-texto-suave">Sem dados no período.</p>
    }
  `,
})
export class Ranking {
  readonly titulo = input.required<string>();
  readonly itens = input.required<ItemRanking[]>();
  private readonly maximo = computed(() => Math.max(0, ...this.itens().map((i) => Math.abs(i.valor))));

  protected largura(valor: number): number {
    return this.maximo() ? (Math.abs(valor) / this.maximo()) * 100 : 0;
  }
}
