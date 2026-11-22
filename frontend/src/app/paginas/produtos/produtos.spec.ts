import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { HttpTestingController, TestRequest } from '@angular/common/http/testing';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Avisos } from '../../compartilhado/avisos';
import { Sessao } from '../../core/sessao';
import { provedoresHttp, ticks, usuarioDeTeste } from '../../../testes/apoio';
import { FormularioProduto } from './formulario-produto';
import { ListaProdutos } from './lista-produtos';
import { Produto, margem, markup } from './produtos.api';

registerLocaleData(localePt);
const texto = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

function produto(id: number, extra: Partial<Produto> = {}): Produto {
  return {
    id, nome: `Produto ${id}`, codigo_produto: `PROD-0000000${id}`, descricao: 'x', quantidade: 10,
    preco_compra: '10.00', preco_venda: '25.00', estoque_min: 2, created_at: '', updated_at: '', ...extra,
  };
}

describe('Produtos', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [...provedoresHttp, provideRouter([]), { provide: LOCALE_ID, useValue: 'pt-BR' }],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  const listagem = () => http.expectOne((r) => r.url === '/api/v1/produtos' && r.method === 'GET');

  async function abrirLista(cargo: 'dono' | 'funcionario', itens: Produto[], entradas: Record<string, string> = {}) {
    TestBed.inject(Sessao).usuario.set(usuarioDeTeste({ cargo }));
    const fixture = TestBed.createComponent(ListaProdutos);
    for (const [k, v] of Object.entries(entradas)) fixture.componentRef.setInput(k, v);
    TestBed.tick();
    const req = listagem();
    req.flush(itens);
    await fixture.whenStable();
    return { fixture, html: fixture.nativeElement as HTMLElement, req };
  }

  describe('lista', () => {
    it('gestor vê custo, margem e ações; estoque baixo destacado', async () => {
      const { html } = await abrirLista('dono', [produto(1), produto(2, { quantidade: 1, estoque_min: 5 })]);
      const linhas = html.querySelectorAll('tbody tr');
      expect(linhas.length).toBe(2);
      expect(texto(linhas[0])).toContain('R$ 25,00');
      expect(texto(linhas[0])).toContain('R$ 10,00');
      expect(texto(linhas[0])).toContain('60%');
      expect(texto(linhas[0])).toContain('150%'); // markup
      expect(linhas[1].querySelector('.text-perigo')?.textContent).toContain('1 un.');
      expect(html.querySelector('[aria-label="Excluir Produto 1"]')).toBeTruthy();
      expect(html.textContent).toContain('Novo produto');
    });

    it('funcionário só consulta: sem custo, margem e ações', async () => {
      const { html } = await abrirLista('funcionario', [produto(1, { preco_compra: undefined })]);
      expect(html.querySelector('[aria-label^="Excluir"]')).toBeNull();
      expect(html.textContent).not.toContain('Custo');
      expect(html.textContent).not.toContain('Novo produto');
    });

    it('filtros e página da URL viram parâmetros da API (pedindo 1 item a mais)', async () => {
      const { req } = await abrirLista('dono', [], { nome: 'cafe', abaixo: '1', pagina: '3' });
      const p = req.request.params;
      expect([p.get('nome'), p.get('abaixo_estoque_min'), p.get('limite'), p.get('offset')]).toEqual(['cafe', 'true', '21', '40']);
    });

    it('com 21 itens mostra "Próxima"; a busca espera parar de digitar e reinicia a página', async () => {
      const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const { html } = await abrirLista('dono', Array.from({ length: 21 }, (_, i) => produto(i + 1)));
      expect(html.querySelectorAll('tbody tr').length).toBe(20);
      const proxima = Array.from(html.querySelectorAll('nav[aria-label="Paginação"] button')).find((b) => b.textContent?.includes('Próxima'));
      expect((proxima as HTMLButtonElement).disabled).toBe(false);

      vi.useFakeTimers();
      const busca = html.querySelector<HTMLInputElement>('#busca')!;
      busca.value = 'caf'; busca.dispatchEvent(new Event('input'));
      busca.value = 'cafe'; busca.dispatchEvent(new Event('input'));
      expect(navegar).not.toHaveBeenCalled(); // ainda dentro dos 300 ms
      vi.advanceTimersByTime(300);
      vi.useRealTimers();
      expect(navegar).toHaveBeenCalledTimes(1);
      expect(navegar.mock.calls[0][1]?.queryParams).toEqual({ nome: 'cafe', pagina: null });
    });

    it('repor estoque: envia a quantidade, avisa e recarrega a lista', async () => {
      const { fixture, html } = await abrirLista('dono', [produto(1)]);
      html.querySelector<HTMLButtonElement>('[aria-label="Repor estoque de Produto 1"]')!.click();
      await fixture.whenStable();
      const qtd = html.querySelector<HTMLInputElement>('#qtd-repor')!;
      qtd.value = '5'; qtd.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      expect(texto(qtd.closest('form'))).toContain('Estoque atual: 10 → 15');
      qtd.closest('form')!.dispatchEvent(new Event('submit'));

      const req = http.expectOne('/api/v1/produtos/1/reposicao');
      expect(req.request.body).toEqual({ quantidade: 5 });
      req.flush(produto(1, { quantidade: 15 }));
      await ticks(10);
      TestBed.tick();
      listagem().flush([produto(1, { quantidade: 15 })]);
      expect(TestBed.inject(Avisos).lista()[0].texto).toBe('Estoque de Produto 1: 15 un.');
    });

    it('excluir: confirma, mostra a mensagem da API (desativado) e recarrega', async () => {
      const { fixture, html } = await abrirLista('dono', [produto(1)]);
      html.querySelector<HTMLButtonElement>('[aria-label="Excluir Produto 1"]')!.click();
      await fixture.whenStable();
      const confirmar = Array.from(html.querySelectorAll('dialog button')).find((b) => b.textContent?.trim() === 'Excluir') as HTMLButtonElement;
      confirmar.click();
      const req = http.expectOne('/api/v1/produtos/1');
      expect(req.request.method).toBe('DELETE');
      req.flush({ message: 'Produto possui vendas: foi desativado em vez de apagado' });
      await ticks(10);
      TestBed.tick();
      listagem().flush([]);
      expect(TestBed.inject(Avisos).lista()[0].texto).toContain('desativado');
    });
  });

  describe('formulário', () => {
    let navegarUrl: ReturnType<typeof vi.spyOn>;
    beforeEach(() => {
      TestBed.inject(Sessao).usuario.set(usuarioDeTeste());
      navegarUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    });

    function preencher(html: HTMLElement, valores: Record<string, string>) {
      for (const [id, valor] of Object.entries(valores)) {
        const campo = html.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${id}`)!;
        campo.value = valor;
        campo.dispatchEvent(new Event('input'));
      }
    }

    it('cria o produto, mostra a margem prevista e volta para a lista', async () => {
      const fixture = TestBed.createComponent(FormularioProduto);
      await fixture.whenStable();
      const html = fixture.nativeElement as HTMLElement;
      preencher(html, { nome: 'Café', descricao: '500g', preco_compra: '10', preco_venda: '25', quantidade: '8', estoque_min: '2' });
      await fixture.whenStable();
      expect(html.textContent).toContain('60%');
      html.querySelector('form')!.dispatchEvent(new Event('submit'));

      const req = http.expectOne('/api/v1/produtos');
      expect(req.request.body).toEqual({ nome: 'Café', descricao: '500g', quantidade: 8, preco_compra: 10, preco_venda: 25, estoque_min: 2 });
      req.flush(produto(9, { nome: 'Café', codigo_produto: 'PROD-ABC' }), { status: 201, statusText: 'Created' });
      await ticks(10);
      expect(navegarUrl).toHaveBeenCalledWith('/produtos');
      expect(TestBed.inject(Avisos).lista()[0].texto).toBe('Produto Café cadastrado (PROD-ABC).');
    });

    it('edita: carrega, não deixa trocar nome nem estoque, e envia só o editável', async () => {
      const fixture = TestBed.createComponent(FormularioProduto);
      fixture.componentRef.setInput('id', '3');
      TestBed.tick();
      http.expectOne('/api/v1/produtos/3').flush(produto(3));
      await fixture.whenStable();
      const html = fixture.nativeElement as HTMLElement;
      expect(html.querySelector('#nome')).toBeNull();
      expect(html.querySelector('#quantidade')).toBeNull();
      expect(html.textContent).toContain('Produto 3');
      preencher(html, { preco_venda: '30' });
      html.querySelector('form')!.dispatchEvent(new Event('submit'));

      const req = http.expectOne('/api/v1/produtos/3');
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ descricao: 'x', preco_compra: 10, preco_venda: 30, estoque_min: 2 });
      req.flush(produto(3, { preco_venda: '30.00' }));
      await ticks(10);
      expect(navegarUrl).toHaveBeenCalledWith('/produtos');
    });

    it('mostra o conflito de nome vindo da API', async () => {
      const fixture = TestBed.createComponent(FormularioProduto);
      await fixture.whenStable();
      const html = fixture.nativeElement as HTMLElement;
      preencher(html, { nome: 'Café', descricao: 'x', preco_compra: '1', preco_venda: '2' });
      html.querySelector('form')!.dispatchEvent(new Event('submit'));
      http.expectOne('/api/v1/produtos').flush({ detail: 'Já existe um produto com esse nome' }, { status: 409, statusText: 'x' });
      await ticks(10);
      await fixture.whenStable();
      expect(texto(html.querySelector('[role="alert"]'))).toBe('Já existe um produto com esse nome');
    });
  });

  it('margem (÷ venda) e markup (÷ custo); sem custo (funcionário) não calcula', () => {
    expect(margem({ preco_compra: '10', preco_venda: '25' })).toBe(60);
    expect(markup({ preco_compra: '10', preco_venda: '25' })).toBe(150);
    expect(margem({ preco_venda: '25' })).toBeNull();
    expect(markup({ preco_venda: '25' })).toBeNull();
  });
});

// Evita aviso de variável não usada em alguns cenários.
export type _Uso = ComponentFixture<unknown> | TestRequest;
