import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router, TitleStrategy, provideRouter, withComponentInputBinding } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
import { Sessao } from './core/sessao';
import { TituloDaPagina } from './titulo';
import { provedoresHttp, usuarioDeTeste } from '../testes/apoio';

describe('App (rotas)', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        ...provedoresHttp,
        provideRouter(routes, withComponentInputBinding()),
        { provide: TitleStrategy, useClass: TituloDaPagina },
      ],
    });
  });

  async function abrir(url: string) {
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl(url);
    TestBed.tick();
    // O painel busca os dados ao abrir: responde para o whenStable não ficar esperando.
    for (const req of TestBed.inject(HttpTestingController).match('/api/v1/painel')) {
      req.flush({ minhas_vendas: { hoje: { quantidade: 0, total: 0 }, mes: { quantidade: 0, total: 0 } },
                  minhas_ultimas_vendas: [], empresa: null });
    }
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('deslogado: qualquer página interna leva ao login', async () => {
    const html = await abrir('/painel');
    expect(TestBed.inject(Router).url).toBe('/entrar?voltar=%2Fpainel');
    expect(html.querySelector('h1')?.textContent).toContain('Entrar');
    expect(TestBed.inject(Title).getTitle()).toBe('Entrar · Gestão Comercial');
  });

  it('logado com empresa: a raiz abre o painel', async () => {
    TestBed.inject(Sessao).usuario.set(usuarioDeTeste());
    const html = await abrir('/');
    expect(TestBed.inject(Router).url).toBe('/painel');
    expect(html.querySelector('h1')?.textContent).toContain('Olá, Ana');
    expect(TestBed.inject(Title).getTitle()).toBe('Painel · Gestão Comercial');
  });

  it('logado sem empresa: vai para o bem-vindo', async () => {
    TestBed.inject(Sessao).usuario.set(usuarioDeTeste({ empresa_id: null, cargo: null }));
    await abrir('/painel');
    expect(TestBed.inject(Router).url).toBe('/bem-vindo');
  });

  it('mostra a página 404 para endereços desconhecidos', async () => {
    const html = await abrir('/nao-existe');
    expect(html.textContent).toContain('Página não encontrada');
  });

  it('itens do menu ainda sem tela mostram "em construção" com o título certo', async () => {
    TestBed.inject(Sessao).usuario.set(usuarioDeTeste());
    const html = await abrir('/assistente');
    expect(html.querySelector('main h1')?.textContent).toContain('Assistente');
    expect(html.textContent).toContain('Esta área está em construção');
    expect(TestBed.inject(Title).getTitle()).toBe('Assistente · Gestão Comercial');
  });

  it('cargo sem permissão não abre a área (volta ao painel)', async () => {
    TestBed.inject(Sessao).usuario.set(usuarioDeTeste({ cargo: 'funcionario' }));
    await abrir('/auditoria');
    expect(TestBed.inject(Router).url).toBe('/painel');
  });
});
