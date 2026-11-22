import { DecimalPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { API } from '../../core/api';
import { mensagemDeErro } from '../../core/erros';
import { ClientesPrevistos, Horizonte, ROTULO_CONFIANCA, percentual } from './previsoes.modelo';

/** Crescimento da base de clientes. Só contagens: nenhum dado pessoal sai da API (LGPD). */
@Component({
  selector: 'app-aba-clientes-previstos',
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (clientes.error()) {
      <div class="alerta-erro flex items-center justify-between gap-3" role="alert">
        <span>{{ erro() }}</span>
        <button type="button" class="botao-secundario" (click)="clientes.reload()">Tentar novamente</button>
      </div>
    } @else if (clientes.value(); as c) {
      @if (!c.disponivel) {
        <div class="alerta-info">Ainda não há previsão de clientes. Use <strong>Recalcular</strong> para gerar agora.</div>
      } @else {
        <section class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Crescimento de clientes previsto">
          <div class="cartao p-4"><p class="text-xs text-texto-suave">Clientes ativos hoje</p>
            <p class="mt-1 text-lg font-semibold">{{ c.base_atual }}</p></div>
          <div class="cartao p-4"><p class="text-xs text-texto-suave">Novos previstos ({{ c.rotulo }})</p>
            <p class="mt-1 text-lg font-semibold">{{ c.novos_previstos | number: '1.0-1' }}</p>
            <p class="text-xs text-texto-suave">provável entre {{ c.novos_minimo | number: '1.0-1' }} e {{ c.novos_maximo | number: '1.0-1' }}</p></div>
          <div class="cartao p-4"><p class="text-xs text-texto-suave">Base prevista</p>
            <p class="mt-1 text-lg font-semibold">{{ c.base_prevista | number: '1.0-1' }}</p>
            <p class="text-xs text-sucesso">{{ c.crescimento_pct === null ? '' : '+' + pct(c.crescimento_pct) + ' de crescimento' }}</p></div>
          <div class="cartao p-4"><p class="text-xs text-texto-suave">Novos no período anterior</p>
            <p class="mt-1 text-lg font-semibold">{{ c.novos_periodo_anterior }}</p>
            <p class="text-xs text-texto-suave" [class.text-alerta]="c.confianca === 'baixa'">confiança {{ confianca() }}</p></div>
        </section>
        <p class="mt-3 text-xs text-texto-suave">Estimativa a partir do ritmo de cadastro de clientes. A previsão usa só contagens, nenhum dado pessoal.</p>
      }
    } @else {
      <p class="text-sm text-texto-suave">Carregando…</p>
    }
  `,
})
export class AbaClientesPrevistos {
  readonly horizonte = input.required<Horizonte>();
  readonly versao = input(0);

  protected readonly clientes = httpResource<ClientesPrevistos>(() => {
    this.versao();
    return { url: `${API}/previsoes/clientes`, params: { horizonte: this.horizonte() } };
  });
  protected readonly erro = computed(() => mensagemDeErro(this.clientes.error(), 'Não foi possível carregar a previsão de clientes.'));
  protected readonly confianca = computed(() => ROTULO_CONFIANCA[this.clientes.value()?.confianca ?? 'baixa']);
  protected readonly pct = percentual;
}
