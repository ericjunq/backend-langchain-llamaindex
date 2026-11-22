import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ArrowLeft } from 'lucide';
import { Avisos } from '../../compartilhado/avisos';
import { Icone } from '../../compartilhado/icone';
import { API } from '../../core/api';
import { mensagemDeErro } from '../../core/erros';
import { EdicaoProduto, Produto, ProdutosApi, margem, markup } from './produtos.api';

type Campo = 'nome' | 'descricao' | 'quantidade' | 'preco_compra' | 'preco_venda' | 'estoque_min';

/** /produtos/novo e /produtos/:id (editar). Só dono/admin chegam aqui (guarda da rota). */
@Component({
  selector: 'app-formulario-produto',
  imports: [ReactiveFormsModule, RouterLink, Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/produtos" class="link inline-flex items-center gap-1 text-sm">
      <app-icone [icone]="iconeVoltar" [tamanho]="16" /> Produtos
    </a>
    <h1 class="mt-2 text-2xl font-semibold tracking-tight">{{ edicao() ? 'Editar produto' : 'Novo produto' }}</h1>

    @if (edicao() && produto.error()) {
      <p class="alerta-erro mt-6" role="alert">{{ erroCarregar() }}</p>
    } @else if (edicao() && !produto.value()) {
      <p class="mt-6 text-sm text-texto-suave">Carregando…</p>
    } @else {
      <form [formGroup]="form" (ngSubmit)="salvar()" class="cartao mt-6 max-w-2xl space-y-5 p-6" novalidate>
        @if (erro()) {
          <p class="alerta-erro" role="alert">{{ erro() }}</p>
        }

        @if (edicao()) {
          <div>
            <p class="rotulo">Produto</p>
            <p class="font-medium">{{ produto.value()?.nome }}
              <span class="ml-2 font-mono text-xs text-texto-suave">{{ produto.value()?.codigo_produto }}</span></p>
          </div>
        } @else {
          <div>
            <label for="nome" class="rotulo">Nome</label>
            <input id="nome" formControlName="nome" class="campo" maxlength="30" [attr.aria-invalid]="invalido('nome')" />
            @if (invalido('nome')) { <p class="erro-campo">Informe o nome (até 30 caracteres).</p> }
          </div>
        }

        <div>
          <label for="descricao" class="rotulo">Descrição</label>
          <textarea id="descricao" formControlName="descricao" rows="2" class="campo" maxlength="500"
                    [attr.aria-invalid]="invalido('descricao')"></textarea>
          @if (invalido('descricao')) { <p class="erro-campo">Informe a descrição.</p> }
        </div>

        <div class="grid gap-5 sm:grid-cols-3">
          <div>
            <label for="preco_compra" class="rotulo">Preço de compra (R$)</label>
            <input id="preco_compra" type="number" min="0" step="0.01" formControlName="preco_compra" class="campo"
                   [attr.aria-invalid]="invalido('preco_compra')" />
          </div>
          <div>
            <label for="preco_venda" class="rotulo">Preço de venda (R$)</label>
            <input id="preco_venda" type="number" min="0" step="0.01" formControlName="preco_venda" class="campo"
                   [attr.aria-invalid]="invalido('preco_venda')" />
          </div>
          <div>
            <p class="rotulo">Margem · Markup</p>
            <p class="py-2 text-sm" [class.text-perigo]="(margemAtual() ?? 0) < 0"
               title="Margem = lucro ÷ preço de venda · Markup = lucro ÷ custo">
              {{ margemAtual() ?? '—' }}{{ margemAtual() !== null ? '%' : '' }} · {{ markupAtual() ?? '—' }}{{ markupAtual() !== null ? '%' : '' }}
            </p>
          </div>
        </div>

        <div class="grid gap-5 sm:grid-cols-3">
          @if (!edicao()) {
            <div>
              <label for="quantidade" class="rotulo">Estoque inicial</label>
              <input id="quantidade" type="number" min="0" step="1" formControlName="quantidade" class="campo"
                     [attr.aria-invalid]="invalido('quantidade')" />
            </div>
          } @else {
            <div>
              <p class="rotulo">Estoque atual</p>
              <p class="py-2 text-sm">{{ produto.value()?.quantidade }} un. <span class="text-texto-suave">(use "Repor estoque" na lista)</span></p>
            </div>
          }
          <div>
            <label for="estoque_min" class="rotulo">Estoque mínimo</label>
            <input id="estoque_min" type="number" min="0" step="1" formControlName="estoque_min" class="campo"
                   [attr.aria-invalid]="invalido('estoque_min')" />
          </div>
        </div>

        @if (form.invalid && form.touched) {
          <p class="erro-campo">Valores não podem ser negativos.</p>
        }

        <div class="flex justify-end gap-2 pt-2">
          <a routerLink="/produtos" class="botao-secundario">Cancelar</a>
          <button type="submit" class="botao-primario" [disabled]="salvando()">{{ salvando() ? 'Salvando…' : 'Salvar' }}</button>
        </div>
      </form>
    }
  `,
})
export class FormularioProduto {
  /** Parâmetro :id da rota (ausente em /produtos/novo). */
  readonly id = input<string>();

  private readonly api = inject(ProdutosApi);
  private readonly router = inject(Router);
  private readonly avisos = inject(Avisos);

  protected readonly edicao = computed(() => !!this.id());
  protected readonly produto = httpResource<Produto>(() => (this.id() ? `${API}/produtos/${this.id()}` : undefined));
  protected readonly erroCarregar = computed(() => mensagemDeErro(this.produto.error(), 'Produto não encontrado.'));

  protected readonly form = inject(NonNullableFormBuilder).group({
    nome: ['', [Validators.required, Validators.maxLength(30)]],
    descricao: ['', [Validators.required, Validators.maxLength(500)]],
    quantidade: [0, [Validators.required, Validators.min(0)]],
    preco_compra: [0, [Validators.required, Validators.min(0)]],
    preco_venda: [0, [Validators.required, Validators.min(0)]],
    estoque_min: [0, [Validators.required, Validators.min(0)]],
  });
  private readonly valores = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  protected readonly margemAtual = computed(() => {
    const v = this.valores();
    return margem({ preco_compra: String(v.preco_compra ?? 0), preco_venda: String(v.preco_venda ?? 0) });
  });
  protected readonly markupAtual = computed(() => {
    const v = this.valores();
    return markup({ preco_compra: String(v.preco_compra ?? 0), preco_venda: String(v.preco_venda ?? 0) });
  });

  protected readonly salvando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly iconeVoltar = ArrowLeft;

  constructor() {
    // Ao carregar o produto (edição), preenche o formulário uma vez.
    effect(() => {
      const p = this.produto.value();
      if (!p) return;
      untracked(() => {
        this.form.patchValue({
          nome: p.nome, descricao: p.descricao, quantidade: p.quantidade,
          preco_compra: Number(p.preco_compra ?? 0), preco_venda: Number(p.preco_venda), estoque_min: p.estoque_min,
        });
        this.form.controls.nome.disable();
        this.form.controls.quantidade.disable();
      });
    });
  }

  protected invalido(campo: Campo): boolean {
    const c = this.form.controls[campo];
    return c.invalid && (c.touched || c.dirty);
  }

  protected async salvar(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.salvando()) return;
    this.salvando.set(true);
    this.erro.set(null);
    const v = this.form.getRawValue();
    try {
      if (this.edicao()) {
        const mudancas: EdicaoProduto = {
          descricao: v.descricao, preco_compra: v.preco_compra, preco_venda: v.preco_venda, estoque_min: v.estoque_min,
        };
        await firstValueFrom(this.api.editar(Number(this.id()), mudancas));
        this.avisos.mostrar('Produto atualizado.');
      } else {
        const criado = await firstValueFrom(this.api.criar(v));
        this.avisos.mostrar(`Produto ${criado.nome} cadastrado (${criado.codigo_produto}).`);
      }
      await this.router.navigateByUrl('/produtos');
    } catch (e) {
      this.erro.set(mensagemDeErro(e, 'Não foi possível salvar o produto.'));
    } finally {
      this.salvando.set(false);
    }
  }
}
