import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { HttpTestingController } from '@angular/common/http/testing';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Sessao } from '../../core/sessao';
import { provedoresHttp, ticks, usuarioDeTeste } from '../../../testes/apoio';
import { Assistente } from './assistente';
import { Conversa } from './conversa';

registerLocaleData(localePt);
const texto = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('Assistente', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [...provedoresHttp, provideRouter([]), { provide: LOCALE_ID, useValue: 'pt-BR' }] });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(Sessao).usuario.set(usuarioDeTeste());
  });
  afterEach(() => http.verify());

  async function abrir() {
    const fixture = TestBed.createComponent(Assistente);
    await fixture.whenStable();
    return { fixture, html: fixture.nativeElement as HTMLElement };
  }

  async function perguntar(fixture: { whenStable(): Promise<unknown> }, html: HTMLElement, mensagem: string) {
    const campo = html.querySelector<HTMLTextAreaElement>('#mensagem')!;
    campo.value = mensagem;
    campo.dispatchEvent(new Event('input'));
    html.querySelector('form')!.dispatchEvent(new Event('submit'));
    await ticks();
    return http.expectOne('/api/v1/chat');
  }

  it('envia a mensagem com o histórico e mostra a resposta e o que foi consultado', async () => {
    const { fixture, html } = await abrir();
    expect(html.textContent).toContain('O que eu preciso comprar?'); // sugestões na conversa vazia

    let req = await perguntar(fixture, html, 'oi');
    expect(req.request.body).toEqual({ mensagem: 'oi', historico: [] });
    req.flush({ resposta: 'Olá! Como posso ajudar?', ferramentas_usadas: [], acoes_pendentes: [] });
    await ticks(10);
    await fixture.whenStable();

    req = await perguntar(fixture, html, 'o que comprar?');
    expect(req.request.body.historico).toEqual([
      { papel: 'usuario', conteudo: 'oi' }, { papel: 'assistente', conteudo: 'Olá! Como posso ajudar?' },
    ]);
    req.flush({ resposta: 'Compre 4 Filtros. Gasto estimado: R$ 40,00.', ferramentas_usadas: ['sugerir_reposicao'], acoes_pendentes: [] });
    await ticks(10);
    await fixture.whenStable();
    expect(html.textContent).toContain('Compre 4 Filtros');
    expect(html.textContent).toContain('consultou: reposição');
  });

  it('ação preparada aparece em destaque e só é executada ao confirmar', async () => {
    const { fixture, html } = await abrir();
    const req = await perguntar(fixture, html, 'vende 2 cafés no pix');
    req.flush({
      resposta: 'Preparei a venda.', ferramentas_usadas: ['registrar_venda'],
      acoes_pendentes: [{ id: 'a1', tipo: 'registrar_venda', resumo: 'Venda: 2× Café (R$ 51,00) · pix · total R$ 51,00', expires_at: '2026-11-20T10:10:00-03:00' }],
    });
    await ticks(10);
    await fixture.whenStable();
    const cartao = html.querySelector('[role="group"]')!;
    expect(texto(cartao)).toContain('Aguardando sua confirmação');
    expect(texto(cartao)).toContain('Venda: 2× Café');
    http.expectNone('/api/v1/chat/acoes/a1/confirmar'); // nada executado ainda

    (Array.from(cartao.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Confirmar') as HTMLButtonElement).click();
    http.expectOne('/api/v1/chat/acoes/a1/confirmar').flush({ tipo: 'registrar_venda', resultado: { id: 31 } });
    await ticks(10);
    await fixture.whenStable();
    expect(texto(html.querySelector('[role="group"]'))).toContain('Feito');
    expect(texto(html.querySelector('[role="group"]'))).toContain('Venda #31 registrada.');
  });

  it('cancelar descarta a ação; ação vencida mostra "expirada"', async () => {
    const { fixture, html } = await abrir();
    const req = await perguntar(fixture, html, 'repõe 5 cafés e cancela a venda 3');
    req.flush({
      resposta: 'Preparei duas ações.', ferramentas_usadas: [],
      acoes_pendentes: [
        { id: 'a1', tipo: 'repor_estoque', resumo: 'Repor estoque: +5 × Café', expires_at: '2026-11-20T10:10:00-03:00' },
        { id: 'a2', tipo: 'cancelar_venda', resumo: 'Cancelar venda #3', expires_at: '2026-11-20T10:10:00-03:00' },
      ],
    });
    await ticks(10);
    await fixture.whenStable();
    const [primeiro, segundo] = Array.from(html.querySelectorAll('[role="group"]'));
    (Array.from(primeiro.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Cancelar') as HTMLButtonElement).click();
    http.expectOne('/api/v1/chat/acoes/a1').flush(null, { status: 204, statusText: 'No Content' });
    (Array.from(segundo.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Confirmar') as HTMLButtonElement).click();
    http.expectOne('/api/v1/chat/acoes/a2/confirmar').flush({ detail: 'Ação expirada' }, { status: 410, statusText: 'Gone' });
    await ticks(10);
    await fixture.whenStable();
    const cartoes = Array.from(html.querySelectorAll('[role="group"]')).map(texto);
    expect(cartoes[0]).toContain('Cancelada');
    expect(cartoes[1]).toContain('Expirada');
  });

  it('Ollama fora do ar: mostra o aviso da API como erro', async () => {
    const { fixture, html } = await abrir();
    const req = await perguntar(fixture, html, 'oi');
    req.flush({ detail: 'Assistente indisponível no momento' }, { status: 503, statusText: 'x' });
    await ticks(10);
    await fixture.whenStable();
    expect(texto(html.querySelector('.alerta-erro'))).toBe('Assistente indisponível no momento');
  });

  it('LGPD: a conversa some ao sair e nunca vai para o armazenamento do navegador', () => {
    const conversa = TestBed.inject(Conversa);
    conversa.mensagens.set([{ papel: 'usuario', conteudo: 'dado sensível' }]);
    expect(localStorage.length + sessionStorage.length).toBe(0);
    TestBed.inject(Sessao).usuario.set(null);
    TestBed.tick();
    expect(conversa.mensagens()).toEqual([]);
  });
});
