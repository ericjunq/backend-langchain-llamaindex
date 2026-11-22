import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { GraficoLinha, PontoLinha } from '../../compartilhado/grafico-linha';
import { API } from '../../core/api';
import { mensagemDeErro } from '../../core/erros';
import {
  Horizonte, ROTULO_CONFIANCA, ROTULO_MODELO, ResumoPrevisoes, SeriePrevista, diaMes, variacao,
} from './previsoes.modelo';

const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

interface Cartao {
  chave: string;
  titulo: string;
  dinheiro: boolean;
  serie: SeriePrevista;
}

/** Faturamento, lucro bruto, vendas, ticket médio e clientes novos previstos (ESTIMATIVAS). */
@Component({
  selector: 'app-aba-visao-geral',
  imports: [CurrencyPipe, DecimalPipe, GraficoLinha],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (resumo.error()) {
      <div class="alerta-erro flex items-center justify-between gap-3" role="alert">
        <span>{{ erro() }}</span>
        <button type="button" class="botao-secundario" (click)="resumo.reload()">Tentar novamente</button>
      </div>
    } @else if (resumo.value(); as r) {
      @if (!r.disponivel) {
        <div class="alerta-info">Ainda não há previsões calculadas. Use <strong>Recalcular</strong> para gerar agora
          (o cálculo também roda sozinho toda madrugada).</div>
      } @else {
        <section class="grid gap-4 sm:grid-cols-2 xl:grid-cols-5" aria-label="Previsões da empresa">
          @for (c of cartoes(); track c.chave) {
            <div class="cartao p-4">
              <p class="text-xs text-texto-suave">{{ c.titulo }} <span class="sr-only">(estimativa)</span></p>
              <p class="mt-1 text-lg font-semibold">
                @if (c.dinheiro) { {{ c.serie.valor | currency: 'BRL' }} } @else { {{ c.serie.valor | number: '1.0-1' }} }
              </p>
              @if (c.serie.minimo !== undefined && c.serie.maximo !== undefined) {
                <p class="text-xs text-texto-suave">provável entre
                  @if (c.dinheiro) { {{ c.serie.minimo | currency: 'BRL' }} e {{ c.serie.maximo | currency: 'BRL' }} }
                  @else { {{ c.serie.minimo | number: '1.0-1' }} e {{ c.serie.maximo | number: '1.0-1' }} }
                </p>
              }
              <p class="mt-2 text-xs">
                <span [class]="c.serie.variacao_pct === null ? 'text-texto-suave' : c.serie.variacao_pct >= 0 ? 'text-sucesso' : 'text-perigo'">
                  {{ variacao(c.serie.variacao_pct) }}</span>
                <span class="text-texto-suave"> vs. {{ r.horizonte_dias }} dias anteriores</span>
              </p>
              <p class="mt-1 text-xs text-texto-suave" [class.text-alerta]="c.serie.confianca === 'baixa'">confiança {{ confianca(c.serie) }}</p>
              @if (c.serie.modelo) { <p class="text-xs text-texto-suave">{{ detalheModelo(c.serie) }}</p> }
            </div>
          }
        </section>

        <section class="cartao mt-6 p-5" aria-labelledby="titulo-curva">
          <h2 id="titulo-curva" class="text-sm font-medium">Faturamento e lucro bruto previstos
            <span class="font-normal text-texto-suave">({{ r.horizonte_dias > 90 ? 'por semana' : 'por dia' }})</span></h2>
          <div class="mt-4">
            <app-grafico-linha [pontos]="pontos()" titulo="Faturamento e lucro bruto previstos (estimativa)"
                               legenda1="faturamento previsto" legenda2="lucro bruto previsto" />
          </div>
        </section>

        <ul class="mt-3 space-y-1 text-xs text-texto-suave">
          @for (o of r.observacoes ?? []; track o) { <li>{{ o }}</li> }
          <li>Confiança: alta = bastante histórico e pouco erro nos testes; baixa = use com cautela.</li>
        </ul>
      }
    } @else {
      <p class="text-sm text-texto-suave">Carregando…</p>
    }
  `,
})
export class AbaVisaoGeral {
  readonly horizonte = input.required<Horizonte>();
  /** Muda depois de um recálculo: força buscar de novo. */
  readonly versao = input(0);

  protected readonly resumo = httpResource<ResumoPrevisoes>(() => {
    this.versao(); // dependência: um recálculo concluído busca de novo
    return { url: `${API}/previsoes/resumo`, params: { horizonte: this.horizonte() } };
  });
  protected readonly erro = computed(() => mensagemDeErro(this.resumo.error(), 'Não foi possível carregar as previsões.'));
  protected readonly variacao = variacao;

  protected readonly cartoes = computed<Cartao[]>(() => {
    const s = this.resumo.value()?.series ?? {};
    const lista: (Cartao | null)[] = [
      s.faturamento ? { chave: 'faturamento', titulo: 'Faturamento previsto', dinheiro: true, serie: s.faturamento } : null,
      s.lucro_bruto ? { chave: 'lucro_bruto', titulo: 'Lucro bruto previsto', dinheiro: true, serie: s.lucro_bruto } : null,
      s.vendas ? { chave: 'vendas', titulo: 'Vendas previstas', dinheiro: false, serie: s.vendas } : null,
      s.ticket_medio ? { chave: 'ticket_medio', titulo: 'Ticket médio previsto', dinheiro: true, serie: s.ticket_medio } : null,
      s.clientes_novos ? { chave: 'clientes_novos', titulo: 'Clientes novos previstos', dinheiro: false, serie: s.clientes_novos } : null,
    ];
    return lista.filter((c): c is Cartao => c !== null);
  });

  protected readonly pontos = computed<PontoLinha[]>(() => (this.resumo.value()?.curva ?? []).map((p) => ({
    rotulo: diaMes(p.data),
    valor: p.faturamento,
    minimo: p.faturamento_min,
    maximo: p.faturamento_max,
    valor2: p.lucro_bruto,
    descricao: `${diaMes(p.data)}: faturamento ${reais.format(p.faturamento)} (entre ${reais.format(p.faturamento_min)} e `
      + `${reais.format(p.faturamento_max)}), lucro bruto ${reais.format(p.lucro_bruto)}`,
  })));

  protected confianca(s: SeriePrevista): string {
    return ROTULO_CONFIANCA[s.confianca];
  }

  protected detalheModelo(s: SeriePrevista): string {
    if (!s.modelo) return '';
    const erro = s.erro_pct === null || s.erro_pct === undefined ? 'sem teste' : `erro de ${s.erro_pct.toLocaleString('pt-BR')}% no teste`;
    return `${ROTULO_MODELO[s.modelo] ?? s.modelo} · ${erro}`;
  }
}
