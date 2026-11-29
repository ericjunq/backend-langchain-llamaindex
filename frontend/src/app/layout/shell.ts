import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { CircleUser, LogOut, Menu, Monitor, Moon, Store, Sun, X } from 'lucide';
import { AvisosNaTela } from '../compartilhado/avisos';
import { Icone } from '../compartilhado/icone';
import { Sessao } from '../core/sessao';
import { Tema } from '../core/tema';
import { menuDoCargo } from './navegacao';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icone, AvisosNaTela],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'fecharMenu()' },
  template: `
    <a href="#conteudo"
       class="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-superficie focus:px-4 focus:py-2 focus:shadow">
      Pular para o conteúdo
    </a>

    @if (menuAberto()) {
      <button type="button" class="fixed inset-0 z-30 bg-black/50 lg:hidden" aria-label="Fechar menu"
              (click)="fecharMenu()"></button>
    }

    <aside id="menu-lateral"
           class="fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-borda bg-superficie transition-transform duration-200 lg:translate-x-0"
           [class.-translate-x-full]="!menuAberto()">
      <div class="flex h-16 items-center gap-2 border-b border-borda px-5">
        <span class="grid size-8 place-items-center rounded-lg bg-marca-600 text-white">
          <app-icone [icone]="iconeLoja" [tamanho]="18" />
        </span>
        <span class="font-semibold tracking-tight">Gestão Comercial</span>
        <button type="button" class="ml-auto rounded-md p-1 text-texto-suave hover:bg-fundo lg:hidden"
                aria-label="Fechar menu" (click)="fecharMenu()">
          <app-icone [icone]="iconeFechar" />
        </button>
      </div>

      <nav aria-label="Principal" class="flex-1 overflow-y-auto p-3">
        <ul class="space-y-1">
          @for (item of itens(); track item.rota) {
            <li>
              <a [routerLink]="item.rota" routerLinkActive="bg-marca-50 text-marca-700 font-medium"
                 ariaCurrentWhenActive="page"
                 class="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-texto-suave hover:bg-fundo hover:text-texto">
                <app-icone [icone]="item.icone" [tamanho]="18" />
                {{ item.rotulo }}
              </a>
            </li>
          }
        </ul>
      </nav>
    </aside>

    <div class="flex min-h-dvh flex-col lg:pl-64">
      <header class="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-borda bg-superficie/80 px-4 backdrop-blur sm:px-6">
        <button type="button" class="rounded-md p-2 text-texto-suave hover:bg-fundo lg:hidden"
                aria-label="Abrir menu" aria-controls="menu-lateral" [attr.aria-expanded]="menuAberto()"
                (click)="menuAberto.set(true)">
          <app-icone [icone]="iconeMenu" />
        </button>
        <div class="ml-auto flex items-center gap-3">
          <a routerLink="/conta" class="flex items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-fundo" title="Minha conta">
            <app-icone [icone]="iconeUsuario" class="text-texto-suave" />
            <span class="font-medium">{{ sessao.usuario()?.nome }}</span>
            @if (sessao.cargo(); as cargo) {
              <span class="rounded-full bg-marca-50 px-2 py-0.5 text-xs font-medium text-marca-700">{{ rotuloCargo[cargo] }}</span>
            }
          </a>
          <button type="button" class="rounded-md p-2 text-texto-suave hover:bg-fundo hover:text-texto"
                  [attr.aria-label]="'Tema: ' + temaAtual().rotulo + '. Clique para mudar'" [title]="'Tema: ' + temaAtual().rotulo"
                  (click)="tema.alternar()">
            <app-icone [icone]="temaAtual().icone" />
          </button>
          <button type="button" class="rounded-md p-2 text-texto-suave hover:bg-fundo hover:text-texto"
                  aria-label="Sair" title="Sair" (click)="sessao.sair()">
            <app-icone [icone]="iconeSair" />
          </button>
        </div>
      </header>

      <main id="conteudo" tabindex="-1" class="flex-1 p-4 outline-none sm:p-6 lg:p-8">
        <router-outlet />
      </main>
    </div>

    <app-avisos />
  `,
})
export class Shell {
  protected readonly iconeLoja = Store;
  protected readonly iconeMenu = Menu;
  protected readonly iconeFechar = X;
  protected readonly iconeUsuario = CircleUser;
  protected readonly iconeSair = LogOut;
  protected readonly rotuloCargo = { dono: 'Dono', admin: 'Admin', funcionario: 'Funcionário' } as const;
  protected readonly sessao = inject(Sessao);
  protected readonly tema = inject(Tema);
  protected readonly temaAtual = computed(() => ({
    sistema: { rotulo: 'do sistema', icone: Monitor },
    claro: { rotulo: 'claro', icone: Sun },
    escuro: { rotulo: 'escuro', icone: Moon },
  })[this.tema.preferencia()]);

  /** Menu lateral no celular (no desktop ele fica sempre visível). */
  protected readonly menuAberto = signal(false);

  protected readonly itens = computed(() => menuDoCargo(this.sessao.cargo()));

  constructor() {
    const sub = inject(Router).events.pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => this.fecharMenu());
    inject(DestroyRef).onDestroy(() => sub.unsubscribe());
  }

  protected fecharMenu(): void {
    this.menuAberto.set(false);
  }
}
