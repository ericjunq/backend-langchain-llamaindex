import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Avisos } from '../../compartilhado/avisos';
import { Sessao } from '../../core/sessao';
import { provedoresHttp, ticks, usuarioDeTeste } from '../../../testes/apoio';
import { MinhaConta } from './minha-conta';

const texto = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('Minha conta', () => {
  let http: HttpTestingController;
  let navegar: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [...provedoresHttp, provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });
  afterEach(() => http.verify());

  async function abrir(cargo: 'dono' | 'funcionario' = 'funcionario') {
    TestBed.inject(Sessao).usuario.set(usuarioDeTeste({ cargo }));
    const fixture = TestBed.createComponent(MinhaConta);
    await fixture.whenStable();
    return { fixture, html: fixture.nativeElement as HTMLElement };
  }

  function digitar(html: HTMLElement, id: string, valor: string) {
    const campo = html.querySelector<HTMLInputElement>(`#${id}`)!;
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
  }

  it('trocar só o telefone não pede a senha atual', async () => {
    const { fixture, html } = await abrir();
    digitar(html, 'telefone', '(11) 98888-7777');
    await fixture.whenStable();
    expect(html.querySelector('#senha-atual')).toBeNull();
    html.querySelector('form')!.dispatchEvent(new Event('submit'));
    const req = http.expectOne('/api/v1/usuarios/me');
    expect([req.request.method, req.request.body]).toEqual(['PATCH', { telefone: '(11) 98888-7777' }]);
    req.flush(usuarioDeTeste());
    await ticks(10);
    expect(TestBed.inject(Avisos).lista()[0].texto).toBe('Dados atualizados.');
  });

  it('trocar a senha exige confirmação e a senha atual', async () => {
    const { fixture, html } = await abrir();
    digitar(html, 'senha', 'novasenha1');
    digitar(html, 'confirmacao', 'novasenha1');
    await fixture.whenStable();
    html.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(texto(html.querySelector('[role="alert"]'))).toContain('Informe a senha atual');
    http.expectNone('/api/v1/usuarios/me');

    digitar(html, 'senha-atual', 'senha1234');
    html.querySelector('form')!.dispatchEvent(new Event('submit'));
    const req = http.expectOne('/api/v1/usuarios/me');
    expect(req.request.body).toEqual({ senha: 'novasenha1', senha_atual: 'senha1234' });
    req.flush(usuarioDeTeste());
    await ticks(10);
    expect(TestBed.inject(Avisos).lista()[0].texto).toContain('outras sessões foram encerradas');
  });

  it('exporta os dados como arquivo JSON', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:dados');
    URL.revokeObjectURL = vi.fn();
    const { html } = await abrir();
    (Array.from(html.querySelectorAll('button')).find((b) => b.textContent?.includes('Exportar meus dados')) as HTMLButtonElement).click();
    http.expectOne('/api/v1/usuarios/me/dados').flush({ perfil: { nome: 'Ana' } });
    await ticks(10);
    expect(URL.createObjectURL).toHaveBeenCalled();
    expect(TestBed.inject(Avisos).lista()[0].texto).toContain('meus-dados.json');
  });

  it('sair de todos os dispositivos encerra tudo e volta ao login', async () => {
    const { html } = await abrir();
    (Array.from(html.querySelectorAll('button')).find((b) => b.textContent?.includes('Sair de todos')) as HTMLButtonElement).click();
    http.expectOne('/api/v1/auth/logout-geral').flush({ message: 'ok' });
    await ticks(10);
    http.expectOne('/api/v1/auth/logout').flush({});
    await ticks(10);
    expect(TestBed.inject(Sessao).autenticado()).toBe(false);
    expect(navegar).toHaveBeenCalledWith('/entrar');
  });

  it('anonimizar pede a senha, avisa que é irreversível e encerra a sessão', async () => {
    const { fixture, html } = await abrir();
    (Array.from(html.querySelectorAll('button')).find((b) => b.textContent?.includes('Anonimizar minha conta')) as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(texto(html.querySelector('dialog'))).toContain('não pode ser desfeito');
    digitar(html, 'senha-anonimizar', 'senha1234');
    await fixture.whenStable();
    html.querySelector('dialog form')!.dispatchEvent(new Event('submit'));
    const req = http.expectOne('/api/v1/usuarios/me/anonimizacao');
    expect(req.request.body).toEqual({ senha: 'senha1234' });
    req.flush({ message: 'Conta anonimizada.' });
    await ticks(10);
    http.expectOne('/api/v1/auth/logout').flush({});
    await ticks(10);
    expect(TestBed.inject(Sessao).autenticado()).toBe(false);
  });

  it('dono não tem o botão de anonimizar (precisa deixar de ser dono antes)', async () => {
    const { html } = await abrir('dono');
    expect(html.textContent).not.toContain('Anonimizar minha conta');
    expect(html.textContent).toContain('Como dono da empresa');
  });
});
