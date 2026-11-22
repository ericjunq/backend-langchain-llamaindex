import { Injectable, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

export const NOME_SISTEMA = 'Gestão Comercial';

/** Título da aba: "Página · Gestão Comercial" (ajuda quem usa várias abas e leitores de tela). */
@Injectable({ providedIn: 'root' })
export class TituloDaPagina extends TitleStrategy {
  private readonly titulo = inject(Title);

  override updateTitle(estado: RouterStateSnapshot): void {
    const pagina = this.buildTitle(estado);
    this.titulo.setTitle(pagina ? `${pagina} · ${NOME_SISTEMA}` : NOME_SISTEMA);
  }
}
