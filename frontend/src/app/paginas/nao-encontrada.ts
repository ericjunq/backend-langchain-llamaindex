import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-nao-encontrada',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <p class="text-sm font-semibold text-marca-600">404</p>
        <h1 class="mt-2 text-2xl font-semibold tracking-tight">Página não encontrada</h1>
        <p class="mt-2 text-texto-suave">O endereço pode ter mudado ou não existe.</p>
        <a routerLink="/" class="mt-6 inline-block rounded-lg bg-marca-600 px-4 py-2 text-sm font-medium text-white hover:bg-marca-700">
          Voltar ao início
        </a>
      </div>
    </div>
  `,
})
export class NaoEncontrada {}
