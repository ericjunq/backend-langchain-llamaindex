import { Injectable, signal } from '@angular/core';

/** Código de convite vindo do link (/convite#codigo), guardado só em memória até ser usado no /bem-vindo. */
@Injectable({ providedIn: 'root' })
export class ConvitePendente {
  readonly codigo = signal<string | null>(null);
}
