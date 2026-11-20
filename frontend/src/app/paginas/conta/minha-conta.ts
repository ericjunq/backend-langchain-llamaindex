import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DOCUMENT, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Download, LogOut, ShieldAlert } from 'lucide';
import { Avisos } from '../../compartilhado/avisos';
import { Dialogo } from '../../compartilhado/dialogo';
import { Icone } from '../../compartilhado/icone';
import { quantidadeDeDigitos, senhasIguais } from '../../compartilhado/validadores';
import { API } from '../../core/api';
import { mensagemDeErro } from '../../core/erros';
import { Sessao } from '../../core/sessao';

/** Direitos do titular (LGPD): corrigir, acessar (exportar) e anonimizar os próprios dados. */
@Component({
  selector: 'app-minha-conta',
  imports: [ReactiveFormsModule, Icone, Dialogo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="text-2xl font-semibold tracking-tight">Minha conta</h1>
    <p class="mt-1 text-sm text-texto-suave">{{ sessao.usuario()?.nome }} · {{ rotuloCargo() }}</p>

    <div class="mt-6 grid gap-6 xl:grid-cols-2">
      <form [formGroup]="form" (ngSubmit)="salvar()" class="cartao space-y-4 p-6" aria-labelledby="t-dados" novalidate>
        <h2 id="t-dados" class="font-semibold">Atualizar dados de acesso</h2>
        <p class="text-xs text-texto-suave">Preencha só o que quiser trocar. Trocar email ou senha exige a senha atual; você recebe um aviso por email.</p>
        @if (erro()) {
          <p class="alerta-erro" role="alert">{{ erro() }}</p>
        }
        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label for="email" class="rotulo">Novo email</label>
            <input id="email" type="email" formControlName="email" class="campo" autocomplete="email" [attr.aria-invalid]="invalido('email')" />
          </div>
          <div>
            <label for="telefone" class="rotulo">Novo telefone</label>
            <input id="telefone" type="tel" formControlName="telefone" class="campo" autocomplete="tel" [attr.aria-invalid]="invalido('telefone')" />
            @if (invalido('telefone')) { <p class="erro-campo">DDD + número (10 ou 11 dígitos).</p> }
          </div>
          <div>
            <label for="senha" class="rotulo">Nova senha</label>
            <input id="senha" type="password" formControlName="senha" class="campo" autocomplete="new-password" [attr.aria-invalid]="invalido('senha')" />
            @if (invalido('senha')) { <p class="erro-campo">Mínimo de 8 caracteres.</p> }
          </div>
          <div>
            <label for="confirmacao" class="rotulo">Confirmar nova senha</label>
            <input id="confirmacao" type="password" formControlName="confirmacao" class="campo" autocomplete="new-password"
                   [attr.aria-invalid]="form.hasError('senhasDiferentes')" />
            @if (form.hasError('senhasDiferentes')) { <p class="erro-campo">As senhas não conferem.</p> }
          </div>
        </div>
        @if (exigeSenhaAtual()) {
          <div>
            <label for="senha-atual" class="rotulo">Senha atual</label>
            <input id="senha-atual" type="password" formControlName="senha_atual" class="campo" autocomplete="current-password" />
          </div>
        }
        <div class="flex justify-end">
          <button type="submit" class="botao-primario" [disabled]="salvando() || !temMudanca()">Salvar</button>
        </div>
      </form>

      <div class="space-y-6">
        <section class="cartao p-6" aria-labelledby="t-exportar">
          <h2 id="t-exportar" class="font-semibold">Meus dados</h2>
          <p class="mt-1 text-sm text-texto-suave">Baixe tudo o que o sistema guarda sobre você (perfil, empresa, sessões ativas e resumo de atividade).</p>
          <button type="button" class="botao-secundario mt-4" [disabled]="salvando()" (click)="exportar()">
            <app-icone [icone]="i.baixar" [tamanho]="16" /> Exportar meus dados
          </button>
        </section>

        <section class="cartao p-6" aria-labelledby="t-sessoes">
          <h2 id="t-sessoes" class="font-semibold">Sessões</h2>
          <p class="mt-1 text-sm text-texto-suave">Encerra o acesso em todos os computadores e celulares, inclusive este.</p>
          <button type="button" class="botao-secundario mt-4" [disabled]="salvando()" (click)="sairDeTodos()">
            <app-icone [icone]="i.sair" [tamanho]="16" /> Sair de todos os dispositivos
          </button>
        </section>

        <section class="cartao border-perigo/40 p-6" aria-labelledby="t-anonimizar">
          <h2 id="t-anonimizar" class="flex items-center gap-2 font-semibold text-perigo"><app-icone [icone]="i.alerta" [tamanho]="18" /> Anonimizar conta</h2>
          <p class="mt-1 text-sm text-texto-suave">Apaga seus dados pessoais e encerra sua conta de vez. As vendas que você registrou continuam no histórico da empresa, sem identificar você.</p>
          @if (sessao.cargo() === 'dono') {
            <p class="mt-3 text-sm text-texto-suave">Como dono da empresa, você não pode anonimizar a conta enquanto a empresa existir.</p>
          } @else {
            <button type="button" class="botao mt-4 bg-perigo text-white hover:bg-perigo/90" (click)="anonimizando.set(true)">Anonimizar minha conta</button>
          }
        </section>
      </div>
    </div>

    <app-dialogo [aberto]="anonimizando()" titulo="Anonimizar sua conta?" (fechar)="anonimizando.set(false)">
      <form (submit)="$event.preventDefault(); anonimizar()">
        <p class="text-sm text-texto-suave">Isso <strong class="text-texto">não pode ser desfeito</strong>: nome, email, CPF e telefone são apagados e você não consegue mais entrar.
          Se quiser guardar uma cópia, exporte seus dados antes.</p>
        <label for="senha-anonimizar" class="rotulo mt-4">Confirme com sua senha</label>
        <input id="senha-anonimizar" type="password" class="campo" autocomplete="current-password" [value]="senhaAnonimizar()"
               (input)="senhaAnonimizar.set($any($event.target).value)" />
        @if (erroAnonimizar()) { <p class="alerta-erro mt-3" role="alert">{{ erroAnonimizar() }}</p> }
        <div class="mt-6 flex justify-end gap-2">
          <button type="button" class="botao-secundario" (click)="anonimizando.set(false)">Voltar</button>
          <button type="submit" class="botao bg-perigo text-white hover:bg-perigo/90" [disabled]="salvando() || !senhaAnonimizar()">Anonimizar</button>
        </div>
      </form>
    </app-dialogo>
  `,
})
export class MinhaConta {
  protected readonly sessao = inject(Sessao);
  private readonly http = inject(HttpClient);
  private readonly avisos = inject(Avisos);
  private readonly documento = inject(DOCUMENT);

  protected readonly i = { baixar: Download, sair: LogOut, alerta: ShieldAlert };
  protected readonly rotuloCargo = computed(() => ({ dono: 'Dono', admin: 'Admin', funcionario: 'Funcionário' } as const)[this.sessao.cargo() ?? 'funcionario']);

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.email, Validators.maxLength(60)]],
    telefone: ['', [quantidadeDeDigitos(10, 11)]],
    senha: ['', [Validators.minLength(8), Validators.maxLength(128)]],
    confirmacao: [''],
    senha_atual: [''],
  }, { validators: senhasIguais });

  private readonly valores = signal(this.form.getRawValue());
  protected readonly exigeSenhaAtual = computed(() => !!(this.valores().email.trim() || this.valores().senha));
  protected readonly temMudanca = computed(() => !!(this.valores().email.trim() || this.valores().telefone.trim() || this.valores().senha));

  protected readonly salvando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly anonimizando = signal(false);
  protected readonly senhaAnonimizar = signal('');
  protected readonly erroAnonimizar = signal<string | null>(null);

  constructor() {
    this.form.valueChanges.subscribe(() => this.valores.set(this.form.getRawValue()));
  }

  protected invalido(campo: 'email' | 'telefone' | 'senha'): boolean {
    const c = this.form.controls[campo];
    return c.invalid && (c.touched || c.dirty);
  }

  protected async salvar(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || !this.temMudanca() || this.salvando()) return;
    const v = this.form.getRawValue();
    if (this.exigeSenhaAtual() && !v.senha_atual) {
      this.erro.set('Informe a senha atual para trocar email ou senha.');
      return;
    }
    const corpo: Record<string, string> = {};
    if (v.email.trim()) corpo['email'] = v.email.trim();
    if (v.telefone.trim()) corpo['telefone'] = v.telefone.trim();
    if (v.senha) corpo['senha'] = v.senha;
    if (v.senha_atual) corpo['senha_atual'] = v.senha_atual;

    this.salvando.set(true);
    this.erro.set(null);
    try {
      await firstValueFrom(this.http.patch(`${API}/usuarios/me`, corpo));
      this.form.reset();
      this.avisos.mostrar(v.senha ? 'Dados atualizados. As outras sessões foram encerradas.' : 'Dados atualizados.');
    } catch (e) {
      this.erro.set(mensagemDeErro(e, 'Não foi possível atualizar.'));
    } finally {
      this.salvando.set(false);
    }
  }

  /** Direito de acesso: baixa o JSON com tudo o que o sistema guarda sobre a pessoa. */
  protected async exportar(): Promise<void> {
    this.salvando.set(true);
    try {
      const dados = await firstValueFrom(this.http.get<unknown>(`${API}/usuarios/me/dados`));
      const endereco = URL.createObjectURL(new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' }));
      const link = this.documento.createElement('a');
      link.href = endereco;
      link.download = 'meus-dados.json';
      link.click();
      URL.revokeObjectURL(endereco);
      this.avisos.mostrar('Seus dados foram baixados (meus-dados.json).');
    } catch (e) {
      this.avisos.mostrar(mensagemDeErro(e), 'erro');
    } finally {
      this.salvando.set(false);
    }
  }

  protected async sairDeTodos(): Promise<void> {
    this.salvando.set(true);
    try {
      await firstValueFrom(this.http.post(`${API}/auth/logout-geral`, null));
    } catch {
      // Mesmo se falhar, encerra a sessão local.
    } finally {
      this.salvando.set(false);
    }
    await this.sessao.sair();
  }

  protected async anonimizar(): Promise<void> {
    this.salvando.set(true);
    this.erroAnonimizar.set(null);
    try {
      await firstValueFrom(this.http.post(`${API}/usuarios/me/anonimizacao`, { senha: this.senhaAnonimizar() }));
      this.anonimizando.set(false);
      await this.sessao.sair(); // a conta não existe mais: limpa tudo e volta ao login
    } catch (e) {
      this.erroAnonimizar.set(mensagemDeErro(e, 'Não foi possível anonimizar.'));
    } finally {
      this.salvando.set(false);
      this.senhaAnonimizar.set('');
    }
  }
}
