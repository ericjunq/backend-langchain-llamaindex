import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { HttpTestingController } from '@angular/common/http/testing';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Avisos } from '../../compartilhado/avisos';
import { Sessao } from '../../core/sessao';
import { provedoresHttp, ticks, usuarioDeTeste } from '../../../testes/apoio';
import type { Produto } from '../produtos/produtos.api';
import { ListaVendas } from './lista-vendas';
import { NovaVenda } from './nova-venda';
import { Venda } from './vendas.modelo';

registerLocaleData(localePt);
const texto = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

function venda(id: number, extra: Partial<Venda> = {}): Venda {
  return {
    id, descricao: 'Venda', cliente_id: 1, cliente_nome: 'Maria S.', usuario_id: 1, vendedor_nome: 'Ana',
    itens: [{ produto_id: 1, produto_nome: 'Café', quantidade: 2, preco_unitario: '25.50', subtotal: '51.00' }],
    valor_total: '51.00', desconto: '0.00', valor_final: '51.00', forma_pagamento: 'pix', empresa_id: 10,
    status: 'concluida', motivo_cancelamento: null, created_at: '2026-11-20T14:30:00-03:00', updated_at: '', ...extra,
  };
}

function produto(id: number, extra: Partial<Produto> = {}): Produto {
  return { id, nome: `Produto ${id}`, codigo_produto: 'PROD-1', descricao: '', quantidade: 3, preco_venda: '10.00',
           estoque_min: 0, created_at: '', updated_at: '', ...extra };
}

describe('Vendas', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [...provedoresHttp, provideRouter([]), { provide: LOCALE_ID, useValue: 'pt-BR' }] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  const listagem = () => http.expectOne((r) => r.url === '/api/v1/vendas' && r.method === 'GET');

  async function abrirLista(cargo: 'dono' | 'funcionario', vendas: Venda[], entradas: Record<string, string> = {}, meuId = 1) {
    TestBed.inject(Sessao).usuario.set(usuarioDeTeste({ id: meuId, cargo }));
    const fixture = TestBed.createComponent(ListaVendas);
    for (const [k, v] of Object.entries(entradas)) fixture.componentRef.setInput(k, v);
    TestBed.tick();
    const req = listagem();
    req.flush(vendas);
    await fixture.whenStable();
    return { fixture, html: fixture.nativeElement as HTMLElement, req };
  }

  describe('lista', () => {
    it('mostra cliente abreviado, pagamento e vendedor (gestor); filtros viram parâmetros', async () => {
      const { html, req } = await abrirLista('dono', [venda(7), venda(6, { status: 'cancelada', motivo_cancelamento: 'Desistiu' })],
        { periodo: 'mes', status: 'concluida', pagamento: 'pix' });
      const p = req.request.params;
      expect([p.get('periodo'), p.get('status'), p.get('forma_pagamento'), p.get('limite')]).toEqual(['mes', 'concluida', 'pix', '21']);
      const linhas = html.querySelectorAll('ul li');
      expect(texto(linhas[0])).toContain('#7 · Maria S.');
      expect(texto(linhas[0])).toContain('Pix · por Ana');
      expect(texto(linhas[0])).toContain('R$ 51,00');
      expect(texto(linhas[1])).toContain('cancelada');
    });

    it('detalhe mostra os itens com nome; cancelar exige motivo e devolve o estoque', async () => {
      const { fixture, html } = await abrirLista('dono', [venda(7)]);
      html.querySelector<HTMLButtonElement>('[aria-label="Ver venda 7"]')!.click();
      await fixture.whenStable();
      expect(texto(html.querySelector('dialog'))).toContain('2× Café');

      (Array.from(html.querySelectorAll('dialog button')).find((b) => b.textContent?.trim() === 'Cancelar venda') as HTMLButtonElement).click();
      await fixture.whenStable();
      const motivo = html.querySelector<HTMLInputElement>('#motivo')!;
      const botao = motivo.closest('form')!.querySelector<HTMLButtonElement>('button[type="submit"]')!;
      motivo.value = 'x'; motivo.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      expect(botao.disabled).toBe(true); // motivo curto demais

      motivo.value = 'Cliente desistiu'; motivo.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      motivo.closest('form')!.dispatchEvent(new Event('submit'));
      const req = http.expectOne('/api/v1/vendas/7/cancelar');
      expect(req.request.body).toEqual({ motivo_cancelamento: 'Cliente desistiu' });
      req.flush(venda(7, { status: 'cancelada' }));
      await ticks(10);
      TestBed.tick();
      listagem().flush([]);
      expect(TestBed.inject(Avisos).lista()[0].texto).toBe('Venda #7 cancelada. O estoque foi devolvido.');
    });

    it('funcionário não vê "Cancelar" em venda de outro; vê na própria', async () => {
      const { fixture, html } = await abrirLista('funcionario', [venda(7, { usuario_id: 99 }), venda(8, { usuario_id: 5 })], {}, 5);
      html.querySelector<HTMLButtonElement>('[aria-label="Ver venda 7"]')!.click();
      await fixture.whenStable();
      expect(html.querySelector('dialog')?.textContent).not.toContain('Cancelar venda');
      html.querySelector<HTMLButtonElement>('dialog .botao-primario')!.click();
      await fixture.whenStable();
      html.querySelector<HTMLButtonElement>('[aria-label="Ver venda 8"]')!.click();
      await fixture.whenStable();
      expect(html.querySelector('dialog')?.textContent).toContain('Cancelar venda');
    });
  });

  describe('nova venda', () => {
    async function abrirNova() {
      TestBed.inject(Sessao).usuario.set(usuarioDeTeste());
      const fixture = TestBed.createComponent(NovaVenda);
      await fixture.whenStable();
      return { fixture, html: fixture.nativeElement as HTMLElement };
    }

    async function buscarProduto(fixture: { whenStable(): Promise<unknown> }, html: HTMLElement, encontrados: Produto[]) {
      vi.useFakeTimers();
      const campo = html.querySelector<HTMLInputElement>('#busca-produto')!;
      campo.value = 'prod'; campo.dispatchEvent(new Event('input'));
      vi.advanceTimersByTime(300);
      vi.useRealTimers();
      TestBed.tick();
      const req = http.expectOne((r) => r.url === '/api/v1/produtos');
      expect(req.request.params.get('nome')).toBe('prod');
      req.flush(encontrados);
      await fixture.whenStable();
    }

    it('monta o carrinho respeitando o estoque, calcula totais e registra', async () => {
      const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      const { fixture, html } = await abrirNova();
      const registrar = () => Array.from(html.querySelectorAll('button')).find((b) => b.textContent?.includes('Registrar venda')) as HTMLButtonElement;
      expect(registrar().disabled).toBe(true); // carrinho vazio

      await buscarProduto(fixture, html, [produto(1, { quantidade: 2 })]);
      const adicionar = html.querySelector<HTMLButtonElement>('[aria-label="Adicionar Produto 1"]')!;
      adicionar.click(); adicionar.click(); await fixture.whenStable();
      expect(adicionar.disabled).toBe(true); // estoque (2) esgotado no carrinho
      expect(html.querySelector<HTMLInputElement>('#qtd-1')!.value).toBe('2');

      const desconto = html.querySelector<HTMLInputElement>('#desconto')!;
      desconto.value = '50'; desconto.dispatchEvent(new Event('input')); await fixture.whenStable();
      expect(html.textContent).toContain('O desconto não pode passar do total.');
      expect(registrar().disabled).toBe(true);
      desconto.value = '5'; desconto.dispatchEvent(new Event('input')); await fixture.whenStable();
      expect(texto(html.querySelector('section[aria-labelledby="t-resumo"] dl dd:last-of-type'))).toBe('R$ 15,00');

      const pagamento = html.querySelector<HTMLSelectElement>('#pagamento')!;
      pagamento.value = 'dinheiro'; pagamento.dispatchEvent(new Event('change')); await fixture.whenStable();
      registrar().click();
      const req = http.expectOne((r) => r.url === '/api/v1/vendas' && r.method === 'POST');
      expect(req.request.body).toEqual({
        descricao: 'Venda', cliente_id: null, forma_pagamento: 'dinheiro', desconto: 5,
        itens: [{ produto_id: 1, quantidade: 2 }],
      });
      req.flush(venda(30, { valor_final: '15.00' }), { status: 201, statusText: 'Created' });
      await ticks(10);
      expect(TestBed.inject(Avisos).lista()[0].texto.replace(/ /g, ' ')).toBe('Venda #30 registrada: R$ 15,00.'); // Intl usa espaço não separável
      expect(navegar).toHaveBeenCalledWith('/vendas');
    });

    it('cliente é buscado por nome no corpo (POST) e pode ser removido', async () => {
      const { fixture, html } = await abrirNova();
      vi.useFakeTimers();
      const campo = html.querySelector<HTMLInputElement>('#busca-cliente')!;
      campo.value = 'Maria'; campo.dispatchEvent(new Event('input'));
      vi.advanceTimersByTime(300);
      vi.useRealTimers();
      TestBed.tick();
      const req = http.expectOne((r) => r.url === '/api/v1/clientes/busca');
      expect([req.request.method, req.request.body, req.request.urlWithParams.includes('Maria')]).toEqual(['POST', { nome: 'Maria' }, false]);
      req.flush([{ id: 4, nome: 'Maria Souza', created_at: '', updated_at: '' }]);
      await fixture.whenStable();
      (Array.from(html.querySelectorAll('[aria-label="Clientes encontrados"] button'))[0] as HTMLButtonElement).click();
      await fixture.whenStable();
      expect(texto(html.querySelector('section[aria-labelledby="t-cliente"]'))).toContain('Maria Souza');
      html.querySelector<HTMLButtonElement>('[aria-label="Remover cliente"]')!.click();
      await fixture.whenStable();
      expect(html.querySelector('#busca-cliente')).toBeTruthy();
    });

    it('mostra o erro da API (ex.: estoque mudou enquanto montava a venda)', async () => {
      const { fixture, html } = await abrirNova();
      await buscarProduto(fixture, html, [produto(1)]);
      html.querySelector<HTMLButtonElement>('[aria-label="Adicionar Produto 1"]')!.click();
      await fixture.whenStable();
      (Array.from(html.querySelectorAll('button')).find((b) => b.textContent?.includes('Registrar venda')) as HTMLButtonElement).click();
      http.expectOne((r) => r.url === '/api/v1/vendas').flush({ detail: 'Quantidade de Produto 1 indisponível' }, { status: 409, statusText: 'x' });
      await ticks(10);
      await fixture.whenStable();
      expect(texto(html.querySelector('[role="alert"]'))).toBe('Quantidade de Produto 1 indisponível');
    });
  });
});
