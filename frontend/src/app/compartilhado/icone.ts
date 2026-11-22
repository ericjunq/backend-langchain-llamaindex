import { ChangeDetectionStrategy, Component, ElementRef, Renderer2, effect, inject, input } from '@angular/core';
import type { IconNode } from 'lucide';

/**
 * Ícone Lucide (licença ISC) desenhado como SVG inline.
 * Usamos o pacote `lucide` (sem framework) em vez do `lucide-angular`, que ainda não suporta o
 * Angular 22. Só os ícones importados entram no pacote final (tree-shaking).
 * Decorativo por padrão (aria-hidden): o texto ao lado ou o aria-label do botão dá o sentido.
 */
@Component({
  selector: 'app-icone',
  template: '',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', class: 'inline-flex shrink-0' },
})
export class Icone {
  readonly icone = input.required<IconNode>();
  readonly tamanho = input(20);

  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly renderer = inject(Renderer2);

  constructor() {
    effect(() => this.desenhar(this.icone(), this.tamanho()));
  }

  private desenhar(nos: IconNode, tamanho: number): void {
    const el = this.host.nativeElement;
    for (const filho of Array.from(el.childNodes)) {
      this.renderer.removeChild(el, filho);
    }
    const svg = this.renderer.createElement('svg', 'svg');
    const atributos: Record<string, string> = {
      xmlns: 'http://www.w3.org/2000/svg', width: `${tamanho}`, height: `${tamanho}`, viewBox: '0 0 24 24',
      fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    };
    for (const [nome, valor] of Object.entries(atributos)) {
      this.renderer.setAttribute(svg, nome, valor);
    }
    for (const [tag, attrs] of nos) {
      const parte = this.renderer.createElement(tag, 'svg');
      for (const [nome, valor] of Object.entries(attrs)) {
        this.renderer.setAttribute(parte, nome, String(valor));
      }
      this.renderer.appendChild(svg, parte);
    }
    this.renderer.appendChild(el, svg);
  }
}
