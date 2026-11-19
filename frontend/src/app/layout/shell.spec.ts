import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Shell } from './shell';
import { MENU, menuDoCargo } from './navegacao';

describe('Shell', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Shell], providers: [provideRouter([])] });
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
