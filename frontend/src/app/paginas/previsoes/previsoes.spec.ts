import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentRef, LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Avisos } from '../../compartilhado/avisos';
import { GraficoLinha } from '../../compartilhado/grafico-linha';
import { provedoresHttp, ticks } from '../../../testes/apoio';
import { Previsoes } from './previsoes';
import { EstadoPrevisoes, ResumoPrevisoes } from './previsoes.modelo';

registerLocaleData(localePt);
const texto = (el: Element | null) => (el?.textContent ?? '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();

const ESTADO_OK: EstadoPrevisoes = {
  gerada_em: '2026-11-21T03:00:00-03:00',
  ultima_execucao: { id: 1, origem: 'agenda', status: 'ok', iniciada_em: '2026-11-21T03:00:00-03:00', concluida_em: '2026-11-21T03:00:05-03:00' },
};
const rodando = (id = 2): EstadoPrevisoes => ({
  ...ESTADO_OK, ultima_execucao: { id, origem: 'manual', status: 'rodando', iniciada_em: '2026-11-21T10:00:00-03:00', concluida_em: null },
});
const concluido = (id = 2): EstadoPrevisoes => ({
  ...ESTADO_OK, ultima_execucao: { id, origem: 'manual', status: 'ok', iniciada_em: '2026-11-21T10:00:00-03:00', concluida_em: '2026-11-21T10:00:04-03:00' },
});

const RESUMO: ResumoPrevisoes = {
  disponivel: true, horizonte: 'mes', horizonte_dias: 30, rotulo: 'próximos 30 dias', gerada_em: '2026-11-21T03:00:00-03:00',
  series: {
    faturamento: { valor: 1530, minimo: 1200, maximo: 1860, periodo_anterior: 1000, variacao_pct: 53, modelo: 'holt_winters', erro_pct: 12.5, confianca: 'media', historico_dias: 90 },
    lucro_bruto: { valor: 930, minimo: 700, maximo: 1100, periodo_anterior: 900, variacao_pct: -3.3, modelo: 'base', erro_pct: null, confianca: 'baixa', historico_dias: 90 },
    vendas: { valor: 60, minimo: 50, maximo: 70, periodo_anterior: 60, variacao_pct: 0, modelo: 'base', erro_pct: 5, confianca: 'media', historico_dias: 90 },
  },
  curva: [
    { data: '2026-11-22', faturamento: 51, faturamento_min: 40, faturamento_max: 62, lucro_bruto: 31 },
    { data: '2026-11-23', faturamento: 51, faturamento_min: 40, faturamento_max: 62, lucro_bruto: 31 },
  ],
  observacoes: ['Valores são estimativas com faixa provável de 80%.'],
};

describe('Previsões', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [...provedoresHttp, provideRouter([]), { provide: LOCALE_ID, useValue: 'pt-BR' }] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  /** Abre a tela já respondendo o estado; devolve a fixture para seguir o roteiro. */
  async function abrir(entradas: Record<string, string> = {}, estado: EstadoPrevisoes = ESTADO_OK) {
    const fixture = TestBed.createComponent(Previsoes);
    const ref: ComponentRef<Previsoes> = fixture.componentRef;
    for (const [k, v] of Object.entries(entradas)) ref.setInput(k, v);
    fixture.componentInstance.intervaloMs = 0;
    TestBed.tick();
    http.expectOne('/api/v1/previsoes/estado').flush(estado);
    return fixture;
  }

  it('visão geral: cartões com valor, faixa, variação, confiança e modelo; gráfico com faixa', async () => {
    const fixture = await abrir();
    const req = http.expectOne((r) => r.url === '/api/v1/previsoes/resumo');
    expect(req.request.params.get('horizonte')).toBe('mes');
    req.flush(RESUMO);
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    expect(texto(el)).toContain('Atualizadas em 21/11/2026 03:00');
    const cartoes = [...el.querySelectorAll('section[aria-label="Previsões da empresa"] .cartao')].map(texto);
    expect(cartoes[0]).toContain('Faturamento previsto');
    expect(cartoes[0]).toContain('R$ 1.530,00');
    expect(cartoes[0]).toContain('provável entre R$ 1.200,00 e R$ 1.860,00');
    expect(cartoes[0]).toContain('+53% vs. 30 dias anteriores');
    expect(cartoes[0]).toContain('confiança média');
    expect(cartoes[0]).toContain('Holt-Winters · erro de 12,5% no teste');
    expect(cartoes[1]).toContain('−3,3%');
    expect(cartoes[1]).toContain('confiança baixa');
    expect(cartoes).toHaveLength(3);

    const grafico = fixture.debugElement.query((d) => d.componentInstance instanceof GraficoLinha);
    expect(grafico).toBeTruthy();
    expect(el.querySelectorAll('app-grafico-linha path')).toHaveLength(3); // faixa + lucro + faturamento
    expect(texto(el.querySelector('app-grafico-linha table'))).toContain('22/11: faturamento R$ 51 (entre R$ 40 e R$ 62), lucro bruto R$ 31');
  });

  it('sem previsões calculadas mostra o aviso para recalcular', async () => {
    const fixture = await abrir({}, { gerada_em: null, ultima_execucao: null });
    http.expectOne((r) => r.url === '/api/v1/previsoes/resumo').flush({ disponivel: false, horizonte: 'mes', horizonte_dias: 30 });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(texto(el)).toContain('Ainda não calculadas.');
    expect(texto(el.querySelector('.alerta-info'))).toContain('Ainda não há previsões calculadas');
  });

  it('aba produtos: horizonte da URL, lucro estimado, margem, markup e paginação', async () => {
    const fixture = await abrir({ aba: 'produtos', horizonte: 'trimestre' });
    const req = http.expectOne((r) => r.url === '/api/v1/previsoes/produtos');
    expect(req.request.params.get('horizonte')).toBe('trimestre');
    expect(req.request.params.get('limite')).toBe('21');
    req.flush({
      disponivel: true, rotulo: 'próximos 3 meses', total_produtos: 1, lucro_bruto_estimado_total: 2790,
      itens: [{ produto_id: 1, produto: 'Café 500g', estoque: 10, unidades: 180, unidades_minimo: 150, unidades_maximo: 210,
        faturamento_estimado: 4590, lucro_bruto_estimado: 2790, margem_pct: 60.8, markup_pct: 155, dias_de_estoque: 5, confianca: 'alta' }],
    });
    await fixture.whenStable();
    const linha = texto((fixture.nativeElement as HTMLElement).querySelector('tbody tr'));
    expect(linha).toContain('Café 500g');
    expect(linha).toContain('180 150–210');
    expect(linha).toContain('R$ 2.790,00');
    expect(linha).toContain('60,8%');
    expect(linha).toContain('155%');
    expect(linha).toContain('5 dias');
    expect(linha).toContain('alta');
  });

  it('aba clientes: base atual, novos previstos e crescimento', async () => {
    const fixture = await abrir({ aba: 'clientes' });
    http.expectOne((r) => r.url === '/api/v1/previsoes/clientes').flush({
      disponivel: true, rotulo: 'próximos 30 dias', base_atual: 20, novos_previstos: 4.3, novos_minimo: 2, novos_maximo: 6,
      novos_periodo_anterior: 4, base_prevista: 24.3, crescimento_pct: 21.5, confianca: 'media',
    });
    await fixture.whenStable();
    const cartoes = [...(fixture.nativeElement as HTMLElement).querySelectorAll('section .cartao')].map(texto);
    expect(cartoes[0]).toBe('Clientes ativos hoje20');
    expect(cartoes[1]).toBe('Novos previstos (próximos 30 dias)4,3provável entre 2 e 6');
    expect(cartoes[2]).toContain('24,3+21,5% de crescimento');
    expect(cartoes[3]).toContain('confiança média');
  });

  it('recalcular: POST, acompanha o estado até concluir e busca as previsões de novo', async () => {
    const avisos = TestBed.inject(Avisos);
    const fixture = await abrir();
    http.expectOne((r) => r.url === '/api/v1/previsoes/resumo').flush(RESUMO);
    await fixture.whenStable();

    const botao = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find((b) => texto(b) === 'Recalcular')!;
    botao.click();
    http.expectOne({ method: 'POST', url: '/api/v1/previsoes/recalcular' }).flush({ execucao_id: 2 }, { status: 202, statusText: 'Accepted' });
    await new Promise((r) => setTimeout(r));
    TestBed.tick();
    http.expectOne('/api/v1/previsoes/estado').flush(rodando());
    await ticks();
    TestBed.tick();
    expect(texto(fixture.nativeElement)).toContain('Calculando as previsões');
    expect(botao.disabled).toBe(true);

    await new Promise((r) => setTimeout(r, 5)); // intervalo (0 ms no teste)
    TestBed.tick();
    http.expectOne('/api/v1/previsoes/estado').flush(concluido());
    await ticks();
    TestBed.tick();
    TestBed.tick();
    http.expectOne((r) => r.url === '/api/v1/previsoes/resumo').flush(RESUMO); // versão nova => busca de novo
    await fixture.whenStable();
    expect(avisos.lista().map((a) => a.texto)).toContain('Previsões atualizadas.');
  });

  it('recalcular cedo demais (429) mostra a explicação da API', async () => {
    const avisos = TestBed.inject(Avisos);
    const fixture = await abrir();
    http.expectOne((r) => r.url === '/api/v1/previsoes/resumo').flush(RESUMO);
    await fixture.whenStable();

    [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find((b) => texto(b) === 'Recalcular')!.click();
    http.expectOne({ method: 'POST', url: '/api/v1/previsoes/recalcular' }).flush(
      { detail: 'As previsões foram calculadas há pouco. Tente de novo em alguns minutos.' }, { status: 429, statusText: 'Too Many Requests' });
    await new Promise((r) => setTimeout(r));
    expect(avisos.lista()[0]).toMatchObject({ tipo: 'erro', texto: 'As previsões foram calculadas há pouco. Tente de novo em alguns minutos.' });
  });

  it('exportar baixa o relatório do horizonte escolhido', async () => {
    const fixture = await abrir({ horizonte: 'ano' });
    http.expectOne((r) => r.url === '/api/v1/previsoes/resumo').flush(RESUMO);
    await fixture.whenStable();
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();

    [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find((b) => texto(b).includes('Exportar'))!.click();
    const req = http.expectOne((r) => r.url === '/api/v1/relatorios/previsoes/exportar');
    expect(req.request.params.get('horizonte')).toBe('ano');
    req.flush(new Blob(['x']), { headers: { 'Content-Disposition': 'attachment; filename="relatorio_previsoes_ano.xlsx"' } });
    await new Promise((r) => setTimeout(r));
    expect(TestBed.inject(Avisos).lista()[0].texto).toBe('Relatório baixado: relatorio_previsoes_ano.xlsx');
  });

  it('aba reposição não pede horizonte nem mostra exportar', async () => {
    const fixture = await abrir({ aba: 'reposicao' });
    http.expectOne((r) => r.url === '/api/v1/previsoes/reposicao').flush({
      resumo: { produtos_analisados: 0, por_necessidade: { comprar_agora: 0, em_breve: 0, ok: 0 }, gasto_estimado_reposicao: 0 }, itens: [],
    });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('#horizonte')).toBeNull();
    expect(texto(el)).toContain('Nenhum produto precisa de compra');
  });
});
