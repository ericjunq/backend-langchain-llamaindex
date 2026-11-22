import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { cpfValido, quantidadeDeDigitos, senhasIguais } from '../../compartilhado/validadores';
import { API } from '../../core/api';
import { mensagemDeErro } from '../../core/erros';
import { Sessao } from '../../core/sessao';
import { MolduraAcesso } from './moldura-acesso';

type Campo = 'nome' | 'sobrenome' | 'email' | 'cpf' | 'telefone' | 'senha' | 'confirmacao';

@Component({
  selector: 'app-cadastro',
  imports: [ReactiveFormsModule, RouterLink, MolduraAcesso],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-moldura-acesso titulo="Criar conta" subtitulo="Depois você cria sua empresa ou entra com um convite">
      <form [formGroup]="form" (ngSubmit)="enviar()" class="cartao space-y-5 p-6 sm:p-8" novalidate>
        @if (erro()) {
          <p class="alerta-erro" role="alert">{{ erro() }}</p>
        }

        <div class="grid gap-5 sm:grid-cols-2">
          <div>
            <label for="nome" class="rotulo">Nome</label>
            <input id="nome" formControlName="nome" autocomplete="given-name" class="campo"
                   [attr.aria-invalid]="invalido('nome')" />
            @if (invalido('nome')) { <p class="erro-campo">Entre 2 e 30 letras.</p> }
          </div>
          <div>
            <label for="sobrenome" class="rotulo">Sobrenome</label>
            <input id="sobrenome" formControlName="sobrenome" autocomplete="family-name" class="campo"
                   [attr.aria-invalid]="invalido('sobrenome')" />
            @if (invalido('sobrenome')) { <p class="erro-campo">Entre 2 e 50 letras.</p> }
          </div>
        </div>

        <div>
          <label for="email" class="rotulo">Email</label>
          <input id="email" type="email" formControlName="email" autocomplete="email" class="campo"
                 [attr.aria-invalid]="invalido('email')" />
          @if (invalido('email')) { <p class="erro-campo">Informe um email válido.</p> }
        </div>

        <div class="grid gap-5 sm:grid-cols-2">
          <div>
            <label for="cpf" class="rotulo">CPF</label>
            <input id="cpf" formControlName="cpf" inputmode="numeric" placeholder="000.000.000-00" class="campo"
                   [attr.aria-invalid]="invalido('cpf')" />
            @if (invalido('cpf')) { <p class="erro-campo">CPF inválido.</p> }
          </div>
          <div>
            <label for="telefone" class="rotulo">Telefone</label>
            <input id="telefone" type="tel" formControlName="telefone" autocomplete="tel" inputmode="tel"
                   placeholder="(11) 91234-5678" class="campo" [attr.aria-invalid]="invalido('telefone')" />
            @if (invalido('telefone')) { <p class="erro-campo">DDD + número (10 ou 11 dígitos).</p> }
          </div>
        </div>

        <div class="grid gap-5 sm:grid-cols-2">
          <div>
            <label for="senha" class="rotulo">Senha</label>
            <input id="senha" type="password" formControlName="senha" autocomplete="new-password" class="campo"
                   [attr.aria-invalid]="invalido('senha')" />
            @if (invalido('senha')) { <p class="erro-campo">Mínimo de 8 caracteres.</p> }
          </div>
          <div>
            <label for="confirmacao" class="rotulo">Confirmar senha</label>
            <input id="confirmacao" type="password" formControlName="confirmacao" autocomplete="new-password"
                   class="campo" [attr.aria-invalid]="senhasDiferentes()" />
            @if (senhasDiferentes()) { <p class="erro-campo">As senhas não conferem.</p> }
          </div>
        </div>

        <p class="text-xs leading-relaxed text-texto-suave">
          Usamos seu CPF e telefone só para identificar sua conta e evitar cadastros duplicados. Eles não
          aparecem para outros usuários, e você pode exportar ou anonimizar seus dados quando quiser em
          "Minha conta".
        </p>

        <button type="submit" class="botao-primario w-full" [disabled]="enviando()">
          {{ enviando() ? 'Criando conta…' : 'Criar conta' }}
        </button>

        <p class="text-center text-sm text-texto-suave">
          Já tem conta? <a routerLink="/entrar" class="link">Entrar</a>
        </p>
      </form>
    </app-moldura-acesso>
  `,
})
export class Cadastro {
  private readonly http = inject(HttpClient);
  private readonly sessao = inject(Sessao);
  private readonly router = inject(Router);

  protected readonly form = inject(NonNullableFormBuilder).group({
    nome: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(30)]],
    sobrenome: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(60)]],
    cpf: ['', [Validators.required, cpfValido]],
    telefone: ['', [Validators.required, quantidadeDeDigitos(10, 11)]],
    senha: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(128)]],
    confirmacao: ['', Validators.required],
  }, { validators: senhasIguais });

  protected readonly enviando = signal(false);
  protected readonly erro = signal<string | null>(null);

  protected invalido(campo: Campo): boolean {
    const controle = this.form.controls[campo];
    return controle.invalid && (controle.touched || controle.dirty);
  }

  protected senhasDiferentes(): boolean {
    return this.form.hasError('senhasDiferentes') && this.form.controls.confirmacao.touched;
  }

  protected async enviar(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.enviando()) return;
    this.enviando.set(true);
    this.erro.set(null);
    const { confirmacao: _, ...dados } = this.form.getRawValue();
    try {
      await firstValueFrom(this.http.post(`${API}/usuarios`, dados));
      await this.sessao.entrar(dados.email, dados.senha);
      await this.router.navigateByUrl('/bem-vindo');
    } catch (e) {
      this.erro.set(mensagemDeErro(e, 'Não foi possível criar a conta.'));
    } finally {
      this.enviando.set(false);
    }
  }
}
