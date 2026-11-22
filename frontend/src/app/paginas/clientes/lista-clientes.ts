import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Pencil, Plus, Search, Trash2 } from 'lucide';
import { Avisos } from '../../compartilhado/avisos';
import { Dialogo } from '../../compartilhado/dialogo';
import { Icone } from '../../compartilhado/icone';
import { Paginacao, TAMANHO_PAGINA, paramsDaPagina } from '../../compartilhado/paginacao';
import { cpfValido, quantidadeDeDigitos } from '../../compartilhado/validadores';
import { API } from '../../core/api';
import { mensagemDeErro } from '../../core/erros';
import { Sessao } from '../../core/sessao';
import { Cliente, ClientesApi, EdicaoCliente, TipoBusca } from './clientes.api';

/**
 * Clientes. LGPD:
 * - a busca vai no CORPO (POST /clientes/busca): nome, email, CPF e telefone nunca entram na URL,
 *   no histórico do navegador nem nos logs do servidor; por isso o termo fica só em memória;
 * - a API devolve só id e nome; na edição, email/telefone não aparecem (só se troca, informando o novo).
 */
@Component({
  selector: 'app-lista-clientes',
  imports: [DatePipe, FormsModule, ReactiveFormsModule, Icone, Dialogo, Paginacao],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-wrap items-center justify-between gap-4">
      <h1 class="text-2xl font-semibold tracking-tight">Clientes</h1>
      <button type="button" class="botao-primario" (click)="abrirCadastro()">
        <app-icone [icone]="icones.novo" [tamanho]="16" /> Novo cliente
      </button>
    </div>

    <form class="mt-6 flex flex-wrap items-end gap-3" (ngSubmit)="aplicarBusca()" role="search">
      <div class="w-40">
        <label for="tipo-busca" class="sr-only">Buscar por</label>
        <select id="tipo-busca" name="tipo" class="campo" [ngModel]="tipoBusca()" (ngModelChange)="tipoBusca.set($event)">
          <option value="nome">Nome</option>
          <option value="email">Email</option>
          <option value="cpf">CPF</option>
          <option value="telefone">Telefone</option>
        </select>
      </div>
      <div class="relative min-w-60 flex-1">
        <label for="termo" class="sr-only">Termo da busca</label>
        <app-icone [icone]="icones.busca" [tamanho]="16" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-texto-suave" />
        <input id="termo" name="termo" type="search" class="campo pl-9" [placeholder]="'Buscar por ' + rotuloBusca()"
               [ngModel]="digitado()" (ngModelChange)="digitado.set($event)" autocomplete="off" />
      </div>
      <button type="submit" class="botao-secundario">Buscar</button>
      @if (busca()) {
        <button type="button" class="link text-sm" (click)="limparBusca()">Limpar</button>
      }
      <label class="flex items-center gap-2 py-2 text-sm">
        <input type="checkbox" name="meus" class="size-4 accent-marca-600" [ngModel]="meus()" (ngModelChange)="meus.set($event); pagina.set(1)" />
        Só os que eu cadastrei
      </label>
    </form>

    @if (clientes.error()) {
      <div class="alerta-erro mt-6 flex items-center justify-between gap-3" role="alert">
        <span>{{ erro() }}</span>
        <button type="button" class="botao-secundario" (click)="clientes.reload()">Tentar novamente</button>
      </div>
    } @else {
      <div class="cartao mt-4 overflow-hidden" [attr.aria-busy]="clientes.isLoading()">
        @if (itens().length) {
          <ul class="divide-y divide-borda">
            @for (c of itens(); track c.id) {
              <li class="flex items-center justify-between gap-3 px-4 py-3">
                <div class="min-w-0">
                  <p class="truncate font-medium">{{ c.nome }}</p>
                  <p class="text-xs text-texto-suave">Cliente desde {{ c.created_at | date: 'dd/MM/yyyy' }}</p>
                </div>
                <div class="flex shrink-0 gap-1">
                  <button type="button" class="rounded-md p-2 text-texto-suave hover:bg-fundo hover:text-texto"
                          [attr.aria-label]="'Editar ' + c.nome" title="Editar" (click)="abrirEdicao(c)">
                    <app-icone [icone]="icones.editar" [tamanho]="16" />
                  </button>
                  @if (sessao.gestor()) {
                    <button type="button" class="rounded-md p-2 text-texto-suave hover:bg-perigo/10 hover:text-perigo"
                            [attr.aria-label]="'Excluir ' + c.nome" title="Excluir" (click)="paraExcluir.set(c)">
                      <app-icone [icone]="icones.excluir" [tamanho]="16" />
                    </button>
                  }
                </div>
              </li>
            }
          </ul>
        } @else if (!clientes.isLoading()) {
          <p class="px-4 py-12 text-center text-sm text-texto-suave">
            {{ busca() || meus() ? 'Nenhum cliente encontrado.' : 'Nenhum cliente cadastrado ainda.' }}
          </p>
        } @else {
          <p class="px-4 py-12 text-center text-sm text-texto-suave">Carregando…</p>
        }
      </div>
      <div class="mt-4">
        <app-paginacao [pagina]="pagina()" [temProxima]="temProxima()" (mudar)="pagina.set($event)" />
      </div>
    }

    <app-dialogo [aberto]="formAberto()" [titulo]="editando() ? 'Editar cliente' : 'Novo cliente'" (fechar)="fecharForm()">
      <form [formGroup]="form" (ngSubmit)="salvar()" class="space-y-4" novalidate>
        @if (erroForm()) {
          <p class="alerta-erro" role="alert">{{ erroForm() }}</p>
        }
        <div>
          <label for="cli-nome" class="rotulo">Nome</label>
          <input id="cli-nome" formControlName="nome" class="campo" maxlength="50" autocomplete="off"
                 [attr.aria-invalid]="invalido('nome')" />
          @if (invalido('nome')) { <p class="erro-campo">Entre 2 e 50 caracteres.</p> }
        </div>
        @if (editando()) {
          <p class="text-xs text-texto-suave">Email e telefone não são exibidos (proteção de dados). Preencha só se quiser trocar.</p>
        }
        <div>
          <label for="cli-email" class="rotulo">{{ editando() ? 'Novo email' : 'Email' }}</label>
          <input id="cli-email" type="email" formControlName="email" class="campo" autocomplete="off"
                 [attr.aria-invalid]="invalido('email')" />
          @if (invalido('email')) { <p class="erro-campo">Informe um email válido.</p> }
        </div>
        @if (!editando()) {
          <div>
            <label for="cli-cpf" class="rotulo">CPF</label>
            <input id="cli-cpf" formControlName="cpf" inputmode="numeric" class="campo" autocomplete="off"
                   [attr.aria-invalid]="invalido('cpf')" />
            @if (invalido('cpf')) { <p class="erro-campo">CPF inválido.</p> }
          </div>
        }
        <div>
          <label for="cli-telefone" class="rotulo">{{ editando() ? 'Novo telefone' : 'Telefone' }}</label>
          <input id="cli-telefone" type="tel" inputmode="tel" formControlName="telefone" class="campo" autocomplete="off"
                 [attr.aria-invalid]="invalido('telefone')" />
          @if (invalido('telefone')) { <p class="erro-campo">DDD + número (10 ou 11 dígitos).</p> }
        </div>
        <div class="flex justify-end gap-2 pt-2">
          <button type="button" class="botao-secundario" (click)="fecharForm()">Cancelar</button>
          <button type="submit" class="botao-primario" [disabled]="salvando()">Salvar</button>
        </div>
      </form>
    </app-dialogo>

    <app-dialogo [aberto]="!!paraExcluir()" titulo="Excluir cliente?" (fechar)="paraExcluir.set(null)">
      <p class="text-sm text-texto-suave">
        Se <strong class="text-texto">{{ paraExcluir()?.nome }}</strong> já tiver compras, os dados pessoais são
        <strong class="text-texto">anonimizados</strong> (as vendas continuam no histórico, sem identificar a pessoa).
      </p>
      <div class="mt-6 flex justify-end gap-2">
        <button type="button" class="botao-secundario" (click)="paraExcluir.set(null)">Cancelar</button>
        <button type="button" class="botao bg-perigo text-white hover:bg-perigo/90" [disabled]="salvando()" (click)="excluir()">Excluir</button>
      </div>
    </app-dialogo>
  `,
})
export class ListaClientes {
  protected readonly sessao = inject(Sessao);
  private readonly api = inject(ClientesApi);
  private readonly avisos = inject(Avisos);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly tipoBusca = signal<TipoBusca>('nome');
  protected readonly digitado = signal('');
  /** Busca aplicada (só em memória: nunca vai para a URL). */
  protected readonly busca = signal<{ tipo: TipoBusca; termo: string } | null>(null);
  protected readonly meus = signal(false);
  protected readonly pagina = signal(1);

  private readonly rotulos: Record<TipoBusca, string> = { nome: 'nome', email: 'email', cpf: 'CPF', telefone: 'telefone' };
  protected readonly rotuloBusca = computed(() => this.rotulos[this.tipoBusca()]);

  protected readonly clientes = httpResource<Cliente[]>(() => {
    const params = {
      ...paramsDaPagina(this.pagina()),
      ...(this.meus() ? { usuario_id: this.sessao.usuario()?.id ?? 0 } : {}),
    };
    const busca = this.busca();
    return busca
      ? { url: `${API}/clientes/busca`, method: 'POST', params, body: { [busca.tipo]: busca.termo } }
      : { url: `${API}/clientes`, params };
  });
  protected readonly itens = computed(() => (this.clientes.value() ?? []).slice(0, TAMANHO_PAGINA));
  protected readonly temProxima = computed(() => (this.clientes.value()?.length ?? 0) > TAMANHO_PAGINA);
  protected readonly erro = computed(() => mensagemDeErro(this.clientes.error(), 'Não foi possível carregar os clientes.'));

  protected readonly formAberto = signal(false);
  protected readonly editando = signal<Cliente | null>(null);
  protected readonly paraExcluir = signal<Cliente | null>(null);
  protected readonly salvando = signal(false);
  protected readonly erroForm = signal<string | null>(null);

  protected readonly form = this.fb.group({
    nome: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50)]],
    email: ['', [Validators.email, Validators.maxLength(60)]],
    cpf: ['', [cpfValido]],
    telefone: ['', [quantidadeDeDigitos(10, 11)]],
  });

  protected readonly icones = { novo: Plus, busca: Search, editar: Pencil, excluir: Trash2 };

  protected aplicarBusca(): void {
    const termo = this.digitado().trim();
    this.busca.set(termo ? { tipo: this.tipoBusca(), termo } : null);
    this.pagina.set(1);
  }

  protected limparBusca(): void {
    this.digitado.set('');
    this.busca.set(null);
    this.pagina.set(1);
  }

  protected abrirCadastro(): void {
    this.prepararForm(null);
  }

  protected abrirEdicao(cliente: Cliente): void {
    this.prepararForm(cliente);
  }

  protected fecharForm(): void {
    this.formAberto.set(false);
  }

  protected invalido(campo: 'nome' | 'email' | 'cpf' | 'telefone'): boolean {
    const c = this.form.controls[campo];
    return c.invalid && (c.touched || c.dirty);
  }

  protected async salvar(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.salvando()) return;
    const v = this.form.getRawValue();
    const cliente = this.editando();
    await this.executar(async () => {
      if (cliente) {
        // Só o que mudou/foi informado: campos em branco mantêm o valor atual.
        const mudancas: EdicaoCliente = {};
        if (v.nome.trim() !== cliente.nome) mudancas.nome = v.nome.trim();
        if (v.email.trim()) mudancas.email = v.email.trim();
        if (v.telefone.trim()) mudancas.telefone = v.telefone.trim();
        await firstValueFrom(this.api.editar(cliente.id, mudancas));
        this.avisos.mostrar('Cliente atualizado.');
      } else {
        await firstValueFrom(this.api.criar(v));
        this.avisos.mostrar(`Cliente ${v.nome.trim()} cadastrado.`);
      }
      this.formAberto.set(false);
    }, (msg) => this.erroForm.set(msg));
  }

  protected async excluir(): Promise<void> {
    const cliente = this.paraExcluir();
    if (!cliente) return;
    await this.executar(async () => {
      const { message } = await firstValueFrom(this.api.excluir(cliente.id));
      this.avisos.mostrar(message);
      this.paraExcluir.set(null);
    }, (msg) => this.avisos.mostrar(msg, 'erro'));
  }

  private prepararForm(cliente: Cliente | null): void {
    this.editando.set(cliente);
    this.erroForm.set(null);
    this.form.reset({ nome: cliente?.nome ?? '', email: '', cpf: '', telefone: '' });
    // No cadastro, email, CPF e telefone são obrigatórios; na edição, opcionais (só para trocar).
    const obrigatorio = cliente ? [] : [Validators.required];
    this.form.controls.email.setValidators([...obrigatorio, Validators.email, Validators.maxLength(60)]);
    this.form.controls.cpf.setValidators(cliente ? [] : [Validators.required, cpfValido]);
    this.form.controls.telefone.setValidators([...obrigatorio, quantidadeDeDigitos(10, 11)]);
    for (const c of Object.values(this.form.controls)) c.updateValueAndValidity();
    this.formAberto.set(true);
  }

  private async executar(acao: () => Promise<void>, aoErrar: (msg: string) => void): Promise<void> {
    this.salvando.set(true);
    try {
      await acao();
      this.clientes.reload();
    } catch (e) {
      aoErrar(mensagemDeErro(e));
    } finally {
      this.salvando.set(false);
    }
  }
}
