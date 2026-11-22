import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { HttpHeaders } from '@angular/common/http';
import { HttpTestingController } from '@angular/common/http/testing';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Avisos } from '../compartilhado/avisos';
import { Sessao } from '../core/sessao';
import { provedoresHttp, ticks, usuarioDeTeste } from '../../testes/apoio';
import { Auditoria } from './auditoria/auditoria';
import { AbaReposicao } from './previsoes/aba-reposicao';
import { Relatorios } from './relatorios/relatorios';

registerLocaleData(localePt);
const texto = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('Relatórios, previsões e auditoria', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [...provedoresHttp, provideRouter([]), { provide: LOCALE_ID, useValue: 'pt-BR' }] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  describe('Relatórios', () => {
    const vendas = {
      resumo: { total_vendas: 3, total_vendas_canceladas: 1, taxa_cancelamento: 0.3333, total_clientes: 1, ticket_medio: 40, faturamento_total: 80 },
      produtos_mais_vendidos: [{ produto: 'Café', quantidade: 3 }], produtos_maior_faturamento: [{ produto: 'Café', valor_total: 51 }],
      funcionarios_maior_faturamento: [{ nome: 'Bruno', valor_total: 80 }], clientes_mais_compras: [], clientes_maior_faturamento: [],
      produtos_menos_vendidos: [],
    };

    it('dono vê o relatório de vendas com o período da URL', async () => {
      TestBed.inject(Sessao).usuario.set(usuarioDeTeste({ cargo: 'dono' }));
      const fixture = TestBed.createComponent(Relatorios);
      fixture.componentRef.setInput('periodo', 'mes');
      TestBed.tick();
      const req = http.expectOne((r) => r.url === '/api/v1/relatorios/vendas');
      expect(req.request.params.get('periodo')).toBe('mes');
      req.flush(vendas);
      await fixture.whenStable();
      const html = fixture.nativeElement as HTMLElement;
      expect(texto(html.querySelector('[aria-label="Resumo de vendas"]'))).toContain('R$ 80,00');
      expect(texto(html.querySelector('[aria-label="Resumo de vendas"]'))).toContain('33,3%');
      expect(html.textContent).toContain('Bruno');
      expect(html.querySelectorAll('[role="tab"]').length).toBe(2);
    });

    it('admin não tem a aba de vendas (é só do dono) e vê produtos', async () => {
      TestBed.inject(Sessao).usuario.set(usuarioDeTeste({ cargo: 'admin' }));
      const fixture = TestBed.createComponent(Relatorios);
      fixture.componentRef.setInput('aba', 'vendas');
      TestBed.tick();
      http.expectOne((r) => r.url === '/api/v1/relatorios/produtos').flush({
        resumo: { total_produtos: 4, abaixo_estoque_min: 2, sem_estoque: 1, valor_estoque_custo: 216, valor_estoque_venda: 400,
                  unidades_vendidas: 5, faturamento_bruto: 172, descontos: 10, faturamento: 162, custo_vendido: 90,
                  lucro_bruto: 72, margem_pct: 44.44, markup_pct: 80, produtos_sem_venda: 2 },
        mais_vendidos: [], maior_lucro: [{ produto: 'Café', lucro_bruto: 62, margem_pct: 60.78, markup_pct: 155 }], menor_lucro: [],
        sem_venda: [{ produto: 'Parado', estoque: 7, valor_parado: 56 }], reposicao: [],
      });
      await fixture.whenStable();
      const html = fixture.nativeElement as HTMLElement;
      expect(html.querySelector('[role="tablist"]')).toBeNull();
      expect(texto(html.querySelector('[aria-label="Resumo de produtos"]'))).toContain('R$ 216,00');
      expect(html.textContent).toContain('Parado');
      const resumo = texto(html.querySelector('[aria-label="Resumo de produtos"]'));
      expect(resumo).toContain('após R$ 10,00 de descontos');
      expect(resumo).toContain('margem 44,4% · markup 80%');
      expect(texto(html)).toContain('R$ 62,00 · 60,8% / 155%'); // texto() normaliza o espaço do Intl
    });

    it('exporta o Excel com o nome que a API mandar', async () => {
      URL.createObjectURL = vi.fn(() => 'blob:teste');
      URL.revokeObjectURL = vi.fn();
      TestBed.inject(Sessao).usuario.set(usuarioDeTeste({ cargo: 'dono' }));
      const fixture = TestBed.createComponent(Relatorios);
      TestBed.tick();
      http.expectOne((r) => r.url === '/api/v1/relatorios/vendas').flush(vendas);
      await fixture.whenStable();
      (Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find((b) => b.textContent?.includes('Exportar')) as HTMLButtonElement).click();
      const req = http.expectOne('/api/v1/relatorios/vendas/exportar');
      req.flush(new Blob(['xlsx']), { headers: new HttpHeaders({ 'Content-Disposition': 'attachment; filename="relatorio_vendas_20261120.xlsx"' }) });
      await ticks(10);
      expect(TestBed.inject(Avisos).lista()[0].texto).toBe('Relatório baixado: relatorio_vendas_20261120.xlsx');
    });
  });

  describe('Previsões: reposição', () => {
    it('mostra a reposição por necessidade com gasto ESTIMADO e abre a previsão do produto', async () => {
      TestBed.inject(Sessao).usuario.set(usuarioDeTeste());
      const fixture = TestBed.createComponent(AbaReposicao);
      TestBed.tick();
      const req = http.expectOne((r) => r.url === '/api/v1/previsoes/reposicao');
      expect([req.request.params.get('prazo_entrega'), req.request.params.get('apenas_necessarios')]).toEqual(['7', 'true']);
      req.flush({
        resumo: { produtos_analisados: 3, por_necessidade: { comprar_agora: 1, em_breve: 0, ok: 2 }, gasto_estimado_reposicao: 40 },
        itens: [{ produto_id: 3, produto: 'Filtro', codigo: 'PROD-3', estoque_atual: 1, estoque_min: 5, demanda_prevista: 0,
                  quantidade_sugerida: 4, custo_estimado: 40, data_ruptura_estimada: null, necessidade: 'comprar_agora', confianca: 'baixa' }],
      });
      await fixture.whenStable();
      const html = fixture.nativeElement as HTMLElement;
      expect(texto(html.querySelector('[aria-label="Resumo da reposição"]'))).toContain('Gasto estimado para reposição: R$ 40,00');
      expect(texto(html.querySelector('tbody tr'))).toContain('Comprar agora');
      expect(texto(html.querySelector('tbody tr'))).toContain('sem previsão');

      (html.querySelector('tbody button') as HTMLButtonElement).click();
      TestBed.tick();
      http.expectOne((r) => r.url === '/api/v1/previsoes/produtos/3').flush({
        produto: 'Filtro', estoque_atual: 1, horizonte_dias: 30, demanda_prevista: 6, intervalo_80: { minimo: 2, maximo: 10 },
        media_diaria_prevista: 0.2, tendencia_pct: null, data_ruptura_estimada: '2026-11-25', dias_ate_ruptura: 5, historico_dias: 20,
        confianca: 'media', previsao_diaria: [{ data: '2026-11-20', quantidade: 0.2 }],
      });
      await fixture.whenStable();
      expect(texto(html.querySelector('dialog'))).toContain('provável entre 2 e 10');
      expect(texto(html.querySelector('dialog'))).toContain('acaba por volta de 25/11');
    });
  });

  describe('Auditoria', () => {
    it('traduz as ações e mostra a origem "assistente"', async () => {
      TestBed.inject(Sessao).usuario.set(usuarioDeTeste());
      const fixture = TestBed.createComponent(Auditoria);
      fixture.componentRef.setInput('origem', 'chat');
      TestBed.tick();
      const req = http.expectOne((r) => r.url === '/api/v1/auditoria');
      expect(req.request.params.get('origem')).toBe('chat');
      req.flush([
        { id: 2, quando: '2026-11-20T10:00:00-03:00', usuario_id: 1, usuario: 'Ana', categoria: 'venda', acao: 'venda.cancelada',
          entidade: 'venda', entidade_id: '7', origem: 'chat', detalhes: { motivo: 'Cliente desistiu', valor_final: '51.00' } },
        { id: 1, quando: '2026-11-20T09:00:00-03:00', usuario_id: 1, usuario: 'Ana', categoria: 'operacao', acao: 'cliente.editado',
          entidade: 'cliente', entidade_id: '3', origem: 'api', detalhes: { campos: { email: 'alterado' } } },
      ]);
      await fixture.whenStable();
      const linhas = (fixture.nativeElement as HTMLElement).querySelectorAll('li');
      expect(texto(linhas[0])).toContain('Ana cancelou venda #7');
      expect(texto(linhas[0])).toContain('motivo: Cliente desistiu');
      expect(texto(linhas[0])).toContain('assistente');
      expect(texto(linhas[1])).toContain('email: alterado');
    });
  });
});
