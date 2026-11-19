import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { HttpTestingController } from '@angular/common/http/testing';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Sessao } from '../../core/sessao';
import { provedoresHttp, usuarioDeTeste } from '../../../testes/apoio';
import { Painel } from './painel';
import { DadosPainel, VisaoEmpresa } from './painel.modelo';

registerLocaleData(localePt);
const texto = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

function empresa(extra: Partial<VisaoEmpresa> = {}): VisaoEmpresa {
  return {
    faturamento_mes: 1234.5, faturamento_mesmo_periodo_mes_anterior: 1000, variacao_pct: 23.5, vendas_mes: 12,
    vendas_por_dia: Array.from({ length: 30 }, (_, i) => ({
      data: `2026-11-${String(i + 1).padStart(2, '0')}`, quantidade: i === 29 ? 2 : 0, total: i === 29 ? 51 : 0,
    })),
    estoque_abaixo_minimo: { total: 1, itens: [{ id: 3, produto: 'Filtro de papel', estoque: 0, estoque_min: 5 }] },
    reposicao: {
      por_necessidade: { comprar_agora: 1, em_breve: 2, ok: 7 },
      gasto_estimado_reposicao: 40,
      comprar_agora: [{ produto_id: 3, produto: 'Filtro de papel', comprar: 5 }],
    },
    ...extra,
  };
}

function dados(extra: Partial<DadosPainel> = {}): DadosPainel {
  return {
    minhas_vendas: { hoje: { quantidade: 1, total: 51 }, mes: { quantidade: 3, total: 153 } },
    minhas_ultimas_vendas: [
      { id: 7, data: '2026-11-18T14:30:00-03:00', valor: 51, status: 'concluida', cliente: 'Maria S.' },
      { id: 6, data: '2026-11-18T10:00:00-03:00', valor: 20, status: 'cancelada', cliente: null },
    ],
    empresa: empresa(),
    ...extra,
  };
}

describe('Painel', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [...provedoresHttp, provideRouter([]), { provide: LOCALE_ID, useValue: 'pt-BR' }],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  async function abrir(cargo: 'dono' | 'funcionario', resposta: DadosPainel) {
    TestBed.inject(Sessao).usuario.set(usuarioDeTeste({ cargo }));
    const fixture = TestBed.createComponent(Painel);
    TestBed.tick(); // dispara o carregamento (o whenStable esperaria a requisição pendente)
    http.expectOne('/api/v1/painel').flush(resposta);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('dono vê os números da empresa em reais, o gráfico de 30 dias e a reposição', async () => {
    const html = await abrir('dono', dados());
    const numeros = texto(html.querySelector('section[aria-label="Números principais"]'));
    expect(numeros).toContain('R$ 51,00');
    expect(numeros).toContain('R$ 1.234,50');
    expect(numeros).toContain('+23.5% vs. mesmo período do mês anterior');
    expect(html.querySelectorAll('app-grafico-barras [title]').length).toBe(30);
    expect(texto(html.querySelector('app-grafico-barras table'))).toContain('30/11: R$ 51,00 em 2 vendas');
    const reposicao = texto(html.querySelector('section[aria-labelledby="titulo-reposicao"]'));
    expect(reposicao).toContain('1 comprar agora');
    expect(reposicao).toContain('Gasto estimado para reposição: R$ 40,00');
    expect(texto(html.querySelector('section[aria-labelledby="titulo-estoque"]'))).toContain('0 / mín. 5');
  });

  it('funcionário vê só as próprias vendas, sem os blocos da empresa', async () => {
    const html = await abrir('funcionario', dados({ empresa: null }));
    expect(html.querySelector('section[aria-labelledby="titulo-reposicao"]')).toBeNull();
    expect(html.querySelector('app-grafico-barras')).toBeNull();
    expect(html.textContent).not.toContain('Repor estoque');
    const ultimas = texto(html.querySelector('section[aria-labelledby="titulo-ultimas"]'));
    expect(ultimas).toContain('#7 · Maria S.');
    expect(ultimas).toContain('#6 · Sem cliente');
    expect(ultimas).toContain('cancelada');
  });

  it('sem base de comparação e sem vendas no período, mostra textos claros', async () => {
    const html = await abrir('dono', dados({
      empresa: empresa({ variacao_pct: null, vendas_por_dia: empresa().vendas_por_dia.map((d) => ({ ...d, total: 0, quantidade: 0 })) }),
    }));
    expect(html.textContent).toContain('Sem vendas no mesmo período do mês anterior');
    expect(html.textContent).toContain('Nenhuma venda nos últimos 30 dias');
  });

  it('mostra o erro e tenta de novo', async () => {
    TestBed.inject(Sessao).usuario.set(usuarioDeTeste());
    const fixture = TestBed.createComponent(Painel);
    TestBed.tick();
    http.expectOne('/api/v1/painel').flush({}, { status: 500, statusText: 'x' });
    await fixture.whenStable();
    const html = fixture.nativeElement as HTMLElement;
    expect(texto(html.querySelector('[role="alert"]'))).toContain('O servidor teve um problema');

    html.querySelector<HTMLButtonElement>('[role="alert"] button')!.click();
    TestBed.tick();
    http.expectOne('/api/v1/painel').flush(dados());
    await fixture.whenStable();
    expect(html.querySelector('[role="alert"]')).toBeNull();
  });
});
