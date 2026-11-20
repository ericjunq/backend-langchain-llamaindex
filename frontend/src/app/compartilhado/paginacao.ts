import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** "Anterior / Próxima": a API não devolve total (evita um COUNT por listagem). A tela pede
 *  um item a mais que o tamanho da página para saber se existe a próxima. */
@Component({
  selector: 'app-paginacao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (pagina() > 1 || temProxima()) {
      <nav aria-label="Paginação" class="flex items-center justify-between gap-3 text-sm">
        <button type="button" class="botao-secundario" [disabled]="pagina() <= 1" (click)="mudar.emit(pagina() - 1)">Anterior</button>
        <span class="text-texto-suave">Página {{ pagina() }}</span>
        <button type="button" class="botao-secundario" [disabled]="!temProxima()" (click)="mudar.emit(pagina() + 1)">Próxima</button>
      </nav>
    }
  `,
})
export class Paginacao {
  readonly pagina = input.required<number>();
  readonly temProxima = input.required<boolean>();
  readonly mudar = output<number>();
}

export const TAMANHO_PAGINA = 20;

/** Parâmetros de paginação para a API (pede 1 a mais para saber se há próxima página). */
export function paramsDaPagina(pagina: number): { limite: number; offset: number } {
  return { limite: TAMANHO_PAGINA + 1, offset: (pagina - 1) * TAMANHO_PAGINA };
}
