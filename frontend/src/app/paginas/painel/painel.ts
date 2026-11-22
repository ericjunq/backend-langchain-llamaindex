import { CurrencyPipe, DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ArrowDownRight, ArrowUpRight, PackagePlus, ShoppingCart, TriangleAlert } from 'lucide';
import { GraficoBarras, PontoGrafico } from '../../compartilhado/grafico-barras';
import { Icone } from '../../compartilhado/icone';
import { API } from '../../core/api';
import { mensagemDeErro } from '../../core/erros';
import { Sessao } from '../../core/sessao';
import { DadosPainel, Necessidade } from './painel.modelo';

const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
/** "2026-11-18" → "18/11" (sem passar por Date: evita erro de fuso). */
const diaMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

@Component({
  selector: 'app-painel',
  imports: [CurrencyPipe, DatePipe, RouterLink, Icone, GraficoBarras],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">Olá, {{ sessao.usuario()?.nome }}</h1>
        <p class="mt-1 text-sm text-texto-suave">Resumo das vendas e do estoque</p>
      </div>
      <div class="flex gap-2">
        <a routerLink="/vendas/nova" class="botao-primario"><app-icone [icone]="icones.venda" [tamanho]="16" /> Nova venda</a>
        @if (gestor()) {
          <a routerLink="/produtos" class="botao-secundario"><app-icone [icone]="icones.repor" [tamanho]="16" /> Repor estoque</a>
        }
      </div>
    </div>

    @if (dados.error()) {
      <div class="alerta-erro mt-6 flex flex-wrap items-center justify-between gap-3" role="alert">
        <span>{{ erro() }}</span>
        <button type="button" class="botao-secundario" (click)="dados.reload()">Tentar novamente</button>
      </div>
    } @else if (dados.value(); as d) {
      <!-- Números principais -->
      <section aria-label="Números principais" class="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div class="cartao p-5">
          <p class="text-sm text-texto-suave">Minhas vendas hoje</p>
          <p class="mt-2 text-2xl font-semibold">{{ d.minhas_vendas.hoje.total | currency: 'BRL' }}</p>
          <p class="mt-1 text-xs text-texto-suave">{{ plural(d.minhas_vendas.hoje.quantidade, 'venda', 'vendas') }}</p>
        </div>
        <div class="cartao p-5">
          <p class="text-sm text-texto-suave">Minhas vendas no mês</p>
          <p class="mt-2 text-2xl font-semibold">{{ d.minhas_vendas.mes.total | currency: 'BRL' }}</p>
          <p class="mt-1 text-xs text-texto-suave">{{ plural(d.minhas_vendas.mes.quantidade, 'venda', 'vendas') }}</p>
        </div>
        @if (d.empresa; as e) {
          <div class="cartao p-5">
            <p class="text-sm text-texto-suave">Faturamento da empresa no mês</p>
            <p class="mt-2 text-2xl font-semibold">{{ e.faturamento_mes | currency: 'BRL' }}</p>
            @if (e.variacao_pct !== null) {
              <p class="mt-1 flex items-center gap-1 text-xs"
                 [class.text-sucesso]="e.variacao_pct >= 0" [class.text-perigo]="e.variacao_pct < 0">
                <app-icone [icone]="e.variacao_pct >= 0 ? icones.sobe : icones.desce" [tamanho]="14" />
                {{ e.variacao_pct > 0 ? '+' : '' }}{{ e.variacao_pct }}% vs. mesmo período do mês anterior
              </p>
            } @else {
              <p class="mt-1 text-xs text-texto-suave">Sem vendas no mesmo período do mês anterior</p>
            }
          </div>
          <div class="cartao p-5">
            <p class="text-sm text-texto-suave">Vendas da empresa no mês</p>
            <p class="mt-2 text-2xl font-semibold">{{ e.vendas_mes }}</p>
            <p class="mt-1 text-xs text-texto-suave">vendas concluídas</p>
          </div>
        }
      </section>

      @if (d.empresa; as e) {
        <div class="mt-6 grid gap-6 xl:grid-cols-3">
          <section class="cartao p-5 xl:col-span-2" aria-labelledby="titulo-grafico">
            <h2 id="titulo-grafico" class="font-semibold">Vendas por dia</h2>
            <p class="text-xs text-texto-suave">Últimos 30 dias · valor das vendas concluídas</p>
            <div class="mt-4">
              <app-grafico-barras [pontos]="pontosGrafico()" legenda="Valor vendido por dia nos últimos 30 dias"
                                  vazio="Nenhuma venda nos últimos 30 dias" />
            </div>
          </section>

          <section class="cartao p-5" aria-labelledby="titulo-reposicao">
            <h2 id="titulo-reposicao" class="font-semibold">Reposição</h2>
            <ul class="mt-3 flex flex-wrap gap-2 text-xs font-medium">
              @for (nivel of niveis; track nivel.chave) {
                <li class="rounded-full px-2.5 py-1" [class]="nivel.cor">
                  {{ e.reposicao.por_necessidade[nivel.chave] }} {{ nivel.rotulo }}
                </li>
              }
            </ul>
            @if (e.reposicao.comprar_agora.length) {
              <ul class="mt-4 divide-y divide-borda text-sm">
                @for (item of e.reposicao.comprar_agora; track item.produto_id) {
                  <li class="flex justify-between gap-3 py-2">
                    <span class="truncate">{{ item.produto }}</span>
                    <span class="shrink-0 text-texto-suave">comprar {{ item.comprar }}</span>
                  </li>
                }
              </ul>
              <p class="mt-3 text-xs text-texto-suave">
                Gasto estimado para reposição: <strong class="text-texto">{{ e.reposicao.gasto_estimado_reposicao | currency: 'BRL' }}</strong>
                (pelo preço de compra atual)
              </p>
            } @else {
              <p class="mt-4 text-sm text-texto-suave">Nada precisa ser comprado agora.</p>
            }
            <a routerLink="/previsoes" class="link mt-3 inline-block text-sm">Ver previsões</a>
          </section>
        </div>
      }

      <div class="mt-6 grid gap-6" [class.xl:grid-cols-2]="!!d.empresa">
        @if (d.empresa; as e) {
          <section class="cartao p-5" aria-labelledby="titulo-estoque">
            <h2 id="titulo-estoque" class="flex items-center gap-2 font-semibold">
              @if (e.estoque_abaixo_minimo.total) {
                <app-icone [icone]="icones.alerta" [tamanho]="18" class="text-alerta" />
              }
              Estoque abaixo do mínimo
              <span class="text-sm font-normal text-texto-suave">({{ e.estoque_abaixo_minimo.total }})</span>
            </h2>
            @if (e.estoque_abaixo_minimo.itens.length) {
              <ul class="mt-3 divide-y divide-borda text-sm">
                @for (p of e.estoque_abaixo_minimo.itens; track p.id) {
                  <li class="flex justify-between gap-3 py-2">
                    <span class="truncate">{{ p.produto }}</span>
                    <span class="shrink-0" [class.text-perigo]="p.estoque === 0">{{ p.estoque }} / mín. {{ p.estoque_min }}</span>
                  </li>
                }
              </ul>
            } @else {
              <p class="mt-3 text-sm text-texto-suave">Todos os produtos estão acima do mínimo.</p>
            }
          </section>
        }

        <section class="cartao p-5" aria-labelledby="titulo-ultimas">
          <h2 id="titulo-ultimas" class="font-semibold">Minhas últimas vendas</h2>
          @if (d.minhas_ultimas_vendas.length) {
            <ul class="mt-3 divide-y divide-borda text-sm">
              @for (v of d.minhas_ultimas_vendas; track v.id) {
                <li class="flex items-center justify-between gap-3 py-2">
                  <div class="min-w-0">
                    <p class="truncate">#{{ v.id }} · {{ v.cliente ?? 'Sem cliente' }}</p>
                    <p class="text-xs text-texto-suave">{{ v.data | date: 'dd/MM HH:mm' }}</p>
                  </div>
                  <div class="shrink-0 text-right">
                    <p [class.line-through]="v.status === 'cancelada'">{{ v.valor | currency: 'BRL' }}</p>
                    @if (v.status === 'cancelada') {
                      <p class="text-xs text-perigo">cancelada</p>
                    }
                  </div>
                </li>
              }
            </ul>
          } @else {
            <p class="mt-3 text-sm text-texto-suave">Você ainda não registrou vendas.</p>
          }
        </section>
      </div>
    } @else {
      <!-- Carregando: esqueleto com o mesmo formato da tela (evita "pulo" no layout). -->
      <div class="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true" aria-label="Carregando o painel">
        @for (i of [1, 2, 3, 4]; track i) {
          <div class="cartao h-28 animate-pulse bg-borda/40"></div>
        }
      </div>
    }
  `,
})
export class Painel {
  protected readonly sessao = inject(Sessao);
  protected readonly dados = httpResource<DadosPainel>(() => `${API}/painel`);

  protected readonly gestor = computed(() => ['dono', 'admin'].includes(this.sessao.cargo() ?? ''));
  protected readonly erro = computed(() => mensagemDeErro(this.dados.error(), 'Não foi possível carregar o painel.'));

  protected readonly pontosGrafico = computed<PontoGrafico[]>(() =>
    (this.dados.value()?.empresa?.vendas_por_dia ?? []).map((d) => ({
      rotulo: diaMes(d.data),
      valor: d.total,
      descricao: `${diaMes(d.data)}: ${reais.format(d.total)} em ${this.plural(d.quantidade, 'venda', 'vendas')}`,
    })),
  );

  protected readonly niveis: { chave: Necessidade; rotulo: string; cor: string }[] = [
    { chave: 'comprar_agora', rotulo: 'comprar agora', cor: 'bg-perigo/10 text-perigo' },
    { chave: 'em_breve', rotulo: 'em breve', cor: 'bg-alerta/15 text-texto' },
    { chave: 'ok', rotulo: 'ok', cor: 'bg-sucesso/10 text-sucesso' },
  ];

  protected readonly icones = {
    venda: ShoppingCart, repor: PackagePlus, alerta: TriangleAlert, sobe: ArrowUpRight, desce: ArrowDownRight,
  };

  protected plural(n: number, um: string, varios: string): string {
    return `${n} ${n === 1 ? um : varios}`;
  }
}
