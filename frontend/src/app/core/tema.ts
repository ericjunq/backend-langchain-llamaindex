import { DOCUMENT, Injectable, computed, effect, inject, signal } from '@angular/core';

export type PreferenciaTema = 'sistema' | 'claro' | 'escuro';

/** Chave no localStorage. Guarda só a preferência visual (não é dado pessoal e não sai do navegador). */
export const CHAVE_TEMA = 'tema';
const ORDEM: PreferenciaTema[] = ['sistema', 'claro', 'escuro'];

/**
 * Tema claro/escuro. "Sistema" (padrão) segue o Windows/celular e acompanha a troca ao vivo.
 * O script do index.html aplica o mesmo cálculo antes do Angular carregar (sem "flash" branco).
 */
@Injectable({ providedIn: 'root' })
export class Tema {
  private readonly documento = inject(DOCUMENT);
  private readonly midia = this.documento.defaultView?.matchMedia?.('(prefers-color-scheme: dark)');

  readonly preferencia = signal<PreferenciaTema>(this.ler());
  private readonly sistemaEscuro = signal(this.midia?.matches ?? false);
  readonly escuro = computed(() => this.preferencia() === 'escuro' || (this.preferencia() === 'sistema' && this.sistemaEscuro()));

  constructor() {
    this.midia?.addEventListener?.('change', (e) => this.sistemaEscuro.set(e.matches));
    effect(() => {
      const raiz = this.documento.documentElement;
      raiz.dataset['tema'] = this.escuro() ? 'escuro' : 'claro';
    });
  }

  escolher(preferencia: PreferenciaTema): void {
    this.preferencia.set(preferencia);
    try {
      const armazenamento = this.documento.defaultView?.localStorage;
      if (preferencia === 'sistema') armazenamento?.removeItem(CHAVE_TEMA);
      else armazenamento?.setItem(CHAVE_TEMA, preferencia);
    } catch {
      // navegação privada / armazenamento bloqueado: vale só nesta aba
    }
  }

  /** Sistema → Claro → Escuro → Sistema (botão do topo). */
  alternar(): void {
    this.escolher(ORDEM[(ORDEM.indexOf(this.preferencia()) + 1) % ORDEM.length]);
  }

  private ler(): PreferenciaTema {
    try {
      const valor = this.documento.defaultView?.localStorage?.getItem(CHAVE_TEMA);
      return valor === 'claro' || valor === 'escuro' ? valor : 'sistema';
    } catch {
      return 'sistema';
    }
  }
}
