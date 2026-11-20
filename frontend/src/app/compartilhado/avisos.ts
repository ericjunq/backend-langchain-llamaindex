import { ChangeDetectionStrategy, Component, Injectable, inject, signal } from '@angular/core';
import { CircleAlert, CircleCheck, X } from 'lucide';
import { Icone } from './icone';

export interface Aviso {
  id: number;
  texto: string;
  tipo: 'sucesso' | 'erro';
}

/** Avisos rápidos ("Produto salvo"). Somem sozinhos em alguns segundos. */
@Injectable({ providedIn: 'root' })
export class Avisos {
  readonly lista = signal<Aviso[]>([]);
  private proximo = 0;

  mostrar(texto: string, tipo: Aviso['tipo'] = 'sucesso', duracaoMs = 4500): void {
    const id = ++this.proximo;
    this.lista.update((avisos) => [...avisos, { id, texto, tipo }]);
    setTimeout(() => this.remover(id), duracaoMs);
  }

  remover(id: number): void {
    this.lista.update((avisos) => avisos.filter((a) => a.id !== id));
  }
}

@Component({
  selector: 'app-avisos',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- aria-live: leitores de tela anunciam o aviso sem tirar o foco do usuário. -->
    <div class="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-end gap-2 sm:left-auto" aria-live="polite">
      @for (aviso of avisos.lista(); track aviso.id) {
        <div role="status"
             class="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-lg border bg-superficie px-4 py-3 text-sm shadow-lg"
             [class.border-sucesso]="aviso.tipo === 'sucesso'" [class.border-perigo]="aviso.tipo === 'erro'">
          <app-icone [icone]="aviso.tipo === 'sucesso' ? iconeOk : iconeErro" [tamanho]="18"
                     [class.text-sucesso]="aviso.tipo === 'sucesso'" [class.text-perigo]="aviso.tipo === 'erro'" />
          <p class="flex-1">{{ aviso.texto }}</p>
          <button type="button" class="text-texto-suave hover:text-texto" aria-label="Fechar aviso" (click)="avisos.remover(aviso.id)">
            <app-icone [icone]="iconeFechar" [tamanho]="16" />
          </button>
        </div>
      }
    </div>
  `,
})
export class AvisosNaTela {
  protected readonly avisos = inject(Avisos);
  protected readonly iconeOk = CircleCheck;
  protected readonly iconeErro = CircleAlert;
  protected readonly iconeFechar = X;
}
