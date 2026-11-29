import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Shell } from '../layout/shell';
import { provedoresHttp, usuarioDeTeste } from '../../testes/apoio';
import { Sessao } from './sessao';
import { CHAVE_TEMA, Tema } from './tema';

/** matchMedia falso: controla se o "sistema" está no escuro e dispara a troca ao vivo. */
function sistema(escuro: boolean) {
  const ouvintes: ((e: { matches: boolean }) => void)[] = [];
  const midia = { matches: escuro, addEventListener: (_: string, f: (e: { matches: boolean }) => void) => ouvintes.push(f) };
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: () => midia });
  return { mudar: (valor: boolean) => ouvintes.forEach((f) => f({ matches: valor })) };
}

describe('Tema', () => {
  const raiz = () => TestBed.inject(DOCUMENT).documentElement;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [...provedoresHttp, provideRouter([])] });
  });
  afterEach(() => {
    delete (window as { matchMedia?: unknown }).matchMedia; // o jsdom não tem matchMedia
    localStorage.clear();
    raiz().removeAttribute('data-tema');
  });

  it('padrão segue o sistema e acompanha a troca ao vivo', () => {
    const s = sistema(true);
    const tema = TestBed.inject(Tema);
    TestBed.tick();
    expect(tema.preferencia()).toBe('sistema');
    expect(raiz().dataset['tema']).toBe('escuro');

    s.mudar(false);
    TestBed.tick();
    expect(raiz().dataset['tema']).toBe('claro');
  });

  it('escolha manual vence o sistema e fica guardada (só a preferência)', () => {
    sistema(true);
    const tema = TestBed.inject(Tema);
    tema.escolher('claro');
    TestBed.tick();
    expect(raiz().dataset['tema']).toBe('claro');
    expect(localStorage.getItem(CHAVE_TEMA)).toBe('claro');

    tema.escolher('sistema');
    expect(localStorage.getItem(CHAVE_TEMA)).toBeNull(); // "sistema" não deixa nada guardado
  });

  it('lê a preferência salva e ignora valores estranhos', () => {
    sistema(false);
    localStorage.setItem(CHAVE_TEMA, 'escuro');
    expect(TestBed.inject(Tema).preferencia()).toBe('escuro');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [...provedoresHttp, provideRouter([])] });
    localStorage.setItem(CHAVE_TEMA, '<script>');
    expect(TestBed.inject(Tema).preferencia()).toBe('sistema');
  });

  it('botão do topo alterna sistema → claro → escuro → sistema, com rótulo acessível', async () => {
    sistema(false);
    TestBed.inject(Sessao).usuario.set(usuarioDeTeste());
    const fixture = TestBed.createComponent(Shell);
    await fixture.whenStable();
    const botao = () => (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[aria-label^="Tema"]')!;

    expect(botao().getAttribute('aria-label')).toBe('Tema: do sistema. Clique para mudar');
    for (const [rotulo, dataTema] of [['claro', 'claro'], ['escuro', 'escuro'], ['do sistema', 'claro']]) {
      botao().click();
      await fixture.whenStable();
      expect(botao().getAttribute('aria-label')).toBe(`Tema: ${rotulo}. Clique para mudar`);
      expect(raiz().dataset['tema']).toBe(dataTema);
    }
  });
});
