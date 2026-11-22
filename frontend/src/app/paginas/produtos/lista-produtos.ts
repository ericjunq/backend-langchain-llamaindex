import { CurrencyPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { PackagePlus, Pencil, Plus, Search, Trash2 } from 'lucide';
import { Avisos } from '../../compartilhado/avisos';
import { Dialogo } from '../../compartilhado/dialogo';
import { Icone } from '../../compartilhado/icone';
import { Paginacao, TAMANHO_PAGINA, paramsDaPagina } from '../../compartilhado/paginacao';
import { API } from '../../core/api';
import { mensagemDeErro } from '../../core/erros';
import { Sessao } from '../../core/sessao';
import { Produto, ProdutosApi, margem, markup } from './produtos.api';

@Component({
  selector: 'app-lista-produtos',
  imports: [CurrencyPipe, FormsModule, RouterLink, Icone, Dialogo, Paginacao],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-wrap items-center justify-between gap-4">
      <h1 class="text-2xl font-semibold tracking-tight">Produtos</h1>
      @if (sessao.gestor()) {
        <a routerLink="/produtos/novo" class="botao-primario"><app-icone [icone]="icones.novo" [tamanho]="16" /> Novo produto</a>
      }
    </div>

    <!-- Filtros (vão na URL: produto não é dado pessoal; voltar/compartilhar funcionam). -->
    <div class="mt-6 flex flex-wrap items-end gap-3">
      <div class="relative min-w-60 flex-1">
        <label for="busca" class="sr-only">Buscar por nome</label>
        <app-icone [icone]="icones.busca" [tamanho]="16" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-texto-suave" />
        <input id="busca" type="search" class="campo pl-9" placeholder="Buscar por nome"
               [ngModel]="busca()" (ngModelChange)="buscar($event)" />
      </div>
      <div class="w-44">
        <label for="codigo" class="sr-only">Código</label>
        <input id="codigo" class="campo font-mono uppercase" placeholder="PROD-…" [ngModel]="codigo() ?? ''"
               (change)="filtrar({ codigo: $any($event.target).value || null })" />
      </div>
      <label class="flex items-center gap-2 py-2 text-sm">
        <input type="checkbox" class="size-4 accent-marca-600" [checked]="abaixo() === '1'"
               (change)="filtrar({ abaixo: $any($event.target).checked ? '1' : null })" />
        Só abaixo do mínimo
      </label>
    </div>

    @if (produtos.error()) {
      <div class="alerta-erro mt-6 flex items-center justify-between gap-3" role="alert">
        <span>{{ erro() }}</span>
        <button type="button" class="botao-secundario" (click)="produtos.reload()">Tentar novamente</button>
      </div>
    } @else {
      <div class="cartao mt-4 overflow-hidden" [attr.aria-busy]="produtos.isLoading()">
        @if (itens().length) {
          <table class="w-full text-left text-sm">
            <thead class="hidden border-b border-borda bg-fundo text-xs text-texto-suave uppercase md:table-header-group">
              <tr>
                <th scope="col" class="px-4 py-3 font-medium">Produto</th>
                <th scope="col" class="px-4 py-3 font-medium">Estoque</th>
                <th scope="col" class="px-4 py-3 text-right font-medium">Preço de venda</th>
                @if (sessao.gestor()) {
                  <th scope="col" class="px-4 py-3 text-right font-medium">Custo</th>
                  <th scope="col" class="px-4 py-3 text-right font-medium"><abbr title="Margem: lucro ÷ preço de venda">Margem</abbr></th>
                  <th scope="col" class="px-4 py-3 text-right font-medium"><abbr title="Markup: lucro ÷ custo">Markup</abbr></th>
                  <th scope="col" class="px-4 py-3"><span class="sr-only">Ações</span></th>
                }
              </tr>
            </thead>
            <tbody class="divide-y divide-borda">
              @for (p of itens(); track p.id) {
                <tr class="grid grid-cols-2 gap-x-4 gap-y-1 px-4 py-3 md:table-row md:p-0">
                  <td class="col-span-2 md:px-4 md:py-3">
                    <p class="font-medium">{{ p.nome }}</p>
                    <p class="font-mono text-xs text-texto-suave">{{ p.codigo_produto }}</p>
                  </td>
                  <td class="md:px-4 md:py-3">
                    <span class="rounded-full px-2 py-0.5 text-xs font-medium"
                          [class]="p.quantidade <= p.estoque_min ? 'bg-perigo/10 text-perigo' : 'bg-fundo text-texto'">
                      {{ p.quantidade }} un.
                    </span>
                    <span class="ml-1 text-xs text-texto-suave">mín. {{ p.estoque_min }}</span>
                  </td>
                  <td class="text-right md:px-4 md:py-3">{{ p.preco_venda | currency: 'BRL' }}</td>
                  @if (sessao.gestor()) {
                    <td class="hidden text-right text-texto-suave md:table-cell md:px-4 md:py-3">{{ p.preco_compra | currency: 'BRL' }}</td>
                    <td class="hidden text-right md:table-cell md:px-4 md:py-3">{{ pct(margemDe(p)) }}</td>
                    <td class="hidden text-right md:table-cell md:px-4 md:py-3">{{ pct(markupDe(p)) }}</td>
                    <td class="col-span-2 flex justify-end gap-1 md:table-cell md:px-4 md:py-3 md:text-right">
                      <button type="button" class="rounded-md p-2 text-texto-suave hover:bg-fundo hover:text-texto"
                              [attr.aria-label]="'Repor estoque de ' + p.nome" title="Repor estoque" (click)="abrirReposicao(p)">
                        <app-icone [icone]="icones.repor" [tamanho]="16" />
                      </button>
                      <a [routerLink]="['/produtos', p.id]" class="inline-block rounded-md p-2 text-texto-suave hover:bg-fundo hover:text-texto"
                         [attr.aria-label]="'Editar ' + p.nome" title="Editar">
                        <app-icone [icone]="icones.editar" [tamanho]="16" />
                      </a>
                      <button type="button" class="rounded-md p-2 text-texto-suave hover:bg-perigo/10 hover:text-perigo"
                              [attr.aria-label]="'Excluir ' + p.nome" title="Excluir" (click)="paraExcluir.set(p)">
                        <app-icone [icone]="icones.excluir" [tamanho]="16" />
                      </button>
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        } @else if (!produtos.isLoading()) {
          <p class="px-4 py-12 text-center text-sm text-texto-suave">
            {{ filtrando() ? 'Nenhum produto encontrado com esses filtros.' : 'Nenhum produto cadastrado ainda.' }}
          </p>
        } @else {
          <p class="px-4 py-12 text-center text-sm text-texto-suave">Carregando…</p>
        }
      </div>
      <div class="mt-4">
        <app-paginacao [pagina]="paginaAtual()" [temProxima]="temProxima()" (mudar)="filtrar({ pagina: $event > 1 ? $event : null })" />
      </div>
    }

    <app-dialogo [aberto]="!!paraRepor()" [titulo]="'Repor estoque: ' + (paraRepor()?.nome ?? '')" (fechar)="paraRepor.set(null)">
      <form (ngSubmit)="confirmarReposicao()">
        <label for="qtd-repor" class="rotulo">Quantidade que chegou</label>
        <input id="qtd-repor" name="quantidade" type="number" min="1" step="1" class="campo" required
               [ngModel]="quantidadeRepor()" (ngModelChange)="quantidadeRepor.set($event)" />
        <p class="mt-2 text-xs text-texto-suave">
          Estoque atual: {{ paraRepor()?.quantidade }} → {{ (paraRepor()?.quantidade ?? 0) + (+quantidadeRepor() || 0) }}
        </p>
        <div class="mt-6 flex justify-end gap-2">
          <button type="button" class="botao-secundario" (click)="paraRepor.set(null)">Cancelar</button>
          <button type="submit" class="botao-primario" [disabled]="salvando() || !(+quantidadeRepor() > 0)">Repor</button>
        </div>
      </form>
    </app-dialogo>

    <app-dialogo [aberto]="!!paraExcluir()" titulo="Excluir produto?" (fechar)="paraExcluir.set(null)">
      <p class="text-sm text-texto-suave">
        <strong class="text-texto">{{ paraExcluir()?.nome }}</strong> sai da lista. Se ele já tiver vendas, é
        <strong class="text-texto">desativado</strong> em vez de apagado, para manter o histórico e os relatórios.
      </p>
      <div class="mt-6 flex justify-end gap-2">
        <button type="button" class="botao-secundario" (click)="paraExcluir.set(null)">Cancelar</button>
        <button type="button" class="botao bg-perigo text-white hover:bg-perigo/90" [disabled]="salvando()" (click)="confirmarExclusao()">Excluir</button>
      </div>
    </app-dialogo>
  `,
})
export class ListaProdutos {
  // Query params da URL (withComponentInputBinding).
  readonly nome = input<string>();
  readonly codigo = input<string>();
  readonly abaixo = input<string>();
  readonly pagina = input<string>();

  protected readonly sessao = inject(Sessao);
  private readonly router = inject(Router);
  private readonly api = inject(ProdutosApi);
  private readonly avisos = inject(Avisos);

  protected readonly paginaAtual = computed(() => Math.max(1, Number(this.pagina()) || 1));
  protected readonly filtrando = computed(() => !!(this.nome() || this.codigo() || this.abaixo()));

  protected readonly produtos = httpResource<Produto[]>(() => ({
    url: `${API}/produtos`,
    params: {
      ...paramsDaPagina(this.paginaAtual()),
      ...(this.nome() ? { nome: this.nome()! } : {}),
      ...(this.codigo() ? { codigo_produto: this.codigo()! } : {}),
      ...(this.abaixo() === '1' ? { abaixo_estoque_min: true } : {}),
    },
  }));
  protected readonly itens = computed(() => (this.produtos.value() ?? []).slice(0, TAMANHO_PAGINA));
  protected readonly temProxima = computed(() => (this.produtos.value()?.length ?? 0) > TAMANHO_PAGINA);
  protected readonly erro = computed(() => mensagemDeErro(this.produtos.error(), 'Não foi possível carregar os produtos.'));

  /** Texto da busca: segue a URL, mas pode ser digitado antes de virar filtro (debounce). */
  protected readonly busca = linkedSignal(() => this.nome() ?? '');
  private espera: ReturnType<typeof setTimeout> | undefined;

  protected readonly paraRepor = signal<Produto | null>(null);
  protected readonly quantidadeRepor = signal<number | string>(1);
  protected readonly paraExcluir = signal<Produto | null>(null);
  protected readonly salvando = signal(false);

  protected readonly icones = { novo: Plus, busca: Search, repor: PackagePlus, editar: Pencil, excluir: Trash2 };

  protected margemDe(p: Produto): number | null {
    return margem(p);
  }

  protected markupDe(p: Produto): number | null {
    return markup(p);
  }

  protected pct(valor: number | null): string {
    return valor === null ? '—' : `${valor.toLocaleString('pt-BR')}%`;
  }

  /** Espera 300 ms sem digitar antes de buscar (não dispara uma consulta por tecla). */
  protected buscar(texto: string): void {
    this.busca.set(texto);
    clearTimeout(this.espera);
    this.espera = setTimeout(() => this.filtrar({ nome: texto.trim() || null }), 300);
  }

  protected filtrar(params: Record<string, string | number | null>): void {
    const reiniciaPagina = !('pagina' in params);
    void this.router.navigate([], {
      queryParams: { ...params, ...(reiniciaPagina ? { pagina: null } : {}) },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected abrirReposicao(p: Produto): void {
    this.quantidadeRepor.set(1);
    this.paraRepor.set(p);
  }

  protected async confirmarReposicao(): Promise<void> {
    const produto = this.paraRepor();
    const quantidade = Number(this.quantidadeRepor());
    if (!produto || !(quantidade > 0)) return;
    await this.executar(async () => {
      const atualizado = await firstValueFrom(this.api.repor(produto.id, quantidade));
      this.avisos.mostrar(`Estoque de ${atualizado.nome}: ${atualizado.quantidade} un.`);
      this.paraRepor.set(null);
    });
  }

  protected async confirmarExclusao(): Promise<void> {
    const produto = this.paraExcluir();
    if (!produto) return;
    await this.executar(async () => {
      const { message } = await firstValueFrom(this.api.excluir(produto.id));
      this.avisos.mostrar(message);
      this.paraExcluir.set(null);
    });
  }

  private async executar(acao: () => Promise<void>): Promise<void> {
    this.salvando.set(true);
    try {
      await acao();
      this.produtos.reload();
    } catch (e) {
      this.avisos.mostrar(mensagemDeErro(e), 'erro');
    } finally {
      this.salvando.set(false);
    }
  }
}
