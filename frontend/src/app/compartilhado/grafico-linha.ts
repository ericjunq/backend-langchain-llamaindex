import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export interface PontoLinha {
  rotulo: string;          // eixo X ("21/11")
  valor: number;           // linha principal
  minimo?: number;         // faixa provável (área sombreada)
  maximo?: number;
  valor2?: number;         // segunda linha (opcional, tracejada)
  descricao: string;       // texto da tabela acessível
}

const LARGURA = 600;
const ALTURA = 200;
const MARGEM = { topo: 10, base: 22, esquerda: 6, direita: 6 };

/**
 * Gráfico de linha em SVG próprio (sem biblioteca: a tela abre leve), com a faixa provável
 * sombreada e uma segunda linha opcional. Acessível: desenho decorativo + tabela equivalente.
 */
@Component({
  selector: 'app-grafico-linha',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (pontos().length > 1) {
      <svg [attr.viewBox]="'0 0 ' + largura + ' ' + altura" class="h-52 w-full" preserveAspectRatio="none" aria-hidden="true">
        @for (y of linhasGuia(); track y) {
          <line [attr.x1]="margem.esquerda" [attr.x2]="largura - margem.direita" [attr.y1]="y" [attr.y2]="y" class="stroke-borda" stroke-width="1" />
        }
        @if (faixa()) {
          <path [attr.d]="faixa()" class="fill-marca-500/15" />
        }
        @if (caminho2()) {
          <path [attr.d]="caminho2()" fill="none" class="stroke-sucesso" stroke-width="2" stroke-dasharray="5 4" vector-effect="non-scaling-stroke" />
        }
        <path [attr.d]="caminho()" fill="none" class="stroke-marca-600" stroke-width="2.5" vector-effect="non-scaling-stroke" />
      </svg>
      <div class="mt-1 flex justify-between text-xs text-texto-suave" aria-hidden="true">
        <span>{{ pontos()[0].rotulo }}</span>
        <span>{{ pontos()[pontos().length - 1].rotulo }}</span>
      </div>
      <div class="mt-2 flex flex-wrap gap-4 text-xs text-texto-suave" aria-hidden="true">
        <span class="flex items-center gap-1.5"><span class="h-0.5 w-4 bg-marca-600"></span>{{ legenda1() }}</span>
        @if (faixa()) { <span class="flex items-center gap-1.5"><span class="h-2.5 w-4 bg-marca-500/15"></span>faixa provável</span> }
        @if (caminho2()) { <span class="flex items-center gap-1.5"><span class="h-0.5 w-4 border-t-2 border-dashed border-sucesso"></span>{{ legenda2() }}</span> }
      </div>
      <table class="sr-only">
        <caption>{{ titulo() }}</caption>
        <tbody>
          @for (p of pontos(); track $index) { <tr><td>{{ p.descricao }}</td></tr> }
        </tbody>
      </table>
    } @else {
      <p class="grid h-52 place-items-center text-sm text-texto-suave">Sem dados suficientes para o gráfico.</p>
    }
  `,
})
export class GraficoLinha {
  readonly pontos = input.required<PontoLinha[]>();
  readonly titulo = input('Gráfico de linha');
  readonly legenda1 = input('previsto');
  readonly legenda2 = input('');

  protected readonly largura = LARGURA;
  protected readonly altura = ALTURA;
  protected readonly margem = MARGEM;

  private readonly maximo = computed(() => {
    const valores = this.pontos().flatMap((p) => [p.valor, p.maximo ?? 0, p.valor2 ?? 0]);
    return Math.max(1, ...valores) * 1.05;
  });

  private x(i: number): number {
    const util = LARGURA - MARGEM.esquerda - MARGEM.direita;
    return MARGEM.esquerda + (this.pontos().length > 1 ? (i / (this.pontos().length - 1)) * util : 0);
  }

  private y(v: number): number {
    const util = ALTURA - MARGEM.topo - MARGEM.base;
    return MARGEM.topo + util - (Math.max(0, v) / this.maximo()) * util;
  }

  private linha(valores: number[]): string {
    return valores.map((v, i) => `${i ? 'L' : 'M'}${this.x(i).toFixed(1)},${this.y(v).toFixed(1)}`).join(' ');
  }

  protected readonly caminho = computed(() => this.linha(this.pontos().map((p) => p.valor)));
  protected readonly caminho2 = computed(() =>
    this.pontos().every((p) => p.valor2 !== undefined) ? this.linha(this.pontos().map((p) => p.valor2!)) : '');

  /** Área entre o máximo (ida) e o mínimo (volta). */
  protected readonly faixa = computed(() => {
    const ps = this.pontos();
    if (!ps.every((p) => p.minimo !== undefined && p.maximo !== undefined)) return '';
    const ida = ps.map((p, i) => `${i ? 'L' : 'M'}${this.x(i).toFixed(1)},${this.y(p.maximo!).toFixed(1)}`);
    const volta = ps.map((p, i) => [i, p] as const).reverse().map(([i, p]) => `L${this.x(i).toFixed(1)},${this.y(p.minimo!).toFixed(1)}`);
    return [...ida, ...volta, 'Z'].join(' ');
  });

  protected readonly linhasGuia = computed(() => [0.25, 0.5, 0.75].map((f) => MARGEM.topo + (ALTURA - MARGEM.topo - MARGEM.base) * f));
}
