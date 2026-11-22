import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Shell } from './shell';
import { MENU, menuDoCargo } from './navegacao';
import { Sessao } from '../core/sessao';
import { provedoresHttp, usuarioDeTeste } from '../../testes/apoio';

describe('Shell', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Shell], providers: [...provedoresHttp, provideRouter([])] });
    TestBed.inject(Sessao).usuario.set(usuarioDeTeste()); // dono: vê o menu completo
  });

  it('mostra o nome e o cargo de quem está logado, e o botão Sair', async () => {
    const fixture = TestBed.createComponent(Shell);
    await fixture.whenStable();
    const header = (fixture.nativeElement as HTMLElement).querySelector('header')!;
    expect(header.textContent).toContain('Ana');
    expect(header.textContent).toContain('Dono');
    expect(header.querySelector('button[aria-label="Sair"]')).toBeTruthy();
  });

  it('funcionário não vê itens de gestão no menu', async () => {
    TestBed.inject(Sessao).usuario.set(usuarioDeTeste({ cargo: 'funcionario' }));
    const fixture = TestBed.createComponent(Shell);
    await fixture.whenStable();
    const links = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('nav a')).map((a) => a.textContent?.trim());
    expect(links).not.toContain('Relatórios');
    expect(links).not.toContain('Auditoria');
    expect(links).toContain('Vendas');
  });

  async function montar() {
    const fixture = TestBed.createComponent(Shell);
    await fixture.whenStable();
    return { fixture, html: fixture.nativeElement as HTMLElement };
  }

  it('mostra os itens do menu com ícones e o atalho "Pular para o conteúdo"', async () => {
    const { html } = await montar();
    const links = Array.from(html.querySelectorAll('nav a')).map((a) => a.textContent?.trim());
    expect(links).toEqual(MENU.map((i) => i.rotulo));
    expect(html.querySelectorAll('nav app-icone svg').length).toBe(MENU.length);
    expect(html.querySelector('a[href="#conteudo"]')?.textContent).toContain('Pular para o conteúdo');
  });

  it('abre o menu no celular e fecha com Esc', async () => {
    const { fixture, html } = await montar();
    const abrir = html.querySelector<HTMLButtonElement>('button[aria-label="Abrir menu"]')!;
    const aside = html.querySelector('#menu-lateral')!;
    expect(aside.classList).toContain('-translate-x-full');

    abrir.click();
    await fixture.whenStable();
    expect(aside.classList).not.toContain('-translate-x-full');
    expect(abrir.getAttribute('aria-expanded')).toBe('true');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(aside.classList).toContain('-translate-x-full');
  });
});

describe('menuDoCargo', () => {
  const rotulos = (cargo: Parameters<typeof menuDoCargo>[0]) => menuDoCargo(cargo).map((i) => i.rotulo);

  it('esconde o que o cargo não pode acessar (espelha as permissões da API)', () => {
    expect(rotulos('dono')).toContain('Auditoria');
    expect(rotulos('admin')).not.toContain('Auditoria');
    expect(rotulos('admin')).toContain('Relatórios');
    expect(rotulos('funcionario')).not.toContain('Relatórios');
    expect(rotulos('funcionario')).not.toContain('Previsões');
    expect(rotulos('funcionario')).toContain('Vendas');
  });
});
