import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Store } from 'lucide';
import { Icone } from '../../compartilhado/icone';

/** Moldura das telas fora do sistema (entrar, cadastro, bem-vindo). */
@Component({
  selector: 'app-moldura-acesso',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="flex min-h-dvh items-center justify-center px-4 py-10">
      <div class="w-full" [class.max-w-md]="!largo()" [class.max-w-4xl]="largo()">
        <div class="mb-8 flex items-center justify-center gap-2">
          <span class="grid size-9 place-items-center rounded-lg bg-marca-600 text-white">
            <app-icone [icone]="iconeLoja" />
          </span>
          <span class="text-lg font-semibold tracking-tight">Gestão Comercial</span>
        </div>
        <h1 class="text-center text-2xl font-semibold tracking-tight">{{ titulo() }}</h1>
        @if (subtitulo()) {
          <p class="mt-2 text-center text-sm text-texto-suave">{{ subtitulo() }}</p>
        }
        <div class="mt-8">
          <ng-content />
        </div>
      </div>
    </main>
  `,
})
export class MolduraAcesso {
  readonly titulo = input.required<string>();
  readonly subtitulo = input<string>();
  readonly largo = input(false);
  protected readonly iconeLoja = Store;
}
