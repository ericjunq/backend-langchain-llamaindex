import { CurrencyPipe, DecimalPipe, PercentPipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DOCUMENT, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Download } from 'lucide';
import { Avisos } from '../../compartilhado/avisos';
import { baixarArquivo } from '../../compartilhado/download';
import { Icone } from '../../compartilhado/icone';
import { ItemRanking, Ranking } from '../../compartilhado/ranking';
import { API } from '../../core/api';
import { mensagemDeErro } from '../../core/erros';
import { Sessao } from '../../core/sessao';

type Aba = 'vendas' | 'produtos';
type Linha = Record<string, string | number | null>;

interface RelatorioVendas {
  resumo: { total_vendas: number; total_vendas_canceladas: number; taxa_cancelamento: number; total_clientes: number; ticket_medio: number; faturamento_total: number };
  [ranking: string]: unknown;
}

interface RelatorioProdutos {
  resumo: {
    total_produtos: number; abaixo_estoque_min: number; sem_estoque: number; valor_estoque_custo: number; valor_estoque_venda: number;
    unidades_vendidas: number; faturamento_bruto: number; descontos: number; faturamento: number; custo_vendido: number;
    lucro_bruto: number; margem_pct: number | null; markup_pct: number | null; produtos_sem_venda: number;
  };
  reposicao: { produto: string; codigo: string; estoque: number; estoque_min: number; media_diaria: number; dias_estoque: number | null }[];
  [lista: string]: unknown;
}

const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** Monta um ranking a partir de uma lista da API. */
function ranking(lista: unknown, rotulo: string, valor: string, formato: (v: number) => string): ItemRanking[] {
  return ((lista as Linha[]) ?? []).map((l) => ({ rotulo: String(l[rotulo] ?? '—'), valor: Number(l[valor] ?? 0), texto: formato(Number(l[valor] ?? 0)) }));
}

/** "R$ 62,00 · 60,8% / 155%" = lucro bruto · margem / markup. */
function rankingLucro(lista: unknown): ItemRanking[] {
  const pct = (v: unknown) => (v === null || v === undefined ? '—' : `${Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`);
  return ((lista as Linha[]) ?? []).map((l) => ({
    rotulo: String(l['produto']),
    valor: Number(l['lucro_bruto'] ?? 0),
    texto: `${reais.format(Number(l['lucro_bruto'] ?? 0))} · ${pct(l['margem_pct'])} / ${pct(l['markup_pct'])}`,
  }));
}

@Component({
  selector: 'app-relatorios',
  imports: [CurrencyPipe, DecimalPipe, PercentPipe, Icone, Ranking],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-wrap items-center justify-between gap-4">
      <h1 class="text-2xl font-semibold tracking-tight">Relatórios</h1>
      <div class="flex gap-2">
        <label for="periodo" class="sr-only">Período</label>
        <select id="periodo" class="campo w-44" [value]="periodo() ?? ''" (change)="navegar({ periodo: $any($event.target).value || null })">
          <option value="">Todo o período</option>
          <option value="semana">Esta semana</option>
          <option value="mes">Este mês</option>
          <option value="trimestre">Este trimestre</option>
          <option value="semestre">Este semestre</option>
          <option value="ano">Este ano</option>
        </select>
        <button type="button" class="botao-secundario" [disabled]="exportando()" (click)="exportar()">
          <app-icone [icone]="iconeBaixar" [tamanho]="16" /> {{ exportando() ? 'Gerando…' : 'Exportar Excel' }}
        </button>
      </div>
    </div>

    @if (dono()) {
      <div class="mt-6 flex gap-1 border-b border-borda" role="tablist" aria-label="Tipo de relatório">
        @for (a of abas; track a.valor) {
          <button type="button" role="tab" [attr.aria-selected]="abaAtual() === a.valor"
                  class="-mb-px border-b-2 px-4 py-2 text-sm font-medium"
                  [class]="abaAtual() === a.valor ? 'border-marca-600 text-marca-700' : 'border-transparent text-texto-suave hover:text-texto'"
                  (click)="navegar({ aba: a.valor })">{{ a.rotulo }}</button>
        }
      </div>
    }

    @if (relatorio.error()) {
      <div class="alerta-erro mt-6 flex items-center justify-between gap-3" role="alert">
        <span>{{ erro() }}</span>
        <button type="button" class="botao-secundario" (click)="relatorio.reload()">Tentar novamente</button>
      </div>
    } @else if (!relatorio.value()) {
      <p class="mt-6 text-sm text-texto-suave">Carregando…</p>
    } @else if (abaAtual() === 'vendas' && vendas(); as v) {
      <section class="mt-6 grid gap-4 sm:grid-cols-3 xl:grid-cols-6" aria-label="Resumo de vendas">
        <div class="cartao p-4"><p class="text-xs text-texto-suave">Faturamento</p><p class="mt-1 text-lg font-semibold">{{ v.resumo.faturamento_total | currency: 'BRL' }}</p></div>
        <div class="cartao p-4"><p class="text-xs text-texto-suave">Vendas</p><p class="mt-1 text-lg font-semibold">{{ v.resumo.total_vendas }}</p></div>
        <div class="cartao p-4"><p class="text-xs text-texto-suave">Ticket médio</p><p class="mt-1 text-lg font-semibold">{{ v.resumo.ticket_medio | currency: 'BRL' }}</p></div>
        <div class="cartao p-4"><p class="text-xs text-texto-suave">Clientes</p><p class="mt-1 text-lg font-semibold">{{ v.resumo.total_clientes }}</p></div>
        <div class="cartao p-4"><p class="text-xs text-texto-suave">Canceladas</p><p class="mt-1 text-lg font-semibold">{{ v.resumo.total_vendas_canceladas }}</p></div>
        <div class="cartao p-4"><p class="text-xs text-texto-suave">Taxa de cancelamento</p><p class="mt-1 text-lg font-semibold">{{ v.resumo.taxa_cancelamento | percent: '1.0-1' }}</p></div>
      </section>
      <div class="mt-6 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        <div class="cartao p-5"><app-ranking titulo="Produtos mais vendidos" [itens]="rankingsVendas().maisVendidos" /></div>
        <div class="cartao p-5"><app-ranking titulo="Produtos que mais faturaram" [itens]="rankingsVendas().maiorFaturamento" /></div>
        <div class="cartao p-5"><app-ranking titulo="Produtos menos vendidos" [itens]="rankingsVendas().menosVendidos" /></div>
        <div class="cartao p-5"><app-ranking titulo="Vendedores: faturamento" [itens]="rankingsVendas().funcionarios" /></div>
        <div class="cartao p-5"><app-ranking titulo="Clientes: mais compras" [itens]="rankingsVendas().clientesCompras" /></div>
        <div class="cartao p-5"><app-ranking titulo="Clientes: faturamento" [itens]="rankingsVendas().clientesFaturamento" /></div>
      </div>
    } @else if (produtos(); as p) {
      <section class="mt-6 grid gap-4 sm:grid-cols-3 xl:grid-cols-6" aria-label="Resumo de produtos">
        <div class="cartao p-4"><p class="text-xs text-texto-suave">Estoque (custo)</p><p class="mt-1 text-lg font-semibold">{{ p.resumo.valor_estoque_custo | currency: 'BRL' }}</p></div>
        <div class="cartao p-4"><p class="text-xs text-texto-suave">Estoque (venda)</p><p class="mt-1 text-lg font-semibold">{{ p.resumo.valor_estoque_venda | currency: 'BRL' }}</p></div>
        <div class="cartao p-4"><p class="text-xs text-texto-suave">Faturamento</p><p class="mt-1 text-lg font-semibold">{{ p.resumo.faturamento | currency: 'BRL' }}</p>
          @if (p.resumo.descontos > 0) { <p class="text-xs text-texto-suave">após {{ p.resumo.descontos | currency: 'BRL' }} de descontos</p> }</div>
        <div class="cartao p-4"><p class="text-xs text-texto-suave">Lucro bruto</p><p class="mt-1 text-lg font-semibold">{{ p.resumo.lucro_bruto | currency: 'BRL' }}</p>
          <p class="text-xs text-texto-suave">
            <abbr title="Margem: lucro ÷ faturamento">margem</abbr> {{ p.resumo.margem_pct === null ? '—' : (p.resumo.margem_pct | number: '1.0-1') + '%' }} ·
            <abbr title="Markup: lucro ÷ custo">markup</abbr> {{ p.resumo.markup_pct === null ? '—' : (p.resumo.markup_pct | number: '1.0-1') + '%' }}
          </p></div>
        <div class="cartao p-4"><p class="text-xs text-texto-suave">Abaixo do mínimo</p><p class="mt-1 text-lg font-semibold">{{ p.resumo.abaixo_estoque_min }} <span class="text-xs font-normal text-texto-suave">de {{ p.resumo.total_produtos }}</span></p></div>
        <div class="cartao p-4"><p class="text-xs text-texto-suave">Sem venda no período</p><p class="mt-1 text-lg font-semibold">{{ p.resumo.produtos_sem_venda }}</p></div>
      </section>
      <div class="mt-6 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
        <div class="cartao p-5"><app-ranking titulo="Mais vendidos" [itens]="rankingsProdutos().maisVendidos" /></div>
        <div class="cartao p-5"><app-ranking titulo="Maior lucro bruto" [itens]="rankingsProdutos().maiorLucro" /></div>
        <div class="cartao p-5"><app-ranking titulo="Menor lucro bruto" [itens]="rankingsProdutos().menorLucro" /></div>
        <div class="cartao p-5"><app-ranking titulo="Parados (valor em estoque)" [itens]="rankingsProdutos().semVenda" /></div>
      </div>
      <p class="mt-3 text-xs text-texto-suave">Lucro bruto = faturamento (já sem o desconto da venda, repartido entre os itens) − custo de quando cada item foi vendido.
        Nos rankings: lucro · margem (lucro ÷ venda) / markup (lucro ÷ custo). Despesas como aluguel e salários não entram.</p>
    }
  `,
})
export class Relatorios {
  readonly aba = input<string>();
  readonly periodo = input<string>();

  private readonly sessao = inject(Sessao);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  private readonly documento = inject(DOCUMENT);
  private readonly avisos = inject(Avisos);

  protected readonly iconeBaixar = Download;
  protected readonly abas: { valor: Aba; rotulo: string }[] = [{ valor: 'vendas', rotulo: 'Vendas' }, { valor: 'produtos', rotulo: 'Produtos' }];
  /** O relatório de vendas é só do dono (tem nomes de clientes e vendedores); admin vê produtos. */
  protected readonly dono = computed(() => this.sessao.cargo() === 'dono');
  protected readonly abaAtual = computed<Aba>(() => (this.dono() && this.aba() !== 'produtos' ? 'vendas' : 'produtos'));

  protected readonly relatorio = httpResource<RelatorioVendas | RelatorioProdutos>(() => ({
    url: `${API}/relatorios/${this.abaAtual()}`,
    params: this.paramsPeriodo(),
  }));
  protected readonly vendas = computed(() => (this.abaAtual() === 'vendas' ? (this.relatorio.value() as RelatorioVendas | undefined) : undefined));
  protected readonly produtos = computed(() => (this.abaAtual() === 'produtos' ? (this.relatorio.value() as RelatorioProdutos | undefined) : undefined));
  protected readonly erro = computed(() => mensagemDeErro(this.relatorio.error(), 'Não foi possível gerar o relatório.'));
  protected readonly exportando = signal(false);

  protected readonly rankingsVendas = computed(() => {
    const v = this.vendas() as Record<string, unknown> | undefined;
    const un = (n: number) => `${n} un.`;
    const vezes = (n: number) => `${n} ${n === 1 ? 'compra' : 'compras'}`;
    return {
      maisVendidos: ranking(v?.['produtos_mais_vendidos'], 'produto', 'quantidade', un),
      menosVendidos: ranking(v?.['produtos_menos_vendidos'], 'produto', 'quantidade', un),
      maiorFaturamento: ranking(v?.['produtos_maior_faturamento'], 'produto', 'valor_total', reais.format),
      funcionarios: ranking(v?.['funcionarios_maior_faturamento'], 'nome', 'valor_total', reais.format),
      clientesCompras: ranking(v?.['clientes_mais_compras'], 'nome', 'quantidade', vezes),
      clientesFaturamento: ranking(v?.['clientes_maior_faturamento'], 'nome', 'valor_total', reais.format),
    };
  });

  protected readonly rankingsProdutos = computed(() => {
    const p = this.produtos() as Record<string, unknown> | undefined;
    return {
      maisVendidos: ranking(p?.['mais_vendidos'], 'produto', 'vendido', (n) => `${n} un.`),
      maiorLucro: rankingLucro(p?.['maior_lucro']),
      menorLucro: rankingLucro(p?.['menor_lucro']),
      semVenda: ranking(p?.['sem_venda'], 'produto', 'valor_parado', reais.format),
    };
  });

  private paramsPeriodo(): Record<string, string> {
    const periodo = this.periodo();
    return periodo ? { periodo } : {};
  }

  protected navegar(params: Record<string, string | null>): void {
    void this.router.navigate([], { queryParams: params, queryParamsHandling: 'merge', replaceUrl: true });
  }

  protected async exportar(): Promise<void> {
    this.exportando.set(true);
    try {
      const nome = await baixarArquivo(this.http, this.documento, `${API}/relatorios/${this.abaAtual()}/exportar`,
        this.paramsPeriodo(), `relatorio_${this.abaAtual()}.xlsx`);
      this.avisos.mostrar(`Relatório baixado: ${nome}`);
    } catch (e) {
      this.avisos.mostrar(mensagemDeErro(e, 'Não foi possível exportar.'), 'erro');
    } finally {
      this.exportando.set(false);
    }
  }
}
