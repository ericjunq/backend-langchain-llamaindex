import { ChangeDetectionStrategy, Component, DOCUMENT, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ConvitePendente } from '../../core/convite-pendente';

/**
 * Entrada do link de convite: /convite#codigo.
 * O código vem no FRAGMENTO (#): o navegador não envia essa parte ao servidor, então ele não
 * aparece em logs nem em cabeçalhos. Fica em memória e vai para o /bem-vindo (que exige login).
 */
@Component({
  selector: 'app-convite',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<p class="p-6 text-sm text-texto-suave">Abrindo o convite…</p>`,
})
export class Convite {
  constructor() {
    const documento = inject(DOCUMENT);
    const codigo = decodeURIComponent(documento.location.hash.replace(/^#/, '')).trim();
    if (codigo) inject(ConvitePendente).codigo.set(codigo);
    // Tira o código da barra de endereço (e do histórico) antes de seguir.
    documento.defaultView?.history.replaceState(null, '', documento.location.pathname);
    void inject(Router).navigateByUrl('/bem-vindo', { replaceUrl: true });
  }
}
