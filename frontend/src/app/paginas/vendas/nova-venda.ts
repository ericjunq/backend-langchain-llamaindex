import { CurrencyPipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ArrowLeft, Minus, Plus, Search, Trash2, UserRound, X } from 'lucide';
import { Avisos } from '../../compartilhado/avisos';
import { Icone } from '../../compartilhado/icone';
import { API } from '../../core/api';
import { mensagemDeErro } from '../../core/erros';
import type { Cliente } from '../clientes/clientes.api';
import type { Produto } from '../produtos/produtos.api';
import { FORMAS_PAGAMENTO, FormaPagamento, Venda } from './vendas.modelo';

interface LinhaCarrinho {
  produto: Produto;
  quantidade: number;
}

const ESPERA_MS = 300;

/** Registro de venda. O servidor recalcula preços e totais e trava o estoque: a tela só ajuda a montar. */
@Component({
  selector: 'app-nova-venda',
  imports: [CurrencyPipe, FormsModule, RouterLink, Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/vendas" class="link inline-flex items-center gap-1 text-sm"><app-icone [icone]="i.voltar" [tamanho]="16" /> Vendas</a>
    <h1 class="mt-2 text-2xl font-semibold tracking-tight">Nova venda</h1>

    <div class="mt-6 grid gap-6 lg:grid-cols-5">
      <div class="space-y-6 lg:col-span-3">
        <!-- Produtos -->
        <section class="cartao p-5" aria-labelledby="t-produtos">
          <h2 id="t-produtos" class="font-semibold">Produtos</h2>
          <div class="relative mt-3">
            <label for="busca-produto" class="sr-only">Buscar produto</label>
            <app-icone [icone]="i.busca" [tamanho]="16" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-texto-suave" />
            <input id="busca-produto" type="search" class="campo pl-9" placeholder="Buscar produto pelo nome" autocomplete="off"
                   [ngModel]="termoProduto()" (ngModelChange)="digitarProduto($event)" />
          </div>
          @if (produtoBuscado()) {
            <ul class="mt-2 divide-y divide-borda rounded-lg border border-borda text-sm" aria-label="Produtos encontrados">
              @for (p of produtosEncontrados.value() ?? []; track p.id) {
                <li class="flex items-center justify-between gap-3 px-3 py-2">
                  <div class="min-w-0">
                    <p class="truncate">{{ p.nome }}</p>
                    <p class="text-xs text-texto-suave">{{ p.preco_venda | currency: 'BRL' }} · {{ p.quantidade }} em estoque</p>
                  </div>
                  <button type="button" class="botao-secundario px-3 py-1.5" [disabled]="p.quantidade <= quantidadeNoCarrinho(p.id)"
                          [attr.aria-label]="'Adicionar ' + p.nome" (click)="adicionar(p)">
                    <app-icone [icone]="i.mais" [tamanho]="14" /> Adicionar
                  </button>
                </li>
              } @empty {
                <li class="px-3 py-2 text-texto-suave">{{ produtosEncontrados.isLoading() ? 'Buscando…' : 'Nenhum produto encontrado.' }}</li>
              }
            </ul>
          }

          @if (carrinho().length) {
            <ul class="mt-4 divide-y divide-borda text-sm" aria-label="Itens da venda">
              @for (linha of carrinho(); track linha.produto.id) {
                <li class="flex flex-wrap items-center gap-3 py-3">
                  <div class="min-w-0 flex-1">
                    <p class="truncate font-medium">{{ linha.produto.nome }}</p>
                    <p class="text-xs text-texto-suave">{{ linha.produto.preco_venda | currency: 'BRL' }} cada</p>
                  </div>
                  <div class="flex items-center gap-1">
                    <button type="button" class="rounded-md border border-borda p-1.5 hover:bg-fundo" [attr.aria-label]="'Diminuir ' + linha.produto.nome"
                            (click)="mudarQuantidade(linha.produto.id, linha.quantidade - 1)"><app-icone [icone]="i.menos" [tamanho]="14" /></button>
                    <label class="sr-only" [for]="'qtd-' + linha.produto.id">Quantidade de {{ linha.produto.nome }}</label>
                    <input [id]="'qtd-' + linha.produto.id" type="number" min="1" [max]="linha.produto.quantidade" class="campo w-16 text-center"
                           [ngModel]="linha.quantidade" (ngModelChange)="mudarQuantidade(linha.produto.id, +$event)" />
                    <button type="button" class="rounded-md border border-borda p-1.5 hover:bg-fundo disabled:opacity-40" [attr.aria-label]="'Aumentar ' + linha.produto.nome"
                            [disabled]="linha.quantidade >= linha.produto.quantidade"
                            (click)="mudarQuantidade(linha.produto.id, linha.quantidade + 1)"><app-icone [icone]="i.mais" [tamanho]="14" /></button>
                  </div>
                  <p class="w-24 text-right font-medium">{{ subtotal(linha) | currency: 'BRL' }}</p>
                  <button type="button" class="rounded-md p-1.5 text-texto-suave hover:bg-perigo/10 hover:text-perigo"
                          [attr.aria-label]="'Remover ' + linha.produto.nome" (click)="remover(linha.produto.id)"><app-icone [icone]="i.remover" [tamanho]="16" /></button>
                </li>
              }
            </ul>
          } @else {
            <p class="mt-4 text-sm text-texto-suave">Busque e adicione os produtos vendidos.</p>
          }
        </section>

        <!-- Cliente (opcional) -->
        <section class="cartao p-5" aria-labelledby="t-cliente">
          <h2 id="t-cliente" class="font-semibold">Cliente <span class="text-sm font-normal text-texto-suave">(opcional)</span></h2>
          @if (cliente(); as c) {
            <div class="mt-3 flex items-center justify-between rounded-lg border border-borda px-3 py-2 text-sm">
              <span class="flex items-center gap-2"><app-icone [icone]="i.cliente" [tamanho]="16" /> {{ c.nome }}</span>
              <button type="button" class="rounded-md p-1 text-texto-suave hover:bg-fundo" aria-label="Remover cliente" (click)="cliente.set(null)">
                <app-icone [icone]="i.fechar" [tamanho]="16" />
              </button>
            </div>
          } @else {
            <label for="busca-cliente" class="sr-only">Buscar cliente pelo nome</label>
            <input id="busca-cliente" type="search" class="campo mt-3" placeholder="Buscar cliente pelo nome" autocomplete="off"
                   [ngModel]="termoCliente()" (ngModelChange)="digitarCliente($event)" />
            @if (clienteBuscado()) {
              <ul class="mt-2 divide-y divide-borda rounded-lg border border-borda text-sm" aria-label="Clientes encontrados">
                @for (c of clientesEncontrados.value() ?? []; track c.id) {
                  <li><button type="button" class="w-full px-3 py-2 text-left hover:bg-fundo" (click)="escolherCliente(c)">{{ c.nome }}</button></li>
                } @empty {
                  <li class="px-3 py-2 text-texto-suave">{{ clientesEncontrados.isLoading() ? 'Buscando…' : 'Nenhum cliente encontrado.' }}</li>
                }
              </ul>
            }
          }
        </section>
      </div>

      <!-- Resumo -->
      <section class="cartao h-fit space-y-4 p-5 lg:col-span-2" aria-labelledby="t-resumo">
        <h2 id="t-resumo" class="font-semibold">Resumo</h2>
        <div>
          <label for="pagamento" class="rotulo">Forma de pagamento</label>
          <select id="pagamento" class="campo" [ngModel]="forma()" (ngModelChange)="forma.set($event)">
            @for (f of formas; track f.valor) {
              <option [value]="f.valor">{{ f.rotulo }}</option>
            }
          </select>
        </div>
        <div>
          <label for="desconto" class="rotulo">Desconto (R$)</label>
          <input id="desconto" type="number" min="0" step="0.01" class="campo" [ngModel]="desconto()" (ngModelChange)="desconto.set(+$event || 0)"
                 [attr.aria-invalid]="descontoInvalido()" />
          @if (descontoInvalido()) { <p class="erro-campo">O desconto não pode passar do total.</p> }
        </div>
        <div>
          <label for="descricao" class="rotulo">Observação</label>
          <input id="descricao" class="campo" maxlength="255" [ngModel]="descricao()" (ngModelChange)="descricao.set($event)" />
        </div>
        <dl class="grid grid-cols-2 gap-y-1 border-t border-borda pt-4 text-sm">
          <dt class="text-texto-suave">Subtotal</dt><dd class="text-right">{{ total() | currency: 'BRL' }}</dd>
          <dt class="text-texto-suave">Desconto</dt><dd class="text-right">− {{ desconto() | currency: 'BRL' }}</dd>
          <dt class="text-base font-semibold">Total</dt><dd class="text-right text-base font-semibold">{{ totalFinal() | currency: 'BRL' }}</dd>
        </dl>
        @if (erro()) {
          <p class="alerta-erro" role="alert">{{ erro() }}</p>
        }
        <button type="button" class="botao-primario w-full" [disabled]="!podeRegistrar()" (click)="registrar()">
          {{ salvando() ? 'Registrando…' : 'Registrar venda' }}
        </button>
      </section>
    </div>
  `,
})
export class NovaVenda {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly avisos = inject(Avisos);

  protected readonly formas = FORMAS_PAGAMENTO;
  protected readonly i = { voltar: ArrowLeft, busca: Search, mais: Plus, menos: Minus, remover: Trash2, cliente: UserRound, fechar: X };

  // Busca de produtos (espera parar de digitar).
  protected readonly termoProduto = signal('');
  protected readonly produtoBuscado = signal('');
  protected readonly produtosEncontrados = httpResource<Produto[]>(() =>
    this.produtoBuscado() ? { url: `${API}/produtos`, params: { nome: this.produtoBuscado(), limite: 8 } } : undefined);

  // Busca de clientes: POST com o nome no corpo (dado pessoal fora da URL).
  protected readonly termoCliente = signal('');
  protected readonly clienteBuscado = signal('');
  protected readonly clientesEncontrados = httpResource<Cliente[]>(() =>
    this.clienteBuscado()
      ? { url: `${API}/clientes/busca`, method: 'POST', params: { limite: 6 }, body: { nome: this.clienteBuscado() } }
      : undefined);
  protected readonly cliente = signal<Cliente | null>(null);

  protected readonly carrinho = signal<LinhaCarrinho[]>([]);
  protected readonly forma = signal<FormaPagamento>('pix');
  protected readonly desconto = signal(0);
  protected readonly descricao = signal('Venda');
  protected readonly salvando = signal(false);
  protected readonly erro = signal<string | null>(null);

  protected readonly total = computed(() => this.carrinho().reduce((soma, l) => soma + this.subtotal(l), 0));
  protected readonly totalFinal = computed(() => Math.max(0, this.total() - this.desconto()));
  protected readonly descontoInvalido = computed(() => this.desconto() < 0 || this.desconto() > this.total());
  protected readonly podeRegistrar = computed(() => this.carrinho().length > 0 && !this.descontoInvalido() && !this.salvando());

  private esperaProduto: ReturnType<typeof setTimeout> | undefined;
  private esperaCliente: ReturnType<typeof setTimeout> | undefined;

  protected digitarProduto(texto: string): void {
    this.termoProduto.set(texto);
    clearTimeout(this.esperaProduto);
    this.esperaProduto = setTimeout(() => this.produtoBuscado.set(texto.trim()), ESPERA_MS);
  }

  protected digitarCliente(texto: string): void {
    this.termoCliente.set(texto);
    clearTimeout(this.esperaCliente);
    this.esperaCliente = setTimeout(() => this.clienteBuscado.set(texto.trim().length >= 2 ? texto.trim() : ''), ESPERA_MS);
  }

  protected subtotal(linha: LinhaCarrinho): number {
    return Number(linha.produto.preco_venda) * linha.quantidade;
  }

  protected quantidadeNoCarrinho(produtoId: number): number {
    return this.carrinho().find((l) => l.produto.id === produtoId)?.quantidade ?? 0;
  }

  protected adicionar(produto: Produto): void {
    const atual = this.quantidadeNoCarrinho(produto.id);
    if (atual >= produto.quantidade) return;
    if (atual) {
      this.mudarQuantidade(produto.id, atual + 1);
    } else {
      this.carrinho.update((linhas) => [...linhas, { produto, quantidade: 1 }]);
    }
  }

  /** Entre 1 e o estoque disponível. */
  protected mudarQuantidade(produtoId: number, quantidade: number): void {
    this.carrinho.update((linhas) => linhas.map((l) => (l.produto.id === produtoId
      ? { ...l, quantidade: Math.min(Math.max(1, Math.floor(quantidade) || 1), l.produto.quantidade) }
      : l)));
  }

  protected remover(produtoId: number): void {
    this.carrinho.update((linhas) => linhas.filter((l) => l.produto.id !== produtoId));
  }

  protected escolherCliente(c: Cliente): void {
    this.cliente.set(c);
    this.termoCliente.set('');
    this.clienteBuscado.set('');
  }

  protected async registrar(): Promise<void> {
    if (!this.podeRegistrar()) return;
    this.salvando.set(true);
    this.erro.set(null);
    try {
      const venda = await firstValueFrom(this.http.post<Venda>(`${API}/vendas`, {
        descricao: this.descricao().trim() || 'Venda',
        cliente_id: this.cliente()?.id ?? null,
        forma_pagamento: this.forma(),
        desconto: this.desconto(),
        itens: this.carrinho().map((l) => ({ produto_id: l.produto.id, quantidade: l.quantidade })),
      }));
      const total = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(venda.valor_final));
      this.avisos.mostrar(`Venda #${venda.id} registrada: ${total}.`);
      await this.router.navigateByUrl('/vendas');
    } catch (e) {
      // Ex.: outro vendedor levou o último item enquanto esta venda era montada (409 da API).
      this.erro.set(mensagemDeErro(e, 'Não foi possível registrar a venda.'));
    } finally {
      this.salvando.set(false);
    }
  }
}
