import { ChangeDetectionStrategy, Component, ElementRef, effect, input, output, viewChild } from '@angular/core';

let sequencia = 0;

/**
 * Janela modal usando o <dialog> nativo: o navegador já cuida do foco preso dentro da janela,
 * do Esc para fechar e de deixar o resto da página inerte (acessível sem biblioteca).
 */
@Component({
  selector: 'app-dialogo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #janela [attr.aria-labelledby]="idTitulo" (close)="fechar.emit()"
            class="m-auto w-[calc(100%-2rem)] max-w-md rounded-cartao border border-borda bg-superficie p-0 text-texto shadow-xl backdrop:bg-black/50">
      <div class="p-6">
        <h2 [id]="idTitulo" class="text-lg font-semibold">{{ titulo() }}</h2>
        <div class="mt-4">
          <ng-content />
        </div>
      </div>
    </dialog>
  `,
})
export class Dialogo {
  readonly aberto = input(false);
  readonly titulo = input.required<string>();
  readonly fechar = output<void>();

  protected readonly idTitulo = `dialogo-${++sequencia}`;
  private readonly janela = viewChild.required<ElementRef<HTMLDialogElement>>('janela');

  constructor() {
    effect(() => {
      const el = this.janela().nativeElement;
      if (this.aberto() && !el.open) {
        // jsdom (testes) não implementa showModal: abre como diálogo simples.
        if (typeof el.showModal === 'function') el.showModal(); else el.setAttribute('open', '');
      } else if (!this.aberto() && el.open) {
        if (typeof el.close === 'function') el.close(); else el.removeAttribute('open');
      }
    });
  }
}
