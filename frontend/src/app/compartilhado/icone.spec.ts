import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { House } from 'lucide';
import { Icone } from './icone';

@Component({ imports: [Icone], template: '<app-icone [icone]="icone" [tamanho]="16" />' })
class Hospedeiro {
  icone = House;
}

describe('Icone', () => {
  it('desenha o SVG do Lucide, decorativo para leitores de tela', async () => {
    const fixture = TestBed.createComponent(Hospedeiro);
    await fixture.whenStable();
    const host = (fixture.nativeElement as HTMLElement).querySelector('app-icone')!;
    const svg = host.querySelector('svg')!;
    expect(host.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('width')).toBe('16');
    expect(svg.querySelectorAll('path').length).toBe(House.length);
  });
});
