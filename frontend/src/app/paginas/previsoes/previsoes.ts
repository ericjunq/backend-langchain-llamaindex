import { CurrencyPipe, DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Dialogo } from '../../compartilhado/dialogo';
import { GraficoBarras, PontoGrafico } from '../../compartilhado/grafico-barras';
import { API } from '../../core/api';
import { mensagemDeErro } from '../../core/erros';

type Necessidade = 'comprar_agora' | 'em_breve' | 'ok';
type Confianca = 'baixa' | 'media' | 'alta';

interface ItemReposicao {
  produto_id: number;
  produto: string;
  codigo: string;
  estoque_atual: number;
  estoque_min: number;
  demanda_prevista: number;
  quantidade_sugerida: number;
  custo_estimado: number;
  data_ruptura_estimada: string | null;
  necessidade: Necessidade;
  confianca: Confianca;
}

interface Reposicao {
  resumo: { produtos_analisados: number; por_necessidade: Record<Necessidade, number>; gasto_estimado_reposicao: number };
  itens: ItemReposicao[];
}

interface PrevisaoProduto {
  produto: string;
  estoque_atual: number;
  horizonte_dias: number;
  demanda_prevista: number;
  intervalo_80: { minimo: number; maximo: number };
  media_diaria_prevista: number;
  tendencia_pct: number | null;
  data_ruptura_estimada: string | null;
  dias_ate_ruptura: number | null;
  historico_dias: number;
  confianca: Confianca;
  previsao_diaria: { data: string; quantidade: number }[];
}

const NIVEIS: { chave: Necessidade; rotulo: string; cor: string }[] = [
  { chave: 'comprar_agora', rotulo: 'Comprar agora', cor: 'bg-perigo/10 text-perigo' },
  { chave: 'em_breve', rotulo: 'Em breve', cor: 'bg-alerta/15 text-texto' },
  { chave: 'ok', rotulo: 'Ok', cor: 'bg-sucesso/10 text-sucesso' },
];
const ROTULO_CONFIANCA: Record<Confianca, string> = { baixa: 'baixa', media: 'média', alta: 'alta' };
const diaMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Previsões estatísticas (sem IA generativa). Valores em dinheiro são ESTIMATIVAS (preço de compra atual). */
@Component({
  selector: 'app-previsoes',
  imports: [CurrencyPipe, DatePipe, FormsModule, Dialogo, GraficoBarras],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="text-2xl font-semibold tracking-tight">Previsões</h1>
    <p class="mt-1 text-sm text-texto-suave">O que comprar e quando, com base no ritmo de vendas dos últimos 90 dias.</p>

    <form class="mt-6 flex flex-wrap items-end gap-3" (ngSubmit)="aplicar()">
      <div class="w-40">
        <label for="prazo" class="rotulo">Prazo de entrega (dias)</label>
        <input id="prazo" name="prazo" type="number" min="0" max="90" class="campo" [ngModel]="prazoDigitado()" (ngModelChange)="prazoDigitado.set(+$event)" />
      </div>
      <div class="w-44">
        <label for="cobertura" class="rotulo">Comprar para (dias)</label>
        <input id="cobertura" name="cobertura" type="number" min="1" max="180" class="campo" [ngModel]="coberturaDigitada()" (ngModelChange)="coberturaDigitada.set(+$event)" />
      </div>
      <button type="submit" class="botao-secundario">Recalcular</button>
      <label class="flex items-center gap-2 py-2 text-sm">
        <input type="checkbox" name="todos" class="size-4 accent-marca-600" [ngModel]="mostrarTodos()" (ngModelChange)="mostrarTodos.set($event)" />
        Mostrar também os que não precisam de compra
      </label>
    </form>

    @if (reposicao.error()) {
      <div class="alerta-erro mt-6 flex items-center justify-between gap-3" role="alert">
        <span>{{ erro() }}</span>
        <button type="button" class="botao-secundario" (click)="reposicao.reload()">Tentar novamente</button>
      </div>
    } @else if (reposicao.value(); as r) {
      <section class="mt-6 flex flex-wrap items-center gap-3" aria-label="Resumo da reposição">
        @for (n of niveis; track n.chave) {
          <span class="rounded-full px-3 py-1 text-sm font-medium" [class]="n.cor">{{ r.resumo.por_necessidade[n.chave] }} {{ n.rotulo.toLowerCase() }}</span>
        }
        <span class="text-sm text-texto-suave">Gasto estimado para reposição:
          <strong class="text-texto">{{ r.resumo.gasto_estimado_reposicao | currency: 'BRL' }}</strong> (pelo preço de compra atual)</span>
      </section>

      <div class="cartao mt-4 overflow-x-auto">
        @if (r.itens.length) {
          <table class="w-full min-w-[640px] text-left text-sm">
            <thead class="border-b border-borda bg-fundo text-xs text-texto-suave uppercase">
              <tr>
                <th scope="col" class="px-4 py-3 font-medium">Produto</th>
                <th scope="col" class="px-4 py-3 font-medium">Necessidade</th>
                <th scope="col" class="px-4 py-3 text-right font-medium">Estoque</th>
                <th scope="col" class="px-4 py-3 text-right font-medium">Comprar</th>
                <th scope="col" class="px-4 py-3 font-medium">Acaba em</th>
                <th scope="col" class="px-4 py-3 font-medium">Confiança</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-borda">
              @for (item of r.itens; track item.produto_id) {
                <tr>
                  <td class="px-4 py-3">
                    <button type="button" class="link text-left" (click)="produtoAberto.set(item.produto_id)">{{ item.produto }}</button>
                    <p class="font-mono text-xs text-texto-suave">{{ item.codigo }}</p>
                  </td>
                  <td class="px-4 py-3"><span class="rounded-full px-2 py-0.5 text-xs font-medium" [class]="cor(item.necessidade)">{{ rotulo(item.necessidade) }}</span></td>
                  <td class="px-4 py-3 text-right">{{ item.estoque_atual }} <span class="text-xs text-texto-suave">/ mín. {{ item.estoque_min }}</span></td>
                  <td class="px-4 py-3 text-right font-medium">{{ item.quantidade_sugerida }}
                    <p class="text-xs font-normal text-texto-suave">≈ {{ item.custo_estimado | currency: 'BRL' }}</p></td>
                  <td class="px-4 py-3">{{ item.data_ruptura_estimada ? (item.data_ruptura_estimada | date: 'dd/MM') : 'sem previsão' }}</td>
                  <td class="px-4 py-3" [class.text-alerta]="item.confianca === 'baixa'">{{ confianca(item.confianca) }}</td>
                </tr>
              }
            </tbody>
          </table>
        } @else {
          <p class="px-4 py-12 text-center text-sm text-texto-suave">Nenhum produto precisa de compra com esses prazos.</p>
        }
      </div>
      <p class="mt-3 text-xs text-texto-suave">Confiança baixa = pouco histórico de vendas: use a sugestão com cautela.</p>
    } @else {
      <p class="mt-6 text-sm text-texto-suave">Calculando…</p>
    }

    <app-dialogo [aberto]="produtoAberto() !== null" [titulo]="'Previsão: ' + (previsao.value()?.produto ?? '…')" (fechar)="produtoAberto.set(null)">
      @if (previsao.error()) {
        <p class="alerta-erro" role="alert">{{ erroPrevisao() }}</p>
      } @else if (previsao.value(); as p) {
        <p class="text-sm text-texto-suave">Próximos {{ p.horizonte_dias }} dias · confiança {{ confianca(p.confianca) }} ({{ p.historico_dias }} dias de histórico)</p>
        <dl class="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div><dt class="text-texto-suave">Demanda prevista</dt><dd class="text-lg font-semibold">{{ p.demanda_prevista }} un.</dd>
            <dd class="text-xs text-texto-suave">provável entre {{ p.intervalo_80.minimo }} e {{ p.intervalo_80.maximo }}</dd></div>
          <div><dt class="text-texto-suave">Estoque atual</dt><dd class="text-lg font-semibold">{{ p.estoque_atual }} un.</dd>
            <dd class="text-xs text-texto-suave">{{ p.data_ruptura_estimada ? 'acaba por volta de ' + (p.data_ruptura_estimada | date: 'dd/MM') : 'sem previsão de acabar' }}</dd></div>
          <div><dt class="text-texto-suave">Média por dia</dt><dd>{{ p.media_diaria_prevista }} un.</dd></div>
          <div><dt class="text-texto-suave">Tendência</dt><dd>{{ p.tendencia_pct === null ? '—' : (p.tendencia_pct > 0 ? '+' : '') + p.tendencia_pct + '% nas últimas 4 semanas' }}</dd></div>
        </dl>
        <div class="mt-4">
          <app-grafico-barras [pontos]="pontosPrevisao()" legenda="Unidades previstas por dia" vazio="Sem demanda prevista" />
        </div>
        <div class="mt-6 flex justify-end"><button type="button" class="botao-primario" (click)="produtoAberto.set(null)">Fechar</button></div>
      } @else {
        <p class="text-sm text-texto-suave">Calculando…</p>
      }
    </app-dialogo>
  `,
})
export class Previsoes {
  protected readonly niveis = NIVEIS;
  protected readonly prazoDigitado = signal(7);
  protected readonly coberturaDigitada = signal(30);
  private readonly parametros = signal({ prazo: 7, cobertura: 30 });
  protected readonly mostrarTodos = signal(false);

  protected readonly reposicao = httpResource<Reposicao>(() => ({
    url: `${API}/previsoes/reposicao`,
    params: { prazo_entrega: this.parametros().prazo, dias_cobertura: this.parametros().cobertura, apenas_necessarios: !this.mostrarTodos() },
  }));
  protected readonly erro = computed(() => mensagemDeErro(this.reposicao.error(), 'Não foi possível calcular a reposição.'));

  protected readonly produtoAberto = signal<number | null>(null);
  protected readonly previsao = httpResource<PrevisaoProduto>(() =>
    this.produtoAberto() !== null ? { url: `${API}/previsoes/produtos/${this.produtoAberto()}`, params: { dias: 30 } } : undefined);
  protected readonly erroPrevisao = computed(() => mensagemDeErro(this.previsao.error(), 'Não foi possível calcular a previsão.'));
  protected readonly pontosPrevisao = computed<PontoGrafico[]>(() => (this.previsao.value()?.previsao_diaria ?? []).map((d) => ({
    rotulo: diaMes(d.data), valor: d.quantidade, descricao: `${diaMes(d.data)}: ${d.quantidade} un. previstas`,
  })));

  protected aplicar(): void {
    const prazo = Math.min(90, Math.max(0, Math.floor(this.prazoDigitado()) || 0));
    const cobertura = Math.min(180, Math.max(1, Math.floor(this.coberturaDigitada()) || 1));
    this.prazoDigitado.set(prazo);
    this.coberturaDigitada.set(cobertura);
    this.parametros.set({ prazo, cobertura });
  }

  protected rotulo(n: Necessidade): string {
    return NIVEIS.find((x) => x.chave === n)?.rotulo ?? n;
  }

  protected cor(n: Necessidade): string {
    return NIVEIS.find((x) => x.chave === n)?.cor ?? '';
  }

  protected confianca(c: Confianca): string {
    return ROTULO_CONFIANCA[c];
  }
}
