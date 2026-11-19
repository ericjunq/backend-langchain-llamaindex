import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { TitleStrategy } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
import { TituloDaPagina } from './titulo';

describe('App (rotas)', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes), { provide: TitleStrategy, useClass: TituloDaPagina }],
    });
  });

  it('abre o painel na raiz e põe o nome do sistema no título da aba', async () => {
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl('/');
    await fixture.whenStable();
    const html = fixture.nativeElement as HTMLElement;
    expect(TestBed.inject(Router).url).toBe('/painel');
    expect(html.querySelector('h1')?.textContent).toContain('Painel');
    expect(TestBed.inject(Title).getTitle()).toBe('Painel · Gestão Comercial');
  });

  it('mostra a página 404 para endereços desconhecidos', async () => {
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl('/nao-existe');
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Página não encontrada');
  });
});
