import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Hammer } from 'lucide';
import { Icone } from '../compartilhado/icone';

/** Ocupa as rotas do menu que ainda não foram construídas (substituída etapa a etapa). */
@Component({
  selector: 'app-em-construcao',
  imports: [RouterLink, Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="text-2xl font-semibold tracking-tight">{{ titulo() }}</h1>
    <div class="cartao mt-6 flex flex-col items-center gap-3 px-6 py-14 text-center">
      <span class="grid size-12 place-items-center rounded-full bg-marca-50 text-marca-600 dark:text-marca-300">
        <app-icone [icone]="iconeObra" [tamanho]="22" />
      </span>
      <p class="font-medium">Esta área está em construção</p>
      <p class="max-w-sm text-sm text-texto-suave">Ela chega nas próximas etapas. Enquanto isso, o painel mostra o resumo do dia.</p>
      <a routerLink="/painel" class="botao-secundario mt-2">Ir para o painel</a>
    </div>
  `,
})
export class EmConstrucao {
  /** Vem do `data.titulo` da rota (withComponentInputBinding). */
  readonly titulo = input('Em construção');
  protected readonly iconeObra = Hammer;
}
