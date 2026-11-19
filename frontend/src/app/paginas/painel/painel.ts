import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Sessao } from '../../core/sessao';

@Component({
  selector: 'app-painel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="text-2xl font-semibold tracking-tight">Olá, {{ sessao.usuario()?.nome }}</h1>
    <p class="mt-1 text-texto-suave">Resumo de vendas, estoque e reposição aparecerá aqui.</p>
  `,
})
export class Painel {
  protected readonly sessao = inject(Sessao);
}
