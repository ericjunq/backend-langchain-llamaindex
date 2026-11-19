import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-painel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="text-2xl font-semibold tracking-tight">Painel</h1>
    <p class="mt-1 text-texto-suave">Resumo de vendas, estoque e reposição aparecerá aqui.</p>
  `,
})
export class Painel {}
